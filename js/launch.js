'use strict';
const Q=id=>document.getElementById(id);
function warn(text){
  Q('notice').hidden=false;Q('notice').firstElementChild.textContent=text;
  Q('notice').scrollIntoView({block:'nearest'});
}
Q('retry').onclick=()=>location.reload();
window.addEventListener('error',e=>{
  if(e.target instanceof HTMLImageElement){e.target.alt='Photo unavailable';return;}
  warn('A component could not load. Check your connection and reload.');
},true);
window.addEventListener('unhandledrejection',()=>warn('An operation failed. Check available storage and reload before continuing.'));
function net(){Q('net').textContent=navigator.onLine?'Online':'Offline · local mode';Q('net').dataset.offline=!navigator.onLine;}
net();addEventListener('online',net);addEventListener('offline',net);
// Preserve existing collections and imports without copying large photo databases.
const legacy={database:'wardrobe-studio',backup:'wardrobe-1'};
let options={},installEvent,waiting;
try {
  for(const suffix of ['preferences','theme','autosave','sync','v1']){
    const from=(suffix==='v1'?'the-':'')+'wardrobe-'+suffix,to='clueless-'+suffix;
    const value=localStorage.getItem(from);
    if(value!==null&&localStorage.getItem(to)===null){
      localStorage.setItem(to,value);
      localStorage.removeItem(from);
    }
  }
}catch{warn('Could not migrate previous preferences. Check browser storage.');}
try{options=JSON.parse(localStorage.getItem('clueless-preferences')||'{}');}
catch{warn('Browser storage is unavailable. Allow site data and reload to continue.');}
const consent=Q('consent');
function ask(message){
  const dialog=Q('question');
  if(dialog.open)return Promise.resolve(false);
  Q('questionText').textContent=message;
  dialog.returnValue='cancel';
  return new Promise(resolve=>{
    dialog.addEventListener('close',()=>resolve(dialog.returnValue==='yes'),{once:true});
    dialog.showModal();
  });
}
if(options.privacyVersion!==2){
  Q('chooseTheme').checked=!!options.remember;
  Q('chooseOffline').checked=!!options.offline;
  consent.showModal();
}
consent.oncancel=e=>{e.preventDefault();Q('reject').click();};
Q('manage').onclick=()=>{
  const block=Q('choices');block.hidden=!block.hidden;
  Q('manage').setAttribute('aria-expanded',String(!block.hidden));
  if(!block.hidden)Q('chooseTheme').focus();
};
Q('saveChoices').onclick=()=>{
  Q('remember').checked=Q('chooseTheme').checked;
  Q('offline').checked=Q('chooseOffline').checked;
  preferences();
};
for(const k of ['offline','remember','buzz'])Q(k).checked=!!options[k];
Q('settingsBtn').onclick=()=>Q('settings').showModal();
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;Q('install').hidden=false;});
Q('install').onclick=async()=>{await installEvent.prompt();Q('install').hidden=true;};
async function offline(enable){
  if(!('serviceWorker' in navigator)||location.protocol==='file:'){
    if(enable)throw Error();return;
  }
  const base=new URL('./',location.href).href;
  if(!enable){
    const r=await navigator.serviceWorker.getRegistration(base);
    if(r?.scope===base&&r.active?.scriptURL===base+'service-worker.js')await r.unregister();
    for(const k of await caches.keys())if(k.startsWith('clueless:'+base+':'))await caches.delete(k);
    return;
  }
  const r=await navigator.serviceWorker.register('./service-worker.js',{updateViaCache:'none'});
  function ready(){if(r.waiting&&r.active&&navigator.serviceWorker.controller){waiting=r.waiting;Q('upgrade').hidden=false;}}
  ready();r.onupdatefound=()=>{const w=r.installing;if(w)w.onstatechange=ready;};
  await Promise.race([navigator.serviceWorker.ready,new Promise((_,fail)=>setTimeout(fail,15000))]);
}
Q('update').onclick=()=>{navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});waiting?.postMessage('update');};
async function preferences(){
  options={privacyVersion:2,chosen:true,offline:Q('offline').checked,remember:Q('remember').checked,buzz:Q('buzz').checked};
  if(consent.open)consent.close();
  localStorage.setItem('clueless-preferences',JSON.stringify(options));
  if(options.remember)localStorage.setItem('clueless-theme',Q('theme').value);else localStorage.removeItem('clueless-theme');

  Q('prefNote').textContent='Saving…';
  try{await offline(options.offline);Q('prefNote').textContent='Preferences saved.';}
  catch{Q('prefNote').textContent='Offline setup failed. Check HTTPS and your connection, then try again.';Q('settings').showModal();}
}
Q('prefs').onclick=preferences;
for(const id of ['allow','reject'])Q(id).onclick=()=>{Q('remember').checked=Q('offline').checked=id==='allow';Q('buzz').checked=false;preferences();};
if(!consent.open&&options.offline)offline(true).catch(()=>{Q('prefNote').textContent='Could not check for offline updates.';});
document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]'))return;
  if(e.altKey&&e.key.toLowerCase()==='n'){e.preventDefault();Q('addItemBtn').click();}
  if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.target.matches('input,textarea,select')){e.preventDefault();document.querySelector('[data-view=closet]').click();Q('searchInput').focus();}
});
let dirty=false;
for(const name of ['item','wish']){
 const form=Q(name+'Form'),dialog=Q(name+'Dialog');
 form.addEventListener('input',()=>dirty=true);
 dialog.onclose=()=>dirty=false;
 dialog.oncancel=async e=>{if(dirty){e.preventDefault();if(await ask('Discard unsaved changes?'))dialog.close();}};
}
addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
let swipe;
const tabs=document.querySelector('.main-nav');
tabs.addEventListener('touchstart',e=>{swipe=e.touches.length===1?e.touches[0]:null;},{passive:true});
tabs.addEventListener('touchend',e=>{
  if(!swipe)return;
  const t=e.changedTouches[0],dx=t.clientX-swipe.clientX;
  if(Math.abs(dx)>65&&Math.abs(t.clientY-swipe.clientY)<30){
    const active=tabs.querySelector('.active');
    (dx<0?active.nextElementSibling:active.previousElementSibling)?.click();
  }
  swipe=null;
},{passive:true});
