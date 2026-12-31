from pathlib import Path
import hashlib,json
root=Path(__file__).resolve().parent/'clueless'
files=sorted(p for p in root.rglob('*') if p.is_file() and p.suffix in ['.html','.js','.css','.ttf','.png','.webmanifest','.svg','.ico'] and p.name!='service-worker.js')
version=hashlib.sha256(b''.join(p.read_bytes() for p in files)).hexdigest()[:14]
(root/'service-worker.js').write_text("const version='"+version+"', files="+json.dumps([p.relative_to(root).as_posix() for p in files])+";\n"+'''const base=self.registration.scope,prefix='clueless:'+base+':',key=prefix+version;
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(files.map(f=>new Request(new URL(f,base),{cache:'reload'})))));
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
''')
