// Shared backup schema. Only raster data and local identifiers are accepted.
function checkArchive(s){
  const ok=v=>{if(!v)throw Error('Invalid archive');};
  const isId=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(v);
  const image=v=>typeof v==='string'&&v.length<18000000&&/^data:image\/(?:png|webp|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(v);
  const string=(x,n=5000)=>typeof x==='string'&&x.length<=n;
  ok(s&&Array.isArray(s.history)&&s.history.length<=100&&s.history.every(x=>string(x,100000)));
  if(s.blocked!=null)ok(Array.isArray(s.blocked)&&s.blocked.length<=500&&s.blocked.every(a=>Array.isArray(a)&&a.length===2&&a.every(isId)));
  if(s.feedback!=null)ok(Array.isArray(s.feedback)&&s.feedback.length<=100&&s.feedback.every(f=>f&&Array.isArray(f.ids)&&f.ids.length&&f.ids.every(isId)&&[-2,1,2].includes(f.value)&&string(f.reason,60)));
  const ids=new Set();
  for(const list of [s.items,s.outfits,s.wishlist]){
    ok(Array.isArray(list)&&list.length<=3000);
    for(const v of list){
      ok(v&&isId(v.id)&&!ids.has(v.id)&&string(v.name,100)&&Number.isFinite(v.createdAt));ids.add(v.id);
      for(const k of ['fit','material','pattern','thickness','formality','secondary','notes','colour','brand','subcategory','styleTag','eventTag','seasonTag','scent','price','type','lastWorn'])ok(v[k]==null||string(v[k]));
      if(list===s.items){
        for(const k of ["minTemp","maxTemp"])ok(v[k]==null||Number.isFinite(v[k]));
        ok(['Tops','Jackets','Trousers','Shoes','Accessories','Cologne'].includes(v.category)&&image(v.image));
        if(v.hash)ok(image(v.hash));
        if(v.wears!=null)ok(Number.isSafeInteger(v.wears)&&v.wears>=0);
      }
      if(list===s.wishlist&&v.link)ok(string(v.link,2048)&&/^https?:\/\//i.test(v.link)&&['http:','https:'].includes(new URL(v.link).protocol));
    }
  }
  const owned=new Set(s.items.map(i=>i.id));
  for(const o of s.outfits){
    ok(Array.isArray(o.itemIds)&&o.itemIds.every(id=>owned.has(id))&&new Set(o.itemIds).size===o.itemIds.length);
    if(o.prefs)ok(['event','style','season','layers'].every(k=>string(o.prefs[k],80)));
    if(!o.layout)continue;
    const d=o.layout;ok(/^#[a-f0-9]{6}$/i.test(d.bg)&&Array.isArray(d.pieces)&&d.pieces.length===o.itemIds.length);
    for(const t of d.pieces)ok(o.itemIds.includes(t.id)&&[t.x,t.y,t.size,t.angle].every(Number.isFinite)&&t.x>=0&&t.x<=1&&t.y>=0&&t.y<=1&&t.size>0&&t.size<=1.1&&Math.abs(t.angle)<=180);
  }
  return s;
}
if(typeof module!=='undefined')module.exports=checkArchive;
