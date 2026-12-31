(async () => {
  "use strict";
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => [...root.querySelectorAll(s)];
  const KEY = "clueless-v1";
  const categories = ["Tops","Jackets","Trousers","Shoes","Accessories","Cologne"];
  const subcategories = {
    Accessories:["Bags","Jewellery","Watches","Belts","Hats","Sunglasses","Scarves","Wallets","Other"],
    Tops:["T-shirts","Shirts","Hoodies","Jumpers","Other"],
    Jackets:["Denim jackets","Leather jackets","Bomber jackets","Puffer jackets","Windbreakers","Blazers","Coats","Other"],
    Trousers:["Jeans","Cargos","Joggers","Shorts","Formal trousers","Other"],
    Shoes:["Trainers","Boots","Formal shoes","Sandals","Other"],
    Cologne:["Eau de parfum","Eau de toilette","Eau de cologne","Parfum","Other"]
  };
  const theme=$("#theme");
  function applyTheme(){
    document.body.dataset.theme=theme.value;
    $('meta[name="theme-color"]').content=getComputedStyle(document.body).getPropertyValue('--paper').trim();
  }
  if(options.remember)theme.value=localStorage.getItem('clueless-theme')||'Classic LCD';applyTheme();
  theme.onchange=()=>{applyTheme();if(options.remember)localStorage.setItem('clueless-theme',theme.value);};
  let db,state;
  try{
    db=await new Promise((resolve,reject)=>{
      const r=indexedDB.open(legacy.database,1);
      r.onupgradeneeded=()=>r.result.createObjectStore("closet");
      r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
    });
    state=await new Promise((resolve,reject)=>{
      const r=db.transaction('closet').objectStore('closet').get('main');
      r.onsuccess=()=>resolve(r.result||loadState());r.onerror=()=>reject(r.error);
    });
  }catch{Q('loading').hidden=true;warn('Allow storage in this browser and reload to open your closet.');return;}
  state.history??=[];
  const upload = cluelessUploader($("#itemForm"),state.items);
  let toastTimer;

  function loadState(){
    try {
      const saved = Object.assign({items:[],outfits:[],wishlist:[]}, JSON.parse(localStorage.getItem(KEY)||"{}"));
      // Keep legacy items and outfit references intact when upgrading.
      for (const item of saved.items) {
        if (item.category === "Perfumes" || item.category === "Perfume") {
          item.category = "Cologne";
          if (item.subcategory === "Cologne") item.subcategory = "Eau de cologne";
        }
        if (item.category === "Tops" && ["Jackets","Coats"].includes(item.subcategory)) {
          item.category = "Jackets";
          if (item.subcategory === "Jackets") item.subcategory = "Other";
        }
      }
      for (const wish of saved.wishlist) if (["Perfumes","Perfume"].includes(wish.type)) wish.type = "Cologne";
      return saved;
    }
    catch { return {items:[],outfits:[],wishlist:[]}; }
  }
  const persist=archiveStore(db,state);
  let limit=24,searchTimer;
  Q('loading').hidden=true;
  Q('resetFilter').onclick=()=>{Q('searchInput').value='';Q('categoryFilter').value='All';renderItems();};
  Q('more').onclick=()=>{limit+=24;renderItems();};
  function id(){ return crypto.randomUUID ? crypto.randomUUID() : String(Date.now())+Math.random().toString(16).slice(2); }
  function escapeHTML(value=""){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  function notify(message){
    const el=$("#toast"); el.textContent=message; el.classList.add("show");
    clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove("show"),2400);
  }
  function openDialog(name){$("#"+name).showModal();}
  async function closeDialog(name){if(dirty&&!await ask("Discard unsaved changes?"))return;$("#"+name).close();}
  function imageMarkup(item, cls=""){return item.image ? `<img loading="lazy" decoding="async" class="${cls}" src="${escapeHTML(item.image)}" alt="${escapeHTML(item.name)}">` : `<span class="item-placeholder">✳</span>`;}

  function render(){
    renderItems(); renderOutfits(); renderWishlist();
    $("#storageStatus").textContent="Saved on this device";
    $("#shortcuts").hidden=state.items.length<5;
  }
  function renderItems(){
    const search=$("#searchInput").value.trim().toLowerCase();
    const filter=$("#categoryFilter").value;
    const sort=$("#sortFilter").value;
    let items=state.items.filter(x=>(filter==="All"||x.category===filter)&&[x.name,x.category,x.subcategory,x.colour,x.brand].join(" ").toLowerCase().includes(search));
    if(sort==="az") items.sort((a,b)=>a.name.localeCompare(b.name)); else items.sort((a,b)=>b.createdAt-a.createdAt);
    items.sort((a,b)=>Number(!!b.favorite)-Number(!!a.favorite));
    $("#itemCount").textContent=String(state.items.length).padStart(2,"0");
    $("#allCount").textContent=String(state.items.length).padStart(2,"0");
    $("#visibleCount").textContent=`${items.length} ITEMS DISPLAYED`;
    $("#emptyCloset").classList.toggle("show",state.items.length===0);
    Q('nothing').hidden=!!items.length||!state.items.length;
    Q('more').hidden=items.length<=limit;
    $("#itemGrid").innerHTML=items.slice(0,limit).map(item=>`
      <article class="item-card">
        <button class="star" aria-label="Favourite ${escapeHTML(item.name)}" data-star="${item.id}" aria-pressed="${!!item.favorite}">${item.favorite?'★':'☆'}</button><div class="item-image">${imageMarkup(item)}</div>
        <div class="item-info"><h3>${escapeHTML(item.name)}</h3>
          <div class="item-meta">${escapeHTML(item.category)}${item.subcategory?" / "+escapeHTML(item.subcategory):""}${item.colour?" · "+escapeHTML(item.colour):""}</div>
          <div class="item-actions"><button class="small-action" data-edit="${item.id}">Edit</button><button class="small-action" data-delete-item="${item.id}">DELETE</button><button class="small-action" data-wish-from="${item.id}">+ WISHLIST</button></div>
        </div>
      </article>`).join("");
    $("#itemGrid").style.display=items.length?"grid":"none";
    $$("#categoryStrip .chip").forEach(b=>b.classList.toggle("active",b.dataset.category===filter));
  }
  function renderOutfits(){
    const outfits=[...state.outfits].sort((a,b)=>Number(!!b.favorite)-Number(!!a.favorite)||Number(!!a.draft)-Number(!!b.draft)||b.createdAt-a.createdAt);
    $("#outfitCount").textContent=outfits.length;
    $("#emptyOutfits").classList.toggle("show",!outfits.length);
    $("#outfitGrid").innerHTML=outfits.map(o=>{
      const pieces=o.itemIds.map(id=>state.items.find(x=>x.id===id)).filter(Boolean);
      return `<article class="outfit-card">
        <button class="look" aria-label="Open ${escapeHTML(o.name)}" data-open="${o.id}">${o.layout?`<canvas width="480" height="600" data-preview="${o.id}"></canvas>`:'<div class="outfit-preview">'+pieces.map(x=>imageMarkup(x)).join('')+'</div>'}</button>
        <div class="outfit-details"><h3>${o.draft?'Draft · ':''}${escapeHTML(o.name)}</h3>
        <p>${pieces.map(i=>escapeHTML(i.name)).join(' · ')}</p>
        <div class="outfit-actions"><button data-open="${o.id}">Open</button>
        <button data-fav-outfit="${o.id}">${o.favorite?'★ Pinned':'☆ Favourite'}</button>
        ${o.draft?'':`<button data-worn="${o.id}">${o.lastWorn===today()?'Worn today ✓':'Mark worn today'}</button>`}
        <button data-delete-outfit="${o.id}">Delete</button></div></div></article>`;
    }).join('');
    $$('[data-preview]').forEach(c=>editor.preview(c,outfits.find(o=>o.id===c.dataset.preview)).catch(()=>c.replaceWith('Image unavailable')));
  }
  function today(){return new Date().toDateString();}
  function renderWishlist(){
    $("#wishCount").textContent=String(state.wishlist.length).padStart(2,"0");
    $("#emptyWishlist").classList.toggle("show",state.wishlist.length===0);
    $("#wishlistList").style.display=state.wishlist.length?"grid":"none";
    $("#wishlistList").innerHTML=state.wishlist.map(w=>`<div class="wish-row"><div><h3>${escapeHTML(w.name)}</h3><p>${escapeHTML(w.type||"WISHLIST ITEM")}${w.price?" · "+escapeHTML(w.price):""}</p>${w.link?`<p><a href="${escapeHTML(w.link)}" target="_blank" rel="noopener noreferrer">OPEN LINK ↗</a></p>`:""}</div><button class="small-action" data-delete-wish="${w.id}">REMOVE</button></div>`).join("");
  }
  function updateSubcategories(){
    const cat=$("#itemCategory").value, wrap=$("#subcategoryWrap"), select=$("#itemSubcategory");
    const options=subcategories[cat]||[];
    $("#scentWrap").hidden=cat!=="Cologne";
    wrap.hidden=!options.length;
    select.innerHTML='<option value="">SELECT SUBCATEGORY</option>'+options.map(x=>`<option>${escapeHTML(x)}</option>`).join("");
  }
  function showItemDialog(item){
    $("#itemDialog h2").textContent=item?'Edit item':'Add to closet';
    upload.start(item);openDialog("itemDialog");
  }
  function nav(view){document.querySelector('[data-view="'+view+'"]').click();window.scrollTo(0,0);}
  const editor=studio(state,persist,render,notify,nav,id,categories,escapeHTML);
  for(const btn of ['addItemBtn','quickAddBtn','emptyAddBtn'])$('#'+btn).onclick=()=>showItemDialog();
  for(const btn of ['createOutfitBtn','emptyCreateBtn','manual','generate'])$('#'+btn).onclick=async()=>{
    if(!state.items.length){showItemDialog();return;}
    if(btn!=='generate'&&!await editor.start())return;nav('studio');if(btn==='generate')editor.roll();
  };
  $(".wordmark").onclick=()=>nav('closet');
  $("#addWishBtn").addEventListener("click",()=>{$("#wishForm").reset();openDialog("wishDialog");});
  $("#emptyWishBtn").addEventListener("click",()=>{$("#wishForm").reset();openDialog("wishDialog");});
  $$("[data-close]").forEach(b=>b.addEventListener("click",()=>closeDialog(b.dataset.close)));
  $$(".nav-link").forEach(b=>b.addEventListener("click",()=>{
    document.title=b.textContent.trim()+" · CLUELESS";
    $$(".nav-link").forEach(x=>x.setAttribute("aria-current",x===b?"page":"false"));
    if(b.dataset.view==="studio")editor.paint();
    $$(".nav-link").forEach(x=>x.classList.toggle("active",x===b));
    $$(".view").forEach(v=>v.classList.toggle("active",v.id===b.dataset.view+"View"));
  }));
  $("#searchInput").addEventListener("input",()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{limit=24;renderItems();},160);});
  $("#categoryFilter").addEventListener("change",renderItems);
  $("#sortFilter").addEventListener("change",renderItems);
  $$("#categoryStrip .chip").forEach(b=>b.addEventListener("click",()=>{$("#categoryFilter").value=b.dataset.category;renderItems();}));
  $("#itemCategory").addEventListener("change",updateSubcategories);
  $("#itemForm").onsubmit=async e=>{
    e.preventDefault();
    if(!Q("itemName").value.trim()){Q("photoStatus").textContent="Enter an item name.";return;}
    if(upload.duplicate&&!await ask('This photo matches '+upload.duplicate.name+'. Save another copy?'))return;
    const old=upload.edit,entry={...(old||{id:id(),createdAt:Date.now()}),updatedAt:Date.now(),image:upload.image(),hash:upload.hash};
    for(const key of ['Name','Category','Subcategory','Colour','Brand','Notes'])entry[key.toLowerCase()]=$('#item'+key).value.trim();
    for(const key of ['eventTag','styleTag','seasonTag','scent'])entry[key]=$('#'+key).value;
    const n=old?state.items.indexOf(old):state.items.length;
    state.items[n]=entry;const submit=$("#itemForm [type=submit]");submit.disabled=true;
    if(!await persist()){if(old)state.items[n]=old;else state.items.pop();submit.disabled=false;return;}
    $("#categoryFilter").value="All";$("#searchInput").value="";
    dirty=false;render();upload.next();notify('Item saved');
  };
  Q("wishName").oninput=()=>Q("wishName").setCustomValidity("");
  $("#wishForm").addEventListener("submit",async e=>{
    e.preventDefault();const link=$("#wishLink").value.trim();
    if(link&&!/^https?:\/\//i.test(link)){notify("Please enter a valid http or https link.");return;}
    if(!Q('wishName').value.trim()){Q('wishName').setCustomValidity('Enter a name.');Q('wishName').reportValidity();return;}
    const button=e.target.querySelector('[type=submit]');if(button.disabled)return;button.disabled=true;
    state.wishlist.push({id:id(),name:$("#wishName").value.trim(),type:$("#wishType").value.trim(),price:$("#wishPrice").value.trim(),link,createdAt:Date.now()});
    const ok=await persist();button.disabled=false;if(!ok){state.wishlist.pop();return;}dirty=false;render();closeDialog("wishDialog");notify("Added to your wishlist.");
  });
  document.addEventListener("click",async e=>{
    const b=e.target.closest("button");if(!b)return;
    const d=b.dataset;
    if(d.edit)showItemDialog(state.items.find(x=>x.id===d.edit));
    if(d.star){const i=state.items.find(x=>x.id===d.star);i.favorite=!i.favorite;persist();renderItems();}
    if(d.open){editor.open(state.outfits.find(x=>x.id===d.open));nav('studio');}
    if(d.worn){
      const o=state.outfits.find(x=>x.id===d.worn);if(o.lastWorn===today())return;
      o.lastWorn=today();state.history=[signature(o.itemIds),...state.history].slice(0,10);
      for(const i of state.items)if(o.itemIds.includes(i.id))i.wears=(i.wears||0)+1;
      persist();renderOutfits();
    }
    if(d.deleteItem&&await ask("Remove this item from your closet and all saved looks?")){
      state.items.splice(state.items.findIndex(x=>x.id===d.deleteItem),1);
      for(const o of state.outfits){
        o.itemIds=o.itemIds.filter(i=>i!==d.deleteItem);
        if(o.layout)o.layout.pieces=o.layout.pieces.filter(t=>t.id!==d.deleteItem);
      }
      editor.removed(d.deleteItem);persist();render();
    }
    if(b.dataset.favOutfit){const o=state.outfits.find(x=>x.id===b.dataset.favOutfit);if(o){o.favorite=!o.favorite;persist();render();}}
    if(b.dataset.deleteOutfit&&await ask("Delete this saved outfit?")){state.outfits=state.outfits.filter(x=>x.id!==b.dataset.deleteOutfit);persist();render();notify("Outfit deleted.");}
    if(b.dataset.deleteWish&&await ask("Remove this wishlist item?")){state.wishlist=state.wishlist.filter(x=>x.id!==b.dataset.deleteWish);persist();render();notify("Wishlist item removed.");}
    if(b.dataset.wishFrom){const item=state.items.find(x=>x.id===b.dataset.wishFrom);if(item){state.wishlist.push({id:id(),name:item.name,type:item.category,price:"",link:"",createdAt:Date.now()});persist();render();notify("Added to wishlist.");}}
  });
  render();
  document.querySelector('.nav-link.active').setAttribute('aria-current','page');
})();
