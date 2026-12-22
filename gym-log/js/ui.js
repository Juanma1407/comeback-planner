/* Rendering shell, sheets, toasts, icons, charts, timers. */
(function(){
const A=window.APP,$=s=>document.querySelector(s),esc=A.esc;
A.$=$;
const I={today:'<path d="M6 7v10M3 9.5v5M18 7v10M21 9.5v5M6 12h12"/>',plan:'<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
 library:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',progress:'<path d="M4 19V5M4 19h16M7.5 15l4-4.5 3 2.5L20 7"/>',body:'<path d="M12 20s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7.4 4.2 4.2 0 0 1 19.500 10c0 5.600-7.500 10-7.500 10z"/>',
 gear:'<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100"/>',
 check:'<path d="m5 12.500 4.500 4.500L19 7.500"/>',x:'<path d="M6 6l12 12M18 6 6 18"/>',plus:'<path d="M12 5v14M5 12h14"/>',up:'<path d="m6 14 6-6 6 6"/>',down:'<path d="m6 10 6 6 6-6"/>',
 grip:'<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>',more:'<path d="M5 12h.01M12 12h.01M19 12h.01"/>',left:'<path d="m14 6-6 6 6 6"/>',right:'<path d="m10 6 6 6-6 6"/>'};
A.icon=(n,c='')=>`<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const TABS=[['today','Today'],['plan','Plan'],['library','Library'],['progress','Progress'],['body','Body']];
A.tab='today';
/* computer layout: the same rule as the wide block in app.css */
A.wide=()=>matchMedia('(min-width:900px) and (min-height:500px)').matches;

A.render=()=>{
  document.documentElement.dataset.theme=A.S.settings.theme;
  const sample=A.S.sessions.some(s=>s.sample)||Object.values(A.S.body).some(b=>b.sample);
  $('#banner').innerHTML=sample?`<div class="sample">SAMPLE DATA is showing. These are not your workouts.<button data-a="sampleOff">Delete it</button></div>`:'';
  $('#view').innerHTML=A.views[A.tab]();
  document.body.dataset.tab=A.tab;document.body.classList.toggle('working',!!A.S.active&&A.tab==='today');
  $('#nav').innerHTML='<b class="navbrand">Gym Log</b>'+TABS.map(([k,l])=>`<button data-a="tab" data-v="${k}" class="${A.tab===k?'on':''}">${A.icon(k)}<span>${l}</span></button>`).join('');
  A.dock();
};
A.actions.tab=d=>{A.tab=d.v;A.render();window.scrollTo(0,0)};

/* ---- bottom sheet ---- */
let sheetFn=null,sheetClose=null;
A.sheet=(fn,onClose)=>{const first=!sheetFn;sheetFn=fn;sheetClose=onClose||null;const el=$('#sheet');el.hidden=false;
  el.innerHTML=`<div class="scrim" data-a="close"></div><div class="panel${first?' in':''}" role="dialog"><button class="shut" data-a="close" aria-label="Close">${A.icon('x')}</button><div id="sbody">${fn()}</div></div>`;document.body.classList.add('locked')};
A.redraw=()=>{if(sheetFn){const p=$('#sheet .panel'),t=p.scrollTop;$('#sbody').innerHTML=sheetFn();p.scrollTop=t;}};
A.closeSheet=()=>{sheetFn=null;$('#sheet').hidden=true;$('#sheet').innerHTML='';document.body.classList.remove('locked');const f=sheetClose;sheetClose=null;f&&f()};
A.actions.close=()=>{A.closeSheet();A.render()};
A.refresh=()=>{A.render();A.redraw()};
A.ask=(title,text,yes,fn)=>A.sheet(()=>{A.confirmFn=fn;return`<h2>${esc(title)}</h2><p class="muted">${esc(text)}</p><button class="btn danger big" data-a="yes">${esc(yes)}</button><button class="btn big ghost" data-a="close">Cancel</button>`});
A.actions.yes=()=>{const f=A.confirmFn;A.closeSheet();f();A.save();A.render()};

let tt;
A.toast=(msg,cls='',undo)=>{const t=$('#toast');t.className='show '+cls;t.innerHTML=`<span>${esc(msg)}</span>${undo?'<button data-a="undo">Undo</button>':''}`;A.undoFn=undo;clearTimeout(tt);tt=setTimeout(()=>t.className='',undo?6000:2600)};
A.actions.undo=()=>{A.undoFn&&A.undoFn();$('#toast').className='';A.save();A.refresh()};

/* ---- sound, screen awake, rest timer ---- */
let ac,lock;
A.wakeSound=()=>{try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();if(ac.state!=='running')ac.resume()}catch(e){}};
A.beep=()=>{if(!A.S.settings.sound)return;try{A.wakeSound();[0,.22,.44].forEach(d=>{const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=880;o.connect(g);g.connect(ac.destination);g.gain.setValueAtTime(.25,ac.currentTime+d);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+d+.18);o.start(ac.currentTime+d);o.stop(ac.currentTime+d+.2)})}catch(e){}navigator.vibrate&&navigator.vibrate([200,100,200])};
A.awake=async()=>{try{if(A.S.active&&!A.S.active.editing&&navigator.wakeLock&&!document.hidden)lock=await navigator.wakeLock.request('screen');else if(!A.S.active&&lock){lock.release();lock=null}}catch(e){}};
let rest=null;
try{rest=JSON.parse(sessionStorage.getItem('rest'))}catch(e){}
const keep=()=>{try{sessionStorage.setItem('rest',JSON.stringify(rest))}catch(e){}};
A.startRest=s=>{if(!s)return;rest={end:Date.now()+s*1000,total:s};keep();A.dock()};
A.stopRest=()=>{rest=null;keep();A.dock()};
A.actions.rest=d=>{if(d.v==='skip')return A.stopRest();if(!rest)return A.startRest(+d.v>0?+d.v:A.S.settings.restDefault);rest.end+=+d.v*1000;rest.total=Math.max(rest.total,(rest.end-Date.now())/1000);keep();A.tick()};

/* fixed bar above the tabs: timers plus the finish button */
A.dock=()=>{const a=A.S.active,el=$('#dock');
  const restHTML=rest&&!A.focusOn()?`<div class="rest"><i class="restFill"></i><button data-a="rest" data-v="-15">-15</button><div><small>Rest</small><b class="restNum"></b></div><button data-a="rest" data-v="15">+15</button><button data-a="rest" data-v="skip">Skip</button></div>`:'';
  const fin=a&&(A.tab==='today')?`<button class="btn primary big" data-a="finish">${a.editing?'Save changes':'Finish workout'}</button>`
    :a?`<button class="btn big" data-a="tab" data-v="today">Back to your workout <b class="elapsed"></b></button>`:'';
  el.innerHTML=restHTML+fin;document.body.style.setProperty('--dock',el.offsetHeight+'px');A.drawFocus();A.tick()};
A.restState=()=>rest;
A.tick=()=>{if(!A.S)return;const a=A.S.active;document.querySelectorAll('.elapsed').forEach(e=>e.textContent=a&&!a.editing?A.clock((Date.now()-a.start)/1000):'');
  if(rest){const left=(rest.end-Date.now())/1000;if(left<=0){const late=left<-5;rest=null;keep();if(!late){A.beep();A.toast('Rest over. Next set.','pr')}A.dock();return}
    document.querySelectorAll('.restNum').forEach(n=>n.textContent=A.clock(Math.ceil(left)));document.querySelectorAll('.restFill').forEach(f=>f.style.width=100*left/rest.total+'%');}};
setInterval(A.tick,500);

/* ---- charts (single series each, blue, tap a point for its value) ---- */
const W=340,H=170,L=40,R=12,T=14,B=24;
const nice=(lo,hi)=>{const span=hi-lo||Math.abs(hi)||1,step=Math.pow(10,Math.floor(Math.log10(span/3))),k=[1,2,2.5,5,10].find(m=>m*step>=span/3)*step;return[Math.floor(lo/k)*k,Math.ceil(hi/k)*k||k,k]};
const fmt=v=>v>=10000?(v/1000).toFixed(1).replace(/\.0$/,'')+'k':A.num(v,1);
A.chart=(pts,{unit='',bar=false,goal=null,label=''}={})=>{
  if(!pts.length)return'<p class="empty">Nothing to chart yet. Log this a couple of times.</p>';
  const ys=pts.map(p=>p.y);let lo=bar?0:Math.min(...ys),hi=Math.max(...ys,goal||0);if(!bar){const m=(hi-lo)*.15||hi*.1||1;lo=Math.max(0,lo-m);hi+=m}
  const[a,b,k]=nice(lo,hi),y=v=>T+(H-T-B)*(1-(v-a)/(b-a||1)),n=pts.length,slot=(W-L-R)/n,x=i=>bar?L+slot*(i+.5):n===1?(L+W-R)/2:L+6+(W-L-R-12)*i/(n-1);
  let g='';for(let v=a;v<=b+k/2;v+=k)g+=`<line class="grid" x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end">${fmt(v)}</text>`;
  if(goal!=null)g+=`<line class="goal" x1="${L}" x2="${W-R}" y1="${y(goal)}" y2="${y(goal)}"/>`;
  const marks=bar?pts.map((p,i)=>{const w=Math.min(26,slot-3),h=Math.max(0,y(a)-y(p.y)),r=Math.min(4,h,w/2),X=x(i)-w/2,Y=y(p.y);return h?`<path class="bar" d="M${X} ${y(a)}V${Y+r}Q${X} ${Y} ${X+r} ${Y}H${X+w-r}Q${X+w} ${Y} ${X+w} ${Y+r}V${y(a)}Z"/>`:''}).join('')
    :(n>1?`<path class="area" d="M${x(0)} ${y(a)}${pts.map((p,i)=>`L${x(i)} ${y(p.y)}`).join('')}L${x(n-1)} ${y(a)}Z"/><polyline class="line" points="${pts.map((p,i)=>x(i)+','+y(p.y)).join(' ')}"/>`:'')+pts.map((p,i)=>`<circle class="dot" cx="${x(i)}" cy="${y(p.y)}" r="${n>24?2.5:4}"/>`).join('');
  const hits=pts.map((p,i)=>`<rect class="hit" x="${x(i)-slot/2}" y="0" width="${slot}" height="${H}" data-a="tip" data-t="${esc(p.label+': '+A.num(p.y,1)+' '+unit)}"/>`).join('');
  const xl=[0,...(n>2?[Math.floor((n-1)/2)]:[]),...(n>1?[n-1]:[])].map(i=>`<text x="${x(i)}" y="${H-7}" text-anchor="${n===1?'middle':i===0?'start':i===n-1?'end':'middle'}">${esc(pts[i].x||pts[i].label)}</text>`).join('');
  const last=pts[n-1];
  return`<figure class="chart"><figcaption><b class="readout">${esc(last.label+': '+A.num(last.y,1)+' '+unit)}</b></figcaption><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${g}${marks}${xl}${hits}</svg>
  <details><summary>Show numbers</summary><table>${[...pts].reverse().map(p=>`<tr><td>${esc(p.label)}</td><td>${A.num(p.y,1)} ${esc(unit)}</td></tr>`).join('')}</table></details></figure>`;
};
A.actions.tip=(d,el)=>{const f=el.closest('figure');f.querySelector('.readout').textContent=d.t;f.querySelectorAll('.hit').forEach(h=>h.classList.toggle('sel',h===el))};
})();
