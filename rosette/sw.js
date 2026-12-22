// Rosette offline cache. Only ever touches its own caches, never the planner's.
const VERSION='rosette-v8';
const FILES=['./','index.html','manifest.webmanifest','../config.js','../appsync.js','music.js','fingerstyle.js','library.js','video.js','sheet.js','hosted.js','app.js','guitar.webp','headstock.webp','abalone.webp','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(VERSION).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('rosette-')&&k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok){const c=r.clone();caches.open(VERSION).then(x=>x.put(e.request,c));}return r;}).catch(()=>caches.open(VERSION).then(async c=>(await c.match(e.request))||(e.request.mode==='navigate'?c.match('index.html'):Response.error()))));
});
