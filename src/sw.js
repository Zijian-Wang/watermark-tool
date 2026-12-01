const scope=self.registration.scope;
const prefix='zkw-watermark:' + new URL(scope).pathname + ':';
const cacheName=prefix+'__CACHE_HASH__';
const marker=new URL('.offline-ready',scope).href;
const core=__CORE__, full=__FULL__;
const urls=paths=>paths.map(p=>new URL(p,scope).href);
const allowed=new Set(urls([...core,...full.map(x=>x[0])]));
let preparing;
async function prepare(cache){
 if(await cache.match(marker))return true;
 const response=await fetch(new URL('offline.pack',scope),{cache:'reload'});
 if(!response.ok||!response.body)throw Error('Offline resources unavailable');
 const decoded=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 const end=full.at(-1);
 if(decoded.byteLength!==end[1]+end[2])throw Error('Incomplete offline package');
 for(let i=0;i<full.length;i+=20)await Promise.all(full.slice(i,i+20).map(([path,start,size,type])=>
  cache.put(new URL(path,scope),new Response(decoded.slice(start,start+size),{
   headers:{'Content-Type':type,'X-Content-Type-Options':'nosniff'},
  }))
 ));
 await cache.put(marker,new Response('ready'));
 return true;
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(cacheName);
 await cache.addAll(urls(core));
 for(const old of await caches.keys()) {
  if(old!==cacheName&&old.startsWith(prefix)&&await (await caches.open(old)).match(marker)){
   // Keep offline readiness on update if all new assets are available.
   await prepare(cache).catch(()=>{});
   break;
  }
 }
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 await Promise.all((await caches.keys()).filter(k=>k!==cacheName&&k.startsWith(prefix)).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
self.addEventListener('message',event=>{
 if(!['ready','prepare'].includes(event.data)||!event.ports[0])return;
 event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  let result=false;
  try{
   if(event.data==='ready')result=!!(await cache.match(marker));
   else {
    preparing ||= prepare(cache).finally(()=>{preparing=null;});
    result=await preparing;
   }
  }catch{}
  event.ports[0].postMessage(result);
 })());
});
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||!url.href.startsWith(scope))return;
 if(request.mode==='navigate'&&(url.pathname===new URL(scope).pathname||url.pathname===new URL('index.html',scope).pathname)){
  event.respondWith(caches.open(cacheName).then(c=>c.match(new URL('./',scope))).then(r=>r||fetch(request)));
 }else if(allowed.has(url.href)){
  event.respondWith(caches.open(cacheName).then(c=>c.match(request)).then(r=>r||fetch(request)));
 }
});
