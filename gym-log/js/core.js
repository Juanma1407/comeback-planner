/* State, storage, dates and all the training maths. */
(function(){
const KEY='juanGymLog.v1';
const A=window.APP={actions:{},views:{},inputs:{}};
const pad=n=>String(n).padStart(2,'0');
A.ymd=(d=new Date())=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
A.date=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d,12)};
A.addDays=(s,n)=>{const d=A.date(s);d.setDate(d.getDate()+n);return A.ymd(d)};
A.weekStart=s=>A.addDays(s,-((A.date(s).getDay()+6)%7));
A.dow=s=>(A.date(s).getDay()+6)%7;
A.fmtDate=(s,o={weekday:'short',month:'short',day:'numeric'})=>A.date(s).toLocaleDateString('en-US',o);
A.short=s=>A.fmtDate(s,{month:'short',day:'numeric'});
A.daysAgo=s=>Math.round((A.date(A.ymd())-A.date(s))/864e5);
A.ago=s=>{if(!s)return'Never';const n=A.daysAgo(s);return n<=0?'Today':n===1?'Yesterday':n+' days ago'};
A.esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
A.uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
A.num=(n,d=0)=>Number(n||0).toLocaleString('en-US',{maximumFractionDigits:d});
A.clock=sec=>{sec=Math.max(0,Math.floor(sec));const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60);return(h?h+':'+pad(m):m)+':'+pad(sec%60)};
A.DAYS=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];

/* ---------- starter plan ---------- */
const it=(exId,sets,reps,rest,notes='')=>({exId,sets,reps,rest,notes});
A.starter=()=>({
 templates:{
  push:{name:'Push',type:'lift',items:[it('barbell-bench-press',4,'6-8',150),it('incline-dumbbell-press',3,'8-10',120),it('seated-dumbbell-shoulder-press',3,'8-10',120),it('dumbbell-lateral-raise',4,'12-15',60),it('rope-pushdown',3,'10-12',60),it('overhead-cable-extension',3,'10-15',60)]},
  pull:{name:'Pull',type:'lift',items:[it('lat-pulldown',4,'8-10',120),it('barbell-row',3,'6-10',120),it('seated-cable-row',3,'10-12',90),it('face-pull',3,'12-15',60),it('ez-bar-curl',3,'8-12',75),it('hammer-curl',3,'10-12',60),it('neck-flexion',2,'15-20',45,'Very light')]},
  legs:{name:'Legs',type:'lift',items:[it('back-squat',4,'5-8',180),it('romanian-deadlift',3,'8-10',150),it('leg-press',3,'10-12',120),it('seated-leg-curl',3,'10-12',75),it('standing-calf-raise',4,'10-15',60),it('hanging-knee-raise',3,'10-15',60)]},
  upper:{name:'Upper',type:'lift',items:[it('incline-barbell-bench-press',3,'6-8',150),it('pull-up',3,'6-10',120),it('machine-chest-press',3,'8-12',90),it('one-arm-dumbbell-row',3,'8-12',90),it('cable-lateral-raise',3,'12-15',60),it('incline-dumbbell-curl',3,'10-12',60),it('skull-crusher',3,'8-12',60)]},
  arms:{name:'Arms & Shoulders',type:'lift',items:[it('overhead-press',4,'5-8',150),it('dumbbell-lateral-raise',4,'12-20',60),it('reverse-pec-deck',3,'12-15',60),it('barbell-curl',3,'8-12',75),it('close-grip-bench-press',3,'8-10',90),it('cable-curl',3,'10-15',60),it('rope-pushdown',3,'10-15',60),it('wrist-curl',2,'15-20',45)]},
  muay:{name:'Muay Thai',type:'muay',items:[it('skip-rope-rounds',3,'3',60),it('shadowboxing',3,'3',60),it('heavy-bag-rounds',5,'3',60),it('pallof-press',3,'10-12',60),it('neck-extension',2,'15-20',45,'Very light')]},
  rest:{name:'Rest',type:'rest',items:[]}},
 week:['push','pull','muay','legs','upper','rest','rest']});

const fresh=()=>Object.assign({v:1,settings:{name:'Juan',unit:'lb',theme:'dark',protein:170,water:100,steps:10000,sleep:8,gymGoal:4,restDefault:90,sound:true,autoRest:true,bar:45},
  sessions:[],active:null,body:{},custom:[],savedWeeks:[]},A.starter());

/* Accept only well-formed data (from storage or an imported backup). */
A.clean=o=>{
  if(!o||typeof o!=='object'||o.v!==1||!Array.isArray(o.sessions)||!o.templates||!Array.isArray(o.week))throw new Error('This is not a Gym Log backup.');
  const f=fresh(),n=(x,d=0)=>Number.isFinite(+x)&&x!==''&&x!==null?+x:d,str=(x,d='')=>typeof x==='string'?x:d,id=x=>/^[\w-]{1,80}$/.test(x)?x:A.uid();
  const ses=s=>({id:id(s.id),date:/^\d{4}-\d\d-\d\d$/.test(s.date)?s.date:A.ymd(),start:n(s.start),end:n(s.end),name:str(s.name,'Workout'),type:str(s.type,'lift'),templateId:s.templateId?id(s.templateId):null,sample:!!s.sample,editing:!!s.editing,intensity:n(s.intensity),note:str(s.note),
    entries:(s.entries||[]).map(e=>({exId:id(e.exId),notes:str(e.notes),rest:n(e.rest,90),target:str(e.target),sets:(e.sets||[]).map(x=>({w:x.w===''||x.w==null?'':n(x.w),r:x.r===''||x.r==null?'':n(x.r),done:!!x.done,warm:!!x.warm,rpe:n(x.rpe)}))}))});
  const tpl={};for(const[k,t]of Object.entries(o.templates))tpl[id(k)]={name:str(t.name,'Day'),type:['lift','muay','rest'].includes(t.type)?t.type:'lift',items:(t.items||[]).map(i=>it(id(i.exId),n(i.sets,3),str(i.reps,'8-12'),n(i.rest,90),str(i.notes)))};
  if(!tpl.rest)tpl.rest={name:'Rest',type:'rest',items:[]};
  const wk=w=>A.DAYS.map((_,i)=>tpl[w[i]]?w[i]:'rest');
  const body={};for(const[d,b]of Object.entries(o.body||{}))if(/^\d{4}-\d\d-\d\d$/.test(d)){const r={sample:!!b.sample,slot:!!b.slot};for(const k of['weight','sleep','sore','energy','protein','water','steps'])if(b[k]!==''&&b[k]!=null&&Number.isFinite(+b[k]))r[k]=+b[k];body[d]=r;}
  const set=Object.assign(f.settings,o.settings||{});
  for(const k of['protein','water','steps','sleep','gymGoal','restDefault','bar'])set[k]=n(set[k],fresh().settings[k]);
  set.name=str(set.name,'Juan');set.unit=set.unit==='kg'?'kg':'lb';set.theme=set.theme==='light'?'light':'dark';
  return{v:1,settings:set,templates:tpl,week:wk(o.week),sessions:o.sessions.map(ses),active:o.active?ses(o.active):null,body,
    custom:(o.custom||[]).map(c=>({id:id(c.id),name:str(c.name,'Exercise'),primary:LIB.muscles[c.primary]?c.primary:'chest',secondary:(c.secondary||[]).filter(m=>LIB.muscles[m]),equipment:LIB.equipment[c.equipment]?c.equipment:'other',type:['wr','bw','time','cardio','rounds','assist'].includes(c.type)?c.type:'wr',cue:str(c.cue),mistakes:[],pattern:'',custom:true})),
    savedWeeks:(o.savedWeeks||[]).map(s=>({id:id(s.id),name:str(s.name),week:wk(s.week||[])}))};
};

A.load=()=>{
  try{const raw=seen=localStorage.getItem(KEY);A.S=raw?A.clean(JSON.parse(raw)):fresh();}
  catch(e){ /* never overwrite unreadable data: keep a copy */
    try{localStorage.setItem(KEY+'.broken',localStorage.getItem(KEY))}catch(_){}
    A.S=fresh();A.loadError=true;}
};
/* Saved somewhere else since this page last looked (another tab, or a sync)? */
A.stale=()=>localStorage.getItem(KEY)!==seen;
A.fresh=fresh;
let seen=null;
A.save=()=>{try{localStorage.setItem(KEY,seen=JSON.stringify(A.S));window.AppSync&&AppSync.touch('gym');}catch(e){A.toast&&A.toast('Could not save. Storage is full or blocked. Export a backup now.');}};

/* ---------- exercises ---------- */
let cache,cacheN=-1;
A.exMap=()=>{if(cacheN!==A.S.custom.length||!cache){cache=new Map([...LIB.list,...A.S.custom].map(e=>[e.id,e]));cacheN=A.S.custom.length}return cache};
A.resetCache=()=>{cache=null};
A.ex=id=>A.exMap().get(id)||{id,name:'Removed exercise',primary:'abs',secondary:[],equipment:'other',type:'wr',cue:'',mistakes:[]};
A.allEx=()=>[...A.exMap().values()];
A.alternatives=e=>A.allEx().filter(x=>x.id!==e.id&&x.primary===e.primary).map(x=>({x,s:(x.pattern&&x.pattern===e.pattern?4:0)+(x.equipment!==e.equipment?1:0)+x.secondary.filter(m=>e.secondary.includes(m)).length})).sort((a,b)=>b.s-a.s).slice(0,4).map(o=>o.x);

/* ---------- maths ---------- */
A.timed=t=>t==='time'||t==='cardio'||t==='rounds';
A.e1rm=(w,r)=>w>0&&r>0&&r<=12?(r===1?w:w*(1+r/30)):0;
A.vol=(e,x)=>{const t=A.ex(e.exId).type;return(t==='wr'||t==='bw')&&!x.warm?(+x.w||0)*(+x.r||0):0};
A.work=e=>e.sets.filter(x=>x.done&&!x.warm);
A.sessionVolume=s=>s.entries.reduce((a,e)=>a+A.work(e).reduce((b,x)=>b+A.vol(e,x),0),0);
A.sessionSets=s=>s.entries.reduce((a,e)=>a+A.work(e).length,0);
A.minutes=s=>s.end>s.start?Math.round((s.end-s.start)/6e4):0;
A.sessions=()=>[...A.S.sessions].sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start);
/* Real sessions only: sample data never feeds "last time" or records. */
A.real=()=>A.sessions().filter(s=>!s.sample);

/* one row per session in which this exercise was done */
A.history=(exId,list=A.sessions())=>{const out=[];for(const s of list){const sets=s.entries.filter(e=>e.exId===exId).flatMap(A.work);if(!sets.length)continue;
  const t=A.ex(exId).type;
  out.push({date:s.date,id:s.id,sets,top:t==='assist'?Math.min(...sets.map(x=>+x.w||0)):Math.max(...sets.map(x=>+x.w||0)),
    e1:Math.max(...sets.map(x=>A.e1rm(+x.w,+x.r))),reps:Math.max(...sets.map(x=>+x.r||0)),total:sets.reduce((a,x)=>a+(+x.r||0),0),
    vol:sets.reduce((a,x)=>a+(t==='wr'||t==='bw'?(+x.w||0)*(+x.r||0):0),0)});}return out;};
A.lastTime=(exId,before)=>{const h=A.history(exId,A.real().filter(s=>s.id!==before));return h[h.length-1]};

/* What record does this set beat, compared with the given past sets? */
A.prKind=(exId,set,past)=>{
  const t=A.ex(exId).type,w=+set.w||0,r=+set.r||0;if(set.warm||!r||!past.length||t==='assist')return null;
  if(t==='time')return r>Math.max(...past.map(x=>+x.r||0))?'Longest hold':null;
  if(t==='cardio'||t==='rounds')return null;
  const bw=Math.max(...past.map(x=>+x.w||0));
  if(w>bw)return'Heaviest weight';
  const e=A.e1rm(w,r),be=Math.max(...past.map(x=>A.e1rm(+x.w,+x.r)));
  if(e&&be&&e>be+0.01)return'Best estimated 1-rep max';
  const same=past.filter(x=>(+x.w||0)===w);
  if(same.length&&r>Math.max(...same.map(x=>+x.r||0)))return'Most reps at '+(w?w+' '+A.S.settings.unit:'bodyweight');
  return null;
};
A.sessionPRs=s=>{const prior=A.real().filter(p=>p.id!==s.id&&(p.date<s.date||(p.date===s.date&&p.start<s.start))),out=[];
  if(s.sample)return out;
  for(const e of s.entries){const past=A.history(e.exId,prior).flatMap(h=>h.sets);if(!past.length)continue;
    const seen=[...past];for(const x of A.work(e)){const k=A.prKind(e.exId,x,seen);if(k){const i=out.findIndex(p=>p.exId===e.exId&&p.kind===k);const row={exId:e.exId,kind:k,w:x.w,r:x.r,date:s.date};i<0?out.push(row):out[i]=row;}seen.push(x);}}
  return out;};

/* hard sets per muscle between two dates: primary counts 1, secondary counts half */
A.muscleSets=(from,to,list=A.sessions())=>{const m={};for(const k in LIB.muscles)m[k]=0;
  for(const s of list){if(s.date<from||s.date>to)continue;for(const e of s.entries){const n=A.work(e).length;if(!n)continue;const x=A.ex(e.exId);m[x.primary]+=n;for(const k of x.secondary)m[k]+=n/2;}}return m;};
A.week7=()=>A.muscleSets(A.addDays(A.ymd(),-6),A.ymd());
A.lastTrained=()=>{const m={};for(const s of A.sessions())for(const e of s.entries){if(!A.work(e).length)continue;const x=A.ex(e.exId);for(const k of[x.primary,...x.secondary])m[k]=s.date;}return m;};
A.neglected=()=>{if(!A.sessions().some(s=>A.sessionSets(s)))return[];const w=A.week7(),last=A.lastTrained();
  return Object.keys(LIB.targets).filter(k=>!['neck','forearms','lowerback','traps'].includes(k))
   .map(k=>({k,sets:w[k],min:LIB.targets[k][0],gap:1-w[k]/LIB.targets[k][0],days:last[k]?A.daysAgo(last[k]):999}))
   .filter(o=>o.gap>0.4).sort((a,b)=>(b.gap+Math.min(b.days,14)/14)-(a.gap+Math.min(a.days,14)/14));};
A.balanceWarnings=()=>{const w=A.week7(),out=[],push=w.chest+w.shoulders*.5+w.triceps*.5,pull=w.back+w.biceps*.5;
  if(push>=8&&pull<push*0.7)out.push('Pushing is well ahead of pulling this week. Add a row or face pull for your shoulders.');
  if(pull>=8&&push<pull*0.6)out.push('Pulling is well ahead of pushing this week.');
  const up=w.chest+w.back,low=w.quads+w.hamstrings+w.glutes;
  if(up>=14&&low<up*0.4)out.push('Legs are lagging behind your upper body this week.');
  if(w.quads>=8&&w.hamstrings<w.quads*0.5)out.push('Hamstrings are far behind quads. Add leg curls or Romanian deadlifts.');
  return out;};

/* ---------- consistency ---------- */
A.isGym=s=>s.type==='lift'&&A.sessionSets(s)>0;
A.isMuay=s=>s.type==='muay'||s.entries.some(e=>A.ex(e.exId).primary==='muaythai'&&A.work(e).length);
A.stats=()=>{const all=A.sessions(),today=A.ymd(),ws=A.weekStart(today),days=(f,from)=>new Set(all.filter(s=>f(s)&&s.date>=from&&s.date<=today).map(s=>s.date)).size;
  const goal=A.S.settings.gymGoal||4,need=Math.max(1,goal-1);let streak=0,w=ws;
  if(days(A.isGym,w)>=need)streak++;
  for(let i=0;i<260;i++){w=A.addDays(w,-7);const n=new Set(all.filter(s=>A.isGym(s)&&s.date>=w&&s.date<A.addDays(w,7)).map(s=>s.date)).size;if(n>=need)streak++;else break;}
  const month=today.slice(0,8)+'01';
  return{week:days(A.isGym,ws),month:days(A.isGym,month),streak,need,goal,muayWeek:days(A.isMuay,ws),muayMonth:days(A.isMuay,month)};};
A.deload=()=>{const t=A.ymd(),ws=A.weekStart(t),counts=[];for(let i=1;i<=6;i++){const from=A.addDays(ws,-7*i);counts.push(Object.values(A.muscleSets(from,A.addDays(from,6))).reduce((a,b)=>a+b,0));}
  const avg=counts.reduce((a,b)=>a+b,0)/6;
  if(counts.every(c=>c>=30&&c>=avg*0.6))return'You have trained hard for 6 weeks in a row. Consider an easier week: same exercises, about half the sets, 10% less weight.';
  const rpes=A.sessions().filter(s=>s.date>=A.addDays(t,-13)).flatMap(s=>s.entries.flatMap(A.work)).map(x=>x.rpe).filter(Boolean);
  if(rpes.length>=15&&rpes.reduce((a,b)=>a+b,0)/rpes.length>=9)return'Nearly every set lately has felt close to your limit. An easier week may help you keep progressing.';
  return null;};
A.readiness=(date=A.ymd())=>{const b=A.S.body[date]||{},S=A.S.settings;
  if(b.sleep==null&&b.energy==null&&b.sore==null)return null;
  const parts=[];const add=(label,got,max,why)=>parts.push({label,got:Math.round(got),max,why});
  if(b.sleep!=null)add('Sleep',40*Math.min(1,b.sleep/S.sleep)**1.5,40,b.sleep+' h of '+S.sleep+' h');
  if(b.energy!=null)add('Energy',25*(b.energy-1)/4,25,b.energy+' out of 5');
  if(b.sore!=null)add('Soreness',20*(5-b.sore)/4,20,b.sore<=2?'Feeling fresh':b.sore>=4?'Quite sore':'Some soreness');
  const recent=A.sessions().filter(s=>s.date>=A.addDays(date,-2)&&s.date<date).reduce((a,s)=>a+A.sessionSets(s),0);
  add('Recent training',15*Math.max(0,1-Math.max(0,recent-20)/40),15,recent+' sets in the last 2 days');
  const score=Math.round(100*parts.reduce((a,p)=>a+p.got,0)/parts.reduce((a,p)=>a+p.max,0));
  const worst=parts.reduce((a,p)=>p.got/p.max<a.got/a.max?p:a);
  const label=score>=75?'Good to push':score>=55?'Train as planned':'Take it easier';
  const tip=worst.got/worst.max>=0.75?'Nothing is dragging you down. Go and get it.':'Biggest drag: '+worst.label.toLowerCase()+' ('+worst.why.toLowerCase()+').';
  return{score,label,tip,parts};};
})();
