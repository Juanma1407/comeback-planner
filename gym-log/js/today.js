/* Today screen, set logging, keypad, exercise picker, finish summary. */
(function(){
const A=window.APP,esc=A.esc,$=A.$;
const S=()=>A.S,U=()=>A.S.settings.unit;
const repLow=t=>parseInt(t,10)||'';
/* working sets start at the coach's target; reps on later sets follow last time's drop-off */
const newSets=(exId,n,target,date,reps)=>{const last=A.lastTime(exId),c=A.coach(exId,target,date);
  return Array.from({length:n},(_,i)=>{const p=last&&(last.sets[i]||last.sets[last.sets.length-1]);
    if(!c||c.first)return{w:p?p.w:'',r:p?p.r:repLow(reps),done:false,warm:false,rpe:0};
    const same=p&&(+p.w||0)===(+c.w||0);return{w:c.w,r:i&&same?p.r:c.r,done:false,warm:false,rpe:0}})};
const entryFor=(it,date)=>{const target=it.sets+' × '+it.reps;return{exId:it.exId,notes:it.notes||'',rest:it.rest,target,sets:newSets(it.exId,Math.max(1,it.sets),target,date,it.reps)}};
A.plannedId=(date=A.ymd())=>S().week[A.dow(date)];
A.blank=(tid,date=A.ymd())=>{const t=S().templates[tid];return{id:A.uid(),date,start:Date.now(),end:0,name:t?t.name:'Quick workout',type:t&&t.type==='muay'?'muay':'lift',templateId:t?tid:null,note:'',intensity:0,entries:t?t.items.map(i=>entryFor(i,date)):[]}};
A.start=tid=>{if(S().active){A.tab='today';A.closeSheet();A.render();return A.toast('Finish your current workout first.')}
  A.wakeSound();S().active=A.blank(tid);A.tab='today';A.save();A.closeSheet();A.render();A.awake();window.scrollTo(0,0)};
A.actions.start=d=>A.start(d.t);
A.actions.copyLast=d=>{const prev=[...A.real()].reverse().find(s=>d.t?s.templateId===d.t:s.entries.length);
  if(!prev)return A.toast('No past workout to copy yet.');
  A.start(null);const a=S().active;a.name=prev.name;a.type=prev.type;a.templateId=prev.templateId;
  a.entries=prev.entries.map(e=>({...e,sets:e.sets.map(x=>({...x,done:false,rpe:0}))}));A.save();A.render();A.toast('Copied '+prev.name+' from '+A.short(prev.date))};

const lastLine=exId=>{const l=A.lastTime(exId,S().active&&S().active.id),t=A.ex(exId).type;if(!l)return'First time. Pick a comfortable weight.';
  return'Last time '+A.short(l.date)+': '+l.sets.slice(0,5).map(x=>A.setText(x,t)).join(', ')};
A.setText=(x,t)=>A.timed(t)?`${x.r}${t==='time'?' s':t==='rounds'?' × '+(x.w||3)+' min':' min'}${t==='cardio'&&x.w?' · '+x.w+' mi':''}`:t==='bw'?(x.w?'+'+x.w+' × ':'')+(x.r)+(x.w?'':' reps'):`${x.w||0} × ${x.r}`;
const heads=A.heads=t=>t==='time'?['','Seconds']:t==='cardio'?['Miles','Minutes']:t==='rounds'?['Min / round','Rounds']:t==='bw'?['Added '+U(),'Reps']:t==='assist'?['Assist '+U(),'Reps']:[U(),'Reps'];

function coachBox(e){const a=S().active;if(a.editing)return'';const x=A.ex(e.exId),tip=A.coachNext(e),c=A.coach(e.exId,e.target,a.date,a.id),safe=A.safety(x),warn=safe?`<p class="safe">⚠ ${safe}</p>`:'';
  if(tip)return`<div class="coach"><small>Coach · next set</small><p>${esc(tip)}</p></div>`;
  if(!c||A.work(e).length)return'';
  return`<div class="coach"><small>Coach · today</small><b>${esc(c.head)}</b><p>${esc(c.why)}</p>${c.expect?`<p class="muted">${c.expect}</p>`:''}${warn}</div>`;}
function card(e,i){const x=A.ex(e.exId),h=heads(x.type);let n=0;
  const allDone=e.sets.length&&e.sets.every(s=>s.done);
  return`<article class="card ex${allDone?' complete':''}">
  <header><button class="exname" data-a="info" data-id="${x.id}"><b>${esc(x.name)}</b><small>${LIB.muscles[x.primary]}${e.target?' · '+esc(e.target):''} · rest ${A.clock(e.rest)}</small></button>
  <button class="icon" data-a="exMenu" data-i="${i}" aria-label="Exercise options">${A.icon('more')}</button></header>
  <p class="last">${esc(lastLine(e.exId))}</p>${coachBox(e)}
  <div class="sethead"><span>Set</span><span>${h[0]}</span><span>${h[1]}</span><span>Done</span></div>
  ${e.sets.map((s,j)=>`<div class="set${s.done?' done':''}${s.warm?' warm':''}">
    <button class="no" data-a="setMenu" data-i="${i}" data-j="${j}" aria-label="Set options">${s.warm?'W':++n}${s.rpe?`<small>@${s.rpe}</small>`:''}</button>
    ${h[0]?`<button class="val" data-a="pad" data-i="${i}" data-j="${j}" data-f="w">${s.w===''?'–':s.w}</button>`:'<span></span>'}
    <button class="val" data-a="pad" data-i="${i}" data-j="${j}" data-f="r">${s.r===''?'–':s.r}</button>
    <button class="tick" data-a="done" data-i="${i}" data-j="${j}" aria-label="Mark set done">${A.icon('check')}</button></div>`).join('')}
  <div class="row"><button class="btn" data-a="addSet" data-i="${i}">${A.icon('plus')} Add set (copy)</button></div>
  <textarea data-in="exNote" data-i="${i}" rows="1" placeholder="Notes: seat height, grip, how it felt">${esc(e.notes)}</textarea>
 </article>`;}

const planLine=i=>{const c=A.coach(i.exId,i.sets+' × '+i.reps);return!c||c.first?lastLine(i.exId):'Coach: '+c.head};
A.views.today=()=>{const st=A.stats(),a=S().active,rd=A.readiness(),today=A.ymd();
  const hi=new Date().getHours();
  let h=`<header class="top"><div><small>${A.fmtDate(today,{weekday:'long',month:'long',day:'numeric'})}</small><h1>${a?esc(a.name):(hi<12?'Morning':hi<18?'Afternoon':'Evening')+', '+esc(S().settings.name)}</h1></div>
   <button class="icon" data-a="settings" aria-label="Settings">${A.icon('gear')}</button></header>`;
  if(a){const vol=A.sessionVolume(a);
    h+=`<section class="hud"><div><small>${a.editing?'Editing':'Time'}</small><b class="${a.editing?'':'elapsed'}">${a.editing?A.short(a.date):''}</b></div><div><small>Sets done</small><b>${A.sessionSets(a)}</b></div><div><small>Volume ${U()}</small><b>${A.num(vol)}</b></div></section>`;
    if(a.date<today&&!a.editing)h+=`<p class="warn">⚠ This workout was started ${A.ago(a.date).toLowerCase()}. Finish or discard it when ready.</p>`;
    if(!a.editing&&a.entries.length)h+=`<button class="btn big focusbtn" data-a="focus">◎ Focus mode</button>`;
    h+=`<div class="cards">${a.entries.map(card).join('')}</div>`;
    h+=`<button class="btn big" data-a="pick" data-to="workout">${A.icon('plus')} Add exercise</button>
    <div class="row"><button class="btn" data-a="rest" data-v="${S().settings.restDefault}">Start rest timer</button><button class="btn" data-a="plates">Plate calculator</button></div>
    <button class="btn ghost" data-a="discard">${a.editing?'Cancel editing':'Discard workout'}</button>`;
    return h;}
  const tid=A.plannedId(),t=S().templates[tid],doneToday=A.sessions().filter(s=>s.date===today&&!s.sample);
  h+=`<section class="hud"><div><small>Gym this week</small><b>${st.week}<i>/${st.goal}</i></b></div><div><small>Week streak</small><b>${st.streak}</b></div><div><small>Readiness</small><b>${rd?rd.score:'–'}</b></div></section>`;
  if(doneToday.length)h+=`<div class="card good">✓ Done today: ${doneToday.map(s=>`<button class="link" data-a="summary" data-id="${s.id}">${esc(s.name)}</button>`).join(' ')}</div>`;
  h+='<div class="cols c-today"><div class="col">';
  if(t.type==='rest')h+=`<section class="card hero"><small>Today's plan</small><h2>Rest day</h2><p>Muscle grows while you recover. Walk, stretch, hit your protein, sleep ${S().settings.sleep} hours.</p><button class="btn primary big" data-a="tab" data-v="body">Log recovery</button><button class="btn big" data-a="trainAnyway">Train anyway</button></section>`;
  else{h+=`<section class="card hero"><small>Today's plan</small><h2>${esc(t.name)}</h2><p>${t.items.length} exercises · ${t.items.reduce((s,i)=>s+i.sets,0)} sets</p>
      <button class="btn primary big" data-a="start" data-t="${tid}">Start workout</button>
      ${t.type==='muay'?'<button class="btn big" data-a="muay">Quick log Muay Thai class</button>':''}
      <div class="row"><button class="btn" data-a="copyLast" data-t="${tid}">Copy last ${esc(t.name)}</button><button class="btn" data-a="trainAnyway">Other workout</button></div></section>
    <ul class="list">${t.items.map(i=>`<li><button data-a="info" data-id="${esc(i.exId)}"><span><b>${esc(A.ex(i.exId).name)}</b><small>${esc(planLine(i))}</small></span><em>${i.sets} × ${esc(i.reps)}</em></button></li>`).join('')}</ul>`;}
  const b=S().body[today]||{},g=S().settings;
  h+=`</div><div class="col"><section class="card"><h3>Fuel today</h3>${[['protein','Protein',g.protein,'g',[25,40]],['water','Water',g.water,'oz',[8,16]]].map(([k,l,goal,u,adds])=>`<div class="fuel"><div><span>${l}</span><b>${A.num(b[k])}<i> / ${goal} ${u}</i></b></div><div class="meter"><i style="width:${Math.min(100,100*(b[k]||0)/goal)}%"></i></div><div class="row">${adds.map(n=>`<button class="btn" data-a="quick" data-k="${k}" data-n="${n}">+${n} ${u}</button>`).join('')}<button class="btn slim" data-a="quick" data-k="${k}" data-n="${-adds[0]}" aria-label="Remove">−${adds[0]}</button></div></div>`).join('')}</section>
  <div class="row"><button class="btn" data-a="muay">Log Muay Thai</button><button class="btn" data-a="cardio">Log cardio</button></div></div></div>`;
  return h;};

A.actions.quick=d=>{const t=A.ymd(),b=S().body[t]=S().body[t]||{};if(b.sample)b.sample=false;b[d.k]=Math.max(0,(b[d.k]||0)+ +d.n);A.save();A.render()};
A.actions.trainAnyway=()=>A.sheet(()=>`<h2>Pick a workout</h2>${Object.entries(S().templates).filter(([,t])=>t.type!=='rest').map(([k,t])=>`<button class="btn big" data-a="start" data-t="${k}">${esc(t.name)}</button>`).join('')}<button class="btn big ghost" data-a="start" data-t="">Empty workout</button><button class="btn big ghost" data-a="copyLast" data-t="">Copy my last workout</button>`);

/* ---- logging ---- */
const entry=d=>S().active.entries[+d.i];
A.actions.done=d=>{const a=S().active,e=entry(d),s=e.sets[+d.j],t=A.ex(e.exId).type;
  if(s.done){s.done=false;A.save();return A.render()}
  if(s.r===''||!(+s.r>0))return openPad(+d.i,+d.j,'r');
  if(t==='wr'&&s.w==='')return openPad(+d.i,+d.j,'w');
  A.wakeSound();
  const past=A.history(e.exId,A.real().filter(x=>x.id!==a.id&&x.date<=a.date)).flatMap(h=>h.sets);
  const sofar=past.length?[...past,...A.work(e)]:[];
  s.done=true;const pr=A.prKind(e.exId,s,sofar);
  e.sets.slice(+d.j+1).forEach(n=>{if(!n.done&&!n.warm&&!s.warm&&n.w==='')n.w=s.w});
  A.save();
  if(!a.editing&&S().settings.autoRest&&!A.timed(t))A.startRest(s.warm?Math.min(60,e.rest):e.rest);
  A.render();
  /* keep the next set clear of the timer and finish button */
  const next=document.querySelector(`.tick[data-i="${+d.i}"][data-j="${+d.j+1}"]`);
  if(next&&!A.focusOn()){const over=next.getBoundingClientRect().bottom-($('#dock').getBoundingClientRect().top-10);if(over>0)window.scrollBy({top:over,behavior:'smooth'})}
  if(pr)A.toast('New record! '+pr,'pr');
};
A.actions.addSet=d=>{const e=entry(d),p=e.sets[e.sets.length-1];e.sets.push(p?{...p,done:false,warm:false,rpe:0}:{w:'',r:'',done:false,warm:false,rpe:0});A.save();A.render()};
A.inputs.exNote=(v,d)=>{entry(d).notes=v;A.save()};

A.actions.setMenu=d=>{const i=+d.i,j=+d.j;A.sheet(()=>{const s=S().active.entries[i].sets[j];return`<h2>Set ${j+1}</h2>
  <p class="muted">Effort (RPE): 10 means nothing left, 8 means 2 more reps in the tank.</p>
  <div class="chips">${[6,7,8,9,10].map(n=>`<button class="chip${s.rpe===n?' on':''}" data-a="rpe" data-i="${i}" data-j="${j}" data-n="${n}">${n}</button>`).join('')}</div>
  <button class="btn big" data-a="warm" data-i="${i}" data-j="${j}">${s.warm?'Make it a working set':'Mark as warm-up (not counted)'}</button>
  <button class="btn big danger" data-a="delSet" data-i="${i}" data-j="${j}">Delete set</button>`})};
A.actions.rpe=d=>{const s=entry(d).sets[+d.j];s.rpe=s.rpe===+d.n?0:+d.n;A.save();A.refresh()};
A.actions.warm=d=>{const s=entry(d).sets[+d.j];s.warm=!s.warm;A.save();A.actions.close()};
A.actions.delSet=d=>{const e=entry(d),[x]=e.sets.splice(+d.j,1);A.save();A.actions.close();A.toast('Set deleted','',()=>e.sets.splice(+d.j,0,x))};

A.actions.exMenu=d=>{const i=+d.i;A.sheet(()=>{const e=S().active.entries[i],x=A.ex(e.exId);return`<h2>${esc(x.name)}</h2>
  <label class="field">Rest between sets (seconds)<input type="number" inputmode="numeric" data-in="rest" data-i="${i}" value="${e.rest}"></label>
  ${x.type==='wr'?`<button class="btn big" data-a="warmups" data-i="${i}">Add warm-up sets</button>`:''}
  <button class="btn big" data-a="info" data-id="${x.id}">How to do it & alternatives</button>
  <button class="btn big" data-a="pick" data-to="swap" data-i="${i}">Swap exercise</button>
  <div class="row"><button class="btn" data-a="moveEx" data-i="${i}" data-n="-1">${A.icon('up')} Move up</button><button class="btn" data-a="moveEx" data-i="${i}" data-n="1">${A.icon('down')} Move down</button></div>
  <button class="btn big danger" data-a="delEx" data-i="${i}">Remove from workout</button>`})};
A.inputs.rest=(v,d)=>{entry(d).rest=Math.max(0,+v||0);A.save()};
A.actions.moveEx=d=>{const l=S().active.entries,i=+d.i,j=i+ +d.n;if(j<0||j>=l.length)return;[l[i],l[j]]=[l[j],l[i]];A.save();A.actions.close()};
A.actions.delEx=d=>{const l=S().active.entries,[x]=l.splice(+d.i,1);A.save();A.actions.close();A.toast('Exercise removed','',()=>l.splice(+d.i,0,x))};
const round=v=>{const st=U()==='kg'?2.5:5;return Math.round(v/st)*st};
A.actions.warmups=d=>{const e=entry(d),first=e.sets.find(s=>!s.warm&&+s.w>0),bar=S().settings.bar;
  if(!first){A.actions.close();return A.toast('Enter your working weight first, then add warm-ups.')}
  const w=+first.w,barbell=A.ex(e.exId).equipment==='barbell';
  const ws=[[.4,8],[.6,5],[.8,3]].map(([p,r])=>({w:Math.max(barbell?bar:0,round(w*p)),r,done:false,warm:true,rpe:0})).filter((s,i,l)=>s.w<w&&(!i||s.w>l[i-1].w));
  e.sets=[...ws,...e.sets.filter(s=>!s.warm||s.done)];A.save();A.actions.close()};

/* ---- number pad ---- */
let P=null;
function openPad(i,j,f){P={i,j,f,fresh:true};A.sheet(drawPad,()=>{P=null})}
A.actions.pad=d=>openPad(+d.i,+d.j,d.f);
function drawPad(){const e=S().active.entries[P.i],s=e.sets[P.j],x=A.ex(e.exId),h=heads(x.type),lbl=h[P.f==='w'?0:1],steps=P.f==='r'?[-1,1]:x.type==='cardio'?[-.5,.5]:x.type==='rounds'?[-1,1]:U()==='kg'?[-5,-2.5,2.5,5]:[-10,-5,5,10];
  return`<h3>${esc(x.name)} · set ${P.j+1}</h3><div class="chips">${h[0]?`<button class="chip${P.f==='w'?' on':''}" data-a="padF" data-f="w">${h[0]}</button>`:''}<button class="chip${P.f==='r'?' on':''}" data-a="padF" data-f="r">${h[1]}</button></div>
  <div class="display">${s[P.f]===''?'0':s[P.f]}<small>${lbl}</small></div>
  <div class="steps">${steps.map(n=>`<button class="btn" data-a="step" data-n="${n}">${n>0?'+':''}${n}</button>`).join('')}</div>
  <div class="keys">${['1','2','3','4','5','6','7','8','9','.','0','⌫'].map(k=>`<button data-a="key" data-k="${k}">${k}</button>`).join('')}</div>
  <div class="row">${P.f==='w'?'<button class="btn big" data-a="padF" data-f="r">Next</button>':''}<button class="btn primary big" data-a="padLog">✓ Log set</button></div>`;}
const padSet=()=>S().active.entries[P.i].sets[P.j];
/* carry a new number down to later sets that matched the old one */
A.setVal=(i,j,f,v)=>{const e=S().active.entries[i],s=e.sets[j],old=s[f];s[f]=v;
  e.sets.slice(j+1).forEach(n=>{if(!n.done&&n.warm===s.warm&&(n[f]===old||n[f]===''))n[f]=v});A.save()};
function put(v){A.setVal(P.i,P.j,P.f,v);A.redraw()}
let buf='';
A.actions.padF=d=>{P.f=d.f;P.fresh=true;A.redraw()};
A.actions.step=d=>{P.fresh=true;put(Math.max(0,Math.round(((+padSet()[P.f]||0)+ +d.n)*100)/100))};
A.actions.key=d=>{if(P.fresh){buf='';P.fresh=false;if(d.k==='⌫')buf=String(padSet()[P.f])}
  if(d.k==='⌫')buf=buf.slice(0,-1);else if(d.k!=='.'||!buf.includes('.'))buf=(buf+d.k).slice(0,6);
  put(buf===''||buf==='.'?'':+buf);if(buf.endsWith('.'))$('.display').firstChild.textContent=buf};
A.actions.padLog=()=>{const{i,j}=P,s=padSet();if(!(+s.r>0)){P.f='r';P.fresh=true;A.redraw();return A.toast('Enter reps first')}
  if(s.w===''&&A.ex(S().active.entries[i].exId).type!=='wr')s.w=0;
  if(s.w===''){P.f='w';P.fresh=true;A.redraw();return A.toast('Enter the weight first')}
  A.closeSheet();if(s.done){A.save();A.render()}else A.actions.done({i,j})};

/* number pad from a real keyboard */
document.addEventListener('keydown',e=>{if(!P||e.ctrlKey||e.metaKey||e.altKey||!$('#sheet .keys')||e.target.matches('input,textarea,select'))return;
  const k=e.key==='Backspace'?'⌫':e.key;
  if(/^[0-9.⌫]$/.test(k)){e.preventDefault();A.actions.key({k})}
  else if(e.key==='Enter'&&!e.target.closest('#sheet button')){e.preventDefault();P.f==='w'?A.actions.padF({f:'r'}):A.actions.padLog()}});

/* ---- plate calculator ---- */
let plateW=135;
A.actions.plates=()=>A.sheet(()=>{const kg=U()==='kg',bar=S().settings.bar,sizes=kg?[25,20,15,10,5,2.5,1.25]:[45,35,25,10,5,2.5];let side=(plateW-bar)/2;const got=[];
  if(side>0)for(const p of sizes)while(side>=p-1e-9){got.push(p);side-=p}
  return`<h2>Plate calculator</h2><label class="field">Total weight on the bar (${U()})<input type="number" inputmode="decimal" data-in="plateW" value="${plateW}"></label>
  <label class="field">Bar weight<input type="number" inputmode="decimal" data-in="bar" value="${bar}"></label><div id="plateOut">${plateOut(got,side)}</div>`});
const plateOut=(got,side)=>`<p class="muted">Each side:</p><div class="plates">${got.length?got.map(p=>`<span style="height:${34+p*1.3}px">${p}</span>`).join(''):'<em>Just the bar</em>'}</div>${side>0.01?`<p class="warn">⚠ ${A.num(side*2,2)} ${U()} cannot be made with standard plates.</p>`:''}`;
const plateRedo=()=>{const kg=U()==='kg';let side=(plateW-S().settings.bar)/2;const got=[];if(side>0)for(const p of kg?[25,20,15,10,5,2.5,1.25]:[45,35,25,10,5,2.5])while(side>=p-1e-9){got.push(p);side-=p}$('#plateOut').innerHTML=plateOut(got,side)};
A.inputs.plateW=v=>{plateW=+v||0;plateRedo()};
A.inputs.bar=v=>{S().settings.bar=+v||0;A.save();plateRedo()};

/* ---- exercise picker and search (shared with the Library tab) ---- */
const F=A.filter={q:'',m:'',e:''};
A.matches=()=>{const words=F.q.toLowerCase().split(/\s+/).filter(Boolean),norm=s=>s.toLowerCase().replace(/[^a-z0-9 ]/g,' ');
  return A.allEx().filter(x=>(!F.m||x.primary===F.m||x.secondary.includes(F.m))&&(!F.e||x.equipment===F.e)&&words.every(w=>(norm(x.name)+' '+x.name.toLowerCase()+' '+LIB.muscles[x.primary].toLowerCase()+' '+x.equipment).includes(w)))
   .sort((a,b)=>(F.m?(b.primary===F.m)-(a.primary===F.m):0)||a.name.localeCompare(b.name))};
let target=null;
A.results=()=>{const l=A.matches();return`<p class="muted">${l.length} exercise${l.length===1?'':'s'}</p><ul class="list">${l.map(x=>`<li><button data-a="${target?'choose':'info'}" data-id="${x.id}"><span><b>${esc(x.name)}</b><small>${LIB.muscles[x.primary]} · ${LIB.equipment[x.equipment]}${x.custom?' · yours':''}</small></span>${target?A.icon('plus'):A.icon('right')}</button></li>`).join('')}</ul>${l.length?'':'<p class="empty">No match. Create it below.</p>'}<button class="btn big" data-a="custom">${A.icon('plus')} Create custom exercise</button>`};
A.searchUI=()=>`<div class="filters"><input type="search" class="search" data-in="q" placeholder="Search exercises" value="${esc(F.q)}" autocomplete="off">
  <div class="scroller">${[['','All muscles'],...Object.entries(LIB.muscles)].map(([k,l])=>`<button class="chip${F.m===k?' on':''}" data-a="fm" data-v="${k}">${l}</button>`).join('')}</div>
  <div class="scroller">${[['','Any equipment'],...Object.entries(LIB.equipment)].map(([k,l])=>`<button class="chip${F.e===k?' on':''}" data-a="fe" data-v="${k}">${l}</button>`).join('')}</div>
  </div><div id="results">${A.results()}</div>`;
A.inputs.q=v=>{F.q=v;$('#results').innerHTML=A.results()};
const chipPick=(k,d,el)=>{F[k]=d.v;el.parentNode.querySelectorAll('.chip').forEach(c=>c.classList.toggle('on',c===el));$('#results').innerHTML=A.results()};
A.actions.fm=(d,el)=>chipPick('m',d,el);
A.actions.fe=(d,el)=>chipPick('e',d,el);
A.views.library=()=>{target=null;return`<header class="top"><div><small>Tap one for how-to and alternatives</small><h1>Library</h1></div></header><div class="lib">${A.searchUI()}</div>`};
A.openPicker=t=>{target=t;F.q='';F.m='';F.e='';A.sheet(()=>`<h2>${t.to==='swap'?'Swap exercise':'Add exercise'}</h2>${A.searchUI()}`,()=>{target=null;F.q=F.m=F.e=''})};
A.actions.pick=d=>A.openPicker({to:d.to,i:d.i,t:d.t});
A.actions.choose=d=>{const t=target,x=A.ex(d.id);if(!t)return;const timed=A.timed(x.type),it={exId:x.id,sets:x.type==='cardio'?1:3,reps:x.type==='time'?'30':x.type==='cardio'?'20':x.type==='rounds'?'3':'8-12',rest:timed?60:S().settings.restDefault,notes:''};
  if(t.to==='template'){S().templates[t.t].items.push(it);A.save();A.closeSheet();A.editTemplate(t.t);return A.toast('Added '+x.name)}
  if(t.to==='new'){A.closeSheet();A.start(null)}
  const a=S().active;if(!a)return;
  if(t.to==='swap'){const old=a.entries[+t.i],done=old.sets.filter(s=>s.done);if(done.length){old.sets=done;a.entries.splice(+t.i+1,0,entryFor(it))}else a.entries[+t.i]=entryFor(it)}else a.entries.push(entryFor(it));
  A.save();A.closeSheet();A.render();A.toast((t.to==='swap'?'Swapped in ':'Added ')+x.name)};

A.actions.info=d=>{const x=A.ex(d.id),h=A.history(x.id),best=h.length?Math.max(...h.map(r=>r.e1)):0;
  A.sheet(()=>`<h2>${esc(x.name)}</h2><div class="chips"><span class="tag">${LIB.muscles[x.primary]}</span>${x.secondary.map(m=>`<span class="tag dim">${LIB.muscles[m]}</span>`).join('')}<span class="tag dim">${LIB.equipment[x.equipment]}</span></div>
  ${x.cue?`<h3>How to</h3><p>${esc(x.cue)}.</p>`:''}${x.mistakes&&x.mistakes.length?`<h3>Common mistakes</h3><ul class="bul">${x.mistakes.map(m=>`<li>${esc(m)}</li>`).join('')}</ul>`:''}
  ${h.length?`<h3>Your history</h3><p>${h.length} sessions · last ${A.ago(h[h.length-1].date).toLowerCase()}${best?` · est. 1-rep max ${A.num(best)} ${U()}`:''}</p><button class="btn big" data-a="seeProgress" data-id="${x.id}">See progress chart</button>`:''}
  <h3>Alternatives</h3><div class="chips">${A.alternatives(x).map(y=>`<button class="chip" data-a="info" data-id="${y.id}">${esc(y.name)}</button>`).join('')}</div>
  <button class="btn primary big" data-a="addNow" data-id="${x.id}">${S().active?'Add to current workout':'Start a workout with this'}</button>
  ${x.custom?`<button class="btn big danger" data-a="delCustom" data-id="${x.id}">Delete this custom exercise</button>`:''}`)};
A.actions.addNow=d=>{target={to:S().active?'workout':'new'};A.actions.choose(d);A.tab='today';A.render()};
A.actions.custom=()=>{const keepT=target,sel=(o,n)=>`<select name="${n}">${Object.entries(o).map(([k,l])=>`<option value="${k}"${k===F[n==='primary'?'m':'e']?' selected':''}>${l}</option>`).join('')}</select>`;
  A.sheet(()=>`<h2>New exercise</h2><form id="cform"><label class="field">Name<input name="name" maxlength="60" value="${esc(F.q)}"></label><label class="field">Main muscle${sel(LIB.muscles,'primary')}</label><label class="field">Also works${sel(Object.assign({'':'Nothing else'},LIB.muscles),'second')}</label><label class="field">Equipment${sel(LIB.equipment,'equipment')}</label><label class="field">Logged as${sel({wr:'Weight and reps',bw:'Bodyweight reps',time:'Seconds held',cardio:'Minutes and miles',rounds:'Rounds'},'type')}</label><label class="field">Your note on how to do it<input name="cue" maxlength="200"></label></form><button class="btn primary big" data-a="saveCustom">Save exercise</button>`,()=>{});target=keepT};
A.actions.saveCustom=()=>{const f=new FormData($('#cform')),name=f.get('name').trim();if(!name)return A.toast('Give it a name first');
  const id='c-'+A.uid();S().custom.push({id,name,primary:f.get('primary'),secondary:f.get('second')?[f.get('second')]:[],equipment:f.get('equipment'),type:f.get('type'),cue:f.get('cue').trim().replace(/\.$/,''),mistakes:[],pattern:'',custom:true});
  A.save();A.resetCache();if(target)return A.actions.choose({id});A.closeSheet();F.q=name;F.m=F.e='';A.render();A.toast('Exercise saved')};
A.actions.delCustom=d=>A.ask('Delete this exercise?','Past workouts keep their sets but show it as a removed exercise.','Delete',()=>{S().custom=S().custom.filter(c=>c.id!==d.id);for(const t of Object.values(S().templates))t.items=t.items.filter(i=>i.exId!==d.id);A.resetCache()});

/* ---- finish, discard, summary ---- */
A.actions.discard=()=>A.ask(S().active.editing?'Cancel editing?':'Discard this workout?',S().active.editing?'Your saved workout stays as it was.':'The sets you logged will be lost.',S().active.editing?'Stop editing':'Discard',()=>{S().active=null;A.stopRest();A.awake()});
A.actions.finish=()=>{const a=S().active;if(!A.sessionSets(a)&&!a.entries.some(e=>e.sets.some(s=>s.done)))return A.ask('No sets ticked yet','Tick a set to save this workout, or discard it.','Discard workout',()=>{S().active=null;A.stopRest()});
  const left=a.entries.reduce((n,e)=>n+e.sets.filter(s=>!s.done&&!s.warm).length,0);
  const go=()=>{const done={...a,end:a.editing?a.end:Math.min(Date.now(),a.start+6*36e5),entries:a.entries.map(e=>({...e,sets:e.sets.filter(s=>s.done)})).filter(e=>e.sets.length)};delete done.editing;
    const i=S().sessions.findIndex(s=>s.id===a.id);i<0?S().sessions.push(done):S().sessions[i]=done;S().active=null;A.stopRest();A.save();A.awake();A.render();A.actions.summary({id:done.id});window.scrollTo(0,0)};
  if(!left)return go();
  A.sheet(()=>{A.confirmFn=go;return`<h2>Finish workout?</h2><p class="muted">${left} sets are not ticked. They will not be saved.</p><button class="btn primary big" data-a="yesKeep">Finish</button><button class="btn big ghost" data-a="close">Keep going</button>`})};
A.actions.yesKeep=()=>{const f=A.confirmFn;A.closeSheet();f()};
A.actions.summary=d=>{const s=S().sessions.find(x=>x.id===d.id);if(!s)return;const prs=A.sessionPRs(s),m=A.muscleSets(s.date,s.date,[s]),top=Object.entries(m).filter(([,n])=>n).sort((a,b)=>b[1]-a[1]);
  A.sheet(()=>`<small class="muted">${A.fmtDate(s.date,{weekday:'long',month:'long',day:'numeric'})}${s.sample?' · SAMPLE':''}</small><h2>${esc(s.name)}</h2>
  <section class="hud"><div><small>Duration</small><b>${A.minutes(s)||'–'}<i> min</i></b></div><div><small>Sets</small><b>${A.sessionSets(s)}</b></div><div><small>Volume ${U()}</small><b>${A.num(A.sessionVolume(s))}</b></div></section>
  ${prs.length?`<div class="card good"><h3>★ Records</h3>${prs.map(p=>`<p>${esc(A.ex(p.exId).name)}: ${p.kind} (${A.setText(p,A.ex(p.exId).type)})</p>`).join('')}</div>`:''}
  <h3>Muscles trained</h3><div class="chips">${top.map(([k,n])=>`<span class="tag">${LIB.muscles[k]} · ${A.num(n,1)}</span>`).join('')||'<span class="muted">None</span>'}</div>
  <h3>Sets</h3>${s.entries.map(e=>`<p><b>${esc(A.ex(e.exId).name)}</b><br><span class="muted">${e.sets.map(x=>A.setText(x,A.ex(e.exId).type)+(x.warm?' (w)':'')).join(', ')}${e.notes?' · '+esc(e.notes):''}</span></p>`).join('')}${s.note?`<p>${esc(s.note)}</p>`:''}
  <div class="row"><button class="btn" data-a="editSession" data-id="${s.id}">Edit</button><button class="btn danger" data-a="delSession" data-id="${s.id}">Delete</button></div><button class="btn primary big" data-a="close">Done</button>`)};
A.actions.editSession=d=>{if(S().active)return A.toast('Finish your current workout first.');const s=S().sessions.find(x=>x.id===d.id);S().active={...JSON.parse(JSON.stringify(s)),editing:true};A.tab='today';A.save();A.closeSheet();A.render();window.scrollTo(0,0)};
A.actions.delSession=d=>{const i=S().sessions.findIndex(x=>x.id===d.id),[s]=S().sessions.splice(i,1);A.save();A.closeSheet();A.render();A.toast('Workout deleted','',()=>S().sessions.push(s))};

/* ---- quick Muay Thai / cardio log ---- */
let Q;
const quickSheet=()=>A.sheet(()=>{const m=Q.kind==='muay';return`<h2>${m?'Muay Thai session':'Cardio'}</h2>
  ${m?'':`<label class="field">Type<select data-in="qex">${A.allEx().filter(x=>x.type==='cardio').map(x=>`<option value="${x.id}"${x.id===Q.ex?' selected':''}>${esc(x.name)}</option>`).join('')}</select></label>`}
  <h3>Minutes</h3><div class="chips">${(m?[30,45,60,90,120]:[10,20,30,45,60]).map(n=>`<button class="chip${Q.min===n?' on':''}" data-a="q" data-k="min" data-n="${n}">${n}</button>`).join('')}</div>
  ${m?`<h3>Rounds</h3><div class="chips">${[0,3,5,8,10,12].map(n=>`<button class="chip${Q.rounds===n?' on':''}" data-a="q" data-k="rounds" data-n="${n}">${n}</button>`).join('')}</div>`:''}
  <h3>How hard</h3><div class="chips">${[[6,'Easy'],[7,'Solid'],[8,'Hard'],[9,'Very hard']].map(([n,l])=>`<button class="chip${Q.int===n?' on':''}" data-a="q" data-k="int" data-n="${n}">${l}</button>`).join('')}</div>
  <label class="field">Date<input type="date" data-in="qdate" value="${Q.date}" max="${A.ymd()}"></label>
  <label class="field">Notes<input data-in="qnote" value="${esc(Q.note)}" maxlength="200"></label><button class="btn primary big" data-a="qsave">Save</button>`});
A.actions.muay=()=>{Q={kind:'muay',min:60,rounds:5,int:8,date:A.ymd(),note:''};quickSheet()};
A.actions.cardio=()=>{Q={kind:'cardio',ex:'treadmill-incline-walk',min:20,int:7,date:A.ymd(),note:''};quickSheet()};
A.actions.q=d=>{Q[d.k]=+d.n;A.redraw()};
A.inputs.qex=v=>Q.ex=v;A.inputs.qdate=v=>Q.date=v||A.ymd();A.inputs.qnote=v=>Q.note=v;
A.actions.qsave=()=>{const m=Q.kind==='muay',start=Q.date===A.ymd()?Date.now()-Q.min*6e4:A.date(Q.date).getTime();
  const sets=m&&Q.rounds?[{w:3,r:Q.rounds,done:true,warm:false,rpe:Q.int}]:[{w:'',r:Q.min,done:true,warm:false,rpe:Q.int}];
  S().sessions.push({id:A.uid(),date:Q.date,start,end:start+Q.min*6e4,name:m?'Muay Thai':A.ex(Q.ex).name,type:m?'muay':'cardio',templateId:m?'muay':null,note:Q.note,intensity:Q.int,
    entries:m&&!Q.rounds?[]:[{exId:m?'muay-thai-class':Q.ex,notes:'',rest:60,target:'',sets}]});
  A.save();A.closeSheet();A.render();A.toast('Saved. Good work.','pr')};
})();
