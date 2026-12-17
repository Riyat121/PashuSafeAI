import {Owner,Livestock,methods,followStatuses,species,statuses} from '../models/livestock.model.js';
import Incident from '../models/incident.model.js';
import ApiError from '../utils/ApiError.js';
import {DAY,day,confirmed,config,distance,cluster,point,fields} from './analytics.service.js';
import {compatible} from './dedup.service.js';
import {demoRegistry} from './livestockDemo.js';

const bad=(msg='Check the registry fields.')=>{throw new ApiError(400,msg);};
const conflict=()=>{throw new ApiError(409,'Record changed or already linked. Reload before retrying.');};
const missing=()=>{throw new ApiError(404,'No matching record in this registry.');};
function text(v,max=120,required=false){
  if(v===undefined&&!required) return '';
  if(typeof v!=='string'||v.trim().length>max||required&&!v.trim()||/[\x00-\x08]/.test(v)) bad();
  return v.trim();
}
function allow(data,keys){
  if(!data||Array.isArray(data)||typeof data!=='object'||Object.keys(data).some(k=>!keys.includes(k))) bad();
}
export function tag(v){
  const t=text(v,48).toUpperCase();
  if(t&&!/^[A-Z0-9][A-Z0-9-]*$/.test(t)) bad('Use letters, numbers or hyphens for the ear tag.');
  return t||undefined;
}
export function mask(owner){
  const {ownerId,name,verificationStatus,contactNumber}=owner;
  return {ownerId,name,verificationStatus,contactNumber:contactNumber?'•••• '+contactNumber.slice(-4):'Unavailable'};
}
export function registry(mode,actor){
  if(!['real','demo'].includes(mode)) bad('Select a registry.');
  return {actor,demo:mode==='demo'?demoRegistry(actor):null};
}
export async function owners(ctx){
  const list=ctx.demo?.owners??await Owner.find().sort({createdAt:-1}).limit(1001).lean();
  if(list.length>1000) bad('Prototype owner capacity reached.');
  return list;
}
const findOwner=async(ctx,id)=>{
  const key=text(id,50,true);
  return (ctx.demo?ctx.demo.owners.find(r=>r.ownerId===key):await Owner.findOne({ownerId:key}))||missing();
};
export async function registerOwner(ctx,b){
  if(ctx.demo) bad('Use a fictional owner from the demo list.');
  allow(b,['name','village','district','state','contactNumber','verified']);
  const contactNumber=text(b.contactNumber,16);
  if(contactNumber&&!/^\+?[0-9]{7,11}$/.test(contactNumber)) bad('Check the optional contact number.');
  if(await Owner.countDocuments({})>=1000) bad('Prototype owner capacity reached.');
  const row=await Owner.create({name:text(b.name,100,true),contactNumber,village:text(b.village),
    district:text(b.district),state:text(b.state),createdBy:ctx.actor,
    ...(b.verified===true?{verificationStatus:'verified',verifiedAt:new Date(),verifiedBy:ctx.actor}:{})});
  return mask(row);
}
export async function verifyOwner(ctx,id){
  if(ctx.demo) bad();
  const row=await findOwner(ctx,id);
  if(row.verificationStatus!=='verified'){
    Object.assign(row,{verificationStatus:'verified',verifiedBy:ctx.actor,verifiedAt:new Date()});
    await row.save();
  }
  return mask(row);
}
export function transfer(row,owner,effective,notes,actor,now=new Date()){
  if(owner.verificationStatus!=='verified'||row.currentOwner===owner._id) bad('Choose a different verified owner.');
  const effectiveAt=effective?new Date(text(effective,16,true)+'+05:30'):now;
  if(!Number.isFinite(+effectiveAt)||effectiveAt>now||effectiveAt<=row.ownershipHistory.at(-1)?.effectiveAt||
     effective&&(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(effective)||day(effectiveAt)!==effective.slice(0,10)))
    bad('Use a past IST time after the preceding ownership entry.');
  row.ownershipHistory.push({owner:owner._id,effectiveAt,actor,at:now,notes:text(notes,500,true)});
  row.currentOwner=owner._id;
  row.ownershipStatus='confirmed';
  row.registrationStatus=row.ownershipHistory.length>1?'transferred':'registered';
}
export async function register(ctx,b){
  if(ctx.demo) bad('Demo registrations are preloaded.');
  allow(b,['earTagId','species','gender','breed','colour','approximateAge','distinguishingFeatures',
    'registeredLocality','latitude','longitude','ownerId','effective','review']);
  if(b.approximateAge!=null&&!['string','number'].includes(typeof b.approximateAge)) bad();
  const age=b.approximateAge===''||b.approximateAge===undefined?undefined:Number(text(String(b.approximateAge),6,true));
  if(!species.includes(b.species)||!['male','female','unknown'].includes(b.gender??'unknown')||
    age!==undefined&&(!Number.isFinite(age)||age<0||age>80)) bad();
  const localityPoint=[];
  if(b.latitude||b.longitude){
    const lat=Number(text(b.latitude,20,true)),lon=Number(text(b.longitude,20,true));
    if(!(Math.abs(lat)<=90&&Math.abs(lon)<=180)) bad('Check locality coordinates.');
    localityPoint.push(+lon.toFixed(3),+lat.toFixed(3));
  }
  if(await Livestock.countDocuments({})>=1000) bad('Prototype registry capacity reached.');
  const row=new Livestock({earTagId:tag(b.earTagId),species:b.species,gender:b.gender||'unknown',
    breed:text(b.breed),colour:text(b.colour),approximateAge:age,distinguishingFeatures:text(b.distinguishingFeatures,500),
    registeredLocality:text(b.registeredLocality),localityPoint,createdBy:ctx.actor,
    registrationStatus:b.review===true?'under_review':'unidentified',ownershipStatus:'unknown'});
  if(b.ownerId) transfer(row,await findOwner(ctx,b.ownerId),b.effective,'Initial registration',ctx.actor);
  await row.save();
  return {animalId:row.animalId};
}
const latest=(rows,key)=>new Map(rows.map(d=>[d[key],d]));
export const linked=row=>[...latest(row.decisions,'incidentId').values()].filter(d=>d.action==='confirm');
export const ownerAt=(row,time)=>row.ownershipHistory.findLast(h=>h.effectiveAt<=time)?.owner;
function syncDispute(row){
  if(!row.currentOwner) return;
  const ids=new Set(linked(row).map(d=>d.incidentId));
  const latestReview=row.followUps.findLast(f=>ids.has(f.incidentId)&&f.owner===row.currentOwner&&
    ['disputed','ownership_confirmed'].includes(f.status));
  row.ownershipStatus=latestReview?.status==='disputed'?'disputed':'confirmed';
}
export function decide(row,incident,b,actor){
  const incidentId=String(incident._id);
  const active=linked(row).some(d=>d.incidentId===incidentId);
  if(!['confirm','reject','correct'].includes(b.action)||!methods.includes(b.method)) bad();
  if(active!==(b.action==='correct')) conflict();
  if(b.action==='confirm'&&(!confirmed(incident)||incident.animalType!==row.species))
    bad('Confirmation needs a verified or resolved incident of the same species.');
  row.decisions.push({incidentId,action:b.action,method:b.method,notes:text(b.notes,500,true),actor,at:new Date()});
  if(b.action==='correct') syncDispute(row);
}
async function incidents(ctx,ids){
  if(!ids.length) return [];
  return ctx.demo?ctx.demo.incidents.filter(r=>ids.includes(r._id)):
    Incident.find({_id:{$in:ids}}).select(fields).lean();
}
export function follow(row,r,b,actor){
  const incidentId=String(r._id);
  const owner=ownerAt(row,r.reportedAt);
  const followUpDate=text(b.followUpDate,10);
  if(!linked(row).some(d=>d.incidentId===incidentId)||!confirmed(r)||!followStatuses.includes(b.status)||
    !['','lost','escaped'].includes(b.condition??'')||
    followUpDate&&(!/^\d{4}-\d\d-\d\d$/.test(followUpDate)||!Number.isFinite(Date.parse(followUpDate))||
      day(Date.parse(followUpDate))!==followUpDate||followUpDate<day(Date.now()))) bad();
  if(!owner&&['ownership_confirmed','owner_contacted'].includes(b.status)) bad('Historical owner unknown.');
  row.followUps.push({incidentId,owner,status:b.status,actor,at:new Date(),condition:b.condition,
    explanation:text(b.explanation,500),notes:text(b.notes,500,true),followUpDate});
  syncDispute(row);
}
export async function update(ctx,id,b){
  const row=ctx.demo?structuredClone(ctx.demo.animals.find(r=>r.animalId===id)):await Livestock.findOne({animalId:id});
  if(!row) missing();
  if(b.version!==row.__v) conflict();
  if(b.action==='transfer'){
    allow(b,['action','ownerId','effective','notes','version']);
    transfer(row,await findOwner(ctx,b.ownerId),b.effective,b.notes,ctx.actor);
  }else{
    const incidentId=text(b.incidentId,40,true);
    if(!ctx.demo&&!/^[a-f0-9]{24}$/.test(incidentId)) bad();
    const [r]=await incidents(ctx,[incidentId]);
    if(!r) missing();
    if(b.action==='follow'){
      allow(b,['action','incidentId','notes','explanation','status','condition','followUpDate','version']);
      follow(row,r,b,ctx.actor);
    }else{
      allow(b,['action','incidentId','method','notes','version']);
      decide(row,r,b,ctx.actor);
    }
  }
  if(ctx.demo){
    const idx=ctx.demo.animals.findIndex(r=>r.animalId===id);
    if(ctx.demo.animals[idx].__v!==row.__v) conflict();
    row.__v++;
    ctx.demo.animals[idx]=row;
  }else{row.increment();await row.save();}
  return {animalId:id};
}

const basic=r=>({animalId:r.animalId,species:r.species,breed:r.breed,colour:r.colour,gender:r.gender,
  earTagId:r.earTagId,approximateAge:r.approximateAge,distinguishingFeatures:r.distinguishingFeatures,
  registrationStatus:r.registrationStatus,ownershipStatus:r.ownershipStatus,registeredLocality:r.registeredLocality,version:r.__v});
export async function lookup(ctx,q){
  let filter;
  if(q.qr!==undefined){
    if(typeof q.qr!=='string'||!(/^[0-9a-f]{32}$|^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/).test(q.qr))
      bad('Invalid PashuSafe QR reference.');
    filter={qrRef:q.qr};
  }else{
    const earTagId=tag(q.tag);
    if(!earTagId) bad('Enter a tag ID.');
    filter={earTagId};
  }
  const row=ctx.demo?ctx.demo.animals.find(r=>Object.entries(filter).every(([k,v])=>r[k]===v)):
    await Livestock.findOne(filter).lean();
  return basic(row||missing());
}
export async function associationList(ctx,id){
  if(!ctx.demo&&!/^[a-f0-9]{24}$/.test(id)) bad();
  const rows=ctx.demo?.animals??await Livestock.find({'decisions.incidentId':id}).lean();
  return rows.filter(r=>r.decisions.some(d=>d.incidentId===id)).map(r=>({...basic(r),
    active:linked(r).some(d=>d.incidentId===id),audit:r.decisions.filter(d=>d.incidentId===id)}));
}
export function flag(history,now){
  const days=config('LIVESTOCK_REVIEW_DAYS',30,365);
  const threshold=config('LIVESTOCK_REVIEW_COUNT',3,100,2);
  return {days,threshold,review:history.filter(r=>r.reportedAt>=now-days*DAY).length>=threshold};
}
export async function list(ctx,q){
  const page=Number(q.page||1),term=text(q.search).toLowerCase();
  if(!Number.isSafeInteger(page)||page<1||q.status&&!statuses.includes(q.status)||q.species&&!species.includes(q.species)) bad();
  const animals=ctx.demo?.animals??await Livestock.find().select('-decisions.notes -followUps.notes -followUps.explanation -ownershipHistory.notes')
    .sort({registrationDate:-1,_id:-1}).limit(1001).lean();
  if(animals.length>1000) bad('Prototype registry capacity reached.');
  const people=await owners(ctx);
  const ids=[...new Set(animals.flatMap(a=>linked(a).map(l=>l.incidentId)))];
  const valid=new Map((await incidents(ctx,ids)).filter(confirmed).map(r=>[String(r._id),r]));
  const all=animals.map(a=>{
    const sightings=linked(a).map(d=>valid.get(d.incidentId)).filter(Boolean);
    const reclaimed=a.followUps.some(f=>f.status==='animal_reclaimed'&&sightings.some(r=>String(r._id)===f.incidentId));
    return {...basic(a),count:sightings.length,review:flag(sightings,Date.now()).review,
      reclaimed,owner:people.find(p=>p._id===a.currentOwner)?.name};
  });
  const count=fn=>all.filter(fn).length;
  const stats={registered:count(a=>['registered','transferred'].includes(a.registrationStatus)),
    unidentified:count(a=>a.registrationStatus==='unidentified'),owners:people.length,
    repeat:count(a=>a.count>=2),pending:count(a=>a.registrationStatus==='under_review'||a.ownershipStatus==='disputed'),
    reclaimed:count(a=>a.reclaimed)};
  const rows=all.filter(a=>(!q.status||a.registrationStatus===q.status)&&(!q.species||a.species===q.species)&&
    [a.animalId,a.earTagId,a.registeredLocality,a.owner].some(v=>v?.toLowerCase().includes(term)));
  return {stats,rows:rows.slice((page-1)*8,page*8),total:rows.length,owners:people.map(mask),species,statuses,followStatuses,methods};
}
export async function profile(ctx,id){
  const row=ctx.demo?ctx.demo.animals.find(a=>a.animalId===id):await Livestock.findOne({animalId:id}).lean();
  if(!row) missing();
  const people=await owners(ctx);
  const ownerName=ref=>people.find(p=>p._id===ref)?.name||'Unknown at sighting';
  const owner=people.find(p=>p._id===row.currentOwner);
  const ids=linked(row).map(d=>d.incidentId);
  const history=(await incidents(ctx,ids)).filter(confirmed).sort((a,b)=>a.reportedAt-b.reportedAt)
    .map(r=>({...r,ownerName:ownerName(ownerAt(row,r.reportedAt))}));
  const places=[];
  for(const r of history){
    const existing=places.find(p=>compatible(p,r)&&distance(point(p),point(r))<=200);
    if(existing) existing.visits++;
    else places.push({...r,visits:1});
  }
  const now=Date.now();
  const recent=n=>history.filter(r=>r.reportedAt>=now-n*DAY).length;
  const window=config('HOTSPOT_WINDOW_DAYS',30,90);
  const nearby=ctx.demo?.incidents??(ids.length?await Incident.find({status:{$in:['verified','resolved']},
    reportedAt:{$gte:new Date(now-window*DAY)}}).select(fields).limit(2001).lean():[]);
  const hotspots=nearby.length>2000?null:cluster(nearby.filter(r=>r.reportedAt>=now-window*DAY))
    .filter(g=>g.rows.some(r=>ids.includes(String(r._id)))).map(g=>({name:g.road.roadName||'Unnamed area',
      recurring:g.rows.filter(r=>r.isRecurring).length,appearances:g.rows.filter(r=>ids.includes(String(r._id))).length}));
  return {...basic(row),qrRef:row.qrRef,registrationDate:row.registrationDate,localityPoint:row.localityPoint,
    currentOwner:owner?{...mask(owner),contactNumber:owner.contactNumber,village:owner.village,district:owner.district,state:owner.state}:null,
    ownershipHistory:row.ownershipHistory.map(h=>({...h,name:ownerName(h.owner)})),decisions:row.decisions,
    followUps:row.followUps.map(h=>({...h,name:ownerName(h.owner)})),history,places,hotspots,
    repeat:{total:history.length,week:recent(7),month:recent(30),...flag(history,now)}};
}
export async function hotspotLivestock(ctx,ids){
  const animals=ctx.demo?.animals??await Livestock.find({'decisions.incidentId':{$in:ids}})
    .select('animalId decisions registrationStatus registeredLocality').lean();
  const rows=animals.map(r=>({animalId:r.animalId,locality:r.registeredLocality,
    unidentified:r.registrationStatus==='unidentified',count:linked(r).filter(d=>ids.includes(d.incidentId)).length})).filter(r=>r.count);
  return {identified:rows.filter(r=>!r.unidentified).length,unidentified:rows.filter(r=>r.unidentified).length,rows};
}
