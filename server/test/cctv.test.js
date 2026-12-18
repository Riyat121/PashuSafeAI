import {test} from 'node:test';
import assert from 'node:assert/strict';
import {monitor,observe,classify,interrupt,visible,polygon} from '../src/services/cctv.js';
import {command,createRoom,room} from '../src/services/cctvRooms.js';

const camera={id:'test',segment:'NX-98',direction:'forward',position:[28.5285,77.365],roi:polygon([[.2,.2],[.8,.2],[.8,.8],[.2,.8]])};
const frame=(x=50,confidence=.9,animalType='cow')=>({imageWidth:100,imageHeight:100,
  detections:x?[{boundingBox:[x-5,1,x+5,60],animalType,confidence}]:[]});
const config={stable:2,confidence:.65,absent:3,ttl:20000,freshness:6000};
function feed(s,t,x,conf,species){return observe(s,camera,frame(x,conf,species),t,config)}
test('bottom centre must be inside, away from boundary',()=>{
  assert.equal(classify([.5,.6],camera.roi),'Inside');
  assert.equal(classify([.81,.4],camera.roi),'Boundary');
  assert.equal(classify([.1,.4],camera.roi),'Outside');
  assert.throws(()=>polygon([[0,0],[1,1],[1,0],[.5,2]]));
  const s=monitor();
  for(let i=1;i<=4;i++)feed(s,i*1000,i<3?10:21);
  assert.equal(s.hazards.length,0);
});
test('isolated predictions, weak confidence, movement and species do not accumulate',()=>{
  const s=monitor();
  feed(s,1000,40);feed(s,2000,40,.6);feed(s,3000,40);feed(s,4000,70);feed(s,5000,70,.9,'dog');
  assert.equal(s.hazards.length,0);
});
test('two frames create one automatic provisional hazard, repeated observation only updates',()=>{
  const s=monitor();
  assert.equal(feed(s,1000).length,0);
  const [h]=feed(s,3000);
  assert.equal(h.status,'pending');
  assert.equal(h.first,1000);
  assert.equal(h.segment,camera.segment);
  assert.equal(h.observations,2);
  assert.equal(feed(s,5000).length,0);
  assert.equal(s.hazards.length,1);
  assert.equal(h.observations,3);
  assert.equal(h.reports,1);
  assert.equal(h.count,1);
  assert.ok(!visible(h,6000,false)&&visible(h,6000,true)&&!visible(h,26000,true));
});
test('loss, stale sampling and failures cannot supply absence or stability',()=>{
  const s=monitor();
  feed(s,1000);feed(s,14000);assert.equal(s.hazards.length,0);
  const [h]=feed(s,16000);
  feed(s,18000,0);feed(s,20000,0);interrupt(s);
  feed(s,22000,0);assert.ok(!h.unseen);
  feed(s,24000,0);feed(s,26000,0);assert.ok(h.unseen);
  assert.equal(h.last,16000);
  assert.equal(visible(h,27000,true),false);
  h.status='verified';h.expiresAt=60000;
  assert.equal(visible(h,27000,false),true);
  interrupt(s);assert.equal(h.status,'verified');
});
test('simulation roles share updates only by room and cannot self-verify by observation',()=>{
  const a=room(createRoom().code), b=room(createRoom().code);
  feed(a.state,1000);const [h]=feed(a.state,3000);
  assert.equal(b.state.hazards.length,0);
  const act=type=>command(a,{type,id:h.id});
  assert.throws(()=>act('resolve'));
  act('verify');assert.equal(h.status,'verified');
  act('assign');assert.ok(h.assigned);
  act('stop');assert.equal(h.status,'verified');
  act('resolve');assert.equal(h.status,'resolved');
  assert.equal(visible(h,Date.now(),true),false);
  feed(a.state,5000);feed(a.state,7000);
  assert.equal(a.state.hazards[0].status,'resolved');
});

test('pause and resume preserve distance and journey identity while restart and reset clear progress',()=>{
  const r=room(createRoom().code);
  command(r,{type:'drive',speed:60});
  const session=r.drive.session;
  r.drive.start-=30000;
  command(r,{type:'pause'});
  const distance=r.drive.offset;
  assert.ok(distance>=500);
  assert.equal(r.drive.start,null);
  command(r,{type:'resume'});
  assert.equal(r.drive.offset,distance);
  assert.equal(r.drive.session,session);
  command(r,{type:'drive',speed:60});
  assert.equal(r.drive.offset,0);
  command(r,{type:'reset'});
  assert.equal(r.resetId,1);
  assert.equal(r.drive.start,undefined);
});
