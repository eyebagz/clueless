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
function suggest(state,p,locked,current){
  const recent=new Set([...state.history,...state.outfits.filter(o=>!o.draft).sort((a,b)=>b.createdAt-a.createdAt).slice(0,8).map(o=>signature(o.itemIds))]);
  const groups=new Map();
  function slot(i){return i.category==='Tops'&&/hood|jumper|sweater/i.test(i.subcategory+' '+i.name)?'Middle':i.category;}
  for(const i of state.items){
    const key=slot(i);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(i);
  }
  if(!groups.has('Tops')&&groups.has('Middle')){groups.set('Tops',groups.get('Middle'));groups.delete('Middle');}
  let best,rank=-Infinity;
  for(let k=0;k<240;k++){
    const outfit=[...locked];
    for(const [key,pool] of groups){
      if(outfit.some(i=>slot(i)===key||pool.includes(i)))continue;
      if(key==='Middle'&&p.layers!=='Full layers'||key==='Jackets'&&p.layers==='Single top')continue;
      outfit.push(pool[Math.floor(Math.random()*pool.length)]);
    }
    const sig=signature(outfit.map(i=>i.id));
    const scent=outfit.find(i=>i.category==='Cologne');
    const r=grade(outfit,p).score+Math.random()*6+(scent?18*scentFit(scent,p):0)
      +(p.forgot?outfit.reduce((n,i)=>n+24/(1+(i.wears||0)),0):0)
      -(p.avoid&&recent.has(sig)?500:0)-(sig===current?1000:0);
    if(r>rank){rank=r;best=outfit;}
  }
  return best;
}
