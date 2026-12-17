import {config} from './analytics.service.js';
import {sites} from './historicalDemo.js';

const rules={
  waste:['amenity','waste_disposal|waste_transfer_station|waste_basket','Inspect for accessible food waste'],
  market:['amenity','marketplace','Review organic waste disposal'],
  farmland:['landuse','farmland|orchard','Review livestock movement routes'],
  grazing:['landuse','meadow|grass','Check for grazing near traffic'],
  village:['place','village|hamlet','Investigate regular grazing patterns'],
  water:['natural','water','Check animal access paths to water'],
  farm:['landuse','farmyard','Review farm entry and crossing routes'],
  fence:['barrier','fence','Inspect fence continuity and condition']
};
const cache=new Map();
let next=0;
const unavailable=message=>({features:[],message});
export async function context(site,demo,request=fetch){
  if(demo) return {features:sites[Number(site.roadId.split('-')[1])][5],message:'Fictional features for demonstration only'};
  if(process.env.OVERPASS_ENABLED!=='true') return unavailable('External lookup disabled. Inspect in person.');
  const [lon,lat]=site.coordinates.map(x=>x.toFixed(3));
  const area=[config('OVERPASS_RADIUS_METERS',500,1000),lat,lon].join(',');
  const prior=cache.get(area);
  if(prior?.until>Date.now()) return prior.result;
  if(Date.now()<next) return unavailable('Please wait before another map request.');
  next=Date.now()+15000;
  const parts=Object.values(rules).map(([k,v])=>'nwr(around:'+area+')['+k+'~"^('+v+')$"];');
  try{
    const response=await request('https://overpass-api.de/api/interpreter',{
      method:'POST',signal:AbortSignal.timeout(8000),headers:{'User-Agent':'PashuSafeAI/1.0 local officer research'},
      body:new URLSearchParams({data:'[out:json][timeout:6];('+parts.join('')+');out tags 150;'})});
    if(!response.ok) throw Error();
    const data=await response.json();
    if(data.remark||!Array.isArray(data.elements)) throw Error();
    const features=Object.keys(rules).filter(name=>{
      const [k,v]=rules[name];
      return data.elements.some(e=>v.split('|').includes(e.tags?.[k]));
    });
    const result={features,message:'OpenStreetMap contributors · approximate centre · up to 150 features'};
    if(cache.size>=100) cache.delete(cache.keys().next().value);
    cache.set(area,{result,until:Date.now()+86400000});
    return result;
  }catch{return unavailable('Map lookup unavailable. Field review remains available.');}
}
export function recommend(site,features,record,repeat){
  const items=[];
  function add(factor,observation,action,status='Needs field verification',limit='Association alone cannot establish a cause.'){
    items.push({factor,observation,action,status,limit});
  }
  for(const feature of features) add('Nearby '+feature,'Area lookup includes '+feature,rules[feature][2],
    'Unverified','Map coverage may be incomplete. Condition, waste and animal access are unknown.');
  if(site.peak.count>=2) add('Time pattern',site.peak.count+' incidents in the '+site.peak.name+':00 IST hour','Consider a targeted patrol during this hour');
  if(repeat>=2) add('Continued sightings',repeat+' confirmed incidents after intervention','Arrange a follow-up inspection');
  for(const cause of record?.confirmedCauses||[]) add(cause.replaceAll('_',' '),'Officer field finding',
    cause==='damaged_fencing'?'Arrange fence repair and inspect after work':'Plan corrective work with the assigned officer',
    'Officer confirmed','The finding may explain only some sightings.');
  if(!features.length&&!record?.confirmedCauses?.length) add('Unknown cause','No verified local explanation','Conduct an on-site inspection');
  return items;
}
