#!/usr/bin/env python3
"""Plain, human editing for a person talking to a phone camera.

  python3 cut.py prep clip1.mov clip2.mov     words with times -> prep.json (correct misheard words there), and a picture sheet of each clip
  python3 cut.py render edit.json out.mp4     makes the video from a cut list

edit.json: {"cuts":[{"file":"clip1.mov","in":1.20,"out":4.85,"zoom":1.0,"x":0.5,"y":0.5}, ...],
            "over":[{"file":"clip2.mov","in":0.5,"at":6.2,"for":1.6}],      cutaways: picture only, the voice carries on
            "say":[["Two months in, I stopped going.",0.1,2.3]],            optional: replaces the automatic captions
            "fix":{"calc two":"Calc 2"}, "captions":true, "music":null, "music_db":-30,
            "text":[["spring 2025",1.2,2.0,0.2]],       words on the picture: text, start, seconds, height (0 top, 1 bottom; 0.2 if left out)
            "caption_y":0.71}                           where the captions sit; move them if they would cover the face
"""
import json,os,subprocess as sp,sys,tempfile
HERE=os.path.dirname(os.path.abspath(__file__));W,H,F=1080,1920,30
def run(*a):sp.run(['ffmpeg','-v','error','-y',*map(str,a)],check=True)
def probe(f):
    j=json.loads(sp.run(['ffprobe','-v','error','-show_streams','-show_format','-of','json',f],capture_output=True,text=True,check=True).stdout)
    v=next((s for s in j['streams'] if s['codec_type']=='video'),{});return {'dur':float(j['format']['duration']),'hdr':v.get('color_transfer') in('arib-std-b67','smpte2084'),'video':bool(v),'audio':any(s['codec_type']=='audio' for s in j['streams'])}
def words(f):
    from faster_whisper import WhisperModel
    d=tempfile.mktemp('.wav');run('-i',f,'-vn','-ac',1,'-ar',16000,d);import numpy as np,wave
    w=wave.open(d);x=np.frombuffer(w.readframes(w.getnframes()),np.int16).astype(np.float32)/32768
    m=WhisperModel(os.environ.get('WHISPER','base.en'),device='cpu',compute_type='int8')
    return [[q.word.strip(),round(float(q.start),2),round(float(q.end),2)] for s in m.transcribe(x,word_timestamps=True,condition_on_previous_text=False)[0] for q in s.words]
HDR='zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,'
def look(p,c):
    z=float(c.get('zoom',1));x=c.get('x',.5);y=c.get('y',.42)
    w,h=round(W*z/2)*2,round(H*z/2)*2
    return (HDR if p['hdr'] else '')+f"scale='if(gt(a,{W}/{H}),-2,{w})':'if(gt(a,{W}/{H}),{h},-2)':flags=lanczos,crop={W}:{H}:(iw-ow)*{x}:(ih-oh)*{y},fps={F},setsar=1,format=yuv420p"
def lines(ws):
    """Short lines that break where a person would breathe."""
    out=[];cur=[]
    for i,w in enumerate(ws):
        cur.append(w);n=ws[i+1] if i+1<len(ws) else None;t=' '.join(q[0] for q in cur)
        if not n or t[-1] in '.?!' or n[1]-w[2]>.45 or len(t)+len(n[0])>(31 if n[0][-1] in '.?!' else 24) or (t[-1]==',' and len(t)>11):out.append([t,cur[0][1],w[2]]);cur=[]
    for a,b in zip(out,out[1:]):a[2]=b[1] if b[1]-a[2]<.5 else a[2]+.15
    return out
def heard(cuts,prep):
    """The words from prep.json (correct them there first), moved to where the cuts put them."""
    if not os.path.exists(prep):return None
    j=json.load(open(prep));out=[];t=0
    for c in cuts:
        for w,a,b in j.get(c['file'],{}).get('words',[]):
            if c['in']-.05<=(a+b)/2<c['out']+.05:out.append([w,max(t,t+a-c['in']),min(t+c['out']-c['in'],t+b-c['in'])])
        t+=round((c['out']-c['in'])*F)/F
    return out
def ass(L,path,texts=(),y=.71):
    t=lambda s:'%d:%02d:%05.2f'%(s//3600,s%3600//60,s%60)
    open(path,'w',encoding='utf8').write(f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 0
[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,OutlineColour,BackColour,Bold,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,BorderStyle,Encoding
Style: s,Inter SemiBold,54,&H00FFFFFF,&H64000000,&H78000000,0,2.2,1.2,2,150,150,{round(H*(1-y))},1,1
Style: w,Inter SemiBold,84,&H00FFFFFF,&H50000000,&H78000000,0,2.6,1.6,5,110,110,0,1,1
[Events]
Format: Layer,Start,End,Style,Text
"""+''.join(f"Dialogue: 0,{t(a)},{t(b)},s,{x.replace('{','(').replace(chr(10),' ')}\n" for x,a,b in L)
        +''.join(f"Dialogue: 1,{t(q[1])},{t(q[1]+q[2])},w,{{\\pos({W//2},{round(H*(q[3] if len(q)>3 else .2))})\\fad(120,120)}}{q[0].replace('{','(').replace(chr(10),chr(92)+'N')}\n" for q in texts))
VOICE='highpass=f=75,afftdn=nr=8:nf=-32,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=140:makeup=2,equalizer=f=3200:t=q:w=1:g=1.5'
def render(spec,out):
    e=json.load(open(spec));base=os.path.dirname(os.path.abspath(spec));P=lambda f:os.path.join(base,f)
    with tempfile.TemporaryDirectory() as d:
        parts=[];t=0
        for i,c in enumerate(e['cuts']):
            p=probe(P(c['file']));n=round((c['out']-c['in'])*F)/F;f=f'{d}/{i}.mkv'
            snd=['-i',P(c['file'])] if p['audio'] else ['-f','lavfi','-i','anullsrc=r=48000:cl=stereo']
            seek=['-ss',c['in'],'-t',n]
            run(*seek,'-i',P(c['file']),*(seek if p['audio'] else []),*snd,'-map','0:v:0','-map','1:a:0','-vf',look(p,c),
                '-af',f'aresample=48000,aformat=channel_layouts=stereo,pan=stereo|c0=0.5*c0+0.5*c1|c1=0.5*c0+0.5*c1,afade=t=in:d=0.012,afade=t=out:st={n-.012:.3f}:d=0.012,apad,atrim=0:{n:.4f}',
                '-t',n,'-c:v','libx264','-crf',14,'-preset','veryfast','-c:a','pcm_s16le',f);parts.append(f);t+=n
        open(d+'/l','w').write(''.join(f"file '{f}'\n" for f in parts));run('-f','concat','-safe',0,'-i',d+'/l','-c','copy',d+'/a.mkv')
        fc=[];inp=['-i',d+'/a.mkv'];last='0:v'
        for k,o in enumerate(e.get('over',[]),1):
            inp+=['-ss',o['in'],'-t',o['for'],'-i',P(o['file'])];fc.append(f"[{k}:v]{look(probe(P(o['file'])),o)},setpts=PTS-STARTPTS+{o['at']}/TB[o{k}];[{last}][o{k}]overlay=eof_action=pass:enable='between(t,{o['at']},{o['at']+o['for']})'[v{k}]");last=f'v{k}'
        L=[]
        if e.get('captions',True):
            L=e.get('say') or lines(heard(e['cuts'],os.path.join(base,'prep.json')) or words(d+'/a.mkv'))
            for a,b in e.get('fix',{}).items():L=[[x.replace(a,b),s,q] for x,s,q in L]
            json.dump(L,open(os.path.splitext(out)[0]+'.captions.json','w'),ensure_ascii=False,indent=0)
        if L or e.get('text'):
            ass(L,d+'/c.ass',e.get('text',[]),e.get('caption_y',.71));fc.append(f"[{last}]ass={d}/c.ass:fontsdir={HERE}/fonts[vc]");last='vc'
        fc.append(f'[0:a]{VOICE}[vo]');a='vo'
        if e.get('music'):
            k=len(e.get('over',[]))+1;inp+=['-stream_loop',-1,'-i',P(e['music'])];fc.append(f"[{k}:a]volume={e.get('music_db',-30)}dB[mu];[vo][mu]amix=duration=first:normalize=0[mx]");a='mx'
        fc.append(f'[{a}]loudnorm=I=-14:TP=-1.5:LRA=9,aresample=48000[ao]')
        run(*inp,'-filter_complex',';'.join(fc),'-map',f'[{last}]' if fc and last!='0:v' else '0:v','-map','[ao]','-c:v','libx264','-crf',20,'-maxrate','9M','-bufsize','18M','-preset','medium','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart','-t',t,out)
    print(f'{out}: {t:.1f}s, {os.path.getsize(out)/1e6:.1f} MB')
if __name__=='__main__':
    if sys.argv[1:2]==['prep']:
        r={}
        for f in sys.argv[2:]:
            p=probe(f);r[f]={**p,'words':words(f) if p['audio'] else []}
            if p['video']:run('-i',f,'-vf',f"{HDR if p['hdr'] else ''}fps={max(.1,8/p['dur']):.3f},scale=270:-2,tile=8x1",'-frames:v',1,os.path.splitext(f)[0]+'.sheet.jpg')
            print(f,round(p['dur'],1),'s',' '.join(w[0] for w in r[f]['words']))
        json.dump(r,open('prep.json','w'),ensure_ascii=False)
    elif sys.argv[1:2]==['render']:render(sys.argv[2],sys.argv[3])
    else:print(__doc__)
