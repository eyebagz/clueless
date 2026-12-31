function archiveStore(db,state){
  const note=t=>Q('dataNote').textContent=t;
  const read=key=>new Promise((resolve,reject)=>{
    const r=db.transaction('closet').objectStore('closet').get(key);
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
  });
  let busy=false,revision=state.revision||0,paired=false,locked=false;
  const save=(snapshot=state,remote=false)=>new Promise(resolve=>{
    const tx=db.transaction('closet','readwrite'),store=tx.objectStore('closet');
    const r=store.get('main');let stale=false;
    r.onsuccess=()=>{
      const prev=r.result;
      if((prev?.revision||0)!==revision){stale=true;tx.abort();return;}
      if(prev){store.put(prev,'previous');if(Date.now()-(prev.day||0)>86400000){store.put(prev,'daily');snapshot.day=Date.now();}}
      snapshot.updatedAt=Date.now();snapshot.revision=revision+1;
      if(!remote)snapshot.pending=true;
      store.put(snapshot,'main');
    };
    tx.oncomplete=()=>{
      revision=snapshot.revision;
      if(options.buzz&&!remote)navigator.vibrate?.(15);
      if(!remote)schedule();
      resolve(true);
    };
    tx.onabort=()=>{
      const msg=stale?'Another tab changed this closet. Reload before editing.':'Save failed. Export your work and free storage before reloading.';
      warn(msg);note(msg);resolve(false);
    };
  });
  async function replace(value,remote=false){
    checkArchive(value);
    if(!remote){value.serverVersion=state.serverVersion;value.pending=true;}
    if(await save(value,remote)){if(!remote)localStorage.removeItem('clueless-autosave');dirty=false;location.reload();}
  }
  Q('exportData').onclick=()=>{
    const blob=new Blob([JSON.stringify({format:'clueless-1',data:state})],{type:'application/json'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='clueless-'+new Date().toISOString().slice(0,10)+'.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);note('Keep the downloaded file private.');
  };
  Q('restore').onchange=async e=>{
    const f=e.target.files[0];if(!f)return;e.target.value='';
    try{
      if(f.size>100*1024*1024)throw Error();
      note('Checking backup…');const data=JSON.parse(await f.text());
      if(!['clueless-1',legacy.backup].includes(data.format))throw Error();
      const v=checkArchive(data.data);
      for(const i of v.items){const img=new Image();img.src=i.image;await img.decode();if(img.width*img.height>25000000)throw Error();}
      if(await ask('Replace this closet with '+v.items.length+' items and '+v.outfits.length+' outfits?'))await replace(v);else note('Import cancelled.');
    }catch{note('Invalid or unreadable backup. Use a CLUELESS JSON export up to 100 MB.');}
  };
  Q('settings').addEventListener('toggle',display);
  async function display(){
    const n=await navigator.storage?.estimate?.().catch(()=>null);
    Q('space').textContent=state.items.length+' items · '+state.outfits.length+' looks'+(n?' · '+(n.usage/1048576).toFixed(1)+' MB used by this site':'');
    Q('versions').replaceChildren();
    for(const [key,title] of [['previous','Previous save'],['daily','Daily backup']]){
      const data=await read(key);if(!data)continue;
      const b=document.createElement('button');b.textContent=title+' · '+new Date(data.updatedAt||Date.now()).toLocaleString();
      b.onclick=async()=>{if(await ask('Restore this version over the current closet?'))replace(data);};Q('versions').append(b);
    }
  }
  Q('settingsBtn').addEventListener('click',display);
  Q('wipe').onclick=async()=>{
    if(!await ask('Erase all local items, outfits, drafts and recovery copies? Export first. Server copies and downloaded files remain.'))return;
    if(!await ask('Permanently erase this device’s closet?'))return;
    if(busy){note('Wait for sync to finish, then try again.');return;}
    paired=false;clearTimeout(timer);
    localStorage.removeItem('clueless-v1');localStorage.removeItem('clueless-sync');localStorage.removeItem('clueless-autosave');
    const tx=db.transaction('closet','readwrite');tx.objectStore('closet').clear();
    tx.oncomplete=()=>location.reload();tx.onabort=()=>note('Could not clear storage.');
  };
  let timer;
  const say=t=>Q('syncNote').textContent=t;
  async function api(path,method='GET',payload){
    const r=await fetch('./api/'+path,{method,cache:'no-store',headers:{'Content-Type':'application/json'},body:payload?JSON.stringify(payload):undefined,signal:AbortSignal.timeout(30000)});
    if(!r.ok)throw Error(String(r.status));
    return r.json();
  }
  function schedule(){if(paired&&!locked){clearTimeout(timer);timer=setTimeout(()=>sync(),1500);}}
  async function sync(choice){
    if(Q('settings').open&&Q('transferPanel').open&&!Q('review').hidden)return;
    if(!paired||busy||!navigator.onLine||locked&&!choice)return;
    busy=true;
    try{
      const {version}=await api('status');
      if(version!==state.serverVersion&&!choice){
        if(version&&(state.pending||state.serverVersion==null&&(state.items.length||state.outfits.length||state.wishlist.length))){
          locked=true;Q('conflict').hidden=false;say('Both copies may differ. Export first, then choose which copy to keep.');Q('net').textContent='Sync conflict · open settings';return;
        }
        if(version)choice='pull';
        else if(state.serverVersion){locked=true;Q('conflict').hidden=false;say('The server is empty. Choose Use this device to upload your copy.');return;}
      }
      if(choice==='pull'){
        if(dirty||document.querySelector('#studioView.active')||Q('itemDialog').open||Q('wishDialog').open){say('Finish editing and leave Studio before downloading.');return;}
        const before=revision,r=await api('archive');if(revision!==before||dirty)return;
        if(!r.data){say('No server copy available.');return;}
        await replace({...r.data,serverVersion:r.version,pending:false},true);return;
      }
      if(choice==='push'||state.pending||!version){
        const before=revision,r=await api('archive','PUT',{version,data:state});
        state.serverVersion=r.version;state.pending=revision!==before;await save(state,true);
      }
      locked=false;Q('conflict').hidden=true;say('Synced '+new Date().toLocaleTimeString());net();
    }catch(e){
      say(e.message==='401'?'Pair again to continue.':'Sync failed. Check the connection and retry. The server limit is 64 MB.');
      Q('net').textContent='Sync paused · open settings';
      if(e.message==='401')paired=false;
    }finally{busy=false;}
  }
  Q('pair').onclick=async()=>{
    try{await api('pair','POST',{key:Q('key').value});paired=true;locked=false;localStorage.setItem('clueless-sync','yes');await sync();}
    catch{say('Pairing failed. Check the key and server.');}finally{Q('key').value='';}
  };
  for(const k of ['push','pull'])Q(k).onclick=async()=>{if(await ask('Replace the other copy? This cannot merge changes.'))sync(k);};
  Q('syncNow').onclick=()=>{if(!paired)say('Pair this device first.');else if(!navigator.onLine)say('Offline. Retry when connected.');else sync();};
  Q('disconnect').onclick=async()=>{paired=false;localStorage.removeItem('clueless-sync');try{await api('disconnect','POST');say('Disconnected.');}catch{say('Sync disabled. Reconnect to revoke the server session.');}};
  Q('purge').onclick=async()=>{if(await ask('Permanently remove all server records and backups and revoke every session?'))try{await api('archive','DELETE');paired=false;localStorage.removeItem('clueless-sync');say('Server copies erased. Local data retained.');}catch{say('Removal failed. Pair and try again.');}};
  if(window.cluelessServer){Q('syncPanel').hidden=false;paired=localStorage.getItem('clueless-sync')==='yes';if(paired)sync();}
  addEventListener('online',schedule);setInterval(()=>{if(!document.hidden&&paired&&!locked)sync();},45000);
  setupTransfer(state,api,async data=>{
    if(busy||locked)throw Error('sync');
    busy=true;
    try{
      const next={...state,...data,pending:true};
      checkArchive(next);
      if(!await save(next))throw Error('save');
      localStorage.removeItem('clueless-autosave');
      dirty=false;location.reload();
    }finally{busy=false;}
  });
  return save;
}
