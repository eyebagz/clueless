// Single-owner server. Bind on loopback behind a TLS reverse proxy.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {randomInt,randomBytes,timingSafeEqual,createHash}=require('node:crypto');
const check=require('../clueless/js/check.js');
const {PAIR_KEY,ORIGIN,PORT=8787,DATA_DIR}=process.env;
const root=path.resolve(__dirname,'../clueless');
if(!PAIR_KEY||PAIR_KEY.length<40||!ORIGIN||!DATA_DIR||!path.isAbsolute(DATA_DIR)||path.resolve(DATA_DIR).startsWith(root))throw Error('Set PAIR_KEY, ORIGIN and a private absolute DATA_DIR outside the site.');
const host=new URL(ORIGIN),local=host.hostname==='127.0.0.1'||host.hostname==='localhost';
if(host.origin!==ORIGIN||!local&&host.protocol!=='https:')throw Error('Use an HTTPS origin.');
process.umask(0o077);fs.mkdirSync(DATA_DIR,{recursive:true});
const db=new DatabaseSync(path.join(DATA_DIR,'closet.sqlite'));
db.exec(fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8'));
const current=()=>db.prepare('SELECT max(version) v FROM saves').get().v||0;
const hash=v=>createHash('sha256').update(v).digest();
const headers=Object.fromEntries(fs.readFileSync(root+'/_headers','utf8').trim().split('\n').slice(1).map(line=>{const i=line.indexOf(':');return [line.slice(0,i).trim(),line.slice(i+1).trim()];}));
const types={html:'text/html',css:'text/css',js:'text/javascript',ico:'image/x-icon',svg:'image/svg+xml',png:'image/png',ttf:'font/ttf',webmanifest:'application/manifest+json',txt:'text/plain'};
const cookie=local?'clueless':'__Host-clueless';
const flags='; HttpOnly; SameSite=Strict; Path=/'+(local?'':'; Secure');
let attempts=[],writes=[];
function allow(log,max){while(log.length&&log[0]<Date.now()-60000)log.shift();if(log.length>=max)return false;log.push(Date.now());return true;}
function validImage(src){
 const bytes=Buffer.from(src.split(',')[1],'base64');
 if(src.startsWith('data:image/webp;'))return bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'&&bytes.readUInt32LE(4)+8===bytes.length;
 if(src.startsWith('data:image/png;'))return bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&bytes.length>32;
 return bytes.subarray(0,3).toString('hex')==='ffd8ff';
}
// One temporary snapshot per single-owner server. No PIN or photo is written to disk.
let transfer=null;
const guesses=[],issued=[];
setInterval(()=>{if(transfer&&transfer.until<=Date.now())transfer=null;},5000).unref();
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,ORIGIN),route=url.pathname,m=req.method;
 for(const [k,v] of Object.entries(headers))res.setHeader(k,v);
 const reply=(code,obj={})=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj));};
 try{
 if(req.headers.host!==host.host)return reply(403);
 if(!route.startsWith('/api/')){
   if(m!=='GET'&&m!=='HEAD')return reply(405);
   let file=path.resolve(root,'.'+(route==='/'?'/index.html':route)),ext=file.split('.').pop();
   if(!file.startsWith(root+path.sep)||!Object.hasOwn(types,ext)||!fs.existsSync(file)){file=root+'/404.html';ext='html';res.statusCode=404;}
   res.setHeader('Content-Type',types[ext]+(['html','css','js','txt'].includes(ext)?'; charset=utf-8':''));
   if(route==='/js/host.js')return res.end('window.cluelessServer=true;');
   return fs.createReadStream(file).pipe(res);
 }
 if(m!=='GET'&&(req.headers.origin!==ORIGIN||req.headers['content-type']!=='application/json'))return reply(403);
 if(route==='/api/available'&&m==='GET')return reply(200,{clueless:true});
 async function body(limit){
   const parts=[];let length=0;
   for await(const part of req){length+=part.length;if(length>limit)throw Error('limit');parts.push(part);}
   return JSON.parse(Buffer.concat(parts).toString('utf8'));
 }
 const now=Date.now();
 db.prepare('DELETE FROM sessions WHERE expires<=?').run(now);
 if(route==='/api/pair'&&m==='POST'){
   if(!allow(attempts,8))return reply(429);
   const data=await body(2048);
   if(typeof data.key!=='string'||!timingSafeEqual(hash(data.key),hash(PAIR_KEY))){console.warn(new Date().toISOString(),'Pairing denied');return reply(403);}
   const token=randomBytes(32).toString('hex');
   db.prepare('INSERT INTO sessions VALUES (?,?)').run(hash(token),now+30*86400000);
   res.setHeader('Set-Cookie',cookie+'='+token+flags+'; Max-Age=2592000');return reply(200);
 }
 const cookies=(req.headers.cookie||'').split('; ');
 const readCookie=name=>cookies.find(x=>x.startsWith(name+'='))?.split('=')[1];
 const token=readCookie(cookie)||readCookie(local?'wardrobe':'__Host-wardrobe')||'';
 const authorised=()=>db.prepare('SELECT 1 FROM sessions WHERE token=? AND expires>?').get(hash(token),Date.now());
 if(route==='/api/transfer/receive'&&m==='POST'){
   if(!allow(guesses,12))return reply(429);
   const {pin}=await body(128);
   if(!transfer||Date.now()>=transfer.until)return reply(410);
   if(typeof pin!=='string'||!/^\d{8}$/.test(pin)||!timingSafeEqual(hash(pin),transfer.digest)){
     if(--transfer.tries<=0)transfer=null;
     return reply(403);
   }
   const data=transfer.data;
   transfer=null;
   return reply(200,{data});
 }
 if(!authorised())return reply(401);
 if(route==='/api/transfer'&&m==='POST'){
   if(!allow(issued,6))return reply(429);
   const {items,outfits}=await body(64*1024*1024);
   if(!authorised())return reply(401);
   const data=check({items,outfits,history:[],wishlist:[]});
   if(!items.length&&!outfits.length||items.some(i=>!validImage(i.image)))return reply(422);
   const pin=String(randomInt(100000000)).padStart(8,'0');
   const id=randomBytes(16).toString('hex');
   transfer={id,digest:hash(pin),until:Date.now()+600000,tries:5,data,owner:hash(token)};
   return reply(200,{id,pin,seconds:600});
 }
 if(route==='/api/transfer'&&m==='DELETE'){
   const {id}=await body(128);
   if(transfer?.id===id)transfer=null;
   return reply(200);
 }
 if(route==='/api/transfer'&&m==='GET'){
   return reply(200,{id:transfer&&transfer.until>Date.now()?transfer.id:null});
 }
 if(route==='/api/disconnect'&&m==='POST'){
   if(transfer&&timingSafeEqual(transfer.owner,hash(token)))transfer=null;
   db.prepare('DELETE FROM sessions WHERE token=?').run(hash(token));res.setHeader('Set-Cookie',cookie+'='+flags+'; Max-Age=0');return reply(200);
 }
 if(route==='/api/status'&&m==='GET')return reply(200,{version:current()});
 if(route!=='/api/archive')return reply(404);
 if(m==='GET'){
   const row=db.prepare('SELECT * FROM saves ORDER BY version DESC LIMIT 1').get();
   return reply(200,{version:row?.version||0,data:row?JSON.parse(row.data):null});
 }
 if(m==='DELETE'){transfer=null;db.exec('BEGIN;DELETE FROM saves;DELETE FROM sessions;COMMIT;VACUUM;');return reply(200);}
 if(m!=='PUT')return reply(405);
 if(!allow(writes,30))return reply(429);
 const {version,data}=await body(64*1024*1024);
 if(!authorised())return reply(401);
 if(version!==current())return reply(409);
 check(data);if(data.items.some(i=>!validImage(i.image)||i.hash&&!validImage(i.hash)))return reply(422);
 const result=db.prepare('INSERT INTO saves (data,created) VALUES (?,?)').run(JSON.stringify(data),Date.now());
 db.exec('DELETE FROM saves WHERE version NOT IN (SELECT version FROM saves ORDER BY version DESC LIMIT 4)');
 return reply(200,{version:result.lastInsertRowid});
 }catch(e){if(!res.headersSent)reply(e.message==='limit'?413:e.code?.includes('SQLITE')?500:400);}
});
server.requestTimeout=45000;server.listen(Number(PORT),'127.0.0.1');
