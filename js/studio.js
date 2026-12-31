function studio(state,save,refresh,notify,nav,uid,cats,esc){
  const $=id=>document.getElementById(id),board=$('board'),cache=new Map();
  let generated=false,doc,selected,editing,past=[],future=[],drag;
  const item=id=>state.items.find(i=>i.id===id);
  const chosen=()=>doc.pieces.find(t=>t.id===selected);
  const items=()=>doc.pieces.map(t=>item(t.id)).filter(Boolean);
  const pref=()=>({event:$('occasion').value,style:$('stylePref').value,season:$('season').value,layers:$('layers').value,forgot:$('forgot').checked,avoid:$('avoid').checked});
  for(const [k,list] of Object.entries({occasion:Object.keys(occasions),stylePref:Object.keys(styles),eventTag:Object.keys(occasions),styleTag:Object.keys(styles),rackCat:cats})){
    $(k).innerHTML=[k==='rackCat'?'All':'Any',...list].map(v=>'<option>'+v+'</option>').join('');
  }
  $('season').selectedIndex=Math.floor(((new Date().getMonth()+1)%12)/3);
  function arrange(ids){
    const order=['Tops','Jackets','Trousers','Shoes','Accessories','Cologne'];
    ids.sort((a,b)=>order.indexOf(item(a).category)-order.indexOf(item(b).category));
    // Place tops above trousers and shoes, with extra layers and accessories alongside.
    const main=['Tops','Trousers','Shoes'].map(cat=>ids.find(key=>item(key).category===cat)).filter(Boolean);
    const extra=ids.filter(key=>!main.includes(key));
    if(main.length>=2 && extra.length<=5){
      return ids.map(id=>{
        const primary=main.includes(id),column=primary?main:extra;
        return {id,x:extra.length?(primary ? .29:.76):.5,y:(column.indexOf(id)+.5)/column.length,
          size:Math.min(extra.length?(primary ? .49:.39):.8,1.16/column.length),
          angle:0,lock:doc?.pieces.find(t=>t.id===id)?.lock||false};
      });
    }
    const cols=ids.length===1?1:ids.length<=8?2:3,rows=Math.ceil(ids.length/cols);
    return ids.map((id,k)=>({id,x:(k%cols+.5)/cols,y:(Math.floor(k/cols)+.5)/rows,size:Math.min(.86/cols,1.08/rows),angle:0,lock:doc?.pieces.find(t=>t.id===id)?.lock||false}));
  }
  function photo(id){
    const src=item(id).image;
    if(cache.get(id)?.src!==src){const im=new Image();im.onload=()=>draw(board,doc,true);im.src=src;cache.set(id,im);}
    return cache.get(id);
  }
  function draw(canvas,d,focus=false){
    const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    g.fillStyle=d.bg;g.fillRect(0,0,w,h);
    for(const t of d.pieces){
      if(!item(t.id))continue;
      const im=photo(t.id);if(!im.naturalWidth)continue;
      const ratio=w*t.size/Math.max(im.width,im.height),a=im.width*ratio,b=im.height*ratio;
      g.save();g.translate(w*t.x,h*t.y);g.rotate(t.angle*Math.PI/180);
      g.drawImage(im,-a/2,-b/2,a,b);
      if(focus&&t.id===selected){g.strokeStyle='#3269da';g.lineWidth=4;g.setLineDash([12,8]);g.strokeRect(-a/2,-b/2,a,b);}
      g.restore();
    }
  }
  const autosaveKey='clueless-autosave';
  function auto(){
    try{
      if(!doc.pieces.length)localStorage.removeItem(autosaveKey);
      else localStorage.setItem(autosaveKey,JSON.stringify({id:editing,name:$('lookName').value,notes:$('memo').value,layout:doc,prefs:pref()}));
    }catch{notify('Autosave unavailable. Save a draft manually.');}
  }
  $('lookName').oninput=$('memo').oninput=auto;
  board.onkeydown=e=>{
    const t=chosen();if(!t||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();checkpoint();const k=['ArrowLeft','ArrowRight'].includes(e.key)?'x':'y';
    t[k]=Math.max(0,Math.min(1,t[k]+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1)*(e.shiftKey?.05:.01)));paint();
  };
  function checkpoint(){generated=false;past.push(structuredClone(doc));if(past.length>60)past.shift();future=[];}
  function rack(){
    const list=state.items.filter(i=>$('rackCat').value==='All'||$('rackCat').value===i.category);
    $('rack').innerHTML=list.map(i=>'<button data-add="'+i.id+'" '+(doc.pieces.some(t=>t.id===i.id)?'disabled':'')+'><img loading="lazy" alt="" src="'+esc(i.image)+'">'+esc(i.name)+'</button>').join('')||'No items in this category.';
  }
  function paint(){
    doc.pieces=doc.pieces.filter(t=>item(t.id));
    if(!chosen())selected=doc.pieces.at(-1)?.id;
    const t=chosen(),list=items(),s=grade(list,pref());
    $('ground').value=doc.bg;$('undo').disabled=!past.length;$('redo').disabled=!future.length;
    $('selectedTools').hidden=!t;
    if(t){$('scale').value=t.size*100;$('angle').value=t.angle;}
    $('parts').innerHTML=doc.pieces.map(q=>'<div class="part"><button aria-pressed="'+(q.id===selected)+'" data-select="'+q.id+'">'+esc(item(q.id).name)+'</button><button data-lock="'+q.id+'" aria-pressed="'+q.lock+'">'+(q.lock?'Unlock':'Lock')+'</button></div>').join('');
    $('score').textContent=t?s.score+'% match':'Choose pieces or generate a look';
    $('breakdown').textContent=t?'Colour '+Math.round(100*s.colour)+' · Occasion '+Math.round(100*s.event)+' · Style '+Math.round(100*s.style):'';
    for(const k of ['png','share','saveLook','arrange','draft'])$(k).disabled=!t;
    rack();draw(board,doc,true);auto();
  }
  function open(o){generated=false;
    doc={pieces:[],bg:'#edece4'};editing=o?.id;selected=null;past=[];future=[];
    if(o)doc=structuredClone(o.layout||{pieces:arrange(o.itemIds.filter(item)),bg:doc.bg});
    if(o?.prefs){const p=o.prefs;$('occasion').value=p.event;$('stylePref').value=p.style;$('season').value=p.season;$('layers').value=p.layers;$('forgot').checked=p.forgot;$('avoid').checked=p.avoid;}
    $('lookName').value=o?.name||'';$('memo').value=o?.notes||'';$('reason').textContent='';
    $('saveLook').textContent=o&&!o.draft?'Update outfit':'Save outfit';paint();
  }
  function roll(){
    if(!state.items.length){notify('Upload clothing first.');return;}
    if(editing && !state.outfits.find(o=>o.id===editing)?.draft){
      editing=null;$('saveLook').textContent='Save outfit';$('lookName').value='';$('memo').value='';
    }
    const old=signature(items().map(i=>i.id)),p=pref();
    const list=suggest(state,p,doc.pieces.filter(t=>t.lock).map(t=>item(t.id)),old);
    const ids=list.map(i=>i.id),sig=signature(ids);
    checkpoint();doc.pieces=arrange(ids);generated=true;
    const scent=list.find(i=>i.category==='Cologne');
    const fallback=list.filter(i=>seasonal(i,p.season)<0).map(i=>i.name);
    $('reason').textContent=p.season+' · '+layerMode(p)+'. '+(fallback.length?'Outside season (locked or no alternative): '+fallback.join(', ')+'. ':'')+(sig===old?'No other match. Try different filters or unlock a piece. ':p.avoid&&state.history.includes(sig)?'Reusing a recent combination. ':'')+(scent?'Cologne for '+p.season.toLowerCase()+' · '+scent.name+' ('+(scent.scent||'Any')+')':'');
    state.history=[sig,...state.history.filter(x=>x!==sig)].slice(0,10);save();paint();
  }
  $('roll').onclick=roll;$('rackCat').onchange=rack;
  for(const id of ['occasion','stylePref','season','layers','avoid','forgot'])$(id).onchange=()=>{
    if(generated&&!editing){roll();return;}
    $('reason').textContent='Press Generate outfit to apply these filters.';paint();
  };
  $('rack').onclick=e=>{const id=e.target.closest('button')?.dataset.add;if(!id)return;checkpoint();selected=id;doc.pieces.push({id,x:.5,y:.5,size:.43,angle:0,lock:false});paint();};
  $('parts').onclick=e=>{const d=e.target.dataset;if(d.select)selected=d.select;else if(d.lock){const live=generated;checkpoint();generated=live;const t=doc.pieces.find(q=>q.id===d.lock);t.lock=!t.lock;}paint();};
  $('arrange').onclick=()=>{checkpoint();doc.pieces=arrange(items().map(i=>i.id));paint();};
  for(const [k,step] of [['back',-1],['front',1],['drop',0]])$(k).onclick=()=>{
    const n=doc.pieces.indexOf(chosen());if(n<0)return;checkpoint();
    const [t]=doc.pieces.splice(n,1);if(step)doc.pieces.splice(Math.max(0,n+step),0,t);paint();
  };
  for(const [k,a,b] of [['undo',()=>past,()=>future],['redo',()=>future,()=>past]])$(k).onclick=()=>{if(!a().length)return;generated=false;b().push(doc);doc=a().pop();paint();};
  for(const k of ['scale','angle','ground']){
    let before;
    $(k).oninput=()=>{if(!before){checkpoint();before=true;}
      if(k==='ground')doc.bg=$(k).value;else if(chosen())chosen()[k==='scale'?'size':'angle']=+$(k).value/(k==='scale'?100:1);
      draw(board,doc,true);
    };
    $(k).onchange=()=>{before=false;paint();};
  }
  function pos(e){const b=board.getBoundingClientRect();return [(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height];}
  board.onpointerdown=e=>{
    if(!e.isPrimary)return;
    const [x,y]=pos(e),t=[...doc.pieces].reverse().find(q=>{
      const im=photo(q.id),a=q.angle*Math.PI/180,u=x-q.x,v=(y-q.y)*1.25,r=q.size/Math.max(im.width,im.height);
      return Math.abs(u*Math.cos(a)+v*Math.sin(a))<=im.width*r/2&&Math.abs(v*Math.cos(a)-u*Math.sin(a))<=im.height*r/2;
    });
    if(!t)return;
    selected=t.id;checkpoint();drag={t,x:x-t.x,y:y-t.y};board.setPointerCapture(e.pointerId);draw(board,doc,true);
  };
  board.onpointermove=e=>{
    if(!drag||!e.isPrimary)return;
    const [x,y]=pos(e);
    for(const [k,v] of [['x',x-drag.x],['y',y-drag.y]]){
      const target=[.5,.25,.75,...doc.pieces.filter(t=>t!==drag.t).map(t=>t[k])].find(n=>Math.abs(n-v)<.018);
      drag.t[k]=Math.max(0,Math.min(1,$('snap').checked&&target!=null?target:v));
    }draw(board,doc,true);
  };
  board.onlostpointercapture=()=>{drag=null;paint();};
  async function output(share){
    const d=structuredClone(doc),c=document.createElement('canvas');c.width=2400;c.height=3000;
    try{
      await Promise.all(d.pieces.map(t=>photo(t.id).decode()));draw(c,d);
      const blob=await new Promise(res=>c.toBlob(res,'image/png'));if(!blob)throw Error();
      const file=new File([blob],'clueless.png',{type:'image/png'});
      if(share&&navigator.canShare?.({files:[file]})){
        try{await navigator.share({files:[file],title:$('lookName').value});return;}catch(e){if(e.name==='AbortError')return;}
      }
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      if(share)notify('Share unavailable here. PNG downloaded for sharing.');
    }catch{notify('Could not export. Check your images and try again.');}
  }
  $('png').onclick=()=>output(false);$('share').onclick=()=>output(true);
  async function store(draft){
    const old=state.outfits.find(o=>o.id===editing),reuse=old&&(!draft||old.draft);
    const o={...(reuse?old:{id:uid(),createdAt:Date.now(),favorite:false}),itemIds:items().map(i=>i.id),name:$('lookName').value.trim()||(draft?'Draft':'Outfit')+' '+(state.outfits.length+1),notes:$('memo').value,draft,layout:structuredClone(doc),prefs:pref()};
    if(reuse)state.outfits[state.outfits.indexOf(old)]=o;else state.outfits.push(o);
    $('saveLook').disabled=$('draft').disabled=true;
    if(await save()){open();refresh();nav('outfits');notify(draft?'Draft saved':'Outfit saved');}else{if(reuse)state.outfits[state.outfits.indexOf(o)]=old;else state.outfits.pop();paint();}
  }
  $('saveLook').onclick=()=>store(false);$('draft').onclick=()=>store(true);
  $('fresh').onclick=async()=>{if(!doc.pieces.length||await ask('Clear the canvas? Save a draft first to keep unsaved changes.'))open();};
  let resume;
  try{resume=JSON.parse(localStorage.getItem(autosaveKey));}catch{}
  if(resume?.layout?.pieces?.every(t=>item(t.id)))open(resume);else open();
  return {open,paint,roll,async start(){
    if(doc.pieces.length&&!editing&&!await ask('Start a new canvas? Unsaved changes will be lost.'))return false;
    open();return true;
  },preview:async(c,o)=>{if(!o.layout)return;await Promise.all(o.itemIds.filter(item).map(id=>photo(id).decode()));draw(c,o.layout);},removed:id=>{doc.pieces=doc.pieces.filter(t=>t.id!==id);past=[];future=[];cache.delete(id);paint();}};
}
