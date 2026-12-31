'use strict';
// Keep the destination wishlist and settings. Identical IDs represent the same record.
function combineClosets(state,incoming,replace){
  const added=(list,other)=>{
    if(replace)return other;
    const existing=new Set(list.map(i=>i.id));
    return list.concat(other.filter(i=>!existing.has(i.id)));
  };
  return {items:added(state.items,incoming.items),outfits:added(state.outfits,incoming.outfits),history:replace?[]:state.history};
}
async function bundleKey(pin,salt){
  const source=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},source,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
function setupTransfer(state,api,commit){
  const server=!!window.cluelessServer;
  const note=text=>Q('pinNote').textContent=text;
  const show=(id,visible)=>{Q(id).hidden=!visible;};
  const random=n=>crypto.getRandomValues(new Uint8Array(n));
  const errors={
    '401':'Pair this sending device under Private sync first. The receiving device only needs the PIN.',
    '403':'Incorrect PIN. Check the digits on your sending device.',
    '410':'PIN expired, cancelled or already used. Create another PIN on the sending device.',
    '413':'This transfer exceeds 64 MB. Use Export backup instead.',
    '429':'Too many attempts. Wait a minute and try again.',
    sync:'Finish private sync or resolve the conflict before importing.',
    save:'Could not save. Check free space and reload.',
    insecure:'Use HTTPS or localhost for encrypted transfers. Export backup is also available.',
    size:'This collection is too large. Use Export backup instead.',
    empty:'Save clothing or an outfit before creating a PIN.',
    code:'Check the PIN length and try again.',
    file:'Choose your .clueless transfer file first.',
    decrypt:'Wrong PIN or unreadable file. Check that the PIN and file belong together.',
    invalid:'This collection could not be validated. Nothing was imported.'
  };
  let active=null,timer,preview=null,working=false;
  Q('transferIntro').textContent=server?
    'Send clothes, photos, saved looks and drafts to another device on this server. Only the sender needs to be paired.':
    'This site runs without a transfer server. Send a locked file and its PIN separately to your other device. Includes clothing photos, outfits and drafts.';
  Q('sendPin').textContent=server?'Create PIN':'Save locked file';
  Q('usePin').textContent=server?'Enter PIN':'Open locked file';
  Q('digits').placeholder=server?'0000 0000':'0000 0000 0000';
  show('pickBundle',!server);
  Q('bundle').onchange=()=>note(Q('bundle').files[0]?.name||'');
  async function run(fn){
    if(working)return;
    working=true;
    const buttons=Q('transferPanel').querySelectorAll('button');
    buttons.forEach(b=>b.disabled=true);
    try{await fn();}catch(e){note(errors[e.message]||'Transfer failed. Check your connection and try again.');}
    finally{working=false;buttons.forEach(b=>b.disabled=false);}
  }
  function clearCode(){
    clearInterval(timer);active=null;show('pinCard',false);Q('pinCode').textContent='';
  }
  function displayCode(pin){
    Q('pinCode').textContent=pin.match(/.{4}/g).join(' ');
    show('pinCard',true);Q('cancelPin').textContent=server?'Cancel transfer':'Hide PIN';
  }
  Q('sendPin').onclick=()=>run(async()=>{
    if(!state.items.length&&!state.outfits.length)throw Error('empty');
    if(active&&!await ask('Replace the active PIN with a new one?'))return;
    if(!server&&Q('pinCode').textContent&&!await ask('Have you recorded your previous PIN? A new file will have a different PIN.'))return;
    const data={items:state.items,outfits:state.outfits};
    show('receiveForm',false);note('Preparing transfer…');
    if(server){
      const r=await api('transfer','POST',data);
      clearCode();active=r.id;displayCode(r.pin);
      const end=Date.now()+r.seconds*1000;
      function tick(){
        const left=Math.ceil((end-Date.now())/1000);
        if(left<=0){clearCode();note('PIN expired.');return;}
        Q('expiry').textContent='Expires in '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
      }
      tick();let count=0;
      timer=setInterval(async()=>{
        tick();if(!active||++count%5)return;
        const previous=active;
        try{const result=await api('transfer');if(active===previous&&result.id!==previous){clearCode();note('PIN used or no longer active.');}}catch{}
      },1000);
      note('On your other device, open Settings & backups → Enter PIN. Anyone with this code can download this copy once.');
    }else{
      if(!crypto.subtle)throw Error('insecure');
      const pin=Array.from(random(6),n=>n.toString(16).padStart(2,'0')).join('');
      const digits=(BigInt('0x'+pin)%1000000000000n).toString().padStart(12,'0');
      const salt=random(16),iv=random(12),bytes=new TextEncoder().encode(JSON.stringify(data));
      if(bytes.length>100*1024*1024)throw Error('size');
      const sealed=await crypto.subtle.encrypt({name:'AES-GCM',iv},await bundleKey(digits,salt),bytes);
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob(['CL01',salt,iv,sealed],{type:'application/octet-stream'}));
      a.download='CLUELESS-'+Date.now()+'.clueless';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
      displayCode(digits);Q('expiry').textContent='Keep this PIN. It cannot be recovered.';
      note('Move the downloaded file to your other device. Choose Open locked file there. This file and PIN remain reusable.');
    }
  });
  Q('cancelPin').onclick=()=>run(async()=>{
    if(active)await api('transfer','DELETE',{id:active});
    clearCode();note(server?'Transfer cancelled.':'PIN hidden. The saved file is unchanged.');
  });
  Q('usePin').onclick=()=>{show('receiveForm',true);note('');Q('digits').focus();};
  Q('receiveForm').onsubmit=e=>{
    e.preventDefault();run(async()=>{
      const pin=Q('digits').value.replace(/[\s-]/g,'');
      if(!/^\d+$/.test(pin)||pin.length!==(server?8:12))throw Error('code');
      note('Checking transfer…');
      let data;
      if(server)data=(await api('transfer/receive','POST',{pin})).data;
      else{
        if(!crypto.subtle)throw Error('insecure');
        const file=Q('bundle').files[0];if(!file)throw Error('file');
        if(file.size>100*1024*1024+48)throw Error('size');
        try{
          const b=new Uint8Array(await file.arrayBuffer());
          if(new TextDecoder().decode(b.slice(0,4))!=='CL01')throw Error();
          const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(20,32)},await bundleKey(pin,b.slice(4,20)),b.subarray(32));
          data=JSON.parse(new TextDecoder().decode(plain));
        }catch{throw Error('decrypt');}
      }
      try{
        checkArchive({...data,history:[],wishlist:[]});
        for(const i of data.items){const img=new Image();img.src=i.image;await img.decode();if(img.width*img.height>25000000)throw Error();}
      }catch{throw Error('invalid');}
      preview=data;Q('receiveForm').reset();show('receiveForm',false);show('transferActions',false);show('review',true);
      const merged=combineClosets(state,data,false);
      const count=(n,word)=>n+' '+word+(n===1?'':'s');
      Q('summaryPin').textContent='Received '+count(data.items.length,'item')+' and '+count(data.outfits.length,'look')+'. Adding will bring in '+count(merged.items.length-state.items.length,'new item')+' and '+count(merged.outfits.length-state.outfits.length,'new look')+'.';
      note('Adding keeps your local versions of matching IDs. Your wishlist stays on this device. Save unfinished Studio work as a draft before importing.');
    });
  };
  Q('discardPin').onclick=()=>{preview=null;show('review',false);show('transferActions',true);note('Nothing imported.');};
  for(const k of ['mergePin','replacePin'])Q(k).onclick=()=>run(async()=>{
    if(!preview)return;
    const replace=k==='replacePin';
    if(!await ask((replace?'Replace all clothing, outfits and drafts on this device?':'Add new pieces and looks to this device?')+' The app will reload. Any unsaved canvas will be cleared.'+(localStorage.getItem('clueless-sync')?' Changes will also sync to paired devices.':'')))return;
    note('Saving closet…');await commit(combineClosets(state,preview,replace));
  });
}
