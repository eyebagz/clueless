// Remove connected background pixels without touching enclosed clothing details.
function cluelessMask(data, w, h, tolerance, point) {
  const n = w*h, queue = new Int32Array(n), seen = new Uint8Array(n);
  const output = new Uint8ClampedArray(data);
  const edge = [];
  for(let x=0;x<w;x++) edge.push(x,n-w+x);
  for(let y=1;y<h-1;y++) edge.push(y*w,y*w+w-1);
  const colour = i => [data[i*4],data[i*4+1],data[i*4+2]];
  const distance = (i,c) => Math.max(Math.abs(data[4*i]-c[0]),
    Math.abs(data[4*i+1]-c[1]),Math.abs(data[4*i+2]-c[2]));
  let bg;
  if(point!=null) bg=colour(point);
  else {
    // Median edge colour resists isolated garment edges and camera noise.
    bg=[0,1,2].map(k=>edge.map(i=>data[4*i+k]).sort((a,b)=>a-b)[edge.length>>1]);
  }
  let head=0,tail=0,removed=0;
  function visit(i){
    if(seen[i]) return;
    seen[i]=1;
    const d=distance(i,bg);
    if(d>tolerance+10) return;
    const a=4*i+3;
    output[a]=Math.round(data[a]*Math.max(0,(d-tolerance)/10));
    if(d<=tolerance){queue[tail++]=i;removed++;}
  }
  edge.forEach(visit);
  if(point!=null) visit(point);
  while(head<tail){
    const i=queue[head++];
    if(i%w) visit(i-1);
    if(i%w<w-1) visit(i+1);
    if(i>=w) visit(i-w);
    if(i<n-w) visit(i+w);
  }
  return {output, fraction:removed/n};
}

const palette={Black:'#19191c',Grey:'#808084',White:'#f8f8f6',Cream:'#f3e7cb',Beige:'#c9ac85',Brown:'#93402a',Red:'#cf232b',Burgundy:'#731831',Orange:'#ef7422',Yellow:'#f6d531',Olive:'#73753b',Green:'#108520',Forest:'#17432d',Teal:'#148885',Blue:'#245ecd',Navy:'#162957',Sky:'#87c9ed',Purple:'#8734ae',Pink:'#ffb5ca',Rose:'#e06488'};
function detect(frame){
  const bins=new Map(),d=frame.data;
  for(let i=0;i<d.length;i+=4*Math.max(1,Math.floor(d.length/90000))){
    if(d[i+3]<128)continue;
    const key=(d[i]>>5)*64+(d[i+1]>>5)*8+(d[i+2]>>5);
    const b=bins.get(key)||[0,0,0,0];b[3]++;
    for(let k=0;k<3;k++)b[k]+=d[i+k];
    bins.set(key,b);
  }
  const top=[...bins.values()].sort((a,b)=>b[3]-a[3])[0];
  if(!top)return '';
  const distance=hex=>[0,1,2].reduce((n,k)=>n+(parseInt(hex.slice(1+k*2,3+k*2),16)-top[k]/top[3])**2,0);
  return Object.keys(palette).sort((a,b)=>distance(palette[a])-distance(palette[b]))[0];
}
function cluelessUploader(form,items){
  const $=id=>form.querySelector('#'+id),file=$('itemImage'),c=$('imagePreview'),g=c.getContext('2d',{willReadFrequently:true});
  const submit=form.querySelector('[type=submit]'),toggle=$('removeBg'),range=$('tolerance'),colour=$('itemColour');
  let queue=[],index=0,src,point,strokes=[],active,token=0,hash,duplicate,manual=false,edit;
  const status=s=>$('photoStatus').textContent=s;
  function clear(){
    token++;$('uploadProgress').hidden=true;form.reset();file.value='';src=point=active=duplicate=null;strokes=[];manual=false;
    for(const k of ['imagePreview','brushes','cutoutTools','queue','subcategoryWrap','scentWrap'])$(k).hidden=true;
    $('duplicate').textContent='';$('swatch').style.background='transparent';submit.disabled=true;
    $('itemCategory').value='';$('itemSubcategory').value='';$('brush').onchange();
    status('Use a plain, contrasting background for best results.');
  }
  function reset(){queue=[];index=0;edit=null;clear();}
  function brush(s){
    const [x,y]=s.path[0];g.save();g.beginPath();g.moveTo(x,y);
    for(const p of s.path)g.lineTo(...p);
    g.lineTo(s.path.at(-1)[0]+.01,s.path.at(-1)[1]);g.lineCap=g.lineJoin='round';g.lineWidth=s.radius*2;
    if(s.erase)g.globalCompositeOperation='destination-out';
    else g.strokeStyle=g.createPattern(s.original,'no-repeat');
    g.stroke();g.restore();
  }
  function measure(){
    const frame=g.getImageData(0,0,c.width,c.height),name=detect(frame);
    if(!manual)colour.value=name;
    colour.oninput(false);submit.disabled=!name;
    if(!name)status('No visible pixels left. Undo a stroke or switch off removal.');
    $('unpaint').disabled=!strokes.length;
  }
  colour.oninput=e=>{if(e)manual=true;$('swatch').style.background=palette[colour.value]||'transparent';};
  function render(){
    if(!src)return;
    const frame=g.createImageData(c.width,c.height);
    if(toggle.checked){
      const r=cluelessMask(src.data,c.width,c.height,+range.value,point);
      if(r.fraction>.995||!r.fraction){toggle.checked=false;status('No clear outline. Original shown. Tap the background or use Erase.');}
      else{frame.data.set(r.output);status('Chequered areas are transparent. Tap to sample a background colour or choose Erase.');}
    }else status('Automatic removal off. Manual strokes still apply.');
    g.putImageData(toggle.checked?frame:src,0,0);strokes.forEach(brush);
    $('strengthValue').textContent=range.value;measure();
  }
  $('brush').onchange=()=>{c.style.touchAction=$('brush').value==='Pick background'?'auto':'none';};
  const xy=e=>{const b=c.getBoundingClientRect();return [(e.clientX-b.left)*c.width/b.width,(e.clientY-b.top)*c.height/b.height];};
  let original;
  c.onpointerdown=e=>{
    if(!src||!e.isPrimary)return;
    const [x,y]=xy(e);
    if($('brush').value==='Pick background'){
      point=Math.floor(y)*c.width+Math.floor(x);toggle.checked=true;render();return;
    }
    c.setPointerCapture(e.pointerId);
    active={path:[[x,y]],radius:+$('radius').value*c.width/c.clientWidth,erase:$('brush').value==='Erase',original};
    strokes.push(active);brush(active);
  };
  c.onpointermove=e=>{if(active&&e.isPrimary){const p=xy(e);brush({...active,path:[active.path.at(-1),p]});active.path.push(p);}};
  c.onlostpointercapture=()=>{if(active){active=null;measure();}};
  $('unpaint').onclick=()=>{strokes.pop();render();};
  $('autoColour').onclick=()=>{point=null;range.value=34;toggle.checked=true;strokes=[];render();};
  range.oninput=()=>{toggle.checked=true;render();};toggle.onchange=render;
  async function load(){
    clear();const ticket=token,photo=queue[index];
    $('queue').hidden=queue.length<2;$('position').textContent='Photo '+(index+1)+' of '+queue.length;
    submit.textContent=index+1<queue.length?'Save & next':'Save item';
    const progress=$('uploadProgress');progress.hidden=false;progress.removeAttribute('value');
    status('Preparing photo…');
    try{
      if(photo){
        if(photo.size>12*1024*1024){progress.hidden=true;status('Photo exceeds 12 MB. Choose a smaller one or skip.');return;}
        const b=new Uint8Array(await photo.slice(0,12).arrayBuffer());
        if(ticket!==token)return;
        const sig=String.fromCharCode(...b);
        if(!((photo.type==='image/jpeg'&&b[0]===255&&b[1]===216&&b[2]===255)||(photo.type==='image/png'&&b[0]===137&&sig.slice(1,4)==='PNG')||(photo.type==='image/webp'&&sig.startsWith('RIFF')&&sig.endsWith('WEBP'))))throw Error();
      }
      const url=photo?URL.createObjectURL(photo):edit.image;
      const img=new Image();img.src=url;
      try{await img.decode();}finally{if(photo)URL.revokeObjectURL(url);}
      if(ticket!==token)return;
      if(img.width*img.height>50000000)throw Error();
      const ratio=Math.min(1,1200/Math.max(img.width,img.height));
      c.width=Math.max(1,Math.round(img.width*ratio));c.height=Math.max(1,Math.round(img.height*ratio));
      g.drawImage(img,0,0,c.width,c.height);src=g.getImageData(0,0,c.width,c.height);
      original=document.createElement('canvas');original.width=c.width;original.height=c.height;original.getContext('2d').putImageData(src,0,0);
      const thumb=document.createElement('canvas');thumb.width=thumb.height=24;thumb.getContext('2d').drawImage(c,0,0,24,24);
      hash=photo?thumb.toDataURL():edit.hash;
      duplicate=items.find(i=>i.id!==edit?.id&&hash&&i.hash===hash);
      $('duplicate').textContent=duplicate?'Possible duplicate of '+duplicate.name+'. Skip it or confirm when saving.':'';
      $('itemName').value=edit?.name??photo.name.replace(/\.[^.]+$/,'').slice(0,60);
      c.hidden=$('brushes').hidden=$('cutoutTools').hidden=false;
      toggle.checked=!edit&&!src.data.some((v,i)=>i%4===3&&v<250);
      render();
      progress.max=queue.length||1;progress.value=index+1;progress.hidden=queue.length<2;
      if(edit){
        $('itemCategory').value=edit.category;$('itemCategory').dispatchEvent(new Event('change'));
        for(const [k,v] of Object.entries({itemSubcategory:edit.subcategory,itemBrand:edit.brand,itemNotes:edit.notes,seasonTag:edit.seasonTag,eventTag:edit.eventTag,styleTag:edit.styleTag,scent:edit.scent}))if(v)$(k).value=v;
        for(const k of ['fit','material','pattern','thickness','formality','secondary','minTemp','maxTemp'])if(edit[k]!=null)$(k).value=edit[k];
        if(edit.colour){colour.value=edit.colour;colour.oninput(false);}
      }
    }catch{if(ticket===token){progress.hidden=true;status('Cannot read this image. Skip or choose another photo.');}}
  }
  function next(){if(++index<queue.length){load();form.scrollTop=0;}else form.closest('dialog').close();}
  const zone=file.closest('label');
  zone.ondragover=e=>{e.preventDefault();zone.classList.add('dragging');};
  zone.ondragleave=()=>zone.classList.remove('dragging');
  zone.ondrop=e=>{e.preventDefault();zone.ondragleave();if(e.dataTransfer.files.length){file.files=e.dataTransfer.files;file.onchange();dirty=true;}};
  form.closest('dialog').addEventListener('close',()=>{token++;queue=[];src=original=null;strokes=[];});
  $('crop').onclick=()=>{
    if(!src)return;
    const x=Math.floor(c.width*$('trimX').value/100),y=Math.floor(c.height*$('trimY').value/100);
    if(!x&&!y)return;
    const frame=g.getImageData(x,y,c.width-2*x,c.height-2*y);
    c.width=original.width=frame.width;c.height=original.height=frame.height;
    src=frame;original.getContext('2d').putImageData(src,0,0);strokes=[];point=null;toggle.checked=false;
    $('trimX').value=$('trimY').value=0;render();dirty=true;
  };
  file.onchange=()=>{if(file.files.length){queue=[...file.files];index=0;load();}};
  $('skip').onclick=next;
  return {start(item){reset();edit=item;file.closest('label').hidden=!!edit;if(edit)load();},next,
    get edit(){return edit;},get hash(){return hash;},get duplicate(){return duplicate;},
    image:()=>c.toDataURL('image/webp',.9)};
}
