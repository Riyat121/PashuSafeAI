import mongoose from 'mongoose';
export const causes=['garbage_accumulation','damaged_fencing','grazing_activity','livestock_crossing',
  'open_food_waste','nearby_water_source','insufficient_barrier','other','unknown'];
export const interventions=['Garbage removal','Fence repair','Waste management improvement','Patrol scheduling',
  'Road signage installation','Livestock owner follow-up','Crossing assessment','Other intervention'];
export const statuses=['pending','assigned','under_investigation','cause_confirmed','intervention_completed','monitoring','closed'];
const schema=new mongoose.Schema({
  hotspotReference:{type:String,required:true,unique:true},location:{type:{type:String,default:'Point'},coordinates:[Number]},
  roadName:String,roadDirection:String,roadId:String,linkedIncidentIds:[String],assignedOfficer:String,
  suspectedCauses:[String],confirmedCauses:[String],inspectionNotes:String,followUpDate:String,
  investigationStatus:{type:String,enum:statuses},createdBy:String,
  history:[{actor:String,at:Date,action:String,notes:String,cause:String,assignedOfficer:String,followUpDate:String}],
  interventions:[{type:{type:String,enum:interventions},date:Date,notes:String}]
},{timestamps:true,optimisticConcurrency:true});
schema.index({linkedIncidentIds:1});
schema.index({location:'2dsphere'});
export default mongoose.model('HotspotInvestigation',schema);
