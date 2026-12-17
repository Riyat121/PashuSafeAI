import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { once } from 'node:events';
import app from '../src/app.js';
import Authority from '../src/models/authority.model.js';
import Incident from '../src/models/incident.model.js';
import { updateIncidentStatus,assignTeam } from '../src/services/review.service.js';
import { changes } from '../src/services/incidentEvents.js';

process.env.JWT_SECRET = randomBytes(48).toString('hex');
const password = randomBytes(22).toString('hex');
const officer = new Authority({name:'Test officer',email:'QA@Example.test',password,
  department:'Demo',designation:'Reviewer',jurisdiction:'Test'});
const id = '507f1f77bcf86cd799439011';
const path = '/incidents/'+id+'/status';

test('bcrypt hash, login, generic errors, role, disabled account, CSRF, expiry and logout',async t=>{
  const server = app.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await once(server,'listening');
  const request = (url,method='GET',body,headers={}) => fetch(
    'http://127.0.0.1:'+server.address().port+'/api/v1'+url,{
      method,headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body),
    });
  t.mock.method(Authority.collection,'insertOne',async doc=>({insertedId:doc._id}));
  await officer.save();
  assert.equal(officer.email,'qa@example.test');
  assert.equal(officer.role,'authority');
  assert.ok(await bcrypt.compare(password,officer.password));
  assert.ok(!JSON.stringify(officer).includes(officer.password));
  t.mock.method(Authority,'findOne',query=>({select:async()=>query.email===officer.email?officer:null}));
  t.mock.method(Authority,'findById',async()=>officer);
  t.mock.method(officer,'save',async()=>officer);
  t.mock.method(Authority,'updateOne',async()=>{officer.sessionVersion++;});
  const login = (email,pass) => request('/auth/login','POST',{email,password:pass});
  const unknown = await login('missing@example.test',password);
  const invalid = await login(officer.email,password+'x');
  assert.equal(invalid.status,401);
  assert.equal(unknown.status,401);
  assert.deepEqual(await unknown.json(),await invalid.json());
  const response = await login(officer.email,password);
  assert.equal(response.status,200);
  const raw = response.headers.get('set-cookie');
  assert.match(raw,/HttpOnly/i);
  assert.match(raw,/SameSite=Strict/i);
  const cookie = raw.split(';')[0];
  const session = (await response.json()).data;
  assert.ok(!('password' in session.officer));
  const headers = {cookie,'X-CSRF-Token':session.csrfToken};
  assert.equal((await request('/auth/me','GET',undefined,headers)).status,200);
  const token = jwt.sign({version:0,csrf:session.csrfToken},process.env.JWT_SECRET,{
    issuer:'pashusafe-api',audience:'pashusafe-authority',subject:String(officer._id),expiresIn:-1,
  });
  for (const value of ['invalid',token]) {
    assert.equal((await request('/auth/me','GET',undefined,{cookie:'pashu_authority='+value})).status,401);
  }
  for (const [url,method] of [[path,'PATCH'],['/incidents/'+id+'/assignment','PATCH'],
    ['/incidents/review','GET'],['/incidents/'+id+'/history','GET']]) {
    assert.equal((await request(url,method)).status,401);
  }
  const body = {status:'verified',verificationNotes:'Checked'};
  assert.equal((await request(path,'PATCH',body,{cookie})).status,403);
  assert.equal((await request(path,'PATCH',body,{...headers,Origin:'https://untrusted.example'})).status,403);
  assert.equal((await request(path,'PATCH',{...body,verifiedBy:id},headers)).status,400);
  officer.role='observer';
  assert.equal((await request(path,'PATCH',body,headers)).status,403);
  officer.role='authority';
  officer.isActive=false;
  assert.equal((await request(path,'PATCH',body,headers)).status,401);
  assert.equal((await login(officer.email,password)).status,401);
  officer.isActive=true;
  const logout = await request('/auth/logout','POST',{},headers);
  assert.equal(logout.status,200);
  assert.match(logout.headers.get('set-cookie'),/Expires=Thu, 01 Jan 1970/);
  assert.equal((await request('/auth/me','GET',undefined,headers)).status,401);
});

test('assignment and reconfirmation record server identity, private notes and events',async t=>{
  const events=[];
  const listener = type=>events.push(type);
  changes.on('change',listener);
  t.after(()=>changes.off('change',listener));
  const writes=[];
  t.mock.method(Incident,'findOneAndUpdate',async(filter,update)=>{
    writes.push({filter,update});
    return {_id:id,status:'verified'};
  });
  await updateIncidentStatus(id,{status:'reconfirmed',verificationNotes:'Still present'},officer._id);
  assert.ok(writes[0].filter.$or[0].expiresAt.$lte instanceof Date);
  assert.equal(writes[0].update.$push.statusHistory.newStatus,'verified');
  assert.equal(String(writes[0].update.$push.statusHistory.changedBy),String(officer._id));
  await assignTeam(id,{assignedTeam:'Animal Rescue Team',notes:'Check shoulder'},officer._id);
  assert.equal(writes[1].update.$push.statusHistory.action,'assigned');
  assert.equal(writes[1].update.$set.status,undefined);
  await assert.rejects(assignTeam(id,{assignedTeam:'invented',notes:'Check'},officer._id));
  await assert.rejects(updateIncidentStatus(id,{status:'resolved',resolutionNotes:' '},officer._id));
  assert.deepEqual(events,['verified','updated']);
});
