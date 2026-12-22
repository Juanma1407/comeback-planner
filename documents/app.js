(function(){
'use strict';
const V=window.Vault,$=(s,r=document)=>r.querySelector(s),app=$('#app'),sheet=$('#sheet');
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const P={lock:'<rect x="5" y="11" width="14" height="9" rx="2.500"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',find:'<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>',plus:'<path d="M12 5v14M5 12h14"/>',x:'<path d="M6 6l12 12M18 6 6 18"/>',gear:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',file:'<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',star:'<path d="m12 3.500 2.600 5.400 5.900.800-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900L3.500 9.700l5.900-.800z"/>',copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',eye:'<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>',share:'<path d="M12 15V4M8 7.500 12 4l4 3.500M6 12v8h12v-8"/>',zoom:'<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500M11 8.500v5M8.500 11h5"/>',face:'<path d="M4 8V5.500A1.500 1.500 0 0 1 5.500 4H8M16 4h2.500A1.500 1.500 0 0 1 20 5.500V8M20 16v2.500a1.500 1.500 0 0 1-1.500 1.500H16M8 20H5.500A1.500 1.500 0 0 1 4 18.500V16M9 9.500v1M15 9.500v1M12 9.500v3.500h-1M9 15.500c1.800 1.300 4.200 1.300 6 0"/>'};
const I=n=>`<svg viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
const CATS=['ID','College','Money and tax','Work','Car','Health','Home','Other'];
const MAX=20*1048576,IDLE=5*6e4,AWAY=6e4;
let tt;const toast=t=>{const e=$('#toast');e.textContent=t;e.className='on';clearTimeout(tt);tt=setTimeout(()=>e.className='',3200);};
const size=n=>n<1024?n+' B':n<1048576?Math.round(n/1024)+' KB':(n/1048576).toFixed(1)+' MB';
const nice=d=>{const[y,m,x]=d.split('-').map(Number);return new Date(y,m-1,x).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});};
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const left=d=>Math.round((new Date(d+'T12:00')-new Date(today()+'T12:00'))/864e5);
const badge=d=>{if(!d.exp)return'';const n=left(d.exp);return n<0?`<span class="tag bad">Expired ${nice(d.exp)}</span>`:n<=60?`<span class="tag warn">${n===0?'Expires today':n===1?'Expires tomorrow':'Expires in '+n+' days'}</span>`:`<span class="tag">Expires ${nice(d.exp)}</span>`;};
const within=window.parent!==window?window.parent:null;
const q={text:'',cat:''};let state='',note='',tries=0;

/* ---------- screens before it is open ---------- */
const gate=(ic,h,p,body)=>`<div class="gate"><div class="lock">${I(ic)}</div><h1>${h}</h1><p class="m c">${p}</p>${body}</div>`;
const pwBox=(id,l,ac,extra='')=>`<label>${l}<input id="${id}" type="password" autocomplete="${ac}" autocapitalize="off" autocorrect="off" spellcheck="false" required ${extra}></label>`;
const user='<input type="text" name="username" autocomplete="username" value="Documents passphrase" hidden>';
async function draw(){
  closeSheet(true);const quick=state==='locked'&&await V.hasQuick();
  if(state==='signin')app.innerHTML=gate('lock','Documents','Sign in with your planner account first. It carries your documents between your phone and computer, scrambled so nobody else can read them.',`<form data-f="signin"><label>Email<input id="em" type="email" autocomplete="username" required></label>${pwBox('pw','Password','current-password')}<p class="err sm" role="alert"></p><button class="b g w">Sign in</button></form>`);
  else if(state==='offline')app.innerHTML=gate('lock','No connection','Documents needs the internet the first time you open it on a device. After that it works offline too.','<button class="b g w" data-a="retry">Try again</button>');
  else if(state==='new')app.innerHTML=gate('lock','Choose a passphrase','It locks everything in here. Only you will know it: it is never saved or sent, so nobody can look it up or reset it.',`<form data-f="create">${user}${pwBox('p1','Passphrase (12 characters or more)','new-password','minlength="12"')}<div><div class="bar"><i id="sb"></i></div><p class="sm m" id="st">Four or five unrelated words work well.</p></div>${pwBox('p2','Type it again','new-password')}<p class="err sm" role="alert"></p><button class="b g w">Lock my documents with this</button></form>`);
  else if(state==='locked')app.innerHTML=gate('lock','Documents','Locked. Only your passphrase opens it.',`${quick?`<button class="b g w" data-a="quick">${I('face')}Unlock with Face ID or Touch ID</button>`:''}<form data-f="unlock">${user}${pwBox('p0','Passphrase','current-password')}<p class="err sm" role="alert">${esc(note)}</p><button class="b ${quick?'':'g '}w">Unlock</button></form><button class="lk" data-a="forgot">I forgot my passphrase</button>`);
  else if(state==='forgot')app.innerHTML=gate('lock','Use your recovery code','Enter the code you saved when you set this up, then choose a new passphrase.',`<form data-f="recover"><label>Recovery code<input id="rc" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX" required></label>${user}${pwBox('p1','New passphrase (12 characters or more)','new-password','minlength="12"')}<div><div class="bar"><i id="sb"></i></div><p class="sm m" id="st"></p></div>${pwBox('p2','Type it again','new-password')}<p class="err sm" role="alert"></p><button class="b g w">Set new passphrase</button></form><button class="lk" data-a="back">Back</button><button class="lk" data-a="wipeask">I have lost both</button>`);
  note='';const f=$('input:not([hidden])',app);if(f&&matchMedia('(hover:hover)').matches)f.focus();
}
const strength=p=>{let n=0;const u=new Set(p.toLowerCase()).size;if(p.length>=12)n++;if(p.length>=16)n++;if(p.length>=22)n++;if(/[a-z]/i.test(p)&&/[^a-z]/i.test(p))n++;if(u<6||/^(.{1,4})\1+$/.test(p)||/(password|12345|qwerty|abcdef|comeback)/i.test(p))n=Math.min(n,0);return n;};
const checkNew=()=>{const a=$('#p1').value,b=$('#p2').value;return a.length<12?'Make it at least 12 characters.':strength(a)<1?'That one is too easy to guess. Try four unrelated words.':a!==b?'The two do not match.':'';};
const codeSheet=(code,then)=>{openSheet(`<div class="hd"><h2>Save your recovery code</h2></div><p class="m">If you ever forget your passphrase, this is the <b>only</b> way back in. I cannot recover it and neither can anyone else.</p><div class="code" id="code">${esc(code)}</div><div class="acts"><button class="b" data-a="copycode">${I('copy')}Copy</button></div><p class="m sm">Write it on paper, or save it in your Passwords app. Do not keep it in this planner.</p><label class="ck"><input type="checkbox" id="saved">I have saved it somewhere safe</label><button class="b g w" data-a="codeok" disabled>Continue</button>`,()=>{},true);sheetThen=then;};
let sheetThen=null;

/* ---------- the list ---------- */
const words=()=>q.text.toLowerCase().split(/\s+/).filter(Boolean);
const hay=d=>[d.title,d.cat,d.who,d.no,d.notes,(d.files||[]).map(f=>f.name).join(' ')].join(' ').toLowerCase();
const hl=(t,w)=>{let o=esc(t);if(!w.length)return o;const r=new RegExp('('+w.map(x=>esc(x).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')','ig');return o.split(/(&#\d+;)/).map(p=>/^&#\d+;$/.test(p)?p:p.replace(r,'<mark>$1</mark>')).join('');};
function found(){
  const w=words();
  return V.list.filter(d=>(!q.cat||d.cat===q.cat)&&w.every(x=>hay(d).includes(x)||(d.text||'').toLowerCase().includes(x)))
    .map(d=>({d,s:w.length&&w.every(x=>d.title.toLowerCase().includes(x))?0:w.every(x=>hay(d).includes(x))?1:2}))
    .sort((a,b)=>a.s-b.s||(b.d.pin?1:0)-(a.d.pin?1:0)||b.d.up-a.d.up);
}
const inside=(d,w)=>{const t=d.text||'',i=t.toLowerCase().indexOf(w.find(x=>!hay(d).includes(x))||w[0]);return i<0?'':'…'+hl(t.slice(Math.max(0,i-24),i+52).replace(/\s+/g,' '),w)+'…';};
const thumb=(f,c='')=>f&&f.thumb?`<div class="th ${c} ${/pdf/.test(f.type)?'p':''}" style="background-image:url(${esc(f.thumb)})"></div>`:`<div class="th ${c}">${I('file')}</div>`;
let syncText='';
function list(){
  const all=V.list,w=words(),cats=CATS.filter(c=>all.some(d=>d.cat===c));
  if(!$('.wrap',app))app.innerHTML=`<div class="wrap"><div class="top"><h1>Documents</h1><button class="ib" data-a="settings" aria-label="Documents settings">${I('gear')}</button><button class="ib" data-a="lock" aria-label="Lock now">${I('lock')}</button></div><div class="find"><div class="in">${I('find')}<input id="q" type="search" placeholder="Search titles, notes and inside PDFs" aria-label="Search documents" autocomplete="off" enterkeyhint="search"></div></div><div id="cats"></div><div id="soon"></div><div id="res"></div><div id="sy"></div></div><button class="b g fab" data-a="add">${I('plus')}Add</button>`;
  if($('#q').value!==q.text)$('#q').value=q.text;
  $('#cats').innerHTML=cats.length>1?`<div class="chips"><button class="chip ${q.cat?'':'on'}" data-a="cat" data-v="">All ${all.length}</button>${cats.map(c=>`<button class="chip ${q.cat===c?'on':''}" data-a="cat" data-v="${c}">${c} ${all.filter(d=>d.cat===c).length}</button>`).join('')}</div>`:'';
  const soon=q.text||q.cat?[]:all.filter(d=>d.exp&&left(d.exp)<=60).sort((a,b)=>a.exp.localeCompare(b.exp));
  $('#soon').innerHTML=soon.length?`<div class="rows">${soon.map(d=>`<button class="row" data-a="open" data-v="${d.id}" ><div><b>${esc(d.title)}</b></div>${badge(d)}</button>`).join('')}</div>`:'';
  const r=found();
  $('#res').innerHTML=r.length?`<div class="grid">${r.map(({d,s})=>`<button class="doc" data-a="open" data-v="${d.id}">${thumb((d.files||[])[0])}${d.pin?`<span class="star">${I('star')}</span>`:''}<span class="t"><b>${hl(d.title,w)}</b><small>${esc(d.cat)}${d.who?' · '+hl(d.who,w):''}</small>${s===2?`<small>${inside(d,w)}</small>`:''}${badge(d)}</span></button>`).join('')}</div>`
    :all.length?'<div class="empty"><p>Nothing matches that.</p><button class="b s" data-a="clear">Show everything</button></div>'
    :`<div class="empty">${I('file')}<div><b>Nothing here yet</b><p class="m sm">Add your ID, insurance, tax forms, college letters. Take a photo or choose a PDF.</p></div><button class="b g" data-a="add">${I('plus')}Add your first document</button></div>`;
  $('#sy').innerHTML=`<p class="st ${/^(In step|Saving)/.test(syncText)?'':'off'}"><i></i>${esc(syncText||'Checking your account…')}</p>`;
}
const setSync=t=>{syncText=t;const e=$('#sy');if(e&&V.open)e.innerHTML=`<p class="st ${/^(In step|Saving)/.test(t)?'':'off'}"><i></i>${esc(t)}</p>`;};
let syT=0,syncing=false,again=false;
async function sync(){
  clearTimeout(syT);if(!V.open)return;if(syncing){again=true;return;}syncing=true;again=false;let soon=false;
  try{
    const r=await V.sync(p=>setSync(`Saving to your account… ${Math.round(p*100)}%`));
    if(r.lost){state='locked';note='Documents was started again on another device. Use that passphrase.';return draw();}
    if(r.changed&&V.open&&sheet.hidden&&!viewer)list();else if(r.changed)stale=true;
    setSync('In step with your account. Everything in it is encrypted.');soon=!!r.again;
  }catch(e){const m=String(e.message||e),n=await V.waiting().catch(()=>0);setSync(m==='signin'?'Signed out. Sign in again in the planner to keep devices in step.':/^\d/.test(m)?'Account problem: '+m:(n?n+' waiting to be saved to your account. ':'')+'No connection just now.');}
  finally{syncing=false;}
  if(V.open){clearTimeout(syT);syT=setTimeout(sync,again?100:soon?800:20000);}
}
let stale=false;const push=()=>{setSync('Saving to your account…');return sync();};
function opened(){state='open';tries=0;app.innerHTML='';list();sync();poke();if(matchMedia('(hover:hover)').matches)$('#q').focus();}

/* ---------- panels ---------- */
let onClose=null,fixed=false;
function openSheet(h,close,stay){sheet.innerHTML=`<div class="pan" role="dialog" aria-modal="true">${h}</div>`;sheet.hidden=false;document.body.classList.add('locked');onClose=close||null;fixed=!!stay;}
function closeSheet(quiet){if(sheet.hidden)return;sheet.hidden=true;sheet.innerHTML='';document.body.classList.remove('locked');const f=onClose;onClose=null;fixed=false;if(!quiet){if(f)f();if(V.open&&state==='open'){stale=false;list();}}}
const X=`<button class="ib" data-a="close" aria-label="Close">${I('x')}</button>`;
let shown=false;
function docSheet(id){
  const d=V.get(id);if(!d)return closeSheet();
  const row=(l,v,raw)=>v?`<div class="row"><div><small>${l}</small><span class="v">${raw||esc(v)}</span></div></div>`:'';
  openSheet(`<div class="hd"><div style="flex:1"><h2>${esc(d.title)}</h2><p class="m sm">${esc(d.cat)}</p>${badge(d)}</div>${X}</div>
  ${(d.files||[]).length?`<div class="fl">${d.files.map((f,i)=>`<button class="fi" data-a="view" data-v="${id}" data-i="${i}">${thumb(f)}<div><b>${esc(f.name)}</b><small>${size(f.size)}${f.pages?' · '+f.pages+(f.pages===1?' page':' pages'):''}</small></div>${I('eye')}</button>`).join('')}</div>`:''}
  ${d.who||d.no||d.issued||d.exp||d.notes?`<div class="rows">${row('Name on it',d.who)}${d.no?`<div class="row"><div><small>Number</small><span class="v">${shown?esc(d.no):'•••• '+esc(d.no.length>5?d.no.slice(-4):'')}</span></div><button class="ib" data-a="show" data-v="${id}" aria-label="${shown?'Hide':'Show'} number">${I('eye')}</button><button class="ib" data-a="copyno" data-v="${id}" aria-label="Copy number">${I('copy')}</button></div>`:''}${row('Issued',d.issued,d.issued&&nice(d.issued))}${row('Expires',d.exp,d.exp&&nice(d.exp))}${row('Notes',d.notes)}</div>`:''}
  <div class="acts"><button class="b" data-a="edit" data-v="${id}">Edit</button><button class="b" data-a="pin" data-v="${id}">${I('star')}${d.pin?'Unpin':'Pin to top'}</button>${d.exp&&within&&left(d.exp)>0?`<button class="b" data-a="remind" data-v="${id}">Remind me</button>`:''}<button class="b r" data-a="del" data-v="${id}">Delete</button></div>`,()=>{shown=false;});
}
let form=null;
function editSheet(id,files){
  const d=id?V.get(id):{title:'',cat:'ID',who:'',no:'',issued:'',exp:'',notes:'',files:[]};form={id,keep:[...(d.files||[])],add:[],cut:[]};
  openSheet(`<div class="hd"><h2>${id?'Edit':'Add a document'}</h2>${X}</div><form data-f="save"><div class="drop" id="drop"><div class="acts" style="width:100%"><label class="b">${I('plus')}Choose files or take a photo<input type="file" id="files" multiple accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.csv,.txt"></label></div><p class="m sm">Front and back can go in together. Up to 20 MB each.</p></div><div class="fl" id="fl"></div>
  <label>Title<input id="t" maxlength="120" required value="${esc(d.title)}" placeholder="Car insurance"></label>
  <div class="two"><label>Kind<select id="c">${CATS.map(c=>`<option ${c===d.cat?'selected':''}>${c}</option>`).join('')}</select></label><label>Expires (if it does)<input id="e" type="date" value="${esc(d.exp)}"></label></div>
  <div class="two"><label>Number on it (optional)<input id="n" maxlength="80" autocomplete="off" value="${esc(d.no)}"></label><label>Name on it (optional)<input id="w" maxlength="80" autocomplete="off" value="${esc(d.who)}"></label></div>
  <label>Notes (optional)<textarea id="o" maxlength="4000">${esc(d.notes)}</textarea></label>
  <p class="err sm" role="alert"></p><button class="b g w" id="sv">${id?'Save changes':'Encrypt and save'}</button></form>`,()=>{form=null;},false);
  if(files)take(files);else fileList();
}
function fileList(){const e=$('#fl');if(!e)return;e.innerHTML=form.keep.map((f,i)=>`<div class="fi">${thumb(f)}<div><b>${esc(f.name)}</b><small>${size(f.size)}</small></div><button type="button" class="ib" data-a="cut" data-i="${i}" aria-label="Remove ${esc(f.name)}">${I('x')}</button></div>`).join('')+form.add.map((f,i)=>`<div class="fi">${thumb(f)}<div><b>${esc(f.name)}</b><small>${f.wait?'Getting it ready…':size(f.blob.size)}</small></div><button type="button" class="ib" data-a="uncut" data-i="${i}" aria-label="Remove ${esc(f.name)}">${I('x')}</button></div>`).join('');const b=$('#sv');if(b)b.disabled=form.add.some(f=>f.wait);}

/* ---------- getting files ready ---------- */
const shrink=(im,w,h,max,ql)=>{const k=Math.min(1,max/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0,c.width,c.height);return c;};
let pdfP=null;const pdf=()=>pdfP||(pdfP=import('./lib/pdf.min.mjs').then(m=>{m.GlobalWorkerOptions.workerSrc='lib/pdf.worker.min.mjs';return m;}).catch(e=>{pdfP=null;throw e;}));
const openPdf=async(b,password)=>(await pdf()).getDocument({data:new Uint8Array(await b.arrayBuffer()),isEvalSupported:false,enableXfa:false,password}).promise;
async function prepare(file){
  const type=file.type||(/\.pdf$/i.test(file.name)?'application/pdf':'application/octet-stream');
  if(/^image\//.test(type)&&!/svg/.test(type)){
    const u=URL.createObjectURL(file);
    try{const im=new Image();im.src=u;await im.decode();
      // Redrawing also strips the hidden location a phone puts in photos.
      const c=shrink(im,im.naturalWidth,im.naturalHeight,2400),blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.87));
      return{blob,name:file.name.replace(/\.\w+$/,'')+'.jpg',thumb:shrink(im,im.naturalWidth,im.naturalHeight,320).toDataURL('image/jpeg',.7)};
    }catch(e){return{blob:new Blob([file],{type}),name:file.name};}finally{URL.revokeObjectURL(u);}
  }
  if(type==='application/pdf'){
    const o={blob:new Blob([file],{type}),name:file.name};
    try{const p=await openPdf(o.blob);o.pages=p.numPages;const g=await p.getPage(1),v0=g.getViewport({scale:1}),v=g.getViewport({scale:320/v0.width}),c=document.createElement('canvas');c.width=v.width;c.height=Math.min(v.height,320);await g.render({canvasContext:c.getContext('2d'),viewport:v}).promise;o.thumb=c.toDataURL('image/jpeg',.7);
      let t='';for(let i=1;i<=Math.min(p.numPages,40)&&t.length<30000;i++)t+=(await(await p.getPage(i)).getTextContent()).items.map(x=>x.str).join(' ')+' ';o.text=t.replace(/\s+/g,' ').slice(0,30000);p.destroy();}catch(e){}
    return o;
  }
  return{blob:new Blob([file],{type:/^text\/(plain|csv)$/.test(type)?'text/plain':'application/octet-stream'}),name:file.name};
}
async function take(fs){
  const F=form;fs=[...fs];const big=fs.filter(f=>f.size>MAX);if(big.length)toast(big[0].name+' is over 20 MB, so it was left out.');
  for(const f of fs.filter(f=>f.size<=MAX)){const s={name:f.name,wait:true,type:f.type};F.add.push(s);if(form===F)fileList();try{Object.assign(s,await prepare(f));s.type=s.blob.type;}catch(e){F.add.splice(F.add.indexOf(s),1);toast('Could not read '+f.name);}s.wait=false;poke();
    const t=$('#t');if(form===F){fileList();if(t&&!t.value)t.value=f.name.replace(/\.\w+$/,'').replace(/[_-]+/g,' ').slice(0,120).replace(/^(IMG|image|DSC|Scan(ned)?)[\s\d]*$/i,'');}}
}

/* ---------- looking at a file ---------- */
let viewer=null;
async function view(d,i){
  const f=d.files[i],el=document.createElement('div');el.className='view';el.setAttribute('role','dialog');el.setAttribute('aria-label',f.name);
  el.innerHTML=`<header><button class="ib" data-a="unview" aria-label="Close">${I('x')}</button><b>${esc(f.name)}</b><button class="ib" data-a="zoom" aria-label="Bigger or smaller">${I('zoom')}</button><button class="ib" data-a="send" aria-label="Save or share a copy">${I('share')}</button></header><div class="pg"><p class="m" id="vw">Opening…</p></div>`;
  document.body.appendChild(el);const v=viewer={el,urls:[],f,blob:null,pdf:null,io:null};const pg=$('.pg',el);
  try{
    v.blob=await V.getFile(f,p=>{const w=$('#vw',el);if(w)w.textContent='Opening… '+Math.round(p*100)+'%';});if(viewer!==v)return;
    if(/^image\//.test(f.type)){const u=URL.createObjectURL(v.blob);v.urls.push(u);pg.innerHTML=`<img alt="${esc(f.name)}" src="${u}">`;}
    else if(f.type==='application/pdf'){
      const p=v.pdf=await openPdf(v.blob);if(viewer!==v)return p.destroy();pg.innerHTML='';
      // Only the pages near the screen are drawn, and they are let go again, so a long PDF stays light.
      v.io=new IntersectionObserver(es=>es.forEach(async e=>{const b=e.target;if(!e.isIntersecting){b.innerHTML='';b.on=0;return;}if(b.on)return;b.on=1;const g=await p.getPage(+b.dataset.n),v0=g.getViewport({scale:1}),s=Math.min(2.2,b.clientWidth/v0.width*Math.min(2,devicePixelRatio||1)),vp=g.getViewport({scale:Math.max(s,.5)}),c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;await g.render({canvasContext:c.getContext('2d'),viewport:vp}).promise.catch(()=>{});if(b.on){b.innerHTML='';b.appendChild(c);}}),{root:pg,rootMargin:'600px 0px'});
      for(let n=1;n<=p.numPages;n++){const v0=(await p.getPage(n)).getViewport({scale:1}),b=document.createElement('div');b.className='sheetp';b.dataset.n=n;b.style.aspectRatio=v0.width+'/'+v0.height;pg.appendChild(b);v.io.observe(b);}
    }else if(f.type==='text/plain')pg.innerHTML=`<pre>${esc((await v.blob.text()).slice(0,200000))}</pre>`;
    else pg.innerHTML=`<div class="empty">${I('file')}<p>This kind of file opens in its own app.</p><button class="b g" data-a="send">Save or share a copy</button></div>`;
  }catch(e){if(viewer===v)pg.innerHTML=`<div class="empty"><p>${esc(/Part of/.test(e.message)?e.message:e.name==='PasswordException'?'This PDF has its own password. Save a copy to open it.':'Could not open this just now. Check your connection and try again.')}</p></div>`;}
}
function unview(){const v=viewer;if(!v)return;viewer=null;v.el.remove();v.urls.forEach(u=>URL.revokeObjectURL(u));if(v.io)v.io.disconnect();if(v.pdf)v.pdf.destroy();v.blob=null;}
async function send(){
  const v=viewer;if(!v||!v.blob)return;const file=new File([v.blob],v.f.name,{type:v.blob.type});
  if(/iPhone|iPad|Android/.test(navigator.userAgent)&&navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file]});return;}catch(e){if(e.name==='AbortError')return;}}
  const a=document.createElement('a'),u=URL.createObjectURL(file);a.href=u;a.download=v.f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);toast('A copy was saved to your downloads. That copy is not locked.');
}

/* ---------- locking by itself ---------- */
let idleT=0,awayAt=0,saving=false;
function shut(why){if(saving){poke();return;}unview();V.lock();form=null;q.text='';q.cat='';clearTimeout(syT);clearTimeout(idleT);app.innerHTML='';state='locked';note='';if(within)try{within.docsHold=null;}catch(e){}draw();if(why)toast(why);}
function poke(){clearTimeout(idleT);if(V.open)idleT=setTimeout(()=>shut('Locked after 5 minutes'),IDLE);}
['pointerdown','keydown','scroll'].forEach(e=>addEventListener(e,poke,{passive:true,capture:true}));
document.addEventListener('visibilitychange',()=>{document.documentElement.classList.toggle('away',document.hidden);if(document.hidden)awayAt=Date.now();else{if(!awayAt)awayAt=Date.now();if(V.open&&!form&&Date.now()-awayAt>AWAY)shut('Locked while you were away');else if(V.open&&form&&Date.now()-awayAt>IDLE)shut('Locked while you were away');else if(V.open)sync();}});
addEventListener('pagehide',()=>{ // closed from the planner: it may be reopened within two minutes without the passphrase
  if(within&&V.open)try{within.docsHold={h:V.hold(),until:Date.now()+12e4};within.setTimeout(()=>{if(within.docsHold&&within.docsHold.until<=Date.now()+500)within.docsHold=null;},12e4);}catch(e){}V.lock();});
addEventListener('pageshow',e=>{if(e.persisted)location.reload();});

/* ---------- buttons ---------- */
const copy=async(t,m)=>{try{await navigator.clipboard.writeText(t);toast(m);}catch(e){toast('Could not copy. Press and hold it instead.');}};
const A={
  retry:boot,forgot(){state='forgot';draw();},back(){state='locked';draw();},lock:()=>shut(),
  async quick(){try{if(await V.quickOpen())return opened();}catch(e){}$('.err').textContent='That did not work. Use your passphrase.';},
  copycode:()=>copy($('#code').textContent,'Copied'),codeok(){const f=sheetThen;sheetThen=null;closeSheet(true);f();},
  close:()=>closeSheet(),add:()=>editSheet(),clear(){q.text='';q.cat='';list();},cat(b){q.cat=b.dataset.v;list();},
  open:b=>docSheet(b.dataset.v),edit:b=>editSheet(b.dataset.v),show(b){shown=!shown;const s=shown;docSheet(b.dataset.v);shown=s;},copyno:b=>copy(V.get(b.dataset.v).no,'Number copied'),
  async pin(b){const d=V.get(b.dataset.v);await V.save(Object.assign({},d,{pin:!d.pin}));docSheet(b.dataset.v);push();},
  remind(b){const d=V.get(b.dataset.v);openSheet(`<div class="hd"><h2>Add a reminder?</h2></div><p class="m">Your planner will show “Renew: ${esc(d.title)}”${left(d.exp)>31?' 30 days before it expires':' as soon as you open it'}. That line is visible without your passphrase. Nothing else is shared.</p><div class="acts"><button class="b" data-a="open" data-v="${d.id}">Cancel</button><button class="b g" data-a="remindok" data-v="${d.id}">Add reminder</button></div>`);},
  remindok(b){const d=V.get(b.dataset.v);within.postMessage({docs:'remind',title:d.title,exp:d.exp},location.origin);toast('Added to your planner');docSheet(d.id);},
  del(b){const d=V.get(b.dataset.v);openSheet(`<div class="hd"><h2>Delete “${esc(d.title)}”?</h2></div><p class="m">It is removed from every device and from your account. This cannot be undone.</p><div class="acts"><button class="b" data-a="open" data-v="${d.id}">Keep it</button><button class="b r" data-a="delok" data-v="${d.id}">Delete for good</button></div>`);},
  async delok(b){await V.remove(V.get(b.dataset.v));closeSheet();toast('Deleted');push();},
  cut(b){form.cut.push(...form.keep.splice(+b.dataset.i,1));fileList();},uncut(b){form.add.splice(+b.dataset.i,1);fileList();},
  view:b=>view(V.get(b.dataset.v),+b.dataset.i),unview,zoom(){const p=$('.pg',viewer.el);p.classList.toggle('big');p.querySelectorAll('.sheetp').forEach(x=>x.style.width=p.classList.contains('big')?'min(220%,1500px)':'');},send,
  async settings(){const all=V.list,b=all.reduce((n,d)=>n+(d.files||[]).reduce((m,f)=>m+f.size,0),0),has=await V.hasQuick(),can=has||await V.canQuick();
    openSheet(`<div class="hd"><h2>Documents settings</h2>${X}</div><div class="rows"><div class="row"><div><b>${all.length} document${all.length===1?'':'s'}, ${size(b)}</b><small>A free account holds about 350 MB of files.</small></div></div>
    <div class="row"><div><b>Face ID or Touch ID</b><small>${has?'On for this device.':can?'Open Documents without typing the passphrase on this device.':'Not available on this device.'}</small></div>${can?`<button class="b s" data-a="${has?'quickoff':'quickon'}">${has?'Turn off':'Set up'}</button>`:''}</div>
    <div class="row"><div><b>Passphrase</b><small>Change it, and get a new recovery code.</small></div><button class="b s" data-a="change">Change</button></div></div>
    <h3>How it is kept safe</h3><p class="m sm">Titles, notes and files are encrypted on this device before they are saved or sent. Your account only holds scrambled text. It locks itself after 5 minutes, or a minute after you leave it. Anyone who has both your unlocked device and your passphrase can read it, so do not share either.</p>`);},
  quickon(){openSheet(`<div class="hd"><h2>Face ID or Touch ID</h2>${X}</div><p class="m">Type your passphrase once to allow it on this device.</p><form data-f="quick">${user}${pwBox('p0','Passphrase','current-password')}<p class="err sm" role="alert"></p><button class="b g w">Continue</button></form>`);},
  async quickoff(){await V.quickOff();A.settings();},
  change(){openSheet(`<div class="hd"><h2>Change passphrase</h2>${X}</div><form data-f="change">${user}${pwBox('p0','Passphrase now','current-password')}${pwBox('p1','New passphrase (12 characters or more)','new-password','minlength="12"')}<div><div class="bar"><i id="sb"></i></div><p class="sm m" id="st"></p></div>${pwBox('p2','Type it again','new-password')}<p class="err sm" role="alert"></p><button class="b g w">Change it</button></form>`);},
  wipeask(){openSheet(`<div class="hd"><h2>Start again?</h2>${X}</div><p class="m">Without the passphrase or the code, nobody can open what is in here. Starting again deletes all of it from your account, so you can set up a new, empty one.</p><form data-f="wipe"><label>Type DELETE to confirm<input id="dw" autocomplete="off" autocapitalize="characters"></label><p class="err sm" role="alert"></p><button class="b r w">Delete everything and start again</button></form>`);}
};
const F={
  async signin(){const e=await AppSync.signIn($('#em').value.trim(),$('#pw').value);if(e)return e;boot();},
  async create(){const e=checkNew();if(e)return e;let c;try{c=await V.create($('#p1').value);}catch(x){if(x.message==='exists'){state='locked';note='You already set this up on another device. Use that passphrase.';return draw();}return/^\d/.test(x.message)?'Account problem: '+x.message:'Could not reach your account. Check your connection.';}codeSheet(c,opened);},
  async unlock(){if(tries>4)await new Promise(r=>setTimeout(r,Math.min(30,2**(tries-4))*1000));if(await V.unlock($('#p0').value))return opened();tries++;return'That is not it. Check capitals and spaces.';},
  async recover(){const e=checkNew();if(e)return e;let c;try{c=await V.relock($('#rc').value,true,$('#p1').value);}catch(x){return/^\d|fetch|signin|abort/i.test(x.message)?'Could not reach your account. Check your connection.':x.message;}if(!c)return'That code is not right.';codeSheet(c,opened);},
  async change(){const e=checkNew();if(e)return e;let c;try{c=await V.relock($('#p0').value,false,$('#p1').value,true);}catch(x){return/^\d|fetch|signin|abort/i.test(x.message)?'Could not reach your account. Check your connection.':x.message;}if(!c)return'Your passphrase now is not right.';codeSheet(c,()=>{list();toast('Passphrase changed');});},
  async quick(){const e=await V.quickOn($('#p0').value);if(e)return e;toast('Ready. Use it next time.');A.settings();},
  async wipe(){if($('#dw').value.trim().toUpperCase()!=='DELETE')return'Type DELETE to confirm.';try{await V.wipe();}catch(x){return x.message;}closeSheet(true);boot();},
  async save(){
    const f=form,o=f.id?V.get(f.id):{id:V.id(),created:Date.now(),files:[]},t=$('#t').value.trim();if(!t)return'Give it a title.';
    const d=Object.assign({},o,{title:t,cat:$('#c').value,exp:$('#e').value,no:$('#n').value.trim(),who:$('#w').value.trim(),notes:$('#o').value.trim()});
    saving=true;
    try{const add=[];let i=0;for(const x of f.add){$('#sv').textContent=`Encrypting ${++i} of ${f.add.length}…`;add.push(await V.addFile(x.blob,x.name,Object.assign({},x.thumb&&{thumb:x.thumb},x.pages&&{pages:x.pages},x.text&&{text:x.text})));}
      d.files=[...f.keep,...add];d.text=d.files.map(x=>x.text||'').join(' ').trim().slice(0,60000);
      await V.save(d);if(f.cut.length)await V.dropFiles(f.cut);
    }catch(e){$('#sv').textContent='Try again';return/quota/i.test(e.name+e.message)?'This device is out of space.':'That did not save. Try again.';}finally{saving=false;}
    closeSheet();toast('Encrypted and saved');push();
  }
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&A[b.dataset.a]){e.preventDefault();A[b.dataset.a](b);}else if(e.target===sheet&&!fixed&&!form)closeSheet();});
document.addEventListener('submit',async e=>{e.preventDefault();const f=e.target,g=$('button:not([type=button]):not([data-a])',f);if(!F[f.dataset.f])return;const er=$('.err',f);if(er)er.textContent='';if(g)g.disabled=true;const r=await F[f.dataset.f]().catch(x=>'Something went wrong. '+x.message);if(g)g.disabled=false;if(typeof r==='string'&&f.isConnected&&er)er.textContent=r;});
document.addEventListener('input',e=>{const t=e.target;if(t.id==='q'){q.text=t.value;list();}if(t.id==='p1'){const n=strength(t.value);$('#sb').style.width=Math.max(t.value?8:0,n*25)+'%';$('#st').textContent=!t.value?'':n<1?'Too easy to guess':n<2?'Fine. A few more letters would be better':n<4?'Strong':'Very strong';}});
document.addEventListener('change',e=>{const t=e.target;if(t.id==='files'&&form){take(t.files);t.value='';}if(t.id==='saved')$('[data-a=codeok]').disabled=!t.checked;});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(viewer)unview();else if(!fixed)closeSheet();}if(e.key==='/'&&V.open&&sheet.hidden&&!viewer&&!/INPUT|TEXTAREA/.test(document.activeElement.tagName)){e.preventDefault();$('#q').focus();}});
addEventListener('dragover',e=>{e.preventDefault();const d=$('#drop');if(d)d.classList.add('on');});addEventListener('dragleave',()=>{const d=$('#drop');if(d)d.classList.remove('on');});
addEventListener('drop',e=>{e.preventDefault();const d=$('#drop');if(d)d.classList.remove('on');const f=e.dataTransfer&&e.dataTransfer.files;if(!V.open||!f||!f.length)return;if(form)take(f);else if(sheet.hidden&&!viewer)editSheet(null,f);});
async function boot(){
  if(!window.crypto||!crypto.subtle||!window.indexedDB){app.innerHTML=gate('lock','Documents','This browser cannot encrypt files safely, so Documents stays closed here.','');return;}
  try{state=await V.begin();}catch(e){state='offline';}
  if(state==='locked'&&within)try{const h=within.docsHold;within.docsHold=null;if(h&&h.until>Date.now()&&await V.take(h.h))return opened();}catch(e){}
  draw();
}
boot();
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
