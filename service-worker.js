const version='8997e26fa5c052', files=["403.html", "404.html", "500.html", "about.html", "accessibility.html", "apple-touch-icon.png", "assets/fonts/clueless-pixel.ttf", "contact.html", "cookies.html", "css/launch.css", "css/studio.css", "css/style.css", "favicon.ico", "favicon.svg", "icon-192.png", "icon-512.png", "index.html", "js/app.js", "js/check.js", "js/cutout.js", "js/direct.js", "js/feedback.js", "js/generator.js", "js/host.js", "js/launch.js", "js/storage.js", "js/studio.js", "js/transfer.js", "js/vendor/peerjs.min.js", "maintenance.html", "manifest.webmanifest", "maskable.png", "offline.html", "og-image.png", "pin-css/launch.css", "pin-css/studio.css", "pin-css/style.css", "pin-js/app.js", "pin-js/check.js", "pin-js/cutout.js", "pin-js/direct.js", "pin-js/feedback.js", "pin-js/generator.js", "pin-js/host.js", "pin-js/launch.js", "pin-js/storage.js", "pin-js/studio.js", "pin-js/transfer.js", "pin-js/vendor/peerjs.min.js", "pin.html", "privacy.html", "terms.html"];
const base=self.registration.scope,prefix='clueless:'+base+':',key=prefix+version;
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(files.map(f=>new Request(new URL(f,base),{cache:'reload'})))).then(()=>self.skipWaiting()));
self.onactivate=e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==key)await caches.delete(k);
  await self.clients.claim();
})());
self.onmessage=e=>{if(e.data==='update')self.skipWaiting();};
self.onfetch=e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(base))return;
 const name=e.request.url.slice(base.length).split('?')[0]||'index.html';
 if(name.startsWith('api/'))return;
 e.respondWith((async()=>{
   const c=await caches.open(key);
   if(files.includes(name)){const cached=await c.match(new URL(name,base));if(cached)return cached;}
   try{return await fetch(e.request);}catch{return await c.match(new URL('offline.html',base))||Response.error();}
 })());
};
