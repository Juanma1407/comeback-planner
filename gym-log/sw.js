// Gym Log: works offline and opens instantly from the saved copy.
// IMPORTANT: change VERSION every time any file below changes, or devices keep the old copy.
const VERSION='gymlog-v5';
const FILES=['./','index.html','app.css','manifest.webmanifest','../config.js','../appsync.js','js/library.js','js/core.js','js/ui.js','js/coach.js','js/focus.js','js/today.js','js/plan.js','js/bodymap.js','js/progress.js','js/body.js','js/main.js','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(VERSION).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
// Only ever touches its own copies, never another app's.
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('gymlog-')&&k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(caches.open(VERSION).then(async c=>{
    const hit=await c.match(e.request,{ignoreSearch:true});if(hit)return hit;
    try{const r=await fetch(e.request);if(r.ok&&r.status===200)c.put(e.request,r.clone());return r;}
    catch(x){return(e.request.mode==='navigate'&&await c.match('index.html'))||Response.error();}
  }));
});
