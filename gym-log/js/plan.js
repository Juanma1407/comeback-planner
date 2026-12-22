/* Week setup and workout templates. */
(function(){
const A=window.APP,esc=A.esc,$=A.$;
const S=()=>A.S;
const opts=sel=>Object.entries(S().templates).map(([k,t])=>`<option value="${k}"${k===sel?' selected':''}>${esc(t.name)}</option>`).join('');

A.views.plan=()=>{const today=A.dow(A.ymd());return`<header class="top"><div><small>Repeats every week</small><h1>Your week</h1></div></header>
  <div class="cols c-plan"><div class="col"><section class="card week">${A.DAYS.map((d,i)=>`<div class="day${i===today?' now':''}"><span>${d.slice(0,3)}</span><select data-in="day" data-i="${i}" aria-label="${d} workout">${opts(S().week[i])}</select><button class="icon" data-a="dupDay" data-i="${i}" aria-label="Copy ${d} to other days">⧉</button><ul class="d-only dayx">${(S().templates[S().week[i]]||{items:[]}).items.map(x=>`<li>${esc(A.ex(x.exId).name)}</li>`).join('')||'<li>Recover</li>'}</ul></div>`).join('')}</section></div>
  <div class="col"><h3>Workouts</h3><ul class="list">${Object.entries(S().templates).filter(([,t])=>t.type!=='rest').map(([k,t])=>`<li><button data-a="tpl" data-t="${k}"><span><b>${esc(t.name)}</b><small>${t.items.length} exercises · ${t.items.reduce((s,i)=>s+i.sets,0)} sets</small></span>${A.icon('right')}</button></li>`).join('')}</ul>
  <button class="btn big" data-a="newTpl">${A.icon('plus')} New custom workout</button></div>
  <div class="col"><h3>Saved weeks</h3><section class="card">${S().savedWeeks.map(w=>`<div class="day"><b>${esc(w.name)}</b><button class="btn" data-a="useWeek" data-id="${w.id}">Use</button><button class="icon" data-a="delWeek" data-id="${w.id}" aria-label="Delete saved week">${A.icon('x')}</button></div>`).join('')||'<p class="muted">Save a copy before you experiment.</p>'}
  <button class="btn big" data-a="saveWeek">Copy this week</button><button class="btn big ghost" data-a="resetWeek">Reset to starter week</button></section></div></div>`;};
A.inputs.day=(v,d)=>{S().week[+d.i]=v;A.save();if(A.wide())A.render()};
A.actions.dupDay=d=>A.sheet(()=>`<h2>Copy ${A.DAYS[+d.i]} to…</h2><p class="muted">${esc(S().templates[S().week[+d.i]].name)}</p>${A.DAYS.map((n,j)=>j===+d.i?'':`<button class="btn big" data-a="dupTo" data-i="${d.i}" data-j="${j}">${n} <small>now ${esc(S().templates[S().week[j]].name)}</small></button>`).join('')}<button class="btn primary big" data-a="close">Done</button>`);
A.actions.dupTo=d=>{S().week[+d.j]=S().week[+d.i];A.save();A.refresh()};
A.actions.saveWeek=()=>{S().savedWeeks.push({id:A.uid(),name:'Week saved '+A.short(A.ymd())+(S().savedWeeks.length?' ('+(S().savedWeeks.length+1)+')':''),week:[...S().week]});A.save();A.render();A.toast('Week copied')};
A.actions.useWeek=d=>{const w=S().savedWeeks.find(x=>x.id===d.id),old=S().week;S().week=w.week.map(k=>S().templates[k]?k:'rest');A.save();A.render();A.toast('Week loaded','',()=>S().week=old)};
A.actions.delWeek=d=>{const i=S().savedWeeks.findIndex(x=>x.id===d.id),[w]=S().savedWeeks.splice(i,1);A.save();A.render();A.toast('Saved week deleted','',()=>S().savedWeeks.splice(i,0,w))};
A.actions.resetWeek=()=>A.ask('Reset your week?','The seven days and the starter workouts go back to how they began. Your own workouts and history are kept.','Reset',()=>{const s=A.starter();Object.assign(S().templates,s.templates);S().week=s.week});

let cur;
A.editTemplate=k=>{cur=k;A.sheet(draw,()=>{})};
A.actions.tpl=d=>A.editTemplate(d.t);
const draw=()=>{const t=S().templates[cur];return`<label class="field">Workout name<input data-in="tname" maxlength="40" value="${esc(t.name)}"></label>
  <label class="field">Kind<select data-in="ttype"><option value="lift"${t.type==='lift'?' selected':''}>Gym</option><option value="muay"${t.type==='muay'?' selected':''}>Muay Thai</option></select></label>
  <p class="muted">Hold ⠿ and drag to reorder.</p>
  <div id="items">${t.items.map((it,i)=>`<div class="card item" data-row="${i}"><header><button class="grip" data-drag="${i}" aria-label="Drag to reorder">${A.icon('grip')}</button><b>${esc(A.ex(it.exId).name)}</b><button class="icon" data-a="tDel" data-i="${i}" aria-label="Remove">${A.icon('x')}</button></header>
    <div class="trio"><label>Sets<input type="number" inputmode="numeric" data-in="titem" data-i="${i}" data-k="sets" value="${it.sets}"></label><label>Reps<input data-in="titem" data-i="${i}" data-k="reps" value="${esc(it.reps)}"></label><label>Rest (s)<input type="number" inputmode="numeric" data-in="titem" data-i="${i}" data-k="rest" value="${it.rest}"></label></div>
    <input data-in="titem" data-i="${i}" data-k="notes" value="${esc(it.notes)}" placeholder="Notes" aria-label="Notes">
    <div class="row"><button class="btn" data-a="tMove" data-i="${i}" data-n="-1" aria-label="Move up">${A.icon('up')}</button><button class="btn" data-a="tMove" data-i="${i}" data-n="1" aria-label="Move down">${A.icon('down')}</button></div></div>`).join('')||'<p class="empty">No exercises yet.</p>'}</div>
  <button class="btn big" data-a="pick" data-to="template" data-t="${cur}">${A.icon('plus')} Add exercise</button>
  <div class="row"><button class="btn" data-a="dupTpl">Duplicate</button><button class="btn" data-a="start" data-t="${cur}">Start now</button></div>
  ${A.starter().templates[cur]?'':'<button class="btn big danger" data-a="delTpl">Delete workout</button>'}
  <button class="btn primary big" data-a="close">Done</button>`};
A.inputs.tname=v=>{S().templates[cur].name=v||'Day';A.save()};
A.inputs.ttype=v=>{S().templates[cur].type=v;A.save()};
A.inputs.titem=(v,d)=>{const it=S().templates[cur].items[+d.i];it[d.k]=d.k==='sets'?Math.min(20,Math.max(1,parseInt(v,10)||1)):d.k==='rest'?Math.max(0,+v||0):v;A.save()};
const move=(i,j)=>{const l=S().templates[cur].items;if(j<0||j>=l.length||i===j)return;l.splice(j,0,...l.splice(i,1));A.save();A.redraw()};
A.actions.tMove=d=>move(+d.i,+d.i+ +d.n);
A.actions.tDel=d=>{const l=S().templates[cur].items,[x]=l.splice(+d.i,1);A.save();A.redraw();A.toast('Removed','',()=>l.splice(+d.i,0,x))};
A.actions.dupTpl=()=>{const k='t-'+A.uid(),t=JSON.parse(JSON.stringify(S().templates[cur]));t.name+=' copy';S().templates[k]=t;A.save();cur=k;A.redraw();A.toast('Duplicated. You are editing the copy.')};
A.actions.newTpl=()=>{const k='t-'+A.uid();S().templates[k]={name:'My workout',type:'lift',items:[]};A.save();A.editTemplate(k)};
A.actions.delTpl=()=>{const k=cur;A.ask('Delete this workout?','Days using it become Rest. Your history is kept.','Delete',()=>{delete S().templates[k];S().week=S().week.map(x=>x===k?'rest':x);S().savedWeeks.forEach(w=>w.week=w.week.map(x=>x===k?'rest':x))})};

/* drag to reorder */
let drag=null;
document.addEventListener('pointerdown',e=>{const g=e.target.closest('[data-drag]');if(!g)return;e.preventDefault();const row=g.closest('.item');drag={row,from:+g.dataset.drag,to:+g.dataset.drag,y:e.clientY};row.classList.add('dragging');g.setPointerCapture(e.pointerId)});
document.addEventListener('pointermove',e=>{if(!drag)return;drag.row.style.transform=`translateY(${e.clientY-drag.y}px)`;
  const rows=[...document.querySelectorAll('.item')];drag.to=rows.filter(r=>r!==drag.row&&e.clientY>r.getBoundingClientRect().top+r.offsetHeight/2).length;
  rows.forEach(r=>r.classList.remove('target'));const t=rows[drag.to];t&&t!==drag.row&&t.classList.add('target');
  const p=$('#sheet .panel');if(e.clientY<120)p.scrollTop-=12,drag.y+=12;else if(e.clientY>innerHeight-100)p.scrollTop+=12,drag.y-=12});
const drop=()=>{if(!drag)return;const{from,to,row}=drag;drag=null;row.style.transform='';row.classList.remove('dragging');from===to?A.redraw():move(from,to)};
document.addEventListener('pointerup',drop);document.addEventListener('pointercancel',drop);
})();
