import { Router } from 'express';
import mongoose from 'mongoose';
import { rateLimit } from 'express-rate-limit';
import { createHash, timingSafeEqual } from 'node:crypto';
import sharp from 'sharp';
import { officerOnly,csrf } from '../middleware/auth.middleware.js';
import upload from '../middleware/upload.middleware.js';
import ApiError from '../utils/ApiError.js';
import { detectAnimals } from '../services/ai.service.js';
import { createAiIncidents } from '../services/incident.service.js';
import Incident from '../models/incident.model.js';
import { monitor,observe,polygon,interrupt,rules,visible,log } from '../services/cctv.js';
import { room,createRoom,command,broadcast,snapshot,invalidate } from '../services/cctvRooms.js';

const Camera=mongoose.model('HighwayCamera',new mongoose.Schema({
  id:{type:String,required:true,unique:true},name:String,road:String,segment:String,section:String,
  position:[Number],direction:String,source:String,roi:[[Number]],enabled:Boolean,
  state:mongoose.Schema.Types.Mixed,revision:{type:Number,default:0}
},{timestamps:true}));
const router=Router();
const limit=n=>rateLimit({windowMs:60000,limit:n,standardHeaders:true,legacyHeaders:false,
  message:{message:'CCTV request limit reached. Wait a minute.'}});
router.use(limit(220));
const frameLimit=limit(50);
const admin=[...officerOnly,csrf];
const bad=message=>new ApiError(400,message);
const demo=req=>room(req.params.code);
router.post('/rooms',limit(10),(_req,res)=>res.json(createRoom()));
router.get('/rooms/:code',(req,res)=>res.json(snapshot(demo(req))));
router.post('/rooms/:code/control',(req,res)=>{
  const r=demo(req);
  // A registered recording can only configure a fictional, isolated room.
  res.json(command(r,req.body||{}));
});

function validateCamera(data){
  const fields=['id','name','road','segment','section'];
  const result={};
  for(const key of fields){
    const value=data[key];
    if(typeof value!=='string'||!value.trim()||value.length>96||/[:@/\\\r\n]/.test(value))
      throw bad('Use short labels only. No addresses or credentials.');
    result[key]=value.trim();
  }
  if(!/^[A-Za-z0-9_-]{1,36}$/.test(result.id))throw bad('Invalid camera ID.');
  const {source,direction,position}=data;
  if(!['recording','camera','adapter'].includes(source)||!['forward','reverse','unknown'].includes(direction))
    throw bad('Invalid source or direction.');
  if(!Array.isArray(position)||position.length!==2||!position.every(Number.isFinite)||
    Math.abs(position[0])>90||Math.abs(position[1])>180)throw bad('Invalid monitored position.');
  return {...result,source,direction,position,roi:[],enabled:true,state:monitor()};
}
async function refresh(rows){
  const ids=rows.flatMap(c=>c.state.hazards.map(h=>h.incidentId)).filter(Boolean);
  if(!ids.length)return rows;
  const records=await Incident.find({_id:{$in:ids}}).select('status reportCount expiresAt +assignedTeam').lean();
  for(const c of rows)for(const h of c.state.hazards){
    const row=records.find(i=>String(i._id)===h.incidentId);
    if(!row){h.status='unavailable';continue;}
    const status=row.status;
    if(h.status!==status)log(c.state,h.animalType+' · '+status);
    if(!h.assigned&&row.assignedTeam)log(c.state,'Response assigned');
    Object.assign(h,{status,assigned:Boolean(row.assignedTeam),expiresAt:+row.expiresAt||0,reports:row.reportCount});
  }
  return rows;
}
async function getCamera(id){
  const c=await Camera.findOne({id}).lean();
  if(!c)throw new ApiError(404,'Camera unavailable.');
  return c;
}
router.get('/cameras',officerOnly,async(req,res)=>{
  const cameras=await refresh(await Camera.find().sort({updatedAt:-1}).limit(100).lean());
  res.json({cameras,rules});
});
router.post('/cameras',admin,async(req,res)=>{
  try{
    const c=await Camera.create(validateCamera(req.body||{}));
    res.status(201).json({id:c.id});
  }catch(e){if(e.code===11000)throw bad('Camera ID already registered.');throw e;}
});
router.patch('/cameras/:id',admin,async(req,res)=>{
  const c=await getCamera(req.params.id);
  const changes={};
  if(typeof req.body.enabled==='boolean')changes.enabled=req.body.enabled;
  else changes.roi=polygon(req.body.roi);
  interrupt(c.state,'Feed unavailable');
  await Camera.updateOne({_id:c._id},{$set:{...changes,state:c.state},$inc:{revision:1}});
  res.json({success:true});
});
router.post('/cameras/:id/scenario',admin,async(req,res)=>{
  const c=await getCamera(req.params.id);
  if(!c.enabled||c.source!=='recording')throw bad('Select an enabled recorded source.');
  const r=room(createRoom().code);
  // Never copy private camera metadata or stored incidents into a public room.
  if(c.roi.length)r.camera.roi=c.roi;
  res.json(snapshot(r));
});
router.get('/alerts',async(_req,res)=>{
  const rows=await refresh(await Camera.find({'state.hazards.0':{$exists:true}}).limit(100).lean());
  const now=Date.now(),provisional=process.env.CCTV_PUBLIC_PROVISIONAL==='true';
  const result=new Map();
  for(const c of rows)for(const h of c.state.hazards){
    if(!visible(h,now,provisional))continue;
    const {incidentId:id,animalType,status,until,expiresAt,direction,segment,position}=h;
    result.set(id,{id,animalType,status,direction,segment:segment==='NX-98'?segment:'unknown',
      position:position.map(n=>Number(n.toFixed(3))),expiresAt:status==='verified'?expiresAt:until});
  }
  res.json([...result.values()]);
});

let busy=false;
function slot(req,res,next){
  if(busy)return res.status(503).json({message:'Camera analysis busy. Retrying.'});
  busy=true;
  res.once('close',()=>{busy=false;});
  next();
}
async function analyze(file,s){
  if(!file||file.mimetype!=='image/jpeg'||file.size>512*1024)throw bad('Expected a JPEG frame up to 512 KiB.');
  const img=sharp(file.buffer,{limitInputPixels:1280*960});
  const preview=await img.resize(48,32,{fit:'fill'}).greyscale().raw().toBuffer()
    .catch(()=>{throw bad('Unable to decode camera frame.');});
  const hash=createHash('sha256').update(file.buffer).digest('hex');
  if(hash===s.digest || Math.max(...preview)-Math.min(...preview)<24)
    throw new ApiError(422,'Frozen or obscured frame. Check the feed.');
  const start=Date.now();
  const result=await detectAnimals(file);
  if(Date.now()-start>rules.freshness)throw new ApiError(503,'Stale inference. Retrying.');
  s.digest=hash;
  s.latency=Date.now()-start;
  return result;
}
router.post('/rooms/:code/frame',frameLimit,slot,upload,async(req,res)=>{
  const r=demo(req),epoch=r.epoch;
  try{
    const result=await analyze(req.file,r.state);
    if(epoch===r.epoch)observe(r.state,r.camera,result);
  }catch(e){
    if(epoch===r.epoch){interrupt(r.state);broadcast(r);}
    throw e;
  }
  broadcast(r);
  res.json(snapshot(r));
});

function adapter(req,res,next){
  const secret=process.env.CCTV_ADAPTER_SECRET;
  const value=Buffer.from(req.get('X-CCTV-Key')||'');
  if(!secret||secret.length<32||secret===process.env.AI_SERVICE_SECRET||secret===process.env.JWT_SECRET||
    req.params.id!==process.env.CCTV_ADAPTER_ID||value.length!==Buffer.byteLength(secret)||
    !timingSafeEqual(value,Buffer.from(secret)))throw new ApiError(403,'Adapter unavailable.');
  next();
}
function ingest(source){
  return async(req,res)=>{
    const c=await getCamera(req.params.id);
    if(!c.enabled||c.source!==source||!c.roi.length)throw bad('Check camera source, availability and road region.');
    const s=c.state;
    const save=async()=>{
      const write=await Camera.updateOne({_id:c._id,revision:c.revision},{$set:{state:s}});
      if(!write.matchedCount)throw new ApiError(409,'Camera configuration changed.');
      invalidate();
    };
    let result;
    try{result=await analyze(req.file,s);}
    catch(error){interrupt(s);await save();throw error;}
    if(!await Camera.exists({_id:c._id,revision:c.revision,enabled:true}))throw bad('Camera changed.');
    await refresh([c]);
    for(const h of observe(s,c,result)){
      const animals=s.boxes.filter(b=>b.qualifies&&b.animalType===h.animalType);
      const [row]=await createAiIncidents(animals,{
        latitude:c.position[0],longitude:c.position[1],roadName:c.road,roadId:c.segment,
        roadDirection:c.direction,description:'CCTV '+c.id+' · '+c.section+' · approximate monitored section'
      },new Map(),{key:'cctv:'+h.id,observedAt:new Date(h.first)});
      h.incidentId=String(row._id);
      h.status=row.status;
      h.reports=row.reportCount;
    }
    await save();
    res.json({state:s});
  };
}
router.post('/cameras/:id/frame',admin,frameLimit,slot,upload,ingest('camera'));
router.post('/adapter/:id/frame',adapter,frameLimit,slot,upload,ingest('adapter'));
export default router;
