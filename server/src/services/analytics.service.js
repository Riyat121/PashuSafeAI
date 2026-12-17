import Incident from '../models/incident.model.js';
import ApiError from '../utils/ApiError.js';
import { compatible,hash } from './dedup.service.js';
import { scenario } from './historicalDemo.js';

export const DAY=86400000;
const offset=19800000;
const iso=t=>new Date(+new Date(t)+offset).toISOString();
export const day=t=>iso(t).slice(0,10);
export function config(key,fallback,max=10000,min=1) {
  const v=Number(process.env[key] ?? fallback);
  if(!Number.isInteger(v)||v<min||v>max) throw new ApiError(503,'Invalid '+key);
  return v;
}
export const radius=()=>config('HOTSPOT_RADIUS_METERS',200,2000);
export function filters(q,now=Date.now()){
  const days=q.days===undefined?config('HOTSPOT_WINDOW_DAYS',30,90):Number(q.days);
  const date=s=>Date.parse(s+'T00:00:00+05:30');
  const custom=q.from!==undefined||q.to!==undefined;
  const from=custom?date(q.from):now-days*DAY;
  const end=custom?date(q.to)+DAY:now;
  if(Object.values(q).some(v=>typeof v!=='string') || !['real','demo'].includes(q.mode??'real') ||
    (q.species&&!Incident.schema.path('animalType').enumValues.includes(q.species)) ||
    !Number.isInteger(days)||days<1||days>90||!(from<end&&from<=now&&end-from<=90*DAY) ||
    (custom&&(day(from)!==q.from||day(end-1)!==q.to||q.to>day(now))))
    throw new ApiError(400,'Choose valid IST dates up to 90 days, ending today or earlier.');
  return {from,to:Math.min(now,end),species:q.species,demo:q.mode==='demo',now};
}
export function distance([x,y],[a,b]){
  const r=Math.PI/180;
  const h=Math.sin((b-y)*r/2)**2+Math.cos(y*r)*Math.cos(b*r)*Math.sin((a-x)*r/2)**2;
  return 12742000*Math.asin(Math.sqrt(Math.min(1,h)));
}
export const point=r=>r.location.coordinates;
const keys=['roadId','roadName','roadDirection'];
function learn(road,r){for(const k of keys) if(!road[k]&&r[k]?.trim()) road[k]=r[k];}
export const confirmed=r=>['verified','resolved'].includes(r.status);
export const unique=rows=>[...new Map(rows.map(r=>[String(r._id),r])).values()];

// DBSCAN expansion. Each cluster accumulates road constraints so an unknown
// segment cannot bridge two known directions. Include the seed in minPoints.
export function cluster(input,m=radius(),min=config('HOTSPOT_MIN_INCIDENTS',3,100,2)){
  const rows=unique(input).filter(confirmed).sort((a,b)=>keys.filter(k=>b[k]).length-keys.filter(k=>a[k]).length ||
    a.reportedAt-b.reportedAt || String(a._id).localeCompare(String(b._id)));
  const taken=new Set(),groups=[];
  for(const seed of rows){
    if(taken.has(seed)) continue;
    const road={},members=new Set([seed]);
    learn(road,seed);
    for(const center of members){
      const trial={...road},neighbors=[];
      for(const r of rows){
        if(taken.has(r)||Math.abs(point(center)[1]-point(r)[1])*111000>m||distance(point(center),point(r))>m||!compatible(trial,r)) continue;
        learn(trial,r);
        neighbors.push(r);
      }
      if(neighbors.length>=min){
        Object.assign(road,trial);
        neighbors.forEach(r=>members.add(r));
      }
    }
    if(members.size>=min){
      members.forEach(r=>taken.add(r));
      groups.push({road,rows:[...members]});
    }
  }
  return groups;
}
const round=n=>Math.round(n*10)/10;
export function metrics(input,now){
  const rows=unique(input).filter(r=>r.status!=='rejected');
  const history=rows.filter(confirmed);
  const count=history.length, hours=Array.from({length:24},(_,i)=>({name:String(i).padStart(2,'0'),count:0}));
  const species=new Map(),times=[];
  for(const r of history){
    hours[Number(iso(r.reportedAt).slice(11,13))].count++;
    species.set(r.animalType,1+(species.get(r.animalType)||0));
    if(r.status==='resolved' && r.resolvedAt>=r.reportedAt) times.push((r.resolvedAt-r.reportedAt)/60000);
  }
  times.sort((a,b)=>a-b);
  const n=times.length,recurring=history.filter(r=>r.isRecurring).length;
  const animals=[...species].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count);
  const peak=[...hours].sort((a,b)=>b.count-a.count)[0];
  return {incidentCount:rows.length,confirmed:count,reportCount:rows.reduce((t,r)=>t+(r.reportCount??1),0),
    pending:rows.length-count,active:history.filter(r=>r.status==='verified'&&r.expiresAt>now).length,
    resolved:history.filter(r=>r.status==='resolved').length,recurring,recurrenceRate:count?round(100*recurring/count):null,
    averageMinutes:n?round(times.reduce((a,b)=>a+b,0)/n):null,
    medianMinutes:n?round((times[(n-1)>>1]+times[n>>1])/2):null,
    dominant:animals[0]?.name,peak:count?peak:null,species:animals,hours};
}
export function score(rows,now){
  const points=(key,n,value,cap)=>Math.min(cap,n*config('HOTSPOT_'+key+'_POINTS',value,100,0));
  const breakdown={
    frequency:points('FREQUENCY',rows.length,4,40),
    recent:points('RECENT',rows.filter(r=>+r.reportedAt>=now-7*DAY).length,5,20),
    recurrence:points('RECURRENCE',rows.filter(r=>r.isRecurring).length,5,20),
    unresolved:points('UNRESOLVED',rows.filter(r=>r.status==='verified').length,5,20)};
  const total=Object.values(breakdown).reduce((a,b)=>a+b);
  return {breakdown,total,priority:total>=80?'Critical':total>=55?'High':total>=30?'Medium':'Low'};
}
export const fields={animalType:1,status:1,location:1,roadId:1,roadName:1,roadDirection:1,
  isRecurring:1,reportedAt:1,resolvedAt:1,expiresAt:1,lastSeenAt:1,reportCount:1};
const limit=2000;
export function bounded(rows){
  if(rows.length>limit) throw new ApiError(422,'Over 2,000 incidents. Narrow the date range or species.');
  return rows;
}
export async function dashboard(f){
  const {demo,now,from,to,species}=f;
  const rows=bounded(demo?scenario(now).filter(r=>r.reportedAt>=from&&r.reportedAt<to&&(!species||r.animalType===species)):
    await Incident.aggregate([{$match:{reportedAt:{$gte:new Date(from),$lt:new Date(to)},status:{$ne:'rejected'},
      ...(species?{animalType:species}:{})}},{$project:fields},{$limit:limit+1}]));
  const {hours,species:distribution,...overview}=metrics(rows,now);
  const days=new Map();
  for(let t=Date.parse(day(from)+'T00:00:00+05:30');t<to;t+=DAY) days.set(day(t),0);
  for(const r of rows.filter(confirmed)) days.set(day(r.reportedAt),days.get(day(r.reportedAt))+1);
  const hotspots=cluster(rows).map(({road,rows:list})=>{
    list.sort((a,b)=>a.reportedAt-b.reportedAt);
    const ids=list.map(r=>String(r._id));
    const coordinates=[0,1].map(i=>list.reduce((t,r)=>t+point(r)[i],0)/list.length);
    const {hours,...stats}=metrics(list,now);
    return {...road,...stats,...score(list,now),coordinates,ids,id:hash(ids.join(',')).slice(0,24),
      incompleteRoad:list.some(r=>!r.roadDirection||!r.roadId),
      first:list[0].reportedAt,last:new Date(Math.max(...list.map(r=>+(r.lastSeenAt||r.reportedAt)))),
      incidents:list.map(({_id,animalType,reportedAt,status,isRecurring})=>({_id,animalType,reportedAt,status,isRecurring}))};
  }).sort((a,b)=>b.total-a.total||b.confirmed-a.confirmed);
  return {demo,windowDays:config('HOTSPOT_WINDOW_DAYS',30,90),overview,hotspots,trends:[...days].map(([name,count])=>({name,count})),species:distribution,'peak-hours':hours};
}
export function comparison(rows,date,days,now){
  const at=+new Date(date),span=days*DAY;
  const cases=unique(rows).filter(confirmed);
  const count=(a,b)=>cases.filter(r=>r.reportedAt>=a&&r.reportedAt<b).length;
  const before=count(at-span,at),complete=now>=at+span,after=complete?count(at,at+span):null;
  return {before,after,days,complete,until:new Date(at+span),change:complete&&before?round(100*(after-before)/before):null};
}
