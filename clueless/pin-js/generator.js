const occasions={'Casual':/tee|t-shirt|jean|trainer|hood|denim|casual|jumper/i,'Formal':/blazer|formal|suit|oxford|^shirts|loafer|dress|tie/i,'Date night':/shirt|boot|leather|blazer|watch|jumper/i,'College':/hood|trainer|cargo|jean|bag|t-shirt|jumper/i,'Gym':/sport|jog|short|trainer|tank|running|t-shirt/i,'Going out':/jean|boot|leather|bomber|jewellery|shirt/i};
const styles={'Streetwear':/hood|cargo|trainer|bomber|puffer|oversized/i,'Minimalist':/plain|basic|white|black|grey|cream|beige/i,'Vintage':/denim|vintage|leather|retro|jean|loafer/i,'Smart casual':/blazer|^shirts|boot|jumper|chino|watch|loafer/i,'Sporty':/gym|sport|jog|short|trainer|windbreaker/i};
const signature=ids=>[...ids].sort().join('|');
function affinity(i,key,v,rules){
  if(v==='Any')return 1;
  if(i[key]&&i[key]!=='Any')return i[key]===v?1:.24;
  return rules[v].test([i.subcategory,i.name,i.colour,i.notes].join(' '))?1:.56;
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
function grade(items,p){
  const clothes=items.filter(i=>i.category!=='Cologne'),pairs=[];
  clothes.forEach((i,k)=>clothes.slice(k+1).forEach(j=>pairs.push(harmony(i.colour,j.colour))));
  const avg=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:.6;
  const colour=avg(pairs),event=avg(items.map(i=>i.category==='Cologne'?scentFit(i,p):affinity(i,'eventTag',p.event,occasions)));
  const style=avg(clothes.map(i=>affinity(i,'styleTag',p.style,styles)));
  return {score:Math.round(40*colour+35*event+25*style),colour,event,style};
}
// A manual season overrides text clues. Unknown items stay usable year-round.
function seasonal(i,season){
  if(i.seasonTag==='All seasons')return 1;
  if(i.seasonTag&&i.seasonTag!=='Auto')return i.seasonTag===season?3:-3;
  const text=[i.name,i.notes,i.subcategory].join(' ').toLowerCase();
  const named=text.match(/\b(spring|summer|autumn|winter|fall)\b/g);
  if(named)return named.map(x=>x==='fall'?'autumn':x).includes(season.toLowerCase())?2:-2;
  const warm=/puffer|thermal|fleece|parka|wool|beanie|scarf|scarves|gloves|insulated|heavyweight|snow|duvet|down jacket/.test(text);
  const light=/shorts|linen|tank|vest top|sandal|flip.flop|swim|sunglasses|slides|sleeveless/.test(text);
  const mid=/hood|sweater|jumper|knit|boots|joggers|leather jacket/.test(text);
  const breezy=/t.?shirt|tee\b|lightweight|short.sleeve|polo|breathable/.test(text);
  if(season==='Summer')return warm||mid?-2:light||breezy?2:0;
  if(season==='Winter')return warm||mid?2:light?-2:0;
  if(season==='Spring')return warm?-1:/rain|windbreaker|denim|lightweight|trench|cardigan/.test(text)?2:0;
  return light?-1:mid||/trench|denim|flannel|rain|chino/.test(text)?2:0;
}
function layerMode(p){
  return p.layers==='Auto'?({Summer:'Single top',Winter:'Full layers',Spring:'Top + jacket',Autumn:'Top + jacket'}[p.season]):p.layers;
}
function suggest(state,p,locked,current){
  const recent=new Set([...state.history,...state.outfits.filter(o=>!o.draft).sort((a,b)=>b.createdAt-a.createdAt).slice(0,8).map(o=>signature(o.itemIds))]);
  const groups=new Map();
  function slot(i){return i.category==='Tops'&&/hood|jumper|sweater/i.test(i.subcategory+' '+i.name)?'Middle':i.category;}
  for(const i of state.items){
    const key=slot(i);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(i);
  }
  if(!groups.has('Tops')&&groups.has('Middle')){groups.set('Tops',groups.get('Middle'));groups.delete('Middle');}
  // Compare visible clothes separately so a new scent cannot disguise a repeat.
  const main=i=>!['Accessories','Cologne'].includes(i.category);
  const byId=new Map(state.items.map(i=>[i.id,i]));
  const core=items=>signature(items.filter(main).map(i=>i.id));
  const previous=current.split('|').map(id=>byId.get(id)).filter(Boolean);
  const last=new Set(previous.map(i=>i.id)),lastCore=core(previous);
  const recentCores=new Set(),frequency=new Map();
  if(p.avoid)for(const [n,sig] of [...recent].entries()){
    const list=sig.split('|').map(id=>byId.get(id)).filter(Boolean);
    recentCores.add(core(list));
    for(const i of list)frequency.set(i.id,(frequency.get(i.id)||0)+1/(1+n*.4));
  }
  const pools=[];
  for(const [key,pool] of groups){
    if(locked.some(i=>pool.includes(i)))continue;
    const layers=layerMode(p);
    if(key==='Middle'&&layers!=='Full layers'||key==='Jackets'&&layers==='Single top')continue;
    // Filter before comparing freshness, so a new look cannot outrank a filter.
    const ranked=pool.map(i=>{
      const season=seasonal(i,p.season);
      if(key==='Cologne')return {i,season,fit:scentFit(i,p)};
      const explicit=Number(p.event!=='Any'&&i.eventTag===p.event)+Number(p.style!=='Any'&&i.styleTag===p.style);
      const fit=affinity(i,'eventTag',p.event,occasions)+affinity(i,'styleTag',p.style,styles)+explicit*.75;
      return {i,season,fit};
    });
    const suitable=ranked.filter(x=>x.season>=0);
    if(!suitable.length&&['Middle','Jackets','Accessories','Cologne'].includes(key))continue;
    const options=suitable.length?suitable:ranked;
    const score=x=>x.fit+0.22*x.season;
    const max=options.reduce((v,x)=>Math.max(v,score(x)), -Infinity);
    const choices=options.filter(x=>score(x)>=max-.25).map(x=>x.i);
    pools.push({choices,other:choices.filter(i=>!last.has(i.id)),major:main(pool[0])});
  }
  pools.sort((a,b)=>Number(b.major)-Number(a.major));
  const count=onlyMain=>pools.reduce((n,g)=>onlyMain&&!g.major?n:n*g.choices.length,1);
  const total=count(false),cores=count(true),limit=384;
  const pick=a=>a[Math.floor(Math.random()*a.length)];
  let best,rank=-Infinity;
  // Exhaust small closets. For larger ones cover core combinations first,
  // including draws that change every available unlocked slot.
  for(let k=0;k<Math.min(total,limit);k++){
    let index=k;
    const outfit=[...locked];
    let change=0,variety=0;
    for(const g of pools){
      let i;
      if(total<=limit||(g.major&&cores<=limit)){
        i=g.choices[index%g.choices.length];index=Math.floor(index/g.choices.length);
      }else i=pick(k%2===0&&g.other.length?g.other:g.choices);
      outfit.push(i);
      if(g.major&&!last.has(i.id)){
        change++;
        const old=previous.find(j=>slot(j)===slot(i));
        if(old&&old.colour!==i.colour)variety+=4;
        if(old&&old.subcategory!==i.subcategory)variety+=3;
      }
      if(p.avoid)variety-=(frequency.get(i.id)||0)*(g.major?8:3);
      if(p.forgot)variety+=24/(1+(i.wears||0));
    }
    const sig=signature(outfit.map(i=>i.id)),key=core(outfit);
    const scent=outfit.find(i=>i.category==='Cologne');
    const r=grade(outfit,p).score+Math.random()*9+(scent?18*scentFit(scent,p):0)
      +variety+Math.min(2,change)*26+change*3
      -(p.avoid&&recentCores.has(key)?240:0)
      -(p.avoid&&recent.has(sig)?100:0)
      -(lastCore===key?600:0)-(sig===current?1000:0);
    if(r>rank){rank=r;best=outfit;}
  }
  return best;
}
