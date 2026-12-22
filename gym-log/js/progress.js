/* Progress: body map, muscles, exercise charts, history calendar. */
(function(){
const A=window.APP,esc=A.esc,$=A.$;
const S=()=>A.S,U=()=>A.S.settings.unit;
let sub='map',side='front',muscle=null,exId=null,metric='top',atW=null,month=null,selDay=null;

const level=k=>{const n=A.week7()[k],t=LIB.targets[k];return !n?0:n<t[0]*.5?1:n<t[0]?2:n<=t[1]?3:4};
const weekly=(k,weeks=8)=>{const ws=A.weekStart(A.ymd());return Array.from({length:weeks},(_,i)=>{const from=A.addDays(ws,-7*(weeks-1-i));return{y:A.muscleSets(from,A.addDays(from,6))[k],x:A.short(from),label:'Week of '+A.short(from)}})};
const bestFor=k=>{const done={};for(const s of A.sessions())for(const e of s.entries)if(A.work(e).length&&A.ex(e.exId).primary===k)done[e.exId]=(done[e.exId]||0)+1;
  const mine=Object.keys(done).sort((a,b)=>done[b]-done[a]);return[...new Set([...mine,...(LIB.best[k]||[])])].slice(0,4).map(id=>({x:A.ex(id),n:done[id]||0}))};
const trend=id=>{const h=A.history(id),t=A.ex(id).type;if(h.length<2)return'';const v=r=>t==='wr'?r.e1||r.top:t==='assist'?-r.top:r.reps,a=v(h[Math.max(0,h.length-5)]),b=v(h[h.length-1]);
  return b>a?'▲ going up':b<a?'▼ down lately':'● holding'};

function detail(k){const w=A.week7()[k],t=LIB.targets[k],last=A.lastTrained()[k],state=!w?'Not trained this week':w<t[0]?'Below your target':w<=t[1]?'On target':'Above target';
  return`<section class="card detail"><header><h2>${LIB.muscles[k]}</h2><span class="tag${w>=t[0]?'':' dim'}">${state}</span></header>
  <div class="hud flat"><div><small>Sets, 7 days</small><b>${A.num(w,1)}<i>/${t[0]}–${t[1]}</i></b></div><div><small>Last trained</small><b class="sm">${A.ago(last)}</b></div></div>
  <h3>Weekly sets</h3>${A.chart(weekly(k),{unit:'sets',bar:true,goal:t[0],label:'Weekly sets for '+LIB.muscles[k]})}
  <h3>Best exercises for you</h3><ul class="list">${bestFor(k).map(({x,n})=>`<li><button data-a="info" data-id="${x.id}"><span><b>${esc(x.name)}</b><small>${n?n+' sessions '+trend(x.id):'Suggested'}</small></span>${A.icon('right')}</button></li>`).join('')}</ul></section>`;}

/* sets per muscle against the target band */
function balance(){const w=A.week7(),last=A.lastTrained(),keys=Object.keys(LIB.targets),max=Math.max(20,...keys.map(k=>w[k]));return`<section class="card"><h3>Sets in the last 7 days</h3><p class="muted">The shaded band is the target range.</p>${keys.map(k=>`<button class="bal" data-a="openMuscle" data-m="${k}"><span>${LIB.muscles[k]}<small>${A.ago(last[k])}</small></span><span class="track"><em style="left:${100*LIB.targets[k][0]/max}%;width:${100*(Math.min(max,LIB.targets[k][1])-LIB.targets[k][0])/max}%"></em><i style="width:${100*w[k]/max}%"></i></span><b>${A.num(w[k],1)}</b></button>`).join('')}</section>`}

function mapView(){const has=A.sessions().some(s=>A.sessionSets(s)),neg=A.neglected(),focus=neg.find(n=>n.days>=2);
  return`<div class="cols c-map"><div class="col"><div class="seg"><button class="${side==='front'?'on':''}" data-a="side" data-v="front">Front</button><button class="${side==='back'?'on':''}" data-a="side" data-v="back">Back</button></div>
  <section class="card mapcard"><div class="maps ${side}">${A.bodySVG(side,level,muscle)}<div class="d-only">${A.bodySVG(side==='front'?'back':'front',level,muscle)}</div></div><div class="legend"><span><i class="l0"></i>None</span><span><i class="l1"></i>Low</span><span><i class="l2"></i>Nearly</span><span><i class="l3"></i>On target</span><span><i class="l4"></i>High</span></div><p class="muted">Last 7 days. Tap a muscle.</p></section></div><div class="col">
  ${muscle?detail(muscle):''}
  ${focus?`<section class="card focus"><small>Suggested next focus</small><h2>${LIB.muscles[focus.k]}</h2><p>${A.num(focus.sets,1)} of ${focus.min} sets this week. Try ${esc(bestFor(focus.k)[0].x.name)}.</p><button class="btn primary big" data-a="muscle" data-m="${focus.k}">Show me</button></section>`:has?'<div class="card good">✓ Nothing rested is badly behind this week.</div>':'<p class="empty">Log a workout and the map lights up. Or preview it with sample data in Settings.</p>'}<div class="d-only">${balance()}</div></div></div>`;}

function muscleView(){const w=A.week7(),last=A.lastTrained(),warn=A.balanceWarnings(),dl=A.deload(),neg=A.neglected().filter(n=>n.days>=5),trainedAny=A.sessions().length;
  return`${warn.map(x=>`<p class="warn">⚠ ${x}</p>`).join('')}${neg.length?`<p class="warn">⚠ Neglected: ${neg.slice(0,4).map(n=>LIB.muscles[n.k]+(n.days<999?' ('+n.days+' days)':' (never)')).join(', ')}</p>`:''}${dl?`<p class="warn">↻ ${dl}</p>`:''}
  <div class="cols c-two"><div class="col">${balance()}</div><div class="col">
  ${trainedAny?`<section class="card"><h3>All sets per week</h3>${A.chart(Array.from({length:8},(_,i)=>{const from=A.addDays(A.weekStart(A.ymd()),-7*(7-i)),list=A.sessions().filter(s=>s.date>=from&&s.date<=A.addDays(from,6));return{y:list.reduce((a,s)=>a+A.sessionSets(s),0),x:A.short(from),label:'Week of '+A.short(from)}}),{unit:'sets',bar:true,label:'Total sets per week'})}
  <h3>Volume per week</h3>${A.chart(Array.from({length:8},(_,i)=>{const from=A.addDays(A.weekStart(A.ymd()),-7*(7-i));return{y:A.sessions().filter(s=>s.date>=from&&s.date<=A.addDays(from,6)).reduce((a,s)=>a+A.sessionVolume(s),0),x:A.short(from),label:'Week of '+A.short(from)}}),{unit:U(),bar:true,label:'Volume per week'})}</section>`:''}</div></div>`;}

function exerciseView(){const ids=[...new Set(A.sessions().flatMap(s=>s.entries.filter(e=>A.work(e).length).map(e=>e.exId)))].sort((a,b)=>A.ex(a).name.localeCompare(A.ex(b).name));
  if(!ids.length)return'<p class="empty">Log a workout and your charts appear here. To preview them now, open Settings and turn on sample data.</p>';
  if(!ids.includes(exId))exId=ids.includes('barbell-bench-press')?'barbell-bench-press':ids[0];
  const x=A.ex(exId),h=A.history(exId),t=x.type,weights=[...new Set(h.flatMap(r=>r.sets.map(s=>+s.w||0)))].sort((a,b)=>a-b);
  const M=t==='wr'?{top:['Top weight',r=>r.top,U()],e1:['Est. 1-rep max',r=>r.e1,U()],vol:['Volume',r=>r.vol,U()],rw:['Reps at weight',null,'reps']}
    :t==='bw'?{reps:['Best set reps',r=>r.reps,'reps'],total:['Total reps',r=>r.total,'reps'],top:['Added weight',r=>r.top,U()]}
    :t==='assist'?{top:['Least assistance',r=>r.top,U()],reps:['Best set reps',r=>r.reps,'reps']}
    :{reps:['Best set',r=>r.reps,t==='time'?'sec':t==='rounds'?'rounds':'min'],total:['Total',r=>r.total,t==='time'?'sec':t==='rounds'?'rounds':'min']};
  if(!M[metric])metric=Object.keys(M)[0];
  if(!weights.includes(atW))atW=+h[h.length-1].sets[0].w||0;
  const pts=h.map(r=>{let y;if(metric==='rw'){const m=r.sets.filter(s=>(+s.w||0)===atW);if(!m.length)return null;y=Math.max(...m.map(s=>+s.r))}else y=M[metric][1](r);return metric==='e1'&&!y?null:{y,x:A.short(r.date),label:A.short(r.date)}}).filter(Boolean).slice(-30);
  const all=h.flatMap(r=>r.sets.map(s=>({...s,date:r.date}))),max=(f)=>all.reduce((a,s)=>f(s)>f(a)?s:a,all[0]);
  const prs=[];const seen=[];for(const r of h){const day={};for(const s of r.sets){const k=A.prKind(exId,s,seen);if(k)day[k.startsWith('Most reps')?'reps':k]={k,s,date:r.date};seen.push(s)}prs.push(...Object.values(day))}
  const hi=max(s=>+s.w||0),e=max(s=>A.e1rm(+s.w,+s.r)),mr=max(s=>+s.r||0);
  return`<div class="cols c-lift"><div class="col"><select class="pickex" data-in="pex" aria-label="Exercise">${ids.map(i=>`<option value="${i}"${i===exId?' selected':''}>${esc(A.ex(i).name)}</option>`).join('')}</select>
  <section class="hud">${t==='wr'?`<div><small>Heaviest</small><b>${+hi.w||0}<i> ${U()}</i></b></div><div><small>Est. 1RM</small><b>${A.num(A.e1rm(+e.w,+e.r))||'–'}<i> ${U()}</i></b></div>`:''}<div><small>${t==='time'?'Longest':'Most reps'}</small><b>${+mr.r||0}</b></div><div><small>Sessions</small><b>${h.length}</b></div></section>
  <div class="scroller">${Object.entries(M).map(([k,[l]])=>`<button class="chip${metric===k?' on':''}" data-a="metric" data-v="${k}">${l}</button>`).join('')}</div>
  <section class="card">${metric==='rw'?`<label class="field">At weight<select data-in="atw">${weights.map(w=>`<option${w===atW?' selected':''}>${w}</option>`).join('')}</select></label>`:''}${A.chart(pts,{unit:M[metric][2],bar:metric==='vol',label:x.name+' '+M[metric][0]})}${metric==='e1'?'<p class="muted">Estimated from sets of 12 reps or fewer. It is a guide, not a tested max.</p>':''}</section></div><div class="col">
  <section class="card"><h3>★ Record history</h3>${prs.reverse().slice(0,15).map(p=>`<div class="pr-row"><span><b>${p.k}</b><small>${A.fmtDate(p.date)}</small></span><em>${A.setText(p.s,t)}</em></div>`).join('')||'<p class="muted">Your first session sets the baseline. Beat it next time.</p>'}</section></div></div>`;}

function historyView(){const today=A.ymd();month=month||today.slice(0,7);const first=month+'-01',d=A.date(first),days=new Date(d.getFullYear(),d.getMonth()+1,0).getDate(),lead=A.dow(first),all=A.sessions(),st=A.stats();
  const on=day=>all.filter(s=>s.date===day);
  let cells='<i></i>'.repeat(lead);for(let n=1;n<=days;n++){const day=month+'-'+String(n).padStart(2,'0'),l=on(day);
    cells+=`<button class="${day===today?'now ':''}${selDay===day?'sel ':''}${l.length?'has':''}" data-a="day" data-d="${day}" aria-label="${A.fmtDate(day)}${l.length?', trained':''}">${n}<span>${l.some(A.isGym)?'<u></u>':''}${l.some(A.isMuay)?'<s></s>':''}${l.some(s=>s.type==='cardio')?'<q></q>':''}</span></button>`;}
  const list=selDay?on(selDay):all.slice(-8).reverse();
  return`<section class="hud"><div><small>Gym this week</small><b>${st.week}<i>/${st.goal}</i></b></div><div><small>This month</small><b>${st.month}</b></div><div><small>Week streak</small><b>${st.streak}</b></div><div><small>Muay Thai · month</small><b>${st.muayMonth}</b></div></section>
  <p class="muted">A week counts toward your streak with ${st.need} or more gym days.</p>
  <div class="cols c-two"><div class="col"><section class="card"><div class="calhead"><button class="icon" data-a="month" data-n="-1" aria-label="Previous month">${A.icon('left')}</button><b>${d.toLocaleDateString('en-US',{month:'long',year:'numeric'})}</b><button class="icon" data-a="month" data-n="1" aria-label="Next month">${A.icon('right')}</button></div>
  <div class="cal">${['M','T','W','T','F','S','S'].map(x=>`<em>${x}</em>`).join('')}${cells}</div><div class="legend"><span><u></u>Gym</span><span><s></s>Muay Thai</span><span><q></q>Cardio</span></div></section></div><div class="col">
  <h3>${selDay?A.fmtDate(selDay):'Recent workouts'}</h3><ul class="list">${list.map(s=>`<li><button data-a="summary" data-id="${s.id}"><span><b>${esc(s.name)}${s.sample?' <small class="tag dim">sample</small>':''}</b><small>${A.fmtDate(s.date)} · ${A.sessionSets(s)} sets${A.sessionVolume(s)?' · '+A.num(A.sessionVolume(s))+' '+U():''}</small></span>${A.icon('right')}</button></li>`).join('')||'<li class="empty">Nothing logged.</li>'}</ul>
  ${selDay&&selDay<=today?`<button class="btn big" data-a="backfill" data-d="${selDay}">${A.icon('plus')} Add a workout on this day</button>`:''}</div></div>`;}

A.views.progress=()=>`<header class="top"><div><small>Your numbers</small><h1>Progress</h1></div></header>
  <div class="seg four">${[['map','Body map'],['muscles','Muscles'],['exercise','Lifts'],['history','History']].map(([k,l])=>`<button class="${sub===k?'on':''}" data-a="sub" data-v="${k}">${l}</button>`).join('')}</div>
  ${({map:mapView,muscles:muscleView,exercise:exerciseView,history:historyView})[sub]()}`;
A.actions.sub=d=>{sub=d.v;A.render()};
A.actions.side=d=>{side=d.v;muscle=null;A.render()};
A.actions.muscle=d=>{muscle=d.m;if(['triceps','back','lowerback','glutes','hamstrings'].includes(muscle))side='back';if(['chest','biceps','abs','quads'].includes(muscle))side='front';A.render();const el=$('.detail');el&&el.scrollIntoView({behavior:'smooth',block:A.wide()?'nearest':'start'})};
A.actions.openMuscle=d=>{sub='map';A.actions.muscle(d)};
A.actions.metric=d=>{metric=d.v;A.render()};
A.inputs.pex=v=>{exId=v;A.render()};
A.inputs.atw=v=>{atW=+v;A.render()};
A.actions.seeProgress=d=>{exId=d.id;sub='exercise';A.tab='progress';A.closeSheet();A.render();window.scrollTo(0,0)};
A.actions.day=d=>{selDay=selDay===d.d?null:d.d;A.render()};
A.actions.month=d=>{const x=A.date(month+'-01');x.setMonth(x.getMonth()+ +d.n);month=A.ymd(x).slice(0,7);selDay=null;A.render()};
A.actions.backfill=d=>A.sheet(()=>`<h2>Add to ${A.fmtDate(d.d)}</h2>${Object.entries(S().templates).filter(([,t])=>t.type!=='rest').map(([k,t])=>`<button class="btn big" data-a="backStart" data-d="${d.d}" data-t="${k}">${esc(t.name)}</button>`).join('')}`);
A.actions.backStart=d=>{if(S().active){A.closeSheet();return A.toast('Finish your current workout first.')}const a=A.blank(d.t,d.d);a.start=A.date(d.d).getTime();a.end=a.start;a.editing=true;S().active=a;A.tab='today';A.save();A.closeSheet();A.render();A.toast('Tick the sets you did, then save.')};
})();
