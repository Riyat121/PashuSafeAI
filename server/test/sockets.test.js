import '../scripts/reportMocks.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { io as connect } from 'socket.io-client';
import mongoose from 'mongoose';
import Incident from '../src/models/incident.model.js';
import { attachSockets } from '../src/config/socket.js';
import { createIncident, createAiIncidents } from '../src/services/incident.service.js';
import { publishIncident } from '../src/services/incidentEvents.js';
import { detectionReferenceStore } from '../src/services/detectionReference.service.js';

const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
async function setup(t) {
  const http = createServer();
  const io = attachSockets(http,{restore:false});
  http.listen(0,'127.0.0.1');
  await once(http,'listening');
  const clients = [];
  t.after(async () => {
    clients.forEach(client => client.disconnect());
    await new Promise(resolve => io.close(resolve));
  });
  return async () => {
    const socket = connect('http://127.0.0.1:' + http.address().port,{transports:['websocket'], forceNew:true});
    clients.push(socket);
    await once(socket,'connect');
    return socket;
  };
}
const join = (socket,params) => socket.timeout(2000).emitWithAck('sim:join',params);
const action = (socket,code,type,extra={}) => socket.timeout(2000).emitWithAck('sim:action',
  {code,type,generation:0,...extra});

test('two rooms isolate role changes, participants, reconnect and reset without database writes', async t => {
  const open = await setup(t);
  const control = await open(), other = await open(), a = await open(), b = await open();
  const save = t.mock.method(Incident.prototype,'save', async () => { throw Error('unexpected save'); });
  const session = await join(control,{create:true,role:'Control'});
  const {code} = session;
  const second = await join(other,{create:true,role:'Control'});
  assert.notEqual(code,second.code);
  let leaked = false;
  other.on('sim:state',() => { leaked = true; });
  const member = await join(a,{role:'A',code});
  await join(b,{role:'B',code});
  const pending = once(b,'sim:state');
  await action(a,code,'manual',{previous:null});
  const [snapshot] = await pending;
  assert.equal(snapshot.hazard.status,'pending');
  assert.equal(snapshot.participants.length,3);
  const id = snapshot.hazard.id;
  const combined=once(control,'sim:state');
  await action(b,code,'corroborate',{id});
  const [merged]=await combined;
  assert.equal(merged.hazard.id,id);
  assert.equal(merged.hazard.reportCount,2);
  await action(b,code,'corroborate',{id});
  assert.ok((await action(a,code,'verified',{id})).error);
  assert.ok((await action(other,code,'verified',{id})).error);
  assert.ok((await action(control,code,'verified',{id})).error === undefined);
  assert.ok((await action(control,code,'verified',{id})).error);
  const disconnected = once(control,'sim:state');
  a.disconnect();
  assert.equal((await disconnected)[0].participants.includes('A'),false);
  const next = await open();
  assert.ok((await join(next,{code,role:'A'})).error);
  const restored = once(next,'sim:state');
  await join(next,member);
  assert.equal((await restored)[0].hazard.status,'verified');
  const resolved=once(b,'sim:state');
  await action(control,code,'resolved',{id});
  await resolved;
  const again=once(b,'sim:state');
  await action(next,code,'manual',{previous:id});
  const [repeat]=await again;
  assert.equal(repeat.hazard.isRecurring,true);
  assert.notEqual(repeat.hazard.id,id);
  const reset = once(next,'sim:state');
  await action(control,code,'reset');
  const [state] = await reset;
  assert.equal(state.hazard,null);
  assert.equal(state.generation,1);
  assert.ok((await action(next,code,'manual',{previous:null})).error);
  assert.equal(leaked,false);
  assert.equal(save.mock.callCount(),0);
});

test('simulation accepts only fresh cached simulation inference and does not trust client species',async t => {
  const open = await setup(t);
  const c = await open(), a = await open();
  const {code} = await join(c,{create:true,role:'Control'});
  await join(a,{code,role:'A'});
  const detection = { detections:[{animalType:'dog', confidence:0.93}] };
  const send = (detectionId,species) => action(a,code,'detect',{detectionId,species,previous:null});
  assert.ok((await send(detectionReferenceStore.create({mode:'live',detection}),'dog')).error);
  const ref = detectionReferenceStore.create({mode:'simulation',detection});
  assert.ok((await send(ref,'cow')).error);
  const report = once(c,'sim:state');
  await send(ref,'dog');
  assert.equal((await report)[0].hazard.confidence,0.93);
});

test('real incident delivery follows save and transaction commit, never rollback or socket status spoofing',async t => {
  const open = await setup(t);
  const client = await open();
  assert.equal(await client.timeout(2000).emitWithAck('operations:subscribe'), true);
  const events = [];
  client.on('incident:created',event => events.push(event));
  const input = { animalType:'cow', latitude:12, longitude:77 };
  let fail = true;
  t.mock.method(Incident.prototype,'save',async function () {
    if (fail) throw Error('failed');
    return this;
  });
  await assert.rejects(createIncident(input));
  fail = false;
  const first = once(client,'incident:created');
  await createIncident(input);
  assert.deepEqual(Object.keys((await first)[0]).sort(),['id','status']);
  let rollback = true;
  t.mock.method(mongoose,'startSession',async () => ({
    async withTransaction(operation) {
      await operation();
      await wait(25);
      assert.equal(events.length,1);
      if (rollback) throw Error('abort');
    },
    async endSession(){},
  }));
  const ai = () => createAiIncidents([{ animalType:'dog',confidence:0.8 }],input);
  await assert.rejects(ai());
  rollback = false;
  const second = once(client,'incident:created');
  await ai();
  await second;
  assert.equal(events.length,2);
  const patch = t.mock.method(Incident,'findOneAndUpdate',async () => null);
  client.emit('incident:verified',{id:events[0].id});
  await wait(20);
  assert.equal(patch.mock.callCount(),0);
  const row = { _id:events[0].id,status:'verified',expiresAt:new Date(Date.now()+50) };
  t.mock.method(Incident,'findById',() => ({select:()=>({lean:async()=>row})}));
  const expiry = once(client,'incident:expired');
  publishIncident('verified',row);
  assert.equal((await expiry)[0].id,events[0].id);
});
