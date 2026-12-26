// Opens offline. Fresh files when online, saved copies when not.
const NAME='seenit-v1', FILES=['./','index.html','app.css','app.js','league-gothic.woff2','manifest.webmanifest','icon-192.png','apple-touch-icon.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(NAME).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
// Other apps share this site, so only clear this app's own old copies.
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('seenit-')&&n!==NAME).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;
  e.respondWith(caches.open(NAME).then(async c=>{
    try{const r=await fetch(e.request,{cache:'no-cache',signal:AbortSignal.timeout(5000)});if(r.ok)c.put(e.request,r.clone());return r}
    catch{return await c.match(e.request,{ignoreSearch:true})||Response.error()}
  }));
});
