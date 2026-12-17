import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID,randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import app from '../src/app.js';
import Authority from '../src/models/authority.model.js';
import Incident from '../src/models/incident.model.js';
import {Owner,Livestock} from '../src/models/livestock.model.js';
import {DAY} from '../src/services/analytics.service.js';

const uri=process.env.TEST_MONGO_URI;
if(!/^mongodb(?:\+srv)?:\/\/[^/]+\/pashusafe_test(?:_\w+)?(?:\?.*)?$/.test(uri||'')) throw Error('Dedicated TEST_MONGO_URI required');
const dbName='pashusafe_test_'+randomUUID().replaceAll('-','');
process.env.JWT_SECRET=randomBytes(48).toString('hex');
const account=new Authority({name:'Test',department:'Demo',designation:'Officer',jurisdiction:'Noida',
  email:randomUUID()+'@example.test',password:randomBytes(22).toString('hex')});
const login={email:account.email,password:account.password};
const ids=[];
let http;
try{
  await mongoose.connect(uri,{dbName,serverSelectionTimeoutMS:8000});
  assert.equal(mongoose.connection.name,dbName);
  await Promise.all([Owner.init(),Livestock.init(),Incident.init(),account.save()]);
  http=app.listen(0,'127.0.0.1');
  await once(http,'listening');
  const base='http://127.0.0.1:'+http.address().port+'/api/v1';
  const headers={'Content-Type':'application/json'};
  const request=(path,data)=>fetch(base+path,{headers,method:data?'POST':'GET',body:data?JSON.stringify(data):undefined});

  const call=async(path='',data,status=200,mode='real')=>{
    const r=await request('/livestock'+path+(path.includes('?')?'&':'?')+'mode='+mode,data&&{...data,mode});
    if(r.status!==status) console.log('Unexpected status',r.status,path.split('?')[0].split('/')[1],status);
    assert.equal(r.status,status);
    return (await r.json()).data;
  };
  await call('',null,401);
  const session=await request('/auth/login',login);
  assert.equal(session.status,200);
  headers.cookie=session.headers.get('set-cookie').split(';')[0];
  await call('',{},403);
  headers['X-CSRF-Token']=(await session.json()).data.csrfToken;
  await Authority.updateOne({_id:account._id},{role:'observer'});
  await call('',null,403);
  await Authority.updateOne({_id:account._id},{role:'authority'});
  const first=await call('/owners',{name:'Fixture A',contactNumber:'0000000000',verified:true});
  const second=await call('/owners',{name:'Fixture B'});
  assert.ok(!(await call()).owners.some(r=>r.contactNumber==='0000000000'));
  await call('/owners',{name:'Fixture',aadhaar:'none'},400);
  const input={species:'cow',earTagId:'case-100',ownerId:first.ownerId,registeredLocality:'Test pasture',
    effective:new Date(Date.now()-5*DAY+19800000).toISOString().slice(0,16)};
  const {animalId}=await call('',input);
  await call('',{...input,earTagId:' CASE-100 '},409);
  await call('',{species:'goat'});
  await call('',{species:'goat'});
  await call('',{species:'horse',ownerId:second.ownerId},400);
  await call('/owners/'+second.ownerId+'/verify',{});
  const path='/'+animalId;
  const profile=()=>call(path);
  const a=await profile();
  assert.equal((await call('/lookup?qr='+a.qrRef)).animalId,animalId);
  assert.equal((await call('/lookup?tag=case-100')).animalId,animalId);
  await call('/lookup?qr=garbage',null,400);
  assert.equal(a.currentOwner.contactNumber,'0000000000');
  const change=async(action,b,status=200)=>call(path+'/actions',{version:(await profile()).version,action,notes:'Fixture action',...b},status);
  await change('transfer',{ownerId:second.ownerId});
  assert.equal((await profile()).ownershipHistory.length,2);
  for(let i=0;i<3;i++){
    const r=await Incident.create({status:'resolved',animalType:'cow',reportCount:4,roadName:'Test road',
      reportedAt:new Date(Date.now()-(i+1)*DAY),location:{type:'Point',coordinates:[77.36+i*.0002,28.52]}});
    ids.push(r._id);
    const link={incidentId:String(r._id),method:'qr'};
    await change('confirm',link);
    await change('confirm',link,409);
  }
  const linked=await profile();
  assert.equal(linked.repeat.total,3);
  assert.ok(linked.repeat.review);
  assert.equal(linked.history[0].ownerName,first.name);
  assert.equal(linked.currentOwner.name,second.name);
  const incidentId=String(ids[0]);
  await change('follow',{incidentId,status:'disputed',condition:'escaped'});
  assert.equal((await profile()).ownershipStatus,'confirmed');
  const publicRow=await (await fetch(base+'/api/v1/incidents/'+incidentId)).text();
  for(const privateValue of [animalId,first.name,a.qrRef,first.ownerId,'0000000000'])assert.ok(!publicRow.includes(privateValue));
  await change('correct',{incidentId,method:'field_inspection'});
  assert.equal((await profile()).repeat.total,2);
  assert.equal((await profile()).decisions.length,4);
  const demo=await call('/PS-DEMO-101',null,200,'demo');
  await call('/PS-DEMO-101/actions',{action:'follow',incidentId:demo.history[0]._id,version:0,status:'closed',notes:'test'},200,'demo');
  assert.equal(await Livestock.countDocuments(),3);
  assert.equal(await Owner.countDocuments(),2);
  await call('/lookup?qr='+demo.qrRef,null,404);
  console.log('PASS officer and CSRF guards, owner and tag registration, QR, transfer, historical ownership, linking, correction, privacy, isolation');
}catch(e){
  console.error(e.name,e.code,e.stack?.split('\n').find(l=>l.includes('verify-livestock.js:')));
  process.exitCode=1;
}finally{
  http?.close();
  if(mongoose.connection.readyState===1&&mongoose.connection.name===dbName){
    await Livestock.deleteMany({createdBy:String(account._id)});
    await Owner.deleteMany({createdBy:String(account._id)});
    await Incident.deleteMany({_id:{$in:ids}});
    await Authority.deleteOne({_id:account._id});
  }
  await mongoose.disconnect();
}
