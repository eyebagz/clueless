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
function setupTransfer(state,api,commit){
  const server=!!window.cluelessServer;
  if(location.pathname.endsWith('/pin.html')){
    history.replaceState(null,'','./index.html');
    const open=()=>{if(!Q('settings').open) Q('settings').showModal();};
    if(consent.open)consent.addEventListener('close',open,{once:true});
    else open();
  }
  const note=text=>Q('pinNote').textContent=text;
  const show=(id,visible)=>{Q(id).hidden=!visible;};
  let direct,controller;
  const errors={
    '401':'Pair this sending device under Private sync first. The receiving device only needs the PIN.',
    '403':'Incorrect PIN. Check the digits on your sending device.',
    '410':'PIN expired, cancelled or already used. Create another PIN on the sending device.',
    '413':'This transfer exceeds the 64 MB limit.',
    '429':'Too many attempts. Wait a minute and try again.',
    sync:'Finish private sync or resolve the conflict before importing.',
    save:'Could not save. Check free space and reload.',
    insecure:'Open CLUELESS over HTTPS or localhost. Plain HTTP over Wi-Fi does not support this transfer.',
    size:'This collection exceeds the 64 MB direct transfer limit.',
    empty:'Save clothing or an outfit before creating a PIN.',
    code:'Check the PIN length and try again.',
    network:'Could not connect. Keep both devices online and try another network.',
    missing:'PIN unavailable. Check the digits and keep the sending device open.',
    cancel:'Transfer cancelled.',
    timeout:'Connection timed out. Keep both screens awake and retry on the same Wi-Fi.',
    invalid:'This collection could not be validated. Nothing was imported.'
  };
  let active=null,timer,preview=null,working=false;
  Q('transferIntro').textContent=server?
    'Send clothes, photos, saved looks and drafts to another device on this server. Only the sender needs to be paired.':
    'Create a PIN here to send clothes, photos, saved outfits and drafts. Enter it on your other device within 10 minutes. Keep both screens open and online.';
  Q('sendPin').textContent='Create PIN';
  Q('usePin').textContent='Enter PIN';
  Q('digits').placeholder=server?'0000 0000':'0000 0000 0000';
  Q('abortReceive').onclick=()=>controller?.abort();
  async function run(fn){
    if(working)return;
    working=true;
    const buttons=Q('transferPanel').querySelectorAll('button:not(#abortReceive)');
    buttons.forEach(b=>b.disabled=true);
    try{await fn();}catch(e){note(errors[e.message]||'Transfer failed. Check your connection and try again.');}
    finally{show('abortReceive',false);controller=null;working=false;buttons.forEach(b=>b.disabled=false);}
  }
  function clearCode(){
    clearInterval(timer);direct?.stop();direct=null;active=null;show('pinCard',false);Q('pinCode').textContent='';
  }
  function displayCode(pin){
    Q('pinCode').textContent=pin.match(/.{4}/g).join(' ');
    show('pinCard',true);Q('cancelPin').textContent='Cancel transfer';
  }
  Q('sendPin').onclick=()=>run(async()=>{
    if(!state.items.length&&!state.outfits.length)throw Error('empty');
    if(active&&!await ask('Replace the active PIN with a new one?'))return;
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
      clearCode();note('Connecting devices…');
      direct=await directTransfer.send(data,note,msg=>{clearCode();note(msg);});
      active=true;displayCode(direct.pin);
      const end=Date.now()+600000;
      function tick(){
        const s=Math.max(0,Math.ceil((end-Date.now())/1000));
        if(!s){clearCode();note('PIN expired.');return;}
        Q('expiry').textContent='Expires in '+Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
      }
      tick();timer=setInterval(tick,1000);
      note('Leave this screen open. On the other device choose Enter PIN, then Preview transfer.');
    }
  });
  Q('cancelPin').onclick=()=>run(async()=>{
    if(server&&active)await api('transfer','DELETE',{id:active});
    clearCode();note('Transfer cancelled.');
  });
  Q('usePin').onclick=()=>{if(active){note('Cancel the outgoing PIN before receiving.');return;}show('receiveForm',true);note('');Q('digits').focus();};
  Q('receiveForm').onsubmit=e=>{
    e.preventDefault();run(async()=>{
      const pin=Q('digits').value.replace(/[\s-]/g,'');
      if(!/^\d+$/.test(pin)||pin.length!==(server?8:12))throw Error('code');
      note('Checking transfer…');
      let data;
      if(server)data=(await api('transfer/receive','POST',{pin})).data;
      else{
        controller=new AbortController();show('abortReceive',true);
        data=await directTransfer.receive(pin,note,controller.signal);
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
