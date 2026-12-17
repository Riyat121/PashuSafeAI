import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID,randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import app from '../src/app.js';
import Authority from '../src/models/authority.model.js';
import Incident from '../src/models/incident.model.js';
import Model from '../src/models/hotspotInvestigation.model.js';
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
  await Promise.all([Model.init(),Incident.init(),account.save()]);
  http=app.listen(0,'127.0.0.1');
  await once(http,'listening');
  const base='http://127.0.0.1:'+http.address().port+'/api/v1';
  const headers={'Content-Type':'application/json'};
  const request=(path,data)=>fetch(base+path,{headers,method:data?'POST':'GET',body:JSON.stringify(data)});
  const read=async(path,data)=>{
    const r=await request('/analytics/'+path,data);
    assert.equal(r.status,200);
    return (await r.json()).data;
  };
  assert.equal((await request('/analytics/hotspots')).status,401);
  const session=await request('/auth/login',login);
  assert.equal(session.status,200);
  headers.cookie=session.headers.get('set-cookie').split(';')[0];
  assert.equal((await request('/analytics/hotspots/test',{action:'open'})).status,403);
  headers['X-CSRF-Token']=(await session.json()).data.csrfToken;
  assert.equal((await read('overview')).confirmed,0);
  const add=async(age,extra={})=>{
    const row=new Incident({animalType:'cow',roadId:'test',roadDirection:'north',status:'verified',reportCount:2,
      location:{type:'Point',coordinates:[77.36,28.52]},reportedAt:new Date(Date.now()-age*DAY),expiresAt:new Date(0),...extra});
    ids.push(row._id);
    await row.save();
  };
  for(const age of [12,10,6]) await add(age);
  await add(11,{roadDirection:'south'});
  await add(5,{status:'rejected'});
  assert.equal((await read('species'))[0].count,4);
  assert.equal((await read('peak-hours')).length,24);
  assert.ok((await read('trends')).length>=30);
  let [site]=await read('hotspots');
  assert.equal(site.confirmed,3);
  const path=()=> 'hotspots/'+site.id;
  let data;
  const change=async(action,extra={})=>{
    const row=data?.record;
    data=await read(path(),{mode:'real',action,notes:'Test field inspection',version:row?.__v,reference:row?.hotspotReference,...extra});
  };
  await change('open');
  await change('assign',{assignedOfficer:'Team A'});
  await change('inspect',{cause:'damaged_fencing'});
  await change('confirm',{cause:'damaged_fencing'});
  const date=new Date(Date.now()-8*DAY+19800000).toISOString().slice(0,16);
  await change('intervene',{type:'Fence repair',date});
  assert.equal(data.comparisons[0].periods[0].change,-50);
  assert.equal(data.comparisons[0].periods[1].after,null);
  await add(1);
  [site]=await read('hotspots');
  assert.equal((await read(path())).record.hotspotReference,data.record.hotspotReference);
  await change('monitor',{followUpDate:new Date(Date.now()+DAY).toISOString().slice(0,10)});
  await change('close');
  assert.equal(data.record.history.length,7);
  assert.equal(await Model.countDocuments(),1);
  const [demo]=await read('hotspots?mode=demo');
  await read('hotspots/'+demo.id+'?mode=demo',{mode:'demo',action:'open',notes:'simulation'});
  assert.equal(await Model.countDocuments(),1);
  assert.equal(await Incident.countDocuments(),6);
  console.log('PASS auth, CSRF, aggregate routes, cluster continuity, audited workflow, geospatial comparison, demo isolation');
}catch(e){
  console.error(e.name,e.code,e.stack?.split('\n').find(l=>l.includes('verify-analytics.js:')));
  process.exitCode=1;
}finally{
  http?.close();
  if(mongoose.connection.readyState===1&&mongoose.connection.name===dbName){
    await Model.deleteMany({createdBy:String(account._id)});
    await Incident.deleteMany({_id:{$in:ids}});
    await Authority.deleteOne({_id:account._id});
  }
  await mongoose.disconnect();
}
