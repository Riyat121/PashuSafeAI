import mongoose from 'mongoose';
import { createHash, randomUUID } from 'node:crypto';
import Incident from '../models/incident.model.js';
import ApiError from '../utils/ApiError.js';
import { publishIncident } from './incidentEvents.js';

const report = new mongoose.Schema({
  _id:String, fingerprint:String, incidentId:mongoose.Schema.Types.ObjectId,
  observedAt:Date, source:String, confidence:Number, animalCount:Number,
  coordinates:[Number], roadName:String, roadId:String, roadDirection:String,
  evidence:{ id:String, expiresAt:Date },
}, {timestamps:true});
report.index({incidentId:1,observedAt:-1});
report.index({fingerprint:1,createdAt:-1});
report.index({'evidence.id':1},{sparse:true});
report.index({'evidence.expiresAt':1},{sparse:true});
export const Report = mongoose.model('IncidentReport',report);
const Gate = mongoose.model('ReportGate',new mongoose.Schema({_id:String,version:Number}));
export const hash = value => createHash('sha256').update(value).digest('hex');
export function setting(name,fallback) {
  const n = Number(process.env[name] || fallback);
  if (!Number.isFinite(n) || n <= 0 || n > 100000) throw new ApiError(503,'Invalid '+name);
  return n;
}
const normalize = s => s?.trim().toLowerCase().replace(/\s+/g,' ');
const roads = ['roadId','roadName','roadDirection'];
export const compatible = (a,b) => roads.every(k =>
  !normalize(a[k]) || !normalize(b[k]) || normalize(a[k]) === normalize(b[k]));

async function nearest(data,query,radius,session) {
  const rows = await Incident.aggregate([
    {$geoNear:{near:data.location,key:'location',distanceField:'distance',spherical:true,
      maxDistance:radius,query:{animalType:data.animalType,...query}}},
    {$project:{roadId:1,roadName:1,roadDirection:1,reportedAt:1,lastSeenAt:1,
      firstSeenAt:1,reportCount:1,recurrenceCount:1,resolvedAt:1}},
  ]).session(session);
  if (query.resolvedAt) rows.sort((a,b)=>b.resolvedAt-a.resolvedAt);
  return rows.find(row=>compatible(row,data));
}

async function record(data,session,options) {
  const {animalType,animalCount,source,confidence,roadName,roadId,roadDirection,reportedAt:at} = data;
  const key = options.key;
  if (key !== undefined && (typeof key!=='string' || !/^[\w.:_-]{1,128}$/.test(key))) throw new ApiError(400,'Invalid Idempotency-Key');
  const fingerprint = hash(JSON.stringify({...data,reportedAt:undefined,_id:undefined,image:options.image}));
  const id = hash(JSON.stringify([options.id ? 'driver' : source,animalType,options.id || key || randomUUID()]));
  const prior = await Report.findOne(key || options.id ? {_id:id} :
    {fingerprint,createdAt:{$gte:new Date(Date.now()-30000)}}).sort({createdAt:-1}).session(session);
  if (prior) {
    if (prior.fingerprint !== fingerprint) throw new ApiError(409,'Request key already used for different data.');
    const row = await Incident.findById(prior.incidentId).session(session);
    if (row && (key || options.id || row.status==='pending' ||
        (row.status==='verified' && row.expiresAt>Date.now()))) return {row};
  }
  const window = setting('DUPLICATE_WINDOW_MINUTES',5)*60000;
  const match = await nearest(data,{
    $or:[{status:'pending'},{status:'verified',expiresAt:{$gt:new Date()}}],
    $expr:{$lte:[{$abs:{$subtract:[{$ifNull:['$lastSeenAt','$reportedAt']},at]}},window]},
  },setting('DUPLICATE_RADIUS_METERS',100),session);
  let row;
  if (match) {
    const changes = {reportCount:(match.reportCount ?? 1)+1,
      firstSeenAt:new Date(Math.min(at,match.firstSeenAt || match.reportedAt))};
    if (at >= (match.lastSeenAt || match.reportedAt))
      Object.assign(changes,{lastSeenAt:at,latestAnimalCount:animalCount});
    for (const k of roads) if (!match[k] && data[k]) changes[k]=data[k];
    row = await Incident.findByIdAndUpdate(match._id,{$set:changes},{session,returnDocument:'after'});
  } else {
    const previous = await nearest(data,{status:'resolved',resolvedAt:{$lt:at,
      $gte:new Date(+at-setting('RECURRENCE_WINDOW_DAYS',7)*86400000)}},
      setting('RECURRENCE_RADIUS_METERS',150),session);
    if (previous) Object.assign(data,{isRecurring:true,previousIncidentId:previous._id,
      recurrenceCount:previous.recurrenceCount || 0});
    row = await new Incident({...data,firstSeenAt:at,lastSeenAt:at,latestAnimalCount:animalCount}).save({session});
  }
  await new Report({_id:id,incidentId:row._id,observedAt:at,fingerprint,source,confidence,
    animalCount,coordinates:data.location.coordinates,roadName,roadId,roadDirection}).save({session});
  return {row,event:match?'updated':'created',reportId:id};
}

// A geospatial read alone cannot prevent two empty snapshots from both inserting.
// Write the same small gate first so Mongo retries competing transactions.
export const repository = {
  async prepare(types) {
    await Promise.all([Report.init(),Incident.init(),Gate.init()]);
    for (const _id of types) {
      try { await Gate.updateOne({_id},{$setOnInsert:{version:0}},{upsert:true}); }
      catch(e) { if (e.code!==11000) throw e; }
    }
  },
  async lock(types,session) {
    for (const _id of types) await Gate.updateOne({_id},{$inc:{version:1}},{session});
  },
  record,
};

export async function persist(entries) {
  const types = entries.map(e=>e.data.animalType).sort();
  await repository.prepare(types);
  const session = await mongoose.startSession();
  let results;
  try {
    await session.withTransaction(async()=>{
      await repository.lock(types,session);
      results=[];
      for (const {data,options} of entries)
        results.push(await repository.record({...data},session,options));
    });
  } finally { await session.endSession(); }
  for (const {row,event,reportId} of results) {
    if (!event) continue;
    publishIncident(event,row);
    if (reportId) entries.find(e=>e.data.animalType===row.animalType).options.onReport?.(reportId,row);
  }
  return results.map(r=>r.row);
}
