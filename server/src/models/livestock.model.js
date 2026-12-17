import mongoose from 'mongoose';
import {randomUUID} from 'node:crypto';

const {Schema}=mongoose;
export const species=['cow','buffalo','goat','horse','sheep','dog','other'];
export const statuses=['registered','unidentified','under_review','transferred'];
export const followStatuses=['review_required','ownership_confirmed','owner_contacted','animal_reclaimed',
  'referred_to_authority','closed','disputed'];
export const methods=['ear_tag','qr','field_inspection'];
const ownerRef={type:String,ref:'LivestockOwner'};
const ownerSchema=new Schema({
  _id:{type:String,default:()=>randomUUID()},ownerId:{type:String,unique:true,default:()=>'OW-'+randomUUID().slice(0,12).toUpperCase()},
  name:{type:String,required:true},contactNumber:String,village:String,district:String,state:String,
  verificationStatus:{type:String,enum:['pending','verified'],default:'pending'},
  createdBy:{type:String,required:true},verifiedBy:String,verifiedAt:Date
},{timestamps:true,optimisticConcurrency:true});
const schema=new Schema({
  animalId:{type:String,unique:true,default:()=>'PS-'+randomUUID().replaceAll('-','').slice(0,12).toUpperCase()},
  qrRef:{type:String,unique:true,default:()=>randomUUID()},
  earTagId:{type:String,uppercase:true,trim:true,unique:true,sparse:true},
  species:{type:String,enum:species,required:true},breed:String,colour:String,gender:String,approximateAge:Number,
  distinguishingFeatures:String,registeredLocality:String,localityPoint:[Number],
  registrationDate:{type:Date,default:Date.now},registrationStatus:{type:String,enum:statuses},
  ownershipStatus:String,currentOwner:ownerRef,createdBy:{type:String,required:true},
  ownershipHistory:[{owner:ownerRef,effectiveAt:Date,actor:String,at:Date,notes:String}],
  decisions:[{incidentId:String,action:String,method:String,notes:String,actor:String,at:Date}],
  followUps:[{incidentId:String,owner:ownerRef,status:{type:String,enum:followStatuses},notes:String,
    explanation:String,condition:String,followUpDate:String,actor:String,at:Date}]
},{timestamps:true,optimisticConcurrency:true});
schema.index({'decisions.incidentId':1});
export const Owner=mongoose.model('LivestockOwner',ownerSchema);
export const Livestock=mongoose.model('Livestock',schema);
