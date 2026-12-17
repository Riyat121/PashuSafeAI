import Model,{causes,interventions} from '../models/hotspotInvestigation.model.js';
import Incident from '../models/incident.model.js';
import ApiError from '../utils/ApiError.js';
import {compatible} from './dedup.service.js';
import {bounded,comparison,DAY,distance,fields,point,radius,day} from './analytics.service.js';
import {midnight,scenario,sites} from './historicalDemo.js';
import {context,recommend} from './context.service.js';

const demos=new Map();
const invalid=()=>{throw new ApiError(400,'Check the investigation action, notes and IST dates.');};
const clean=v=>typeof v==='string'&&v.trim().length<=1000?v.trim():'';
function fresh(site,actor){
  return {hotspotReference:site.id,location:{type:'Point',coordinates:site.coordinates},
    roadName:site.roadName,roadId:site.roadId,roadDirection:site.roadDirection,linkedIncidentIds:site.ids,
    investigationStatus:'pending',createdBy:actor,suspectedCauses:[],confirmedCauses:[],interventions:[],history:[],__v:0};
}
export function transition(row,input,actor,now){
  const {action,cause,type}=input;
  const notes=clean(input.notes),assignedOfficer=clean(input.assignedOfficer),followUpDate=clean(input.followUpDate);
  const status=row.investigationStatus;
  if(status==='closed'||!notes||!actor) invalid();
  const states={open:'pending',assign:'assigned',inspect:'under_investigation',confirm:'cause_confirmed',
    intervene:'intervention_completed',monitor:'monitoring',close:'closed'};
  if(!Object.hasOwn(states,action)||typeof action!=='string') invalid();
  if(action==='open'&&row.history.length) invalid();
  if(action==='assign'){
    if(!assignedOfficer||assignedOfficer.length>100) invalid();
    row.assignedOfficer=assignedOfficer;
  }
  if(['inspect','confirm'].includes(action)){
    if(!causes.includes(cause)||action==='confirm'&&(cause==='unknown'||!row.suspectedCauses.includes(cause))) invalid();
    const arr=action==='inspect'?row.suspectedCauses:row.confirmedCauses;
    if(!arr.includes(cause)) arr.push(cause);
    row.inspectionNotes=notes;
  }
  if(action==='intervene'){
    const date=new Date(input.date+'+05:30');
    if(!interventions.includes(type)||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(input.date)||
      !Number.isFinite(+date)||day(date)!==input.date.slice(0,10)||date>now||date<=row.interventions.at(-1)?.date) invalid();
    row.interventions.push({type,date,notes});
  }
  if(action==='monitor'){
    if(!row.interventions.length||!/^\d{4}-\d\d-\d\d$/.test(followUpDate)||
      !Number.isFinite(Date.parse(followUpDate))||day(Date.parse(followUpDate))!==followUpDate||followUpDate<day(now)) invalid();
    row.followUpDate=followUpDate;
  }
  row.investigationStatus=states[action];
  row.history.push({actor,at:new Date(now),action,notes,cause:causes.includes(cause)?cause:undefined,assignedOfficer,followUpDate});
  return row;
}
function demoRecords(actor,now){
  const key=actor+day(now);
  if(!demos.has(key)){
    if(demos.size>=50) demos.delete(demos.keys().next().value);
    const rows=scenario(now);
    const records=[1,2].map(i=>{
      const list=rows.filter(r=>r.roadId==='demo-'+i);
      const row=fresh({...list[0],coordinates:point(list[0]),ids:list.map(r=>r._id),id:'sample-'+i},'Simulation');
      const at=midnight(now)-(i===1?15:2)*DAY;
      row.interventions.push({type:interventions[i+1],date:new Date(at),notes:'Fictional historical intervention'});
      row.investigationStatus=i===1?'intervention_completed':'monitoring';
      row.history.push({actor:'Simulation',at:new Date(at),action:'intervene',notes:row.interventions[0].type});
      return row;
    });
    demos.set(key,records);
  }
  return demos.get(key);
}
export async function investigate(site,f,actor,input){
  const {now,demo}=f;
  const action=input?.action;
  // Prefer shared cases even if density expansion moved the cluster centre.
  const records=demo?demoRecords(actor,now):await Model.find({$or:[
    {linkedIncidentIds:{$in:site.ids}},
    {location:{$geoWithin:{$centerSphere:[site.coordinates,radius()/6371000]}}}
  ]}).limit(101);
  if(records.length>100) throw new ApiError(409,'Too many nearby investigations. Review this area manually.');
  const ids=new Set(site.ids);
  const candidates=records.filter(r=>compatible(site,r));
  const matches=candidates.filter(r=>r.linkedIncidentIds.some(id=>ids.has(id)));
  const options=matches.length?matches:candidates.filter(r=>distance(point(r),site.coordinates)<=radius());
  if(options.length>1) throw new ApiError(409,'Several investigations overlap. Narrow the date or species filter.');
  let row=options[0];
  if(action&&action!=='lookup'){
    if(!row&&action!=='open'||row&&action==='open'||row&&(input.version!==row.__v||input.reference!==row.hotspotReference))
      throw new ApiError(409,'Investigation changed. Reopen this location.');
    const base=row||fresh(site,actor);
    if(demo&&action==='intervene') input={...input,date:new Date(now+19800000).toISOString().slice(0,16)};
    const update=transition(demo?structuredClone(base):base,input,actor,now);
    for(const k of ['roadId','roadDirection','roadName']) if(!update[k]&&site[k]) update[k]=site[k];
    update.linkedIncidentIds=[...new Set([...update.linkedIncidentIds,...site.ids])];
    if(demo){
      update.__v++;
      if(row) records[records.indexOf(row)]=update;
      else records.push(update);
      row=update;
    }else{
      try{
        if(row) {row.increment(); await row.save();}
        else row=await Model.create(update);
      }catch(e){
        if(e.code===11000||e.name==='VersionError') throw new ApiError(409,'Concurrent edit. Reload this investigation.');
        throw e;
      }
    }
  }
  const area=action==='lookup'?await context(site,demo):null;
  const comparisons=[];
  let repeat=0;
  // Use fixed intervention geography and all species, independent of dashboard filters.
  for(const work of (row?.interventions||[]).slice(-5).reverse()){
    const at=+new Date(work.date);
    const start=at-14*DAY,end=Math.min(now,at+14*DAY);
    const local=bounded(demo?scenario(now).filter(r=>distance(point(r),point(row))<=radius()):
      await Incident.find({location:{$near:{$geometry:{type:'Point',coordinates:point(row)},$maxDistance:radius()}},
        status:{$in:['verified','resolved']},reportedAt:{$gte:new Date(start),$lt:new Date(end)}})
        .select(fields).limit(2001).lean()).filter(r=>compatible(row,r)&&r.reportedAt>=start&&r.reportedAt<end);
    if(!comparisons.length) repeat=local.filter(r=>r.reportedAt>=at).length;
    comparisons.push({work,periods:[7,14].map(n=>comparison(local,at,n,now))});
  }
  return {demo,record:row||null,comparisons,area,causes,interventions,
    suggestions:recommend(site,area?.features||[],row,repeat),radius:radius()};
}
