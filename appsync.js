/* Keeps Gym Log and Rosette in step across devices, using the same private account as the planner.
   Each app still works from its own storage on the device; this only merges that with the account.
   Loaded by the planner, Gym Log and Rosette. If it is missing, everything still works on one device. */
(function(){
'use strict';
const cfg=()=>{const c=window.PLANNER_CONFIG;return c&&c.supabaseUrl&&c.supabaseAnonKey&&!/YOUR_/.test(c.supabaseUrl+c.supabaseAnonKey)?c:null;};
const SBK='comebackPlanner.session',MARK='APP1:'; // the mark makes planner versions from before app sync skip these rows
const get=k=>{try{return localStorage.getItem(k);}catch(e){return null;}},set=(k,v)=>localStorage.setItem(k,v);
const parse=s=>{try{return JSON.parse(s);}catch(e){return undefined;}};
const isObj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const canon=x=>JSON.stringify(x,(k,v)=>isObj(v)?Object.keys(v).sort().reduce((a,q)=>{a[q]=v[q];return a;},{}):v);
const same=(a,b)=>a===b||canon(a)===canon(b);
const month=d=>/^\d{4}-\d\d/.test(d)?String(d).slice(0,7):'other';

/* ---------- sign-in, shared with the planner when it is on the same device ---------- */
const session=()=>{const s=parse(get(SBK));return s&&s.access_token&&s.uid?s:null;};
const norm=j=>j&&j.access_token&&j.user?{access_token:j.access_token,refresh_token:j.refresh_token,expires_at:j.expires_at||Math.floor(Date.now()/1000)+(j.expires_in||3600),uid:j.user.id,email:j.user.email||''}:null;
const lock=(name,o,f)=>navigator.locks?navigator.locks.request(name,o,f):f({});
async function raw(path,o={}){
  const c=cfg(),h=Object.assign({apikey:c.supabaseAnonKey,'Content-Type':'application/json'},o.headers||{});
  if(o.token)h.Authorization='Bearer '+o.token;
  const a=new AbortController(),t=setTimeout(()=>a.abort(),15000);
  try{const r=await fetch(c.supabaseUrl.replace(/\/+$/,'')+path,{method:o.method||'GET',headers:h,body:o.body,signal:a.signal});const text=await r.text();return{ok:r.ok,status:r.status,text,json:parse(text)};}
  finally{clearTimeout(t);}
}
// Only one page renews at a time, and it always looks for a renewal another page has already made.
const refresh=old=>lock('cp-auth',{},async()=>{
  const s=session();if(!s)return null;
  if(s.access_token!==old)return s;
  const r=await raw('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:s.refresh_token})});
  if(r.ok){const n=norm(r.json);if(n){set(SBK,JSON.stringify(n));return n;}}
  if([400,401,403].includes(r.status)){const now=session();if(now&&now.access_token!==old)return now;localStorage.removeItem(SBK);}
  return null;
});
async function api(path,o={}){
  let s=session();if(!s)throw new Error('signin');
  if(s.expires_at*1000-Date.now()<60000){s=await refresh(s.access_token);if(!s)throw new Error(session()?'offline':'signin');}
  let r=await raw(path,Object.assign({},o,{token:s.access_token}));
  if(r.status===401){s=await refresh(s.access_token);if(!s)throw new Error(session()?'offline':'signin');r=await raw(path,Object.assign({},o,{token:s.access_token}));}
  return r;
}
async function signIn(email,password){
  if(!cfg())return'Sync is not set up in this copy.';
  let r;try{r=await raw('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email,password})});}catch(e){return'Cannot reach the sync server. Check your connection and try again.';}
  const s=r.ok&&norm(r.json),j=r.json||{};if(!s)return j.msg||j.error_description||j.message||'Something went wrong. Try again.';
  set(SBK,JSON.stringify(s));return'';
}
async function signOut(){const s=session();localStorage.removeItem(SBK);if(s)try{await raw('/auth/v1/logout?scope=local',{method:'POST',token:s.access_token});}catch(e){}}

/* ---------- three-way merge: b = last agreed, m = this device, t = the account ----------
   A change made on only one side is kept. If both changed the same thing, pref decides. */
const key=x=>isObj(x)?(x.id||x.exId):null;
const keyed=a=>a.every(key)&&new Set(a.map(key)).size===a.length;
function merge(b,m,t,pref){
  if(same(m,t))return t;
  if(b!==undefined){if(same(m,b))return t;if(same(t,b))return m;}
  if(m===undefined)return t;
  if(t===undefined)return m;
  if(isObj(m)&&isObj(t)&&!(m.id&&t.id&&m.id!==t.id)){ // two different workouts are never blended into one
    const o={},bo=isObj(b)?b:{};
    for(const k of new Set([...Object.keys(m),...Object.keys(t)])){const v=merge(bo[k],m[k],t[k],pref);if(v!==undefined)o[k]=v;}
    return o;
  }
  if(Array.isArray(m)&&Array.isArray(t)){
    if(keyed(m)&&keyed(t)){
      const bm=new Map((Array.isArray(b)?b:[]).filter(key).map(x=>[key(x),x])),tm=new Map(t.map(x=>[key(x),x])),seen=new Set(),out=[];
      for(const x of m){const k=key(x);seen.add(k);const v=merge(bm.get(k),x,tm.get(k),pref);if(v!==undefined)out.push(v);}
      for(const x of t){const k=key(x);if(seen.has(k))continue;const v=merge(bm.get(k),undefined,x,pref);if(v!==undefined)out.push(v);}
      return out;
    }
    if(m.every(isObj)&&t.every(isObj)||m.length===t.length){
      const out=[],ba=Array.isArray(b)?b:[];
      for(let i=0;i<Math.max(m.length,t.length);i++){const v=merge(ba[i],m[i],t[i],pref);if(v!==undefined)out.push(v);}
      return out;
    }
  }
  return pref==='theirs'?t:m;
}

/* ---------- how each app's storage is cut into small documents, and put back ----------
   read(): undefined = nothing saved here, null = saved but unreadable (leave it alone) */
const GYM='juanGymLog.v1',ROS=['songs','sessions','takes','prefs'];
const worked=a=>!!a&&!a.editing&&(a.entries||[]).some(e=>(e.sets||[]).some(s=>s.done));
const APPS={
  gym:{
    pre:'app-gym-',main:'app-gym-main',raw:()=>get(GYM),keys:[GYM],
    read(){const r=get(GYM);if(!r)return undefined;const o=parse(r);return isObj(o)&&Array.isArray(o.sessions)?o:null;},
    split(o){
      const d={},st=Object.assign({},o.settings);delete st.lastBackup;
      d[this.main]={settings:st,templates:o.templates||{},week:o.week||[],active:o.active&&!o.active.sample?o.active:null,custom:o.custom||[],savedWeeks:o.savedWeeks||[]};
      o.sessions.forEach(s=>{if(!s||!s.id||s.sample)return;const k=this.pre+'s-'+month(s.date);(d[k]=d[k]||{sessions:[]}).sessions.push(s);});
      for(const k in o.body||{}){const b=o.body[k];if(!b||b.sample)continue;const q=this.pre+'b-'+month(k);(d[q]=d[q]||{body:{}}).body[k]=b;}
      return d;
    },
    write(d,old){
      const m=d[this.main];if(!m||!m.templates||!m.week)return false;
      const o=Object.assign({},old,m,{v:1}),ids=new Set();
      o.settings=Object.assign({},old&&old.settings,m.settings);
      o.sessions=((old&&old.sessions)||[]).filter(s=>s&&s.sample);o.body={};
      for(const k in(old&&old.body)||{})if(old.body[k]&&old.body[k].sample)o.body[k]=old.body[k];
      for(const k in d){(d[k].sessions||[]).forEach(s=>{if(!ids.has(s.id)){ids.add(s.id);o.sessions.push(s);}});if(k!==this.main)Object.assign(o.body,d[k].body||{});}
      // A workout under way here that gives way to one from another device is kept as a finished workout.
      const was=old&&old.active;
      if(worked(was)&&o.active&&o.active.id!==was.id&&!ids.has(was.id)){ids.add(was.id);o.sessions.push(Object.assign({},was,{end:Date.now(),entries:was.entries.map(e=>Object.assign({},e,{sets:e.sets.filter(s=>s.done)})).filter(e=>e.sets.length)}));}
      if(o.active&&!o.active.editing&&ids.has(o.active.id))o.active=null; // already finished on another device
      o.sessions.sort((a,b)=>String(a.date).localeCompare(String(b.date))||(a.start||0)-(b.start||0));
      set(GYM,JSON.stringify(o));return true;
    }
  },
  rosette:{
    pre:'app-ros-',main:'app-ros-main',raw:()=>JSON.stringify(ROS.reduce((a,k)=>{a[k]=get('sixstring-'+k);return a;},{})),keys:ROS.map(k=>'sixstring-'+k),base:()=>({}),
    read(){const o={};let any=false;for(const k of ROS){const r=get('sixstring-'+k);if(!r){o[k]={};continue;}any=true;const v=parse(r);if(!isObj(v))return null;o[k]=v;}return any?o:undefined;},
    split(o){
      const d={};if(Object.keys(o.prefs).length)d[this.main]={prefs:o.prefs};
      for(const k in o.songs)if(o.songs[k])d[this.pre+'song-'+k]={song:o.songs[k]};
      for(const k in o.sessions)if(o.sessions[k]){const q=this.pre+'s-'+month(o.sessions[k].day);(d[q]=d[q]||{sessions:{}}).sessions[k]=o.sessions[k];}
      for(const k in o.takes)if(o.takes[k]){const q=this.pre+'t-'+new Date(o.takes[k].at||0).getUTCFullYear();(d[q]=d[q]||{takes:{}}).takes[k]=o.takes[k];}
      return d;
    },
    write(d){
      const o={songs:{},sessions:{},takes:{},prefs:(d[this.main]||{}).prefs||{}},p=this.pre+'song-';
      for(const k in d){if(k.startsWith(p)&&d[k].song)o.songs[k.slice(p.length)]=d[k].song;Object.assign(o.sessions,d[k].sessions||{});Object.assign(o.takes,d[k].takes||{});}
      ROS.forEach(k=>set('sixstring-'+k,JSON.stringify(o[k])));return true;
    }
  }
};

/* ---------- one round: fetch what changed, merge it, send what is new here ---------- */
const metaKey=id=>{const s=session();return'appsync.'+id+'.'+(s?s.uid:'');};
const loadMeta=id=>{const m=parse(get(metaKey(id)));return isObj(m)&&isObj(m.docs)?m:{docs:{}};};
const status={};
const say=(id,state,err)=>{status[id]={state,err:err||'',at:state==='synced'?Date.now():(status[id]||{}).at};const e=live[id];if(e&&e.status)e.status(status[id]);};
const fail=r=>new Error((r.status||'')+' '+((r.json&&r.json.message)||r.text||'').slice(0,160));
const table='/rest/v1/planner_docs';

async function round(id,o){
  const app=APPS[id],res={changed:false};
  const local0=app.read();
  if(local0===null){say(id,'error','Saved data on this device could not be read.');return res;}
  let r=await api(`${table}?select=doc_id,t&doc_id=like.${app.pre}*`);if(!r.ok)throw fail(r);
  const uid=session()&&session().uid;if(!uid)throw new Error('signin');
  const mk='appsync.'+id+'.'+uid,meta=loadMeta(id);
  if(local0===undefined&&Object.keys(meta.docs).length)meta.docs={},delete meta.init; // storage was emptied: that is not a wish to delete everything
  const first=!meta.init,base=o.base||app.base;
  if(first&&local0!==undefined&&!base){res.needsApp=true;return res;}
  const rows=(r.json||[]).filter(x=>!meta.docs[x.doc_id]||meta.docs[x.doc_id].t!==Number(x.t)),got=[];
  for(let i=0;i<rows.length;i+=40){
    r=await api(`${table}?select=doc_id,t,json&doc_id=in.(${rows.slice(i,i+40).map(x=>encodeURIComponent('"'+x.doc_id+'"')).join(',')})`);if(!r.ok)throw fail(r);
    got.push(...(r.json||[]));
  }
  if((got.length||first)&&o.busy&&o.busy()){res.wait=true;return res;}
  // No waiting between here and the write below, so nothing typed in the meantime can be lost.
  const local=app.read();if(local===null)return res;
  const mine=local?app.split(local):{},docs=Object.assign({},mine),fresh=first&&base?base():{},pref=first&&meta.pref!=='mine'?'theirs':'mine';
  if(first&&local)try{const k='appsync.before.'+id;if(!get(k))set(k,app.raw());}catch(e){}
  for(const x of got){
    const text=typeof x.json==='string'&&x.json.startsWith(MARK)?parse(x.json.slice(MARK.length)):undefined,m=meta.docs[x.doc_id];
    if(!isObj(text)){meta.docs[x.doc_id]={t:Number(x.t),b:null};continue;} // blanked by something else: send ours again
    const b=m&&m.b?m.b:local?fresh[x.doc_id]:undefined;
    const next=merge(b,mine[x.doc_id]||(local||m?{}:undefined),text,pref);
    if(Object.keys(next).length)docs[x.doc_id]=next;else delete docs[x.doc_id];
    meta.docs[x.doc_id]={t:Number(x.t),b:text};
  }
  if(!same(docs,mine)){
    if(!app.write(docs,local)){res.wait=true;return res;} // the main part has not arrived yet
    res.changed=true;
  }
  meta.init=true;delete meta.pref;set(mk,JSON.stringify(meta));
  if(res.changed&&o.changed)o.changed();
  // send
  const now=app.read();if(!now)return res;
  const out=app.split(now),ids=[...new Set([...Object.keys(out),...Object.keys(meta.docs)])].sort((a,b)=>(b===app.main)-(a===app.main));
  for(const k of ids){
    const v=out[k]||{},m=meta.docs[k];
    if(m?m.b&&same(m.b,v):!Object.keys(v).length)continue;
    const t=Math.max(Date.now(),(m?m.t:0)+1),json=MARK+JSON.stringify(v);
    // Only replace the exact version merged above. If another device got in first, go round again.
    r=m?await api(`${table}?doc_id=eq.${encodeURIComponent(k)}&t=eq.${m.t}&select=doc_id`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({t,json})})
       :await api(table,{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify([{doc_id:k,t,json}])});
    if(r.status===409||(m&&r.ok&&!(r.json||[]).length)){res.again=true;return res;}
    if(!r.ok)throw fail(r);
    if((session()||{}).uid!==uid)return res;
    meta.docs[k]={t,b:v};set(mk,JSON.stringify(meta));
  }
  res.done=true;return res;
}
async function once(id,o={}){
  if(!cfg())return{};
  if(!session()){say(id,'signin');return{};}
  return lock('appsync-'+id,{ifAvailable:true},async l=>{
    if(!l)return{wait:true};
    let r={},changed=false;
    try{
      if(!(status[id]&&status[id].at))say(id,'syncing');
      for(let i=0;i<5;i++){r=await round(id,o);changed=changed||r.changed;if(!r.again)break;}
      if(r.done)say(id,'synced');
    }catch(e){const m=String(e&&e.message||e);say(id,m==='signin'?'signin':/^\d/.test(m)?'error':'offline',m);r={failed:true};}
    r.changed=changed;return r;
  });
}

/* ---------- used inside Gym Log and Rosette ---------- */
const live={};
function start(id,o){
  const e=live[id]=o;let timer=0;
  const plan=ms=>{clearTimeout(timer);timer=setTimeout(go,ms);};
  const go=async()=>{clearTimeout(timer);if(document.hidden&&!e.last)return;e.last=false;const r=await once(id,e);plan(r.wait?4000:r.failed?20000:15000);};
  e.touch=()=>plan(2000);e.now=go;
  document.addEventListener('visibilitychange',()=>{e.last=document.hidden;go();});
  addEventListener('online',go);addEventListener('focus',go);
  addEventListener('storage',x=>{if(x.key===SBK)go();});
  go();return e;
}
// Start afresh: the next round adds this device and the account together, deleting nothing.
const forget=(id,pref)=>{if(session())try{set(metaKey(id),JSON.stringify({docs:{},pref}));}catch(e){}};
const text=id=>{
  const s=status[id]||{},u=session();if(!cfg())return'';if(!u)return'Not signed in. What you log stays on this device.';
  if(s.state==='error')return'Sync problem: '+s.err;
  if(s.state==='offline')return'No connection just now. It will sync when you are back online.';
  return s.at?'In sync with your account.':'Syncing…';
};
window.AppSync={api,once,start,signIn,signOut,forget,text,status,session,ready:()=>!!cfg(),touch:id=>live[id]&&live[id].touch&&live[id].touch(),now:id=>live[id]&&live[id].now&&live[id].now(),_merge:merge,_apps:APPS};
})();
