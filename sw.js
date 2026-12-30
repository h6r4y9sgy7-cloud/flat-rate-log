// App files: newest when online, saved copy when not. The ticket reader is big and fixed, so it is kept once fetched.
const V='frl-1',SHELL=['./','store.js','parse.js','reader.js','manifest.webmanifest','icons/flagged-192.png','fonts/barlow-latin-400-normal.woff2','fonts/barlow-latin-500-normal.woff2','fonts/barlow-latin-600-normal.woff2','fonts/barlow-condensed-latin-600-normal.woff2','fonts/barlow-condensed-latin-700-normal.woff2'];
addEventListener('install',e=>{skipWaiting();e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)))});
addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('frl-')&&k!==V)await caches.delete(k);await clients.claim()})()));
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith((async()=>{const c=await caches.open(V),keep=/\/(ocr|fonts|icons)\//.test(u.pathname),hit=await c.match(e.request,{ignoreSearch:true});if(keep&&hit)return hit;
    try{const r=await fetch(e.request);if(r.ok)e.waitUntil(c.put(e.request,r.clone()));return r}catch(x){if(hit)return hit;if(e.request.mode==='navigate'){const p=await c.match('./');if(p)return p}throw x}})())});
