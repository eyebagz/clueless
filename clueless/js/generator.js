const occasions={'Casual':/tee|t-shirt|jean|trainer|hood|denim|casual|jumper/i,'Formal':/blazer|formal|suit|oxford|^shirts|loafer|dress|tie/i,'Date night':/shirt|boot|leather|blazer|watch|jumper/i,'College':/hood|trainer|cargo|jean|bag|t-shirt|jumper/i,'Gym':/sport|jog|short|trainer|tank|running|t-shirt/i,'Going out':/jean|boot|leather|bomber|jewellery|shirt/i};
const styles={'Streetwear':/hood|cargo|trainer|bomber|puffer|oversized/i,'Minimalist':/plain|basic|white|black|grey|cream|beige/i,'Vintage':/denim|vintage|leather|retro|jean|loafer/i,'Smart casual':/blazer|^shirts|boot|jumper|chino|watch|loafer/i,'Sporty':/gym|sport|jog|short|trainer|windbreaker/i};
const signature=ids=>[...ids].sort().join('|');
function affinity(i,key,v,rules){
  if(!v||v==="Any"||!Object.hasOwn(rules,v))return 1;
  if(i[key]&&i[key]!=='Any')return i[key]===v?1:.24;
  return rules[v].test([i.subcategory,i.name,i.colour,i.notes,i.fit,i.material,i.pattern].join(' '))?1:.56;
}
function scentFit(i,p){
  const cool=['Winter','Autumn'].includes(p.season);
  const event={Formal:['Woody','Fresh'],'Date night':['Sweet','Spicy'],Gym:['Citrus','Fresh'],College:['Fresh','Citrus'],'Going out':['Woody','Spicy'],Casual:['Fresh','Woody']};
  const family=i.scent&&i.scent!=='Any'?i.scent:['Woody','Fresh','Citrus','Spicy','Sweet'].find(t=>(i.name+' '+i.notes).toLowerCase().includes(t.toLowerCase()));
  if(!family)return .5;
  return .5*Number((cool?['Woody','Spicy','Sweet']:['Fresh','Citrus']).includes(family))+.5*Number(!event[p.event]||event[p.event].includes(family));
}
function harmony(a,b){
  const hues={red:0,burgundy:345,orange:30,yellow:55,olive:75,green:125,forest:145,teal:180,sky:200,rose:340,blue:225,purple:280,pink:325};
  const neutral=/black|white|grey|gray|navy|beige|cream|brown/i;
  if(!a||!b)return .6;
  if(neutral.test(a)||neutral.test(b))return .91;
  const d=Math.abs(hues[a.toLowerCase()]-hues[b.toLowerCase()]);
  if(!Number.isFinite(d))return .6;
  return d>=150&&d<=210?1:d<=45||d>=315?.88:.46;
}
// A manual season overrides text clues. Unknown items stay usable year-round.
function seasonal(i,season){
  if(i.seasonTag==='All seasons')return 1;
  if(i.seasonTag&&i.seasonTag!=='Auto')return i.seasonTag===season?3:-3;
  const text=[i.name,i.notes,i.subcategory,i.material,i.thickness].join(' ').toLowerCase();
  const named=text.match(/\b(spring|summer|autumn|winter|fall)\b/g);
  if(named)return named.map(x=>x==='fall'?'autumn':x).includes(season.toLowerCase())?2:-2;
  const warm=/puffer|thermal|fleece|parka|wool|beanie|scarf|scarves|gloves|insulated|heavyweight|snow|duvet|down jacket/.test(text);
  const light=/shorts|linen|tank|vest top|sandal|flip.flop|swim|sunglasses|slides|sleeveless/.test(text);
  const mid=/hood|sweater|jumper|knit|boots|leather jacket/.test(text);
  const breezy=/t.?shirt|tee\b|lightweight|short.sleeve|polo|breathable/.test(text);
  if(season==='Summer')return warm||mid?-2:light||breezy?2:0;
  if(season==='Winter')return warm||mid?2:light?-2:0;
  if(season==='Spring')return warm?-1:/rain|windbreaker|denim|lightweight|trench|cardigan/.test(text)?2:0;
  return light?-1:mid||/trench|denim|flannel|rain|chino/.test(text)?2:0;
}
function layerMode(p){
  if(p.layers==="Auto"&&p.temp!=null)return p.temp>=21?"Single top":p.temp<=10?"Full layers":"Top + jacket";
  return p.layers==='Auto'?({Summer:'Single top',Winter:'Full layers',Spring:'Top + jacket',Autumn:'Top + jacket'}[p.season]):p.layers;
}
Object.assign(styles,{
 'Old Money':/polo|chino|loafer|linen|cable|cashmere|oxford/i,Y2K:/baggy|low rise|cargo|graphic|track|denim/i,
 'Archive Fashion':/distressed|asymmetric|oversized|washed|leather|wide leg/i,
 Gorpcore:/shell|hiking|trail|fleece|cargo|outdoor|gore.tex/i,Skater:/baggy|skate|graphic|hood|wide|canvas/i,
 'Dark Academia':/tweed|wool|loafer|oxford|knit|brown|pleat/i,Grunge:/ripped|distressed|flannel|boots|washed/i,
 Scandinavian:/cream|knit|neutral|linen|straight|wool/i,'Japanese Streetwear':/wide|boxy|cargo|oversized|selvedge|denim/i,
 Workwear:/canvas|carpenter|chore|boot|denim|cargo/i,Athleisure:/track|jogg|sweat|trainer|zip|legging/i,
 'Business Casual':/shirts|blazer|chino|loafer|formal|knit/i,Techwear:/black|cargo|shell|technical|waterproof|utility/i,
 'Clean Fit':/plain|white|straight|basic|polo|cream|slim/i
});
Object.assign(occasions,{Work:/shirts|blazer|formal|chino|loafer/i,Holiday:/linen|shorts|sandal|tee|polo/i,
 Outdoors:/hiking|boots|shell|cargo|fleece/i,Wedding:/suit|tie|formal|loafer|dress/i,Relaxing:/hood|sweat|jog|short|tee/i});
const bottomRules={Shorts:/shorts|bermuda/i,Joggers:/jogg|sweatpants|tracksuit|track pants/i,Jeans:/jean|denim/i,Cargos:/cargo/i,Chinos:/chino/i,'Formal trousers':/formal|suit|tailored|dress trouser/i,Carpenters:/carpenter/i};
const description=i=>[i.subcategory,i.name,i.notes,i.material,i.pattern,i.fit].join(' ');
function bottom(i){
  const match=text=>Object.keys(bottomRules).find(k=>bottomRules[k].test(text));
  return match(i.subcategory)||match(i.name)||'Other';
}
const slot=i=>i.category==='Tops'&&/hood|jumper|sweater|cardigan/i.test(i.subcategory+' '+i.name)?'Middle':i.category;
const main=i=>!['Accessories','Cologne'].includes(i.category);
const keyOf=list=>signature(list.map(i=>i.id));
const average=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:.7;
const clamp=v=>Math.max(0,Math.min(1,v));
function traits(i){
 const t=description(i),explicit=k=>i[k]&&i[k]!=='Auto';
 const fit=explicit('fit')?i.fit:/baggy|wide.leg|oversize|boxy|loose/i.test(t)?'Relaxed':/skinny|slim|fitted/i.test(t)?'Slim':'Regular';
 const pattern=explicit('pattern')?i.pattern:/graphic|stripe|check|plaid|print/i.test(t)?'Print':'Plain';
 const weight=explicit('thickness')?i.thickness:/thermal|wool|fleece|puffer|heavy/i.test(t)?'Heavy':/light|linen|shorts|silk/i.test(t)?'Light':'Medium';
 const formal=explicit('formality')?i.formality:/formal|suit|blazer|oxford|loafer/i.test(t)?'Formal':/jogg|sweat|gym|track/i.test(t)?'Sport':'Everyday';
 return {fit,pattern,weight,formal};
}
function grade(list,p,profile={}){
 const clothes=list.filter(i=>i.category!=='Cologne'),core=clothes.filter(main),meta=core.map(traits);
 const match=(i,k,v,r)=>affinity(i,k,v,r);
 const style=average(core.map(i=>match(i,'styleTag',p.style,styles)));
 const event=average(core.map(i=>match(i,'eventTag',p.event,occasions)));
 const area=i=>i.category==='Accessories'?.18:i.category==='Shoes'?.56:1;
 let sum=0,n=0;
 clothes.forEach((i,a)=>clothes.slice(a+1).forEach(j=>{
   const w=area(i)*area(j);sum+=w*harmony(i.colour,j.colour);n+=w;
   if(i.secondary){sum+=.2*w*harmony(i.secondary,j.colour);n+=.2*w;}
   if(j.secondary){sum+=.2*w*harmony(j.secondary,i.colour);n+=.2*w;}
 }));
 const colours=core.map(i=>(i.colour||'').toLowerCase()).filter(Boolean);
 const neutral=c=>/black|grey|gray|white|navy|brown|cream|beige/.test(c);
 const target=p.paletteMode;
 const scheme=target==='Earth tones'?average(colours.map(c=>+(/olive|cream|beige|brown|forest|green|burgundy/.test(c)))):
  target==='Neutrals'?average(colours.map(c=>+neutral(c))):target==='Monochrome'?Math.max(0,1-(new Set(colours).size-1)*.45):
  target==='One accent'?+(colours.filter(c=>!neutral(c)).length===1):null;
 const harmonyScore=n?sum/n:.75;
 const colour=scheme==null?harmonyScore:.45*harmonyScore+.55*scheme;
 const temp=p.temp??({Winter:6,Spring:15,Summer:24,Autumn:13}[p.season]);
 const weather=average(core.map((i,k)=>{
   const a=seasonal(i,p.season),m=meta[k];
   if((i.minTemp!=null&&temp<i.minTemp)||(i.maxTemp!=null&&temp>i.maxTemp))return .1;
   if(p.rain&&/suede|sandal|canvas shoe/i.test(description(i)))return .15;
   if(p.rain&&/rain|shell|waterproof/i.test(description(i)))return 1;
   if(temp>20&&m.weight==='Heavy'||temp<10&&m.weight==='Light')return .35;
   return a<0?.3:a>0?1:.85;
 }));
 const fits=meta.map(x=>x.fit),forms=meta.map(x=>x.formal);
 const fit=clamp(1-.32* Math.max(0,meta.filter(x=>x.pattern!=='Plain').length-1)
   -(forms.includes('Sport')&&forms.includes('Formal')?.55:0)
   -(fits.includes('Relaxed')&&fits.includes('Slim')?.18:0)
   -(core.some((i,k)=>slot(i)==='Middle'&&meta[k].weight==='Heavy')&&core.some((i,k)=>i.category==='Jackets'&&meta[k].fit==='Slim')?.45:0));
 const ids=new Set(list.map(i=>i.id));
 let taste=.55+average(list.map(i=>i.favorite?.18:i.wears?.06:0));
 for(const f of profile.feedback||[]){
   const hits=f.ids.filter(id=>ids.has(id)).length;
   const overlap=hits/f.ids.length;
   taste+=f.value*.16*overlap**2;
   if(f.value<0&&overlap){
     if(f.reason==='Too formal'&&forms.includes('Formal'))taste-=.14*overlap;
     if(f.reason==='Too casual'&&forms.includes('Sport'))taste-=.14*overlap;
     if(f.reason==='Too many layers'&&core.length>3)taste-=.18*overlap;
     if(f.reason==='Colours')taste-=overlap*(1-colour)*.35;
     if(f.reason==='Fit')taste-=overlap*(1-fit)*.4;
     if(f.reason==='Repetitive')taste-=overlap*.18;
   }
 }
 taste=clamp(taste);
 const fresh=average(core.map(i=>1/(1+(profile.freq?.get(i.id)||0))));
 const extras=average(list.filter(i=>!main(i)).map(i=>i.category==='Cologne'?scentFit(i,p):average(core.map(j=>harmony(i.colour,j.colour)))));
 const score=Math.round(20*colour+20*style+15*taste+15*fit+10*weather+10*event+5*fresh+5*extras);
 return {score,colour,style,event,fit,weather,taste,fresh,extras};
}
function memory(state){
 const freq=new Map(),age=new Map(),typeCount=new Map(),typeAge=new Map(),cores=new Map(),byId=new Map(state.items.map(i=>[i.id,i]));
 const saved=state.outfits.filter(o=>!o.draft).sort((a,b)=>b.createdAt-a.createdAt).slice(0,8);
 [...state.history,...saved.map(o=>signature(o.itemIds))].forEach((s,n)=>{
   const list=s.split('|').map(id=>byId.get(id)).filter(Boolean);
   const key=keyOf(list.filter(main));if(!cores.has(key))cores.set(key,n);
   for(const i of list){
     if(n>=state.history.length)continue;
     freq.set(i.id,(freq.get(i.id)||0)+1);
     if(!age.has(i.id))age.set(i.id,n);
     if(i.category==="Trousers")typeCount.set(bottom(i),(typeCount.get(bottom(i))||0)+1);
     if(i.category==='Trousers'&&!typeAge.has(bottom(i)))typeAge.set(bottom(i),n);
   }
 });
 return {freq,age,typeCount,typeAge,cores,feedback:state.feedback||[],byId};
}
function recommend(state,p,locked,current){
 const m=memory(state),groups=new Map(),warnings=[],pools=[];
 for(const i of state.items){
   const k=slot(i);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(i);
 }
 if(!groups.has('Tops')&&groups.has('Middle')){groups.set('Tops',groups.get('Middle'));groups.delete('Middle');}
 const layers=layerMode(p),last=new Set(current.split('|')),mode=p.mode||'Balanced';
 const useType=p.bottomType&&p.bottomType!=='Any';
 const bottomLocked=locked.find(i=>i.category==='Trousers');
 if(useType&&bottomLocked&&bottom(bottomLocked)!==p.bottomType)warnings.push('Locked bottoms override the filter.');
 if(useType&&!groups.has('Trousers'))return {looks:[],warnings:['Add trousers or shorts first.']};
 for(const [k,all] of groups){
   if(locked.some(i=>all.includes(i)))continue;
   if(k==='Middle'&&layers!=='Full layers'||k==='Jackets'&&layers==='Single top')continue;
   let pool=all;
   if(k==='Trousers'&&useType){
     pool=all.filter(i=>bottom(i)===p.bottomType);
     if(!pool.length)return {looks:[],warnings:['No '+p.bottomType.toLowerCase()+' found. Change Bottoms or edit the item type.']};
   }else{
     // Everyday trousers participate year-round. Shorts stay available in winter.
     const ok=pool.filter(i=>seasonal(i,p.season)>=0||
       (k==='Trousers'&&(!i.seasonTag||i.seasonTag==='Auto')&&bottom(i)==='Shorts'));
     if(ok.length)pool=ok;
     else if(!main(all[0])||k==='Middle'||k==='Jackets')continue;
   }
   if(k==='Trousers'&&!useType){
     // Deliberate dress codes take priority over exploration.
     const dressy=['Formal','Wedding'].includes(p.event)||['Business Casual','Old Money'].includes(p.style);
     const active=p.event==='Gym'||['Sporty','Athleisure'].includes(p.style);
     const appropriate=pool.filter(i=>dressy?!['Joggers','Shorts'].includes(bottom(i)):
       active?bottom(i)!=='Formal trousers':true);
     if(appropriate.length)pool=appropriate;
   }
   if(p.fitPref!=='Any'&&p.fitPref&&['Tops','Middle','Trousers'].includes(k)){
     const fits=pool.filter(i=>traits(i).fit===p.fitPref);
     if(fits.length)pool=fits;else warnings.push('No '+p.fitPref.toLowerCase()+' fit for '+k.toLowerCase()+'.');
   }
   if(main(all[0])){
     for(const [field,value] of [['eventTag',p.event],['styleTag',p.style]]){
       if(!value||value==='Any')continue;
       const tagged=pool.filter(i=>i[field]===value);
       if(tagged.length)pool=tagged;
       else if(k!=='Trousers'||mode==='Safe'){
         const matched=pool.filter(i=>affinity(i,field,value,field==='eventTag'?occasions:styles)===1);
         if(matched.length)pool=matched;
       }
     }
   }
   pools.push({k,pool});
 }
 const blocked=state.blocked||[],candidates=[],seen=new Set();
 const total=pools.reduce((a,g)=>a*g.pool.length,1),limit=720;
 const lastCore=keyOf([...last].map(x=>m.byId.get(x)).filter(i=>i&&main(i)));
 const rotation=mode==='Experimental'?1.45:mode==='Safe'?.48:1;
 const novelty=i=>{
   const age=m.age.get(i.id)??51;
   const count=m.freq.get(i.id)||0;
   let bonus=Math.min(8,age)*2-count*1.5;
   if(i.category==='Trousers'){
     const gap=m.typeAge.get(bottom(i))??51;
     bonus=bonus*.45-5*(m.typeCount.get(bottom(i))||0)+Math.min(10,gap)*4-(gap===0?18:0);
   }
   return bonus;
 };
 // Start large searches with underrepresented pieces, then explore random mixes.
 for(const g of pools)g.pool=[...g.pool].sort((a,b)=>novelty(b)-novelty(a));
 for(let k=0;k<Math.min(total,limit);k++){
   let idx=k;const list=[...locked];
   for(const {pool} of pools){
     const j=total<=limit?idx%pool.length:k<80?k%pool.length:Math.floor(Math.random()*pool.length);
     idx=Math.floor(idx/pool.length);list.push(pool[j]);
   }
   const sig=keyOf(list);
   if(!list.length||seen.has(sig))continue;seen.add(sig);
   if(blocked.some(pair=>pair.every(id=>list.some(i=>i.id===id))))continue;
   const core=keyOf(list.filter(main)),age=m.cores.get(core),g=grade(list,p,m);
   let rank=g.score+Math.random()*5+g.taste*(mode==='Safe'?32:12)+g.colour*(p.paletteMode==='Any'?6:30);
   for(const i of list){
     if(locked.includes(i))continue;
     if(p.avoid)rank+=rotation*novelty(i)*(main(i)?1:.35);
     if(p.forgot)rank+=60/(1+(i.wears||0));
     if(main(i)){
       if(p.temp!=null||p.rain){
         const t=description(i);
         if(p.rain&&/waterproof|rain|shell/i.test(t))rank+=25;
         if(p.rain&&/suede|sandal/i.test(t))rank-=32;
         if(p.temp!=null&&((i.minTemp!=null&&p.temp<i.minTemp)||(i.maxTemp!=null&&p.temp>i.maxTemp)))rank-=50;
       }
       if(!last.has(i.id))rank+=9;
       rank+=18*affinity(i,'styleTag',p.style,styles)+20*affinity(i,'eventTag',p.event,occasions);
       if(p.reference?.[i.category]===i.colour)rank+=48;
       if(i.category==='Trousers'&&bottom(i)==='Shorts'&&p.season==='Winter')rank-=9;
     }else if(i.category==='Cologne')rank+=16*scentFit(i,p);
   }
   if(p.avoid&&age!=null)rank-=130/(1+age*.12);
   if(p.avoid&&g.fresh<.5)rank-=5;
   if(core===lastCore)rank-=240;
   if(sig===current)rank-=400;
   candidates.push({list,rank,core,sig,g});
 }
 const looks=[];
 for(let n=0;n<3;n++){
   let best,high=-Infinity;
   for(const c of candidates){
     if(looks.includes(c))continue;
     let r=c.rank;
     for(const prev of looks){
       if(prev.core===c.core)r-=500;
       for(const i of c.list)if(prev.list.includes(i))r-=main(i)?28:5;
     }
     if(r>high){best=c;high=r;}
   }
   if(!best)break;
   looks.push(best);
 }
 if(!looks.length)warnings.push('No allowed combination. Check blocked pairs, locks and filters.');
 return {looks,warnings};
}
