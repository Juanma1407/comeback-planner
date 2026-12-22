/* The locked box behind Documents.
   Every title, note, date and file is encrypted here, on the device, before it is saved or sent (AES-256-GCM).
   The key is random and is itself locked by the owner's passphrase (PBKDF2-SHA256, 600,000 rounds) and by a one-off
   recovery code. Neither of those is ever stored or sent, so the account only ever holds scrambled text. */
(function(){
'use strict';
const PRE='app-doc-',HEAD=PRE+'key',MARK='APP1:',ROUNDS=600000,PART=140000,TABLE='/rest/v1/planner_docs';
const te=new TextEncoder(),td=new TextDecoder(),C=crypto.subtle,rnd=n=>crypto.getRandomValues(new Uint8Array(n));
const b64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s);};
const unb=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;};
const id=()=>[...rnd(12)].map(x=>x.toString(16).padStart(2,'0')).join('');
const parse=s=>{try{return typeof s==='string'&&s.startsWith(MARK)?JSON.parse(s.slice(MARK.length)):null;}catch(e){return null;}};
const pack=o=>MARK+JSON.stringify(o);

/* ---------- encryption. "where" ties each piece to its own place, so pieces cannot be swapped around ---------- */
async function seal(key,where,bytes){const i=rnd(12),c=await C.encrypt({name:'AES-GCM',iv:i,additionalData:te.encode(where)},key,bytes);return{i:b64(i),c:b64(new Uint8Array(c))};}
async function open(key,where,o){return new Uint8Array(await C.decrypt({name:'AES-GCM',iv:unb(o.i),additionalData:te.encode(where)},key,unb(o.c)));}
const aes=(raw,x)=>C.importKey('raw',raw,'AES-GCM',!!x,['encrypt','decrypt']);
async function stretch(secret,salt,rounds){const k=await C.importKey('raw',te.encode(secret.normalize('NFKC')),'PBKDF2',false,['deriveKey']);return C.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:rounds},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
const ABC='0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const newCode=()=>[...rnd(25)].map(x=>ABC[x&31]).join('').replace(/(.{5})(?!$)/g,'$1-');
const cleanCode=s=>String(s).toUpperCase().replace(/O/g,'0').replace(/[IL]/g,'1').replace(/[^0-9A-Z]/g,'');

/* ---------- storage on this device: scrambled text only ---------- */
let db=null,uid='',key=null,head=null,docs=new Map();
const ask=r=>new Promise((y,n)=>{r.onsuccess=()=>y(r.result);r.onerror=()=>n(r.error);});
const st=(s,m='readonly')=>db.transaction(s,m).objectStore(s);
const all=s=>ask(st(s).getAll()),getv=(s,k)=>ask(st(s).get(k)),put=(s,v,k)=>ask(k===undefined?st(s,'readwrite').put(v):st(s,'readwrite').put(v,k)),del=(s,k)=>ask(st(s,'readwrite').delete(k));
async function begin(){
  const s=AppSync.session();if(!s)return'signin';
  if(!db||uid!==s.uid){
    if(db)db.close();uid=s.uid;key=null;docs=new Map();
    const r=indexedDB.open('cpVault-'+uid,1);
    r.onupgradeneeded=()=>{r.result.createObjectStore('kv');r.result.createObjectStore('m',{keyPath:'id'});r.result.createObjectStore('f',{keyPath:'k'}).createIndex('sent','sent');};
    db=await ask(r);
  }
  head=await getv('kv','head')||null;
  try{await pullHead();}catch(e){if(!head)return e.message==='signin'?'signin':'offline';}
  return head?'locked':'new';
}
const H=()=>parse(head.json);
const bad=r=>new Error((r.status||'')+' '+((r.json&&r.json.message)||r.text||'').slice(0,140));
async function rows(q){const r=await AppSync.api(TABLE+'?'+q);if(!r.ok||!Array.isArray(r.json))throw bad(r);return r.json;}
async function pullHead(){
  const r=(await rows('select=doc_id,t,json&doc_id=eq.'+HEAD))[0],h=r&&parse(r.json);
  if(!h||!h.p)return; // none in the account yet
  const mine=head&&H();
  if(mine&&mine.id!==h.id){for(const s of['m','f','kv'])await ask(st(s,'readwrite').clear());key=null;docs=new Map();} // the box was started again on another device
  if(!mine||mine.id!==h.id||head.t!==Number(r.t)){head={t:Number(r.t),json:r.json};await put('kv',head,'head');}
}
async function insert(k,json){const r=await AppSync.api(TABLE,{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify([{doc_id:k,t:Date.now(),json}])});if(r.status===409)return false;if(!r.ok)throw bad(r);return true;}
async function swap(k,t,json){const n=Math.max(Date.now(),t+1),r=await AppSync.api(`${TABLE}?doc_id=eq.${encodeURIComponent(k)}&t=eq.${t}&select=doc_id`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({t:n,json})});if(!r.ok)throw bad(r);return(r.json||[]).length?n:0;}

/* ---------- opening and locking ---------- */
const lockFor=async(raw,secret,salt,where)=>seal(await stretch(secret,salt,ROUNDS),where,raw);
async function create(pass){
  const raw=rnd(32),h={v:1,id:id(),n:ROUNDS},s=rnd(16),q=rnd(16),code=newCode();
  h.s=b64(s);h.p=await lockFor(raw,pass,s,h.id+':pass');h.q=b64(q);h.r=await lockFor(raw,cleanCode(code),q,h.id+':code');
  if(!await insert(HEAD,pack(h))){await pullHead();raw.fill(0);if(head)throw new Error('exists');throw new Error('Could not start. Try again.');}
  await pullHead();key=await aes(raw);raw.fill(0);await load();return code;
}
async function rawWith(secret,code){const h=H();return code?open(await stretch(cleanCode(secret),unb(h.q),h.n),h.id+':code',h.r):open(await stretch(secret,unb(h.s),h.n),h.id+':pass',h.p);}
async function unlock(secret,code){let raw;try{raw=await rawWith(secret,code);}catch(e){return false;}key=await aes(raw);raw.fill(0);await load();return true;}
/* New passphrase, using the old one or the recovery code. The files are not touched, only the lock. */
async function relock(secret,code,pass,fresh){
  await pullHead();let raw;try{raw=await rawWith(secret,code);}catch(e){return false;}
  const h=H(),s=rnd(16);h.s=b64(s);h.n=ROUNDS;h.p=await lockFor(raw,pass,s,h.id+':pass');
  let out=true;if(fresh||code){out=newCode();const q=rnd(16);h.q=b64(q);h.r=await lockFor(raw,cleanCode(out),q,h.id+':code');}
  else if(H().n!==ROUNDS){raw.fill(0);throw new Error('Use the recovery code once to update the lock.');}
  const t=await swap(HEAD,head.t,pack(h));if(!t){raw.fill(0);throw new Error('It was changed on another device just now. Try again.');}
  head={t,json:pack(h)};await put('kv',head,'head');await del('kv','quick');key=await aes(raw);raw.fill(0);await load();return out;
}
function lock(){key=null;docs=new Map();}

/* ---------- Face ID / Touch ID on this device (optional). The device's secure chip gives a secret that only it can repeat. ---------- */
const canQuick=async()=>{try{return!!window.PublicKeyCredential&&await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();}catch(e){return false;}};
const prf=async c=>{const r=c.getClientExtensionResults().prf,b=r&&r.results&&r.results.first;return b?aes(await C.digest('SHA-256',b)):null;};
async function quickOn(pass){
  let raw;try{raw=await rawWith(pass);}catch(e){return'That passphrase is not right.';}
  try{
    const salt=rnd(32);
    const c=await navigator.credentials.create({publicKey:{challenge:rnd(32),rp:{name:'Comeback Documents'},user:{id:rnd(16),name:'Documents',displayName:'Documents'},pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],authenticatorSelection:{authenticatorAttachment:'platform',residentKey:'preferred',userVerification:'required'},extensions:{prf:{eval:{first:salt}}}}});
    const cid=new Uint8Array(c.rawId);let k=await prf(c);
    if(!k)k=await prf(await getCred(cid,salt));
    if(!k)return'This device cannot do that yet. It needs iOS 18, or a recent Chrome or Safari with Touch ID.';
    await put('kv',{cid:b64(cid),salt:b64(salt),box:await seal(k,H().id+':quick',raw)},'quick');return'';
  }catch(e){return e.name==='NotAllowedError'?'Cancelled.':'This device cannot do that yet.';}finally{raw.fill(0);}
}
const getCred=(cid,salt)=>navigator.credentials.get({publicKey:{challenge:rnd(32),allowCredentials:[{type:'public-key',id:cid,transports:['internal']}],userVerification:'required',extensions:{prf:{eval:{first:salt}}}}});
async function quickOpen(){const q=await getv('kv','quick');if(!q)return false;const k=await prf(await getCred(unb(q.cid),unb(q.salt)));if(!k)return false;const raw=await open(k,H().id+':quick',q.box);key=await aes(raw);raw.fill(0);await load();return true;}

/* ---------- documents ---------- */
const read=async(k,json)=>{const o=parse(json);if(!o||!o.c)return null;try{return JSON.parse(td.decode(await open(key,k,o)));}catch(e){return null;}};
async function load(){docs=new Map();for(const m of await all('m')){if(m.gone)continue;const d=await read(PRE+'m-'+m.id,m.json);if(d)docs.set(m.id,d);}}
async function save(d){
  d.up=Date.now();const k=PRE+'m-'+d.id,json=pack(await seal(key,k,te.encode(JSON.stringify(d)))),old=await getv('m',d.id);
  await put('m',{id:d.id,t:old?old.t:0,json,dirty:1,at:d.up});docs.set(d.id,d);
}
async function addFile(blob,name,extra){
  const fid=id(),b=new Uint8Array(await blob.arrayBuffer()),n=Math.max(1,Math.ceil(b.length/PART));
  for(let i=0;i<n;i++){const k=PRE+'f-'+fid+'-'+i;await put('f',{k,fid,json:pack(await seal(key,k,b.subarray(i*PART,(i+1)*PART))),sent:0});}
  return Object.assign({fid,name,type:blob.type,size:b.length,n},extra);
}
async function getFile(f,tell){
  const out=[];
  for(let i=0;i<f.n;i+=6){
    const ks=[];for(let j=i;j<Math.min(f.n,i+6);j++)ks.push(PRE+'f-'+f.fid+'-'+j);
    const have=await Promise.all(ks.map(k=>getv('f',k))),need=ks.filter((k,j)=>!have[j]);
    if(need.length)for(const r of await rows(`select=doc_id,json&doc_id=in.(${need.map(k=>encodeURIComponent('"'+k+'"')).join(',')})`)){const v={k:r.doc_id,fid:f.fid,json:r.json,sent:1};have[ks.indexOf(r.doc_id)]=v;await put('f',v).catch(()=>{});}
    for(let j=0;j<ks.length;j++){const o=have[j]&&parse(have[j].json);if(!o)throw new Error('Part of this file has not reached your account yet. Open it on the device you added it from.');out.push(await open(key,ks[j],o));}
    if(tell)tell(Math.min(1,(i+6)/f.n));
  }
  return new Blob(out,{type:f.type});
}
async function dropFiles(list){const q=await getv('kv','purge')||[];for(const f of list){for(let i=0;i<f.n;i++)await del('f',PRE+'f-'+f.fid+'-'+i);q.push({fid:f.fid,n:f.n});}await put('kv',q,'purge');}
async function remove(d){await dropFiles(d.files||[]);const m=await getv('m',d.id);docs.delete(d.id);if(m&&!m.t)await del('m',d.id);else await put('m',{id:d.id,t:m?m.t:0,json:pack({x:1}),gone:1,dirty:1,at:Date.now()});}

/* ---------- keeping devices in step ---------- */
let busy=false;
async function sync(tell){
  if(busy||!key)return{};busy=true;let changed=false;
  try{
    const was=H().id;await pullHead();if(!key||H().id!==was)return{lost:true};
    // in
    const list=[];for(let o=0;;o+=500){const r=await rows(`select=doc_id,t&doc_id=like.${PRE}m-*&order=doc_id&limit=500&offset=${o}`);list.push(...r);if(r.length<500)break;}
    const mine=new Map((await all('m')).map(m=>[m.id,m])),want=list.filter(r=>{const m=mine.get(r.doc_id.slice(PRE.length+2));return!m||m.t!==Number(r.t);});
    for(let i=0;i<want.length;i+=20)for(const r of await rows(`select=doc_id,t,json&doc_id=in.(${want.slice(i,i+20).map(x=>encodeURIComponent('"'+x.doc_id+'"')).join(',')})`)){
      if(!key)return{};
      const i2=r.doc_id.slice(PRE.length+2),m=await getv('m',i2),o=parse(r.json),t=Number(r.t);
      if(o&&o.x){if(m&&m.dirty&&!m.gone){for(const f of(docs.get(i2)||{}).files||[])for(let q=0;q<f.n;q++){const k=PRE+'f-'+f.fid+'-'+q,v=await getv('f',k);if(v){v.sent=0;await put('f',v);}}await put('m',Object.assign(m,{t}));continue;} /* edited here after being deleted elsewhere: the edit wins */if(docs.has(i2)){for(const f of docs.get(i2).files||[])for(let q=0;q<f.n;q++)await del('f',PRE+'f-'+f.fid+'-'+q);docs.delete(i2);changed=true;}await put('m',{id:i2,t,json:r.json,gone:1});continue;}
      const d=await read(r.doc_id,r.json);if(!key)return{};if(!d){if(m)await put('m',Object.assign(m,{t,dirty:m.gone?0:1}));continue;} // damaged in the account: send ours again
      if(m&&m.dirty&&(m.gone||m.at>=d.up)){await put('m',Object.assign(m,{t}));continue;} // ours is newer
      await put('m',{id:i2,t,json:r.json});docs.set(i2,d);changed=true;
    }
    // out: files first, so no other device ever sees a document without them
    const todo=await ask(st('f').index('sent').getAllKeys(0));
    for(let i=0;i<todo.length;i+=4){if(!key)return{changed};if(tell)tell(i/todo.length);await Promise.all(todo.slice(i,i+4).map(async k=>{const f=await getv('f',k);if(!f)return;await insert(k,f.json);f.sent=1;if(await getv('f',k))await put('f',f);}));}
    for(const m of(await all('m')).filter(m=>m.dirty)){
      const k=PRE+'m-'+m.id;let t;if(m.t)t=await swap(k,m.t,m.json);else t=await insert(k,m.json)?-1:0;
      if(t===-1)t=Number((await rows('select=doc_id,t&doc_id=eq.'+k))[0].t);
      if(!t){again=true;continue;}
      const now=await getv('m',m.id);if(now){now.t=t;if(now.at===m.at)delete now.dirty;else again=true;await put('m',now);}
    }
    const q=await getv('kv','purge')||[];
    while(q.length){const f=q[0];await AppSync.api(`${TABLE}?doc_id=like.${PRE}f-${f.fid}-*`,{method:'DELETE'});
      for(const r of await rows(`select=doc_id,t&doc_id=like.${PRE}f-${f.fid}-*`))await swap(r.doc_id,Number(r.t),pack({x:1})); // not allowed to delete: blank it instead
      q.shift();await put('kv',q,'purge');}
    const r=again;again=false;return{changed,ok:!r,again:r};
  }finally{busy=false;}
}
let again=false;
const waiting=async()=>(await all('m')).filter(m=>m.dirty).length;
/* Start again from nothing, when both the passphrase and the recovery code are gone. */
async function wipe(){
  for(;;){const r=await rows(`select=doc_id,t&doc_id=like.${PRE}*&limit=200`);const live=[];for(const x of r){await AppSync.api(`${TABLE}?doc_id=eq.${encodeURIComponent(x.doc_id)}`,{method:'DELETE'});live.push(x);}
    if(!r.length)break;const left=await rows(`select=doc_id,t&doc_id=like.${PRE}*&limit=200`);if(left.some(x=>live.find(y=>y.doc_id===x.doc_id)))throw new Error('Your account does not allow deleting. Ask Claude for help with this.');}
  for(const s of['m','f','kv'])await ask(st(s,'readwrite').clear());head=null;lock();
}
window.Vault={begin,create,unlock,relock,lock,canQuick,quickOn,quickOpen,hasQuick:()=>getv('kv','quick').then(Boolean),quickOff:()=>del('kv','quick'),save,addFile,getFile,dropFiles,remove,sync,waiting,wipe,id,
  hold:()=>key&&{key,uid,box:H().id},take:async h=>{if(!h||h.uid!==uid||!head||h.box!==H().id)return false;key=h.key;await load();return true;},
  get list(){return[...docs.values()];},get:i=>docs.get(i),get open(){return!!key;}};
})();
