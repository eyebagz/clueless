'use strict';
// The public broker sees an opaque room name. The other derived key stays on the devices.
const directTransfer=(()=>{
  const bytes=n=>crypto.getRandomValues(new Uint8Array(n));
  const hex=b=>Array.from(b,n=>n.toString(16).padStart(2,'0')).join('');
  const enc=new TextEncoder(),dec=new TextDecoder(),limit=64*1024*1024;
  function code(){
    let pin='';
    while(pin.length<12){const n=bytes(1)[0];if(n<250)pin+=n%10;}
    return pin;
  }
  async function credentials(pin){
    if(!window.isSecureContext||!crypto.subtle)throw Error('insecure');
    const raw=await crypto.subtle.importKey('raw',enc.encode(pin),'PBKDF2',false,['deriveBits']);
    const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode('CLUELESS transfer v2'),iterations:600000},raw,512);
    return {room:'cl-'+hex(new Uint8Array(bits,0,24)),key:await crypto.subtle.importKey('raw',bits.slice(32),'AES-GCM',false,['encrypt','decrypt'])};
  }
  async function seal(key,message){
    const iv=bytes(12),data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,message);
    const result=new Uint8Array(12+data.byteLength);result.set(iv);result.set(new Uint8Array(data),12);return result;
  }
  function unlock(key,data){return crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12)},key,data.slice(12));}
  function connect(id){
    return new Promise((resolve,reject)=>{
      const peer=new Peer(id,{debug:0});
      const fail=()=>{clearTimeout(timer);peer.destroy();reject(Error('network'));};
      const timer=setTimeout(fail,18000);
      peer.once('error',fail);peer.once('open',()=>{clearTimeout(timer);peer.off('error',fail);resolve(peer);});
    });
  }
  async function send(data,notify,finish){
    const pin=code(),{room,key}=await credentials(pin);
    const plain=enc.encode(JSON.stringify(data));if(plain.length>limit)throw Error('size');
    const payload=await seal(key,plain),peer=await connect(room);
    let done=false,channel=null,started=false,deadline=Date.now()+600000;
    function end(msg){
      if(done)return;done=true;clearTimeout(timer);peer.destroy();if(msg)finish(msg);
    }
    const timer=setTimeout(()=>end('PIN expired. Create another PIN.'),600000);
    peer.on('error',()=>end('Connection interrupted. Create another PIN.'));
    peer.on('disconnected',()=>{if(!started)end('Connection interrupted. Create another PIN.');});
    peer.on('connection',c=>{
      if(done||channel||Date.now()>=deadline||c.serialization!=='raw'){c.close();return;}
      channel=c;
      const challenge=hex(bytes(16));
      const timeout=setTimeout(()=>{if(!started&&channel===c){channel=null;c.close();}},15000);
      c.on('open',()=>c.send(challenge));
      c.on('error',()=>end('Connection lost. Create a new PIN.'));
      c.on('close',()=>{clearTimeout(timeout);if(channel===c){channel=null;if(started)end('Transfer closed. Check the receiving device.');}});
      c.on('data',async proof=>{
        if(started){if(proof==='received')end('Transfer received. This PIN has been used.');return;}
        try{
          if(!(proof instanceof ArrayBuffer)||proof.byteLength>128||dec.decode(await unlock(key,proof))!==challenge)throw Error();
          if(done||started||channel!==c||Date.now()>=deadline)return;
          started=true;clearTimeout(timeout);
          c.send(String(payload.length));
          for(let i=0;i<payload.length;i+=16384){
            while(c.open&&c.dataChannel.bufferedAmount>524288)await new Promise(r=>setTimeout(r,20));
            if(!c.open||done)return;
            c.send(payload.slice(i,i+16384).buffer);
            if(i%524288===0)notify('Sending '+Math.round(i/payload.length*100)+'%');
          }
          notify('Waiting for the other device to finish…');
        }catch{end('Could not verify the connection. Create a new PIN.');}
      });
    });
    return {pin,stop:()=>end()};
  }
  async function receive(pin,notify,signal){
    const {room,key}=await credentials(pin);
    if(signal.aborted)throw Error('cancel');
    const peer=await connect('recv-'+hex(bytes(16)));
    return new Promise((resolve,reject)=>{
      let data,offset=0,verified=false,done=false,timer;
      function end(error,value){
        if(done)return;done=true;clearTimeout(timer);
        if(error){peer.destroy();reject(Error(error));}
        else{resolve(value);setTimeout(()=>peer.destroy(),1200);}
      }
      const reset=()=>{clearTimeout(timer);timer=setTimeout(()=>end('timeout'),30000);};
      reset();
      if(signal.aborted)return end('cancel');
      signal.addEventListener('abort',()=>end('cancel'),{once:true});
      peer.on('error',e=>end(e.type==='peer-unavailable'?'missing':'network'));
      const c=peer.connect(room,{serialization:'raw',reliable:true});
      if(!c)return end('network');
      c.on('error',()=>end('network'));c.on('close',()=>end('missing'));
      c.on('data',async message=>{
        if(done)return;reset();
        try{
          if(!verified){
            if(typeof message!=='string'||!/^[a-f0-9]{32}$/.test(message))throw Error();
            verified=true;c.send((await seal(key,enc.encode(message))).buffer);return;
          }
          if(!data){
            if(typeof message!=='string'||!/^\d{1,8}$/.test(message)||+message<29||+message>limit+28)throw Error();
            data=new Uint8Array(+message);return;
          }
          if(!(message instanceof ArrayBuffer)||message.byteLength>16384||offset+message.byteLength>data.length)throw Error();
          data.set(new Uint8Array(message),offset);offset+=message.byteLength;
          if(offset%524288===0||offset===data.length)notify('Receiving '+Math.round(offset/data.length*100)+'%');
          if(offset===data.length){
            const value=JSON.parse(dec.decode(await unlock(key,data)));
            checkArchive({...value,history:[],wishlist:[]});
            c.send('received');end(null,value);
          }
        }catch{end('invalid');}
      });
    });
  }
  return {send,receive};
})();
