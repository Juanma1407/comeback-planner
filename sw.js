// Comeback Planner: works offline and opens instantly from the saved copy.
// IMPORTANT: change VERSION every time any file below changes, or devices keep the old copy.
const VERSION='cp-v23';
const FILES=['./','index.html','manifest.webmanifest','config.js','fx3d.js','appsync.js','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(VERSION).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
// Only ever touches its own copies, never another app's.
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('cp-')&&k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(caches.open(VERSION).then(async c=>{
    const hit=await c.match(e.request,{ignoreSearch:true});if(hit)return hit;
    try{const r=await fetch(e.request);if(r.ok&&r.status===200)c.put(e.request,r.clone());return r;}
    catch(x){return(e.request.mode==='navigate'&&await c.match('index.html'))||Response.error();}
  }));
});
// A reminder from the server: shown even when the planner is closed.
self.addEventListener('push',e=>{let d={};try{d=e.data.json();}catch(x){}e.waitUntil(self.registration.showNotification(d.title||'Comeback Planner',{body:d.body||'',tag:d.tag,icon:'icons/icon-192.png',badge:'icons/icon-192.png',data:/^#\w+$/.test(d.url)?d.url:'#today'}));});
self.addEventListener('notificationclick',e=>{e.notification.close();const to=e.notification.data||'#today';e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(a=>{const c=a.find(x=>x.url.startsWith(self.registration.scope));if(!c)return self.clients.openWindow('./'+to);c.postMessage({go:to});return c.focus();}));});
