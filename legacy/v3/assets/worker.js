/* Only the static, public app shell is eligible. Never cache a provider request. */
const cacheName='pulse-shell-__REVISION__';
const names=__ASSETS__;
const root=new URL('./',self.location.href).href;
const include=new Set(names.map(path=>new URL(path,root).href));
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  await Promise.all([...include].map(async url=>{
   const r=await fetch(url,{cache:'reload'});
   if(!r.ok||r.redirected)throw Error('Shell download unavailable');
   if(url===root+'index.html'&&!(await r.clone().text()).includes('<title>Pulse TV</title>'))throw Error('Unexpected shell');
   if(url!==root+'index.html'&&r.headers.get('Content-Type')?.includes('text/html'))throw Error('Unexpected asset');
   await cache.put(url,r)
  }));
  await self.skipWaiting()
 })())
});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('pulse-shell-')&&name!==cacheName)await caches.delete(name);
 await self.clients.claim()
})()));
self.addEventListener('fetch',event=>{
 const r=event.request;
 if(r.method!=='GET'||r.headers.has('Range'))return;
 const url=r.url===root?root+'index.html':r.url;
 if(!include.has(url))return;
 event.respondWith((async()=>{
  const hit=await (await caches.open(cacheName)).match(url);
  return hit||fetch(r)
 })())
});

