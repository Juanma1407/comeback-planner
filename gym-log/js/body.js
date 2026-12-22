/* Body & recovery, progress photos, settings, backup, sample data. */
(function(){
const A=window.APP,esc=A.esc,$=A.$;
const S=()=>A.S,U=()=>A.S.settings.unit;
let picked=null,day; /* null = follow today, even after midnight */
const rec=d=>{const b=S().body[d]=S().body[d]||{};b.sample=false;return b};

/* photos live in this browser's own database, which has far more room than settings storage */
let dbp;
const db=()=>dbp||(dbp=new Promise((ok,no)=>{const r=indexedDB.open('juanGymPhotos',1);r.onupgradeneeded=()=>r.result.createObjectStore('p');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}));
const tx=async(mode,f)=>{const d=await db();return new Promise((ok,no)=>{const t=d.transaction('p',mode),r=f(t.objectStore('p'));t.oncomplete=()=>ok(r.result);t.onerror=()=>no(t.error)})};
let photos={};
A.loadPhotos=async()=>{try{const keys=await tx('readonly',s=>s.getAllKeys()),vals=await tx('readonly',s=>s.getAll());photos={};keys.forEach((k,i)=>photos[k]=vals[i]);if(A.tab==='body')A.render()}catch(e){}};

A.views.body=()=>{const today=A.ymd();day=picked||today;const b=S().body[day]||{},g=S().settings,rd=A.readiness(day);
  const num=(k,label,u,step,goal)=>`<label class="metric"><span>${label}${goal?`<small>goal ${goal}</small>`:''}</span><div><button data-a="bstep" data-k="${k}" data-n="${-step}" aria-label="Less ${label}">−</button><input type="number" inputmode="decimal" data-in="b" data-k="${k}" value="${b[k]??''}" placeholder="${u}"><button data-a="bstep" data-k="${k}" data-n="${step}" aria-label="More ${label}">+</button></div></label>`;
  const scale=(k,label,lo,hi)=>`<div class="scale"><span>${label}<small>${lo} → ${hi}</small></span><div class="chips">${[1,2,3,4,5].map(n=>`<button class="chip${b[k]===n?' on':''}" data-a="bset" data-k="${k}" data-n="${n}">${n}</button>`).join('')}</div></div>`;
  const series=(k,n=30)=>Object.keys(S().body).sort().filter(d=>S().body[d][k]!=null).slice(-n).map(d=>({y:S().body[d][k],x:A.short(d),label:A.short(d)}));
  const weights=series('weight',60),slots=[...new Set([...Object.keys(S().body).filter(d=>S().body[d].slot),...Object.keys(photos).map(k=>k.split('|')[0])])].sort().reverse();
  return`<header class="top"><div><small>Recovery</small><h1>Body</h1></div><input type="date" class="datepick" data-in="bday" value="${day}" max="${today}" aria-label="Day"></header>
  <div class="cols c-two"><div class="col"><section class="card ready">${rd?`<div class="dial" style="--p:${rd.score}"><b>${rd.score}</b><small>readiness</small></div><div><h2>${rd.label}</h2><p>${esc(rd.tip)}</p></div>
    <details><summary>How this score works</summary>${rd.parts.map(p=>`<div class="pr-row"><span><b>${p.label}</b><small>${esc(p.why)}</small></span><em>${p.got}/${p.max}</em></div>`).join('')}<p class="muted">A simple guide from what you enter. It is not medical advice. Pain or illness matters more than any number.</p></details>`
    :'<div><h2>Readiness</h2><p>Enter sleep, energy or soreness below to get a score.</p></div>'}</section>
  <section class="card">${num('sleep','Sleep (hours)','hrs',.5,g.sleep)}${scale('energy','Energy','drained','great')}${scale('sore','Soreness','none','very sore')}</section>
  <section class="card">${num('protein','Protein (g)','g',10,g.protein)}${num('water','Water (oz)','oz',8,g.water)}${num('steps','Steps','steps',500,A.num(g.steps))}${num('weight','Bodyweight ('+U()+')',U(),.5)}</section>
  </div><div class="col"><section class="card"><h3>Bodyweight</h3>${A.chart(weights,{unit:U(),label:'Bodyweight'})}</section>
  ${series('sleep').length>1?`<section class="card"><h3>Sleep</h3>${A.chart(series('sleep',14),{unit:'h',bar:true,goal:g.sleep,label:'Sleep'})}<h3>Protein</h3>${A.chart(series('protein',14),{unit:'g',bar:true,goal:g.protein,label:'Protein'})}${series('steps').length?`<h3>Steps</h3>${A.chart(series('steps',14),{unit:'steps',bar:true,goal:g.steps,label:'Steps'})}`:''}</section>`:''}
  <section class="card"><h3>Progress photos</h3><p class="muted">Stored only on this device. Same light, same spot, every 2 to 4 weeks.</p>
  ${slots.map(d=>`<h4>${A.fmtDate(d,{month:'long',day:'numeric',year:'numeric'})}</h4><div class="shots">${['Front','Side','Back'].map(v=>photos[d+'|'+v]?`<button data-a="photo" data-k="${d}|${v}"><img src="${photos[d+'|'+v]}" alt="${v}"></button>`:`<label>+<small>${v}</small><input type="file" accept="image/*" data-file="photo" data-k="${d}|${v}"></label>`).join('')}</div>`).join('')}
  <button class="btn big" data-a="slot">${A.icon('plus')} New photo date (${A.short(day)})</button></section></div></div>`;};
A.inputs.bday=v=>{picked=v&&v!==A.ymd()?v:null;A.render()};
A.inputs.b=(v,d)=>{const b=rec(day);if(v==='')delete b[d.k];else b[d.k]=Math.max(0,+v);A.save()};
A.actions.bstep=d=>{const b=rec(day),k=d.k;let start=b[k];
  if(start==null){const prev=Object.keys(S().body).filter(x=>x<day&&S().body[x][k]!=null&&!S().body[x].sample).sort().pop();start=k==='weight'?(prev?S().body[prev][k]:160):k==='sleep'?7.5:0;if(k==='sleep'||k==='weight'){b[k]=start;A.save();return A.render()}}
  b[k]=Math.max(0,Math.round((start+ +d.n)*10)/10);A.save();A.render()};
A.actions.bset=d=>{const b=rec(day);b[d.k]=+d.n;A.save();A.render()};
A.actions.slot=()=>{rec(day).slot=true;A.save();A.render()};
A.addPhoto=(file,key)=>{const img=new Image(),url=URL.createObjectURL(file);img.onload=async()=>{const k=Math.min(1,900/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=img.width*k;c.height=img.height*k;c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);
  try{await tx('readwrite',s=>s.put(c.toDataURL('image/jpeg',.82),key));await A.loadPhotos()}catch(e){A.toast('Could not save the photo on this device.')}};img.onerror=()=>A.toast('That file is not a readable photo.');img.src=url};
A.actions.photo=d=>A.sheet(()=>`<h2>${esc(d.k.replace('|',' · '))}</h2><img class="full" src="${photos[d.k]||''}" alt=""><button class="btn big danger" data-a="delPhoto" data-k="${esc(d.k)}">Delete photo</button>`);
A.actions.delPhoto=d=>A.ask('Delete this photo?','This cannot be undone.','Delete',()=>{delete photos[d.k];tx('readwrite',s=>s.delete(d.k)).catch(()=>{})});

/* ---- settings ---- */
A.actions.settings=()=>A.sheet(()=>{const g=S().settings,hasSample=S().sessions.some(s=>s.sample);
  const f=(k,l,step=1)=>`<label class="field">${l}<input type="number" inputmode="decimal" step="${step}" data-in="set" data-k="${k}" value="${g[k]}"></label>`;
  const sw=(k,l,on)=>`<button class="toggle" data-a="flip" data-k="${k}" aria-pressed="${on}"><span>${l}</span><i class="${on?'on':''}"></i></button>`;
  return`<h2>Settings</h2>${sw('theme','Light mode',g.theme==='light')}${sw('sound','Beep when rest ends',g.sound)}${sw('autoRest','Start rest timer after each set',g.autoRest)}${sw('unit','Use kilograms',g.unit==='kg')}
  <p class="muted">Switching units changes the label only. It does not convert past numbers.</p>
  <label class="field">Your name<input data-in="set" data-k="name" value="${esc(g.name)}" maxlength="20"></label>
  ${f('gymGoal','Gym days per week')}${f('protein','Protein goal (g)')}${f('water','Water goal (oz)')}${f('steps','Step goal',500)}${f('sleep','Sleep goal (hours)',.5)}${f('restDefault','Default rest (seconds)',15)}
  <h3>Sample data</h3><p class="muted">Eight weeks of pretend workouts so you can see the charts. It never counts as your records.</p>
  <button class="btn big" data-a="${hasSample?'sampleOff':'sampleOn'}">${hasSample?'Delete sample data':'Show sample data'}</button>
  ${A.syncHTML()}
  <h3>Backup</h3><p class="muted">Export a backup now and then${g.lastBackup?'. Last one: '+A.short(g.lastBackup):''}.</p>
  <button class="btn big" data-a="export">Export backup file</button><label class="btn big">Restore from backup<input type="file" accept=".json,application/json" data-file="import"></label>
  <button class="btn primary big" data-a="close">Done</button>`});
A.syncHTML=()=>{if(!window.AppSync||!AppSync.ready())return'';const u=AppSync.session();
  return`<h3>Sync</h3><p class="muted" id="syncline" role="status">${esc(AppSync.text('gym'))}</p>`+(u?`<p class="muted">Signed in as ${esc(u.email)}. Workouts, plan and body numbers sync. Progress photos stay on this device.</p>${window.parent===window?'<button class="btn big" data-a="syncOut">Sign out of sync</button>':''}`
    :`<p class="muted">Use the same email and password as your Comeback Planner. You only do this once on each app.</p><form id="syncf" autocomplete="on"><label class="field">Email<input type="email" name="email" autocomplete="username" required></label><label class="field">Password<input type="password" name="pw" autocomplete="current-password" required></label><button class="btn primary big" data-a="syncIn">Sign in to sync</button></form>`)};
A.actions.syncIn=async(d,el)=>{const f=A.$('#syncf'),p=A.$('#syncline');if(!f.reportValidity())return;el.disabled=true;p.textContent='Signing in…';
  const err=await AppSync.signIn(f.email.value.trim(),f.pw.value);if(err){el.disabled=false;p.textContent=err;return}
  A.closeSheet();A.render();A.toast('Signed in. Syncing now.');AppSync.now('gym')};
A.actions.syncOut=()=>A.ask('Sign out of sync?','Your workouts stay on this device and in your account.','Sign out',()=>{AppSync.signOut()});
A.inputs.set=(v,d)=>{S().settings[d.k]=d.k==='name'?v:Math.max(0,+v||0);A.save()};
A.actions.flip=d=>{const g=S().settings;if(d.k==='theme')g.theme=g.theme==='light'?'dark':'light';else if(d.k==='unit'){g.unit=g.unit==='kg'?'lb':'kg';g.bar=g.unit==='kg'?20:45}else g[d.k]=!g[d.k];A.save();A.refresh()};

A.actions.export=async()=>{S().settings.lastBackup=A.ymd();A.save();await A.loadPhotos();
  const data=JSON.stringify({...S(),photos},null,1),name='gym-log-backup-'+A.ymd()+'.json',file=new File([data],name,{type:'application/json'});
  if(/iPhone|iPad|Android/.test(navigator.userAgent)&&navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file]});return}catch(e){if(e.name==='AbortError')return}}
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=name;document.body.appendChild(a);a.click();a.remove();A.toast('Backup saved to your downloads')};
A.importFile=async file=>{let o,clean;try{o=JSON.parse(await file.text());clean=A.clean(o)}catch(e){return A.toast('That is not a Gym Log backup file.')}
  A.ask('Restore this backup?',`It has ${clean.sessions.length} workouts ${window.AppSync&&AppSync.session()?'. They are added to what is already in your account':' and will replace what is on this device now'}.`,'Replace my data',()=>{A.S=clean;A.resetCache();window.AppSync&&AppSync.forget('gym','mine');
    for(const[k,v]of Object.entries(o.photos||{}))if(/^\d{4}-\d\d-\d\d\|(Front|Side|Back)$/.test(k)&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v))tx('readwrite',s=>s.put(v,k)).then(A.loadPhotos).catch(()=>{})})};

/* ---- sample data ---- */
A.actions.sampleOn=()=>{const today=A.ymd(),ws=A.weekStart(today),plan=A.starter(),base={'barbell-bench-press':135,'incline-dumbbell-press':45,'seated-dumbbell-shoulder-press':35,'dumbbell-lateral-raise':15,'rope-pushdown':40,'overhead-cable-extension':30,'lat-pulldown':110,'barbell-row':115,'seated-cable-row':100,'face-pull':35,'ez-bar-curl':50,'hammer-curl':25,'back-squat':155,'romanian-deadlift':135,'leg-press':230,'seated-leg-curl':80,'standing-calf-raise':120,'incline-barbell-bench-press':105,'machine-chest-press':100,'one-arm-dumbbell-row':55,'cable-lateral-raise':10,'incline-dumbbell-curl':20,'skull-crusher':50};
  for(let w=8;w>=0;w--)for(let i=0;i<7;i++){const date=A.addDays(ws,-7*w+i);if(date>=today)continue;const tid=plan.week[i],t=plan.templates[tid];if(tid==='rest'||(w===5&&i===3))continue;
    const start=A.date(date).getTime()+5*36e5,prog=1+(8-w)*.018;
    const entries=t.items.map(it=>({exId:it.exId,notes:'',rest:it.rest,target:it.sets+' × '+it.reps,sets:Array.from({length:it.sets},(_,n)=>{const ty=A.ex(it.exId).type,r=parseInt(it.reps,10)||8;
      return{w:ty==='wr'?Math.round((base[it.exId]||30)*prog/5)*5:ty==='rounds'?3:'',r:ty==='rounds'?r:Math.max(1,r+((8-w+n)%3)-(n>2?1:0)),done:true,warm:false,rpe:n===it.sets-1?8:0}})}));
    S().sessions.push({id:A.uid(),date,start,end:start+(t.type==='muay'?60:58+i*3)*6e4,name:t.name,type:t.type==='muay'?'muay':'lift',templateId:tid,sample:true,note:'',intensity:0,entries});}
  for(let n=56;n>0;n--){const d=A.addDays(today,-n);if(S().body[d])continue;S().body[d]={sample:true,weight:Math.round((162+(56-n)*.07+Math.sin(n)*.6)*10)/10,sleep:[7,8,6.5,7.5,8.5,7,8][n%7],sore:[2,3,2,4,2,3,1][n%7],energy:[4,3,4,2,4,3,5][n%7],protein:[165,150,175,180,140,170,160][n%7],water:[96,80,104,88,100,72,110][n%7],steps:[10400,8700,12100,9800,11200,7600,10900][n%7]}}
  A.save();A.closeSheet();A.render();A.toast('Sample data added')};
A.actions.sampleOff=()=>{S().sessions=S().sessions.filter(s=>!s.sample);for(const[d,b]of Object.entries(S().body))if(b.sample)delete S().body[d];if(S().active&&S().active.sample)S().active=null;A.save();A.closeSheet();A.render();A.toast('Sample data deleted. Your own data is untouched.')};
})();
