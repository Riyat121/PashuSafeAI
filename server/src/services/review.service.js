import { Report } from './dedup.service.js';
import mongoose from 'mongoose';
import Incident, { privateFields, resolutionTypes } from '../models/incident.model.js';
import ApiError from '../utils/ApiError.js';
import { publishIncident } from './incidentEvents.js';

const teams = () => (process.env.DEMO_TEAMS ||
  'Highway Patrol Team A,Highway Patrol Team B,Animal Rescue Team,Municipal Response Team')
  .split(',').map(s => s.trim()).filter(s => s && s.length <= 100);
const includePrivate = privateFields.map(field => '+' + field).join(' ');
const idOf = id => {
  if (!mongoose.isObjectIdOrHexString(id)) throw new ApiError(400,'Invalid ID.');
  return new mongoose.Types.ObjectId(id);
};
function validate(input, allowed) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(key => !allowed.includes(key)))
    throw new ApiError(400,'Unexpected review fields.');
}
function text(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 1000)
    throw new ApiError(400,'Provide a note or reason of 1 to 1000 characters.');
  return value.trim();
}
const inactive = now => ({ $or:[{ expiresAt:{ $lte:now } },{ expiresAt:null }] });

async function commit(filter, updates, history, event) {
  const row = await Incident.findOneAndUpdate(filter,
    { $set:updates, $push:{statusHistory:history} },
    { returnDocument:'after', runValidators:true });
  if (!row) {
    if (!await Incident.exists({_id:filter._id})) throw new ApiError(404,'Incident not found.');
    throw new ApiError(409,'Incident state changed. Refresh and review it again.');
  }
  publishIncident(event,row);
  return row;
}

export async function updateIncidentStatus(id,input,actor) {
  const action = input?.status;
  const now = new Date();
  const reconfirm = action === 'reconfirmed';
  const previous = reconfirm || action === 'resolved' ? 'verified' : 'pending';
  const status = reconfirm ? 'verified' : action;
  const filter = { _id:idOf(id), status:{ $in:[previous] } };
  const updates = { status };
  const history = { action, previousStatus:previous, newStatus:status, timestamp:now, changedBy:idOf(actor) };
  if (status === 'verified') {
    validate(input,['status','verificationNotes']);
    if (reconfirm) Object.assign(filter,inactive(now));
    const minutes = Number(process.env.HAZARD_TTL_MINUTES || 10);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)
      throw new ApiError(503,'Invalid hazard lifetime.');
    if (!reconfirm) {
      const current = await Incident.findById(filter._id).select('isRecurring recurrenceCount').lean();
      if (current?.isRecurring) updates.recurrenceCount = (current.recurrenceCount || 0)+1;
    }
    history.notes = text(input.verificationNotes);
    Object.assign(updates,{ verifiedBy:actor, verifiedAt:now, verificationNotes:history.notes,
      expiresAt:new Date(now.getTime()+minutes*60000) });
  } else if (status === 'rejected') {
    validate(input,['status','rejectionReason']);
    history.notes = text(input.rejectionReason);
    Object.assign(updates,{ rejectedBy:actor, rejectionReason:history.notes });
  } else if (status === 'resolved') {
    validate(input,['status','resolutionNotes','resolutionType']);
    if (!resolutionTypes.includes(input.resolutionType)) throw new ApiError(400,'Choose a resolution type.');
    history.notes = text(input.resolutionNotes);
    history.resolutionType = input.resolutionType;
    Object.assign(updates,{ resolvedBy:actor, resolvedAt:now, resolutionNotes:history.notes,
      resolutionType:input.resolutionType });
  } else throw new ApiError(400,'Unsupported review action.');
  return commit(filter,updates,history,status);
}

export async function assignTeam(id,input,actor) {
  validate(input,['assignedTeam','notes','previousTeam']);
  const team = input.assignedTeam;
  if (!teams().includes(team) || (input.previousTeam != null && typeof input.previousTeam !== 'string'))
    throw new ApiError(400,'Choose a simulated team.');
  if (team === input.previousTeam) throw new ApiError(409,'Team already assigned.');
  const now = new Date();
  return commit({ _id:idOf(id), status:'verified', expiresAt:{ $gt:now }, assignedTeam:input.previousTeam ?? null },
    { assignedTeam:team, assignedAt:now },
    { previousStatus:'verified', newStatus:'verified', changedBy:idOf(actor), timestamp:now,
      notes:text(input.notes), team, action:'assigned' }, 'updated');
}

export async function reviewDetail(id) {
  const row = await Incident.findById(idOf(id)).select(includePrivate).lean();
  if (!row) throw new ApiError(404,'Incident not found.');
  row.reports = await Report.find({incidentId:row._id}).sort({observedAt:-1}).limit(30)
    .select('source observedAt animalCount confidence evidence -_id').lean();
  for (const r of row.reports) if (!(r.evidence?.expiresAt>Date.now()) || process.env.EVIDENCE_ENABLED!=='true') delete r.evidence;
  if (row.previousIncidentId) row.previous = await Incident.findById(row.previousIncidentId).select('resolvedAt roadName').lean();
  return row;
}

export async function reviewList(query) {
  validate(query,['tab','page','search','animalType','source']);
  const { tab='pending', page='1', search='', animalType='', source='' } = query;
  const now = new Date();
  const active = { status:'verified', expiresAt:{ $gt:now } };
  const tabs = {
    pending:{status:'pending'}, active,
    assigned:{...active,assignedTeam:{$type:'string'}},
    expired:{status:'verified',...inactive(now)},
    resolved:{status:'resolved'}, rejected:{status:'rejected'},
  };
  if (![tab,page,search,animalType,source].every(v => typeof v === 'string') ||
      (!Object.hasOwn(tabs,tab) && tab!=='history') || !/^[1-9]\d{0,5}$/.test(page) || search.length > 100 ||
      (animalType && !Incident.schema.path('animalType').enumValues.includes(animalType)) ||
      (source && !Incident.schema.path('source').enumValues.includes(source)))
    throw new ApiError(400,'Invalid review filters.');
  const filter = tab==='history'?{}:{ ...tabs[tab] };
  if (animalType) filter.animalType = animalType;
  if (source) filter.source = source;
  if (search.trim()) {
    const term = search.trim();
    const match = new RegExp(RegExp.escape ? RegExp.escape(term) : term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i');
    const choices = ['address','roadName','animalType','assignedTeam'].map(field => ({[field]:match}));
    if (mongoose.isObjectIdOrHexString(term)) choices.push({_id:idOf(term)});
    filter.$and = [{$or:choices}];
  }
  const [incidents,total,counts] = await Promise.all([
    Incident.find(filter).select('+assignedTeam +assignedAt').sort({reportedAt:-1,_id:-1})
      .skip((Number(page)-1)*10).limit(10).lean(),
    Incident.countDocuments(filter),
    Promise.all(Object.values(tabs).map(criteria => Incident.countDocuments(criteria))),
  ]);
  return {incidents,total,teams:teams(),resolutionTypes,
    stats:Object.fromEntries(Object.keys(tabs).map((key,i) => [key,counts[i]]))};
}
