const C='wallet-10',F=['./','index.html','app.js','manifest.webmanifest','icon-180-v2.png','icon-512-v2.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith(fetch(e.request).then(r=>{if(r.ok){const k=r.clone();caches.open(C).then(c=>c.put(e.request,k));return r}return caches.match(e.request,{ignoreSearch:true}).then(x=>x||r)}).catch(()=>caches.match(e.request,{ignoreSearch:true})))});
