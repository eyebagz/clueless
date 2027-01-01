function studio(state,save,refresh,notify,nav,uid,cats,esc){
  const $=id=>document.getElementById(id),board=$('board'),cache=new Map();
  let generated=false,doc,selected,editing,past=[],future=[],drag;
  const item=id=>state.items.find(i=>i.id===id);
  const chosen=()=>doc.pieces.find(t=>t.id===selected);
  const items=()=>doc.pieces.map(t=>item(t.id)).filter(Boolean);
  const filters=['mode','paletteMode','fitPref','bottomType'];
  let reference={};
  const pref=()=>({reference,temp:$('temperature').value===''?null:Number($('temperature').value),rain:$('rain').checked,...Object.fromEntries(filters.map(k=>[k,$(k).value])),event:$('occasion').value,style:$('stylePref').value,season:$('season').value,layers:$('layers').value,forgot:$('forgot').checked,avoid:$('avoid').checked});
  for(const [k,list] of Object.entries({bottomType:[...Object.keys(bottomRules),'Other'],occasion:Object.keys(occasions),stylePref:Object.keys(styles),eventTag:Object.keys(occasions),styleTag:Object.keys(styles),rackCat:cats})){
    $(k).innerHTML=[k==='rackCat'?'All':'Any',...list].map(v=>'<option>'+v+'</option>').join('');
  }
  $('season').selectedIndex=Math.floor(((new Date().getMonth()+1)%12)/3);
  // Positions are expressed in canvas widths on a 2:3 portrait sheet.
  function arrange(ids){
    const pieces=[],rest=ids.filter(item);
    function take(category){
      const n=rest.findIndex(id=>item(id).category===category);
      if(n>=0)return rest.splice(n,1)[0];
    }
    function place(id,x,y,w,h,angle=0,anchor=0){
      if(!id)return;
      pieces.push({id,x,y:y/1.5,size:Math.max(w,h),angle,lock:!!doc?.pieces.find(t=>t.id===id)?.lock,frame:[w,h,anchor]});
    }
    if(rest.length===1){place(rest[0],.5,.75,.86,1.04);return pieces;}
    const top=take('Tops'),coat=take('Jackets'),mid=take('Tops'),pants=take('Trousers'),shoes=take('Shoes');
    const upper=top||coat,back=top&&coat||mid,side=!!(back||rest.length);
    const x=side?.31:.5;
    if(upper||pants){
      const waist=upper&&pants?(back?.65:.64):upper?1.01:.2;
      if(pants)place(pants,x,waist-.035,side?.51:.62,shoes&&!side?.65:.79,0,-1);
      if(back)place(back,.69,.32,.58,.58);
      if(mid&&coat)place(mid,.485,.356,.54,.56);
      if(upper)place(upper,x,waist,side?.565:.68,side?.60:.62,0,1);
      if(shoes)place(shoes,side?.662:.5,side?1.304:1.355,side?.49:.46,side?.29:.22,-7);
    }else if(shoes)place(shoes,.5,1.13,.72,.5,-6);
    // Reserve the open side for small pieces, keeping bags larger than jewellery.
    const priority=id=>/bag|backpack/i.test(item(id).subcategory+' '+item(id).name)?2:item(id).category==='Cologne'?1:0;
    rest.sort((a,b)=>priority(a)-priority(b));
    const start=back?.63:.06,end=shoes?(upper||pants?1.145:.83):1.44;
    const cols=rest.length>4||(!upper&&!pants&&rest.length>1)?2:1;
    const weights=rest.map(id=>priority(id)===2?1.65:priority(id)?1.17:1);
    const rows=[];
    for(let i=0;i<rest.length;i+=cols)rows.push(Math.max(...weights.slice(i,i+cols)));
    const unit=(end-start)/rows.reduce((a,b)=>a+b,0);
    let y=start;
    rows.forEach((weight,r)=>{
      const row=rest.slice(r*cols,(r+1)*cols),height=unit*weight;
      row.forEach((id,k)=>{
        const i=item(id),small=/watch|jewellery|necklace|ring|earring/i.test(i.subcategory+' '+i.name);
        const width=((upper||pants) ? .407 : .92)/row.length;
        const cx=((upper||pants) ? .772 : .5)+(k-(row.length-1)/2)*width;
        const max=small?.195:priority(id)===2?.39:priority(id)?.235:.295;
        place(id,cx,y+height/2,Math.min(max,width*.94),Math.min(max,height*.91),small?12:i.category==='Cologne'?0:-3);
      });
      y+=height;
    });
    return pieces;
  }
  const crops=new WeakMap();
  function bounds(im,flat){
    const w=im.naturalWidth,h=im.naturalHeight;
    if(!flat)return [0,0,w,h];
    if(crops.has(im))return crops.get(im);
    const c=document.createElement('canvas'),s=Math.min(1,400/Math.max(w,h));
    const W=c.width=Math.max(1,Math.round(w*s)),H=c.height=Math.max(1,Math.round(h*s));
    const g=c.getContext('2d');g.drawImage(im,0,0,W,H);
    const pixels=g.getImageData(0,0,W,H).data;
    let l=W,r=0,t=H,b=0;
    for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(pixels[(y*W+x)*4+3]>18){
      l=Math.min(l,x);r=Math.max(r,x+1);t=Math.min(t,y);b=Math.max(b,y+1);
    }
    const rect=r>l?[l*w/W,t*h/H,(r-l)*w/W,(b-t)*h/H]:[0,0,w,h];
    crops.set(im,rect);return rect;
  }
  function fit(t,w,h){
    if(!Array.isArray(t.frame))return;
    const [mw,mh,anchor]=t.frame;
    delete t.frame;
    if(![mw,mh].every(n=>Number.isFinite(n)&&n>0&&n<=1.05)||![-1,0,1].includes(anchor))return;
    const scale=Math.min(mw/w,mh/h);
    t.size=Math.max(w,h)*scale;
    t.y=Math.max(0,Math.min(1,t.y-anchor*h*scale/3));
  }
  function photo(id){
    const src=item(id).image;
    if(cache.get(id)?.src!==src){const im=new Image();im.onload=()=>draw(board,doc,true);im.src=src;cache.set(id,im);}
    return cache.get(id);
  }
  function draw(canvas,d,focus=false){
    const height=Math.round(canvas.width*(d.flat?1.5:1.25));
    if(canvas.height!==height)canvas.height=height;
    const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    g.fillStyle=d.bg;g.fillRect(0,0,w,h);
    for(const t of d.pieces){
      if(!item(t.id))continue;
      const im=photo(t.id);if(!im.naturalWidth)continue;
      const rect=bounds(im,d.flat),iw=rect[2],ih=rect[3];
      fit(t,iw,ih);if(canvas===board&&selected===t.id)$('scale').value=t.size*100;
      const ratio=w*t.size/Math.max(iw,ih),a=iw*ratio,b=ih*ratio;
      g.save();g.translate(w*t.x,h*t.y);g.rotate(t.angle*Math.PI/180);
      g.drawImage(im,...rect,-a/2,-b/2,a,b);
      if(focus&&t.id===selected&&(drag||document.activeElement===board)){g.strokeStyle='#3269da';g.lineWidth=4;g.setLineDash([12,8]);g.strokeRect(-a/2,-b/2,a,b);}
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
  function checkpoint(){$("optionsGrid").hidden=true;generated=false;past.push(structuredClone(doc));doc.flow=false;if(past.length>60)past.shift();future=[];}
  function rack(){
    const list=state.items.filter(i=>$('rackCat').value==='All'||$('rackCat').value===i.category);
    $('rack').innerHTML=list.map(i=>'<button data-add="'+i.id+'" '+(doc.pieces.some(t=>t.id===i.id)?'disabled':'')+'><img loading="lazy" alt="" src="'+esc(i.image)+'">'+esc(i.name)+'</button>').join('')||'No items in this category.';
  }
  function paint(){
    doc.pieces=doc.pieces.filter(t=>item(t.id));
    if(!chosen())selected=doc.pieces.at(-1)?.id;
    const t=chosen(),list=items(),s=grade(list,pref(),memory(state));showRatings(list);
    $('ground').value=doc.bg;$('undo').disabled=!past.length;$('redo').disabled=!future.length;
    $('selectedTools').hidden=!t;
    if(t){$('scale').value=t.size*100;$('angle').value=t.angle;}
    $('parts').innerHTML=doc.pieces.map(q=>'<div class="part"><button aria-pressed="'+(q.id===selected)+'" data-select="'+q.id+'">'+esc(item(q.id).name)+'</button><button data-lock="'+q.id+'" aria-pressed="'+q.lock+'">'+(q.lock?'Unlock':'Lock')+'</button></div>').join('');
    $('score').textContent=t?s.score+'% match':'Choose pieces or generate a look';
    $('breakdown').textContent=t?'Colour '+Math.round(100*s.colour)+' · Occasion '+Math.round(100*s.event)+' · Style '+Math.round(100*s.style)+' · Fit '+Math.round(100*s.fit)+' · Weather '+Math.round(100*s.weather):'';
    for(const k of ['png','share','saveLook','arrange','mirror','draft'])$(k).disabled=!t;
    rack();draw(board,doc,true);auto();
  }
  function open(o){$("optionsGrid").hidden=true;generated=false;
    doc={pieces:[],bg:'#ffffff',flat:true,flow:true};editing=o?.id;selected=null;past=[];future=[];
    if(o)doc=structuredClone(o.layout||{pieces:arrange(o.itemIds.filter(item)),bg:doc.bg,flat:true});
    if(o)doc.flow=false;
    if(o?.prefs){const p=o.prefs;
      for(const k of filters)$(k).value=p[k]||$(k).options[0].value;
      $('temperature').value=p.temp??'';$('rain').checked=!!p.rain;
      reference=p.reference||{};$('clearRef').hidden=!Object.keys(reference).length;
      $('refNote').textContent=Object.values(reference).join(' / ')||'Sample colours from a flat lay.';
      $('occasion').value=p.event;$('stylePref').value=p.style;$('season').value=p.season;$('layers').value=p.layers;$('forgot').checked=p.forgot;$('avoid').checked=p.avoid;}
    $('lookName').value=o?.name||'';$('memo').value=o?.notes||'';$('reason').textContent='';
    $('saveLook').textContent=o&&!o.draft?'Update outfit':'Save outfit';paint();
  }
  function roll(){
    if(!state.items.length){notify('Upload clothing first.');return;}
    const p=pref(),old=keyOf(items());
    const {looks,warnings}=recommend(state,p,doc.pieces.filter(t=>t.lock).map(t=>item(t.id)).filter(Boolean),old);
    const grid=$('optionsGrid');
    grid.replaceChildren();grid.hidden=true;
    if(!looks.length){$('reason').textContent=warnings.join(' ')+' Previous canvas unchanged.';return;}
    if(editing&&!state.outfits.find(o=>o.id===editing)?.draft){
      editing=null;$('saveLook').textContent='Save outfit';$('lookName').value='';$('memo').value='';
    }
    function choose(c){
      checkpoint();doc.flat=true;doc.flow=true;doc.pieces=arrange(c.list.map(i=>i.id));generated=true;
      state.history=[c.sig,...state.history].slice(0,50);
      paint();save();
      grid.hidden=looks.length<2;
      Array.from(grid.children).forEach((b,k)=>b.setAttribute('aria-pressed',looks[k]===c));
      const pants=c.list.find(i=>i.category==='Trousers'),scent=c.list.find(i=>i.category==='Cologne');
      const outside=c.list.filter(i=>seasonal(i,p.season)<0).map(i=>i.name);
      $('reason').textContent=[p.season+' · '+layerMode(p)+'.',pants&&'Bottoms: '+pants.name+'.',
        c.g.colour>.87?'The colours work well together.':'',c.g.fit<.8?'Mixed patterns, fits or formality lower this score.':'',
        scent&&'Cologne: '+scent.name+'.',outside.length?'Outside the usual season: '+outside.join(', ')+'.':'',
        ...warnings,c.sig===old?'Same look. Try unlocking pieces or widening the filters.':''].filter(Boolean).join(' ');
    }
    looks.forEach((c,n)=>{
      const button=document.createElement('button'),canvas=document.createElement('canvas');
      canvas.width=240;canvas.height=360;
      button.append(canvas,['Top pick','Alternative','Explore'][n]+' · '+c.g.score+'%');
      button.onclick=()=>choose(c);grid.append(button);
      const layout={flat:true,bg:doc.bg,pieces:arrange(c.list.map(i=>i.id))};
      Promise.all(c.list.map(i=>photo(i.id).decode())).then(()=>draw(canvas,layout)).catch(()=>canvas.remove());
    });
    choose(looks[0]);
  }
  $('roll').onclick=roll;$('rackCat').onchange=rack;
  function updateFilters(){
    if(generated&&!editing){roll();return;}
    $('reason').textContent='Press Generate looks to apply these filters.';paint();
  }
  for(const id of ['occasion','stylePref','season','layers','avoid','forgot','temperature','rain',...filters])$(id).onchange=updateFilters;
  $('forecast').onclick=async()=>{
    const status=$('conditions');
    $('forecast').disabled=true;
    try{
      status.textContent='Checking local weather…';
      const {coords}=await new Promise((ok,fail)=>navigator.geolocation.getCurrentPosition(ok,fail,{timeout:10000}));
      const r=await fetch('https://api.open-meteo.com/v1/forecast?latitude='+coords.latitude.toFixed(1)+'&longitude='+coords.longitude.toFixed(1)+'&current=apparent_temperature,precipitation&daily=precipitation_probability_max&forecast_days=1&timezone=auto',{signal:AbortSignal.timeout(10000),credentials:'omit'});
      const {current,daily}=await r.json();
      if(!Number.isFinite(current.apparent_temperature))throw Error();
      $('temperature').value=Math.round(current.apparent_temperature);
      $('rain').checked=current.precipitation>0||daily.precipitation_probability_max[0]>=60;
      status.textContent='Using current feels-like temperature and rain forecast.';updateFilters();
    }catch{status.textContent='Weather unavailable. Set temperature and rain manually.';}
    finally{$('forecast').disabled=false;}
  };
  $('inspire').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;e.target.value='';
    try{
      const bitmap=await createImageBitmap(file),c=document.createElement('canvas');c.width=120;c.height=180;
      const ctx=c.getContext('2d');ctx.drawImage(bitmap,0,0,120,180);bitmap.close();
      const colours={};
      for(const [cat,y,h] of [['Tops',10,58],['Trousers',84,52],['Shoes',150,30]]){
        const f=ctx.getImageData(0,y,120,h),d=f.data;
        for(let j=0;j<d.length;j+=4)if(Math.min(d[j],d[j+1],d[j+2])>220)d[j+3]=0;
        const name=detect(f);if(name)colours[cat]=name;
      }
      reference=colours;$('clearRef').hidden=false;
      $('refNote').textContent=Object.entries(colours).map(([k,v])=>k+' · '+v).join(' / ')||'No clear colours found.';
      updateFilters();
    }catch{notify('Could not read this photo. Try a JPG or PNG.');}
  };
  $('clearRef').onclick=()=>{reference={};$('refNote').textContent='Photo colours cleared.';$('clearRef').hidden=true;updateFilters();};
  function showRatings(list){
    const opts=list.map(i=>'<option value="'+esc(i.id)+'">'+esc(i.name)+'</option>').join('');
    for(const id of ['pairA','pairB']){const v=$(id).value;$(id).innerHTML=opts;if(list.some(i=>i.id===v))$(id).value=v;}
    if(list.length>1&&$('pairA').value===$('pairB').value)$('pairB').selectedIndex=1;
    $('blockPair').disabled=list.length<2;
    $('unblock').innerHTML=(state.blocked||[]).map(([a,b],n)=>'<button data-unblock="'+n+'">Allow '+esc(item(a)?.name||'removed')+' + '+esc(item(b)?.name||'removed')+'</button>').join('');
    const rated=state.feedback?.find(f=>signature(f.ids)===keyOf(list));
    $('ratings').hidden=!list.length&&!state.blocked?.length;
    $('ratingStatus').textContent=rated?({2:'Loved',1:'Liked','-2':'Disliked · '+rated.reason})[rated.value]:'';
  }
  function rate(value,reason){
    const ids=items().map(i=>i.id);
    if(!ids.length)return;
    state.feedback=[{ids,value,reason},...(state.feedback||[]).filter(f=>signature(f.ids)!==signature(ids))].slice(0,100);
    paint();save();notify('Rating saved for future suggestions.');
  }
  $('ratings').onclick=e=>{
    const d=e.target.dataset;
    if(d.rate)rate(+d.rate,+d.rate<0?$('why').value:'Overall');
    if(d.unblock!=null){state.blocked.splice(+d.unblock,1);paint();save();}
  };
  $('blockPair').onclick=()=>{
    const pair=[$('pairA').value,$('pairB').value];if(pair[0]===pair[1])return notify('Choose two different pieces.');
    state.blocked??=[];
    if(state.blocked.length>=500)return notify('Remove an old rule first.');
    if(!state.blocked.some(a=>signature(a)===signature(pair)))state.blocked.push(pair);
    $('optionsGrid').hidden=true;paint();save();notify('This pair is excluded from future looks.');
  };
  $('resetTaste').onclick=async()=>{if(await ask('Clear all outfit ratings? Your blocked pairs will remain.')){state.feedback=[];paint();save();}};
  $('wearNow').onclick=()=>{
    const day=new Date().toDateString();
    if(!items().length)return;
    for(const i of items())if(i.lastWorn!==day){i.wears=(i.wears||0)+1;i.lastWorn=day;}
    if(state.feedback?.some(f=>signature(f.ids)===keyOf(items())&&f.value===2))save();
    else rate(1,'Worn');
    notify('Wear recorded for today.');
  };
  $('rack').onclick=e=>{const id=e.target.closest('button')?.dataset.add;if(!id)return;const flow=doc.flow;checkpoint();selected=id;
    if(flow){doc.flow=true;doc.pieces=arrange([...doc.pieces.map(t=>t.id),id]);}
    else doc.pieces.push({id,x:.5,y:.5,size:.43,angle:0,lock:false});
    paint();};
  $('parts').onclick=e=>{const d=e.target.dataset;if(d.select)selected=d.select;else if(d.lock){const live=generated,flow=doc.flow;checkpoint();generated=live;doc.flow=flow;const t=doc.pieces.find(q=>q.id===d.lock);t.lock=!t.lock;}paint();};
  $('mirror').onclick=()=>{checkpoint();for(const t of doc.pieces){t.x=1-t.x;t.angle=-t.angle;}paint();};
  $('arrange').onclick=()=>{checkpoint();doc.flat=true;doc.flow=true;doc.pieces=arrange(items().map(i=>i.id));paint();};
  for(const [k,step] of [['back',-1],['front',1],['drop',0]])$(k).onclick=()=>{
    const n=doc.pieces.indexOf(chosen());if(n<0)return;checkpoint();
    const [t]=doc.pieces.splice(n,1);if(step)doc.pieces.splice(Math.max(0,n+step),0,t);paint();
  };
  for(const [k,a,b] of [['undo',()=>past,()=>future],['redo',()=>future,()=>past]])$(k).onclick=()=>{if(!a().length)return;$('optionsGrid').hidden=true;generated=false;b().push(doc);doc=a().pop();paint();};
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
      const im=photo(q.id);if(!im.naturalWidth)return false;
      const [,,iw,ih]=bounds(im,doc.flat),a=q.angle*Math.PI/180,u=x-q.x,v=(y-q.y)*board.height/board.width,r=q.size/Math.max(iw,ih);
      return Math.abs(u*Math.cos(a)+v*Math.sin(a))<=iw*r/2&&Math.abs(v*Math.cos(a)-u*Math.sin(a))<=ih*r/2;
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
  return {open,paint,roll,styleItem(id){doc.pieces=[{id,x:.5,y:.5,size:.5,angle:0,lock:true}];paint();roll();},async start(){
    if(doc.pieces.length&&!editing&&!await ask('Start a new canvas? Unsaved changes will be lost.'))return false;
    open();return true;
  },preview:async(c,o)=>{const ids=o.itemIds.filter(item);await Promise.all(ids.map(id=>photo(id).decode()));draw(c,o.layout||{flat:true,bg:'#ffffff',pieces:arrange(ids)});},removed:id=>{$("optionsGrid").hidden=true;doc.pieces=doc.pieces.filter(t=>t.id!==id);past=[];future=[];cache.delete(id);paint();}};
}
