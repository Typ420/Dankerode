/* Only public immutable static assets; never cache API requests or private route HTML. */
importScripts('/push-worker.js');
const CACHE='heimat-public-v1';
const PUBLIC=['/offline.html','/manifest.webmanifest','/favicon.svg','/icons/icon-192.png','/icons/icon-512.png','/icons/apple-touch-icon.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(PUBLIC)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>(k.startsWith('heimat-public-')&&k!==CACHE)||k==='workbox-runtime-'+self.registration.scope).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const r=event.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==self.location.origin||r.headers.has('authorization'))return;
 if(r.mode==='navigate'){event.respondWith(fetch(r).catch(()=>caches.match('/offline.html')));return}
 if(PUBLIC.includes(u.pathname)||/^\/assets\/[a-zA-Z0-9_.-]+\.(js|css|woff2|png|svg)$/.test(u.pathname)){
 event.respondWith((async()=>{const cache=await caches.open(CACHE);const hit=await cache.match(r);if(hit)return hit;const res=await fetch(r);if(res.ok&&res.type==='basic')await cache.put(r,res.clone());return res})());
 }
});
