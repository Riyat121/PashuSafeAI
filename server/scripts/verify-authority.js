import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes,randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { io as connect } from 'socket.io-client';
import app from '../src/app.js';
import { attachSockets } from '../src/config/socket.js';
import Authority from '../src/models/authority.model.js';
import Incident,{ privateFields } from '../src/models/incident.model.js';

const uri = process.env.TEST_MONGO_URI;
if (!/^mongodb(?:\+srv)?:\/\/[^/]+\/pashusafe_test(?:_\w+)?(?:\?.*)?$/.test(uri || '')) {
  console.error('Set TEST_MONGO_URI to a dedicated pashusafe_test database.');
  process.exit(1);
}
const marker = randomUUID();
const account = new Authority({
  name:'Integration check', department:'Demo', designation:'Test', jurisdiction:'Noida',
  email:marker+'@example.test', password:randomBytes(24).toString('hex'),
});
const body = {email:account.email,password:account.password};
const ids = [new mongoose.Types.ObjectId(),new mongoose.Types.ObjectId()];
let http, socket, stage = 'connect';
process.env.JWT_SECRET = randomBytes(48).toString('hex');
try {
  await mongoose.connect(uri,{serverSelectionTimeoutMS:8000});
  await Promise.all([Incident.init(),Authority.init()]);
  await account.save();
  await Incident.create(ids.map(_id=>({_id,animalType:'cow',description:marker,
    location:{type:'Point',coordinates:[77.365,28.5285]} })));
  http = app.listen(0,'127.0.0.1');
  const io = attachSockets(http,{restore:false});
  await once(http,'listening');
  const base = 'http://127.0.0.1:'+http.address().port;
  socket = connect(base,{transports:['websocket']});
  await once(socket,'connect',{signal:AbortSignal.timeout(5000)});
  await socket.timeout(2000).emitWithAck('operations:subscribe');
  const headers = {'Content-Type':'application/json'};
  const request = (path,method='GET',data,auth=true) => fetch(base+'/api/v1'+path,{
    method, headers:auth?headers:{}, body:JSON.stringify(data),signal:AbortSignal.timeout(5000),
  });
  stage = 'login';
  const response = await request('/auth/login','POST',body);
  assert.equal(response.status,200);
  headers.cookie = response.headers.get('set-cookie').split(';')[0];
  headers['X-CSRF-Token'] = (await response.json()).data.csrfToken;
  const path = '/incidents/'+ids[0];
  const change = async (event,data,target=path+'/status') => {
    stage = event;
    const received = once(socket,'incident:'+event,{signal:AbortSignal.timeout(5000)});
    const [result,[payload]] = await Promise.all([request(target,'PATCH',data),received]);
    assert.equal(result.status,200);
    assert.deepEqual(Object.keys(payload).sort(),['id','status']);
    assert.ok(target.includes(payload.id));
  };
  await change('verified',{status:'verified',verificationNotes:'Private check'});
  const list = await (await request('/incidents/review?tab=active')).json();
  await change('updated',{assignedTeam:list.data.teams[0],notes:'Private assignment'},path+'/assignment');
  stage = 'public projection';
  for (const url of [path,'/incidents?limit=100','/incidents?summary=true&limit=100',
    '/incidents/nearby?latitude=28.5285&longitude=77.365']) {
    const result = await request(url,'GET',undefined,false);
    assert.equal(result.status,200);
    const data = (await result.json()).data;
    const row = (Array.isArray(data) ? data : data.incidents || [data]).find(r=>r._id===String(ids[0]));
    assert.ok(row);
    assert.ok(privateFields.every(field => !Object.hasOwn(row,field)));
  }
  assert.equal((await request(path+'/history','GET',undefined,false)).status,401);
  await Incident.updateOne({_id:ids[0],description:marker},{expiresAt:new Date(Date.now()-1000)});
  await change('verified',{status:'reconfirmed',verificationNotes:'Second observation'});
  await change('resolved',{status:'resolved',resolutionType:'animal_left_road',resolutionNotes:'Cleared'});
  await change('rejected',{status:'rejected',rejectionReason:'Duplicate'},'/incidents/'+ids[1]+'/status');
  stage = 'history';
  const history = (await (await request(path+'/history')).json()).data.statusHistory;
  assert.deepEqual(history.map(r=>r.action),['verified','assigned','reconfirmed','resolved']);
  assert.ok(history.every(r=>r.changedBy===String(account._id)));
  assert.equal((await request('/auth/logout','POST',{})).status,200);
  assert.equal((await request('/auth/me')).status,401);
  console.log('PASS officer workflow, actor history, socket payloads, public privacy and session revocation');
  io.close();
} catch {
  console.error('Authority integration failed at '+stage);
  process.exitCode = 1;
} finally {
  socket?.disconnect();
  http?.close();
  try {
    if (mongoose.connection.readyState === 1) {
      await Incident.deleteMany({_id:{$in:ids},description:marker});
      await Authority.deleteOne({_id:account._id,email:account.email});
    }
  } catch {
    console.error('Test cleanup failed for marker',marker);
    process.exitCode = 1;
  }
  await mongoose.disconnect();
}
