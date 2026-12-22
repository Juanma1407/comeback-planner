/* Turns what another AI wrote about a video into a song. Needs music.js. No DOM in here. */
const Video = (() => {
  const M = typeof Music !== 'undefined' ? Music : require('./music.js');
  const idOf = u => (String(u || '').match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([\w-]{11})/) || [])[1] || '';
  const prompt = title => `Watch and listen to the guitar video attached to this message, from start to finish. If no video is attached, reply only with: NO VIDEO.
${title ? `The song is ${title}.\n` : ''}
I want to play the song exactly the way THIS video plays it, not the way other websites chart it. Look at the player's hands, read any chords or tab shown on screen, listen to the notes, and use what the player says.

Reply with ONE code block of JSON and nothing else, in exactly this form:

{
  "title": "Song name",
  "artist": "Original artist",
  "tuning": "E A D G B E",
  "capo": 0,
  "bpm": 90,
  "beats": 4,
  "style": "strumming",
  "strum": "D-DU-UDU",
  "shapes": { "G": "320003", "Cadd9": "x32030" },
  "sections": [
    { "name": "Intro", "chords": "G:4 Cadd9:4", "tab": ["1 6-3 1-3; 1.5 3-0; 2 2-3; 2.5 3-0; 3 4-0; 3.5 3-0; 4 2-3; 4.5 3-0"] },
    { "name": "Verse", "chords": "G:4 D:2 Em:2", "tab": [] }
  ],
  "order": "Intro, Verse, Chorus, Verse, Chorus",
  "notes": "Anything else about how it is played",
  "unsure": "Anything you could not see or hear clearly"
}

Rules:
- tuning: the six open strings from thickest to thinnest.
- capo: the fret number, or 0. Name chords by the shape being held, as if the capo were the end of the neck.
- bpm: the speed. beats: beats in a bar.
- style: strumming, fingerpicking or fingerstyle.
- strum: one bar, one character for each half beat (8 characters in 4/4). D is down, U is up, - is no strum. Use 16 characters if it is played in quarter beats. Leave it empty if nothing is strummed.
- shapes: for every chord, the fret on each string from thickest to thinnest, x for a string not played, counted from the capo. Put dashes between them if any fret is 10 or higher, like x-10-12-12-12-10.
- sections: every different section once, in full. In chords, the number after the colon is how many beats that chord lasts.
- tab: only for parts that are picked or have a riff. One text per bar. Each moment is the beat number (1 is the first beat, 1.5 is halfway to the second), then the notes as string-fret, where string 1 is the thinnest and 6 the thickest. Separate moments with ;
- Leave tab as [] when the part is only strummed. Do not make up notes. If you cannot hear or see something, leave it out and say so in "unsure".`;

  const fretsOf = t => { t = String(t || '').trim().toLowerCase(); const a = /[-\s,]/.test(t) ? t.split(/[-\s,]+/) : [...t]; const f = a.map(x => x === 'x' || x === 'm' ? -1 : /^\d+$/.test(x) ? +x : NaN); return f.length === 6 && f.every(x => x >= -1 && x < 25) && f.some(x => x >= 0) ? f : null; };
  const name = c => M.parse(String(c || '').replace(/♯/g, '#').replace(/♭/g, 'b').trim())?.name || '';
  const int = (v, d, a, b) => { v = Math.round(parseFloat(v)); return v >= a && v <= b ? v : d; };
  const str = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  function strumOf(t, beats) {
    const s = String(t || '').toUpperCase().replace(/[↓]/g, 'D').replace(/[↑]/g, 'U').replace(/[.\s_–—]/g, '-').replace(/[^DUX-]/g, '');
    return /[DU]/.test(s) && (s.length === beats * 2 || s.length === beats * 4) ? s : '';
  }
  // One bar, "1 6-3 1-3; 1.5 3-0", to notes counted in beats from the start of the bar.
  function barOf(t, beats) {
    const out = []; let bad = 0;
    String(t || '').split(/[;|\n]/).forEach(ev => {
      const w = ev.trim().split(/[\s,+:]+/).filter(Boolean); if (!w.length) return;
      const at = parseFloat(w[0]) - 1; if (!/^\d+(\.\d+)?$/.test(w[0]) || !(at >= 0 && at < beats)) { bad++; return; }
      w.slice(1).forEach(x => { const m = x.match(/^([1-6])-(\d{1,2})$/); if (m && +m[2] < 25) out.push({ t: at, s: 6 - m[1], f: +m[2] }); else bad++; });
    });
    return { notes: out.sort((a, b) => a.t - b.t || a.s - b.s), bad };
  }
  function pull(text) {
    let t = String(text || '').replace(/[\u201c\u201d\u201e]/g, '"').replace(/[\u2018\u2019]/g, "'").replace(/\u00a0/g, ' ');
    const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b <= a) return null; t = t.slice(a, b + 1);
    for (const f of [x => x, x => x.replace(/,\s*([}\]])/g, '$1'), x => x.replace(/^\s*\/\/.*$/gm, '').replace(/,\s*([}\]])/g, '$1').replace(/[\n\r\t]+/g, ' ')]) try { const o = JSON.parse(f(t)); if (o && typeof o === 'object') return o; } catch {}
    return null;
  }
  function read(text, link, tunings) {
    const o = pull(text); if (!o && /no video|(can(no|['’]?)t|unable|not able|don['’]?t have the ability|no puedo|incapaz)[^.]{0,80}(watch|listen|view|access|video|ver|escuchar)/i.test(text || '')) return { error: 'The AI never got the video, only the words. In AI Studio start a new chat, tap +, choose YouTube Video, paste the link and save. Once you can see the video in the box, paste the prompt and send.' };
    if (!o) return { error: /\{/.test(text || '') ? 'The answer looks cut off. Ask the AI to send the whole code block again, then copy all of it.' : 'I can’t see the code block in that. Copy the AI’s whole answer, starting from the { sign.' };
    const beats = int(o.beats, 4, 1, 12), bad = new Set(), fr = {};
    for (const [k, v] of Object.entries(o.shapes || {})) { const n = name(k), f = fretsOf(v); if (n && f) fr[n] = f; }
    let odd = 0;
    const sections = (Array.isArray(o.sections) ? o.sections : []).slice(0, 24).map((x, i) => {
      const std = [], len = [];
      (Array.isArray(x.chords) ? x.chords.map(c => typeof c === 'object' && c ? c.name + ':' + c.beats : c) : String(x.chords || '').split(/[\s|,]+/)).filter(Boolean).slice(0, 200).forEach(tok => {
        const m = String(tok).match(/^(.*?)(?::([\d.]+))?$/), n = name(m[1]); if (!n) { if (!/^(n\.?c\.?|-|%|x\d+)$/i.test(m[1])) bad.add(m[1]); return; }
        const q = Math.round(parseFloat(m[2]) * 2) / 2; std.push(n); len.push(q > 0 && q <= 64 ? q : beats);
      });
      const tab = (Array.isArray(x.tab) ? x.tab : x.tab ? [x.tab] : []).slice(0, 120).map(b => { const r = barOf(b, beats); odd += r.bad; return r.notes.map(n => [n.t, n.s, n.f]); });
      return { name: str(x.name, 30) || 'Part ' + (i + 1), standard: std, easy: [], rich: [], len, tab: tab.some(b => b.length) ? tab : [] };
    }).filter(x => x.standard.length || x.tab.length);
    if (!sections.length) return { error: 'There were no chords or tab in that answer. Try a lesson video, where the chords are named or shown.' };
    const T = String(o.tuning || '').trim(), notes = T.replace(/♭/g, 'b').replace(/♯/g, '#').match(/[A-Ga-g][#b]?/g) || []; let tuning = 'Standard';
    const hit = Object.keys(tunings).find(k => k.toLowerCase() === T.toLowerCase());
    if (hit) tuning = hit;
    else if (notes.length === 6 && /^[\sA-Ga-g#b♭♯\-,]+$/.test(T)) {
      const E = [40, 45, 50, 55, 59, 64], pc = n => (({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 })[n[0].toUpperCase()] + (n[1] === '#' ? 1 : n[1] === 'b' ? 11 : 0)) % 12;
      // Each string goes to the nearest note of that name, and down rather than up when it is a toss-up.
      const m = notes.map((n, i) => { let d = (pc(n) - E[i] % 12 + 12) % 12; if (d > 4) d -= 12; return E[i] + d; }), same = Object.keys(tunings).find(k => tunings[k].join() === m.join());
      tuning = same || notes.map(n => n[0].toUpperCase() + n.slice(1)).join(' '); if (!same) tunings[tuning] = m;
    } else if (T) { const k = Object.keys(tunings).find(k => T.toLowerCase().includes(k.toLowerCase())); if (k) tuning = k; }
    const tabs = sections.some(x => x.tab.length), st = String(o.style || '').toLowerCase(), id = idOf(link), has = sections.some(x => x.standard.length);
    return { bad: [...bad], odd, song: {
      title: str(o.title, 120) || 'Untitled song', artist: str(o.artist, 120), key: '', capo: int(o.capo, 0, 0, 12), bpm: int(o.bpm, 90, 30, 260), beats, strum: strumOf(o.strum, beats), tip: '',
      sections, fr, video: id || 'yes', order: str(o.order, 300), unsure: str(o.unsure, 600), orig: { tuning, pattern: [], how: str(o.notes, 900) },
      level: 'standard', shift: 0, play: tabs && (/finger|pick/.test(st) || !has) ? 'tab' : /finger|pick/.test(st) ? 'pick' : 'strum', pat: 'roll' } };
  }
  return { prompt, read, idOf, barOf, strumOf, fretsOf };
})();
if (typeof module !== 'undefined') module.exports = Video;
