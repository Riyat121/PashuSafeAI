import test from 'node:test';
import assert from 'node:assert/strict';
import {simulationPosition,locate,project,crossing,validFix,match,speechKey,phrase} from '../src/cctv/match.js';
const now=100000;
function fix(distance,reverse=false){
  const p=locate(crossing-distance);
  return {latitude:p[0],longitude:p[1],speed:18,heading:(project(p).bearing+(reverse?540:360))%360,timestamp:now,accuracy:5};
}
const h={id:'a',animalType:'cow',position:locate(crossing),segment:'NX-98',direction:'forward',status:'pending',expiresAt:now+20000};
test('simulated route and all five warning zones use chainage',()=>{
  assert.ok(crossing>=3000&&crossing<=5000);
  for(const [i,distance] of [2700,1800,900,450,150].entries()){
    const item=match(h,fix(distance),now);
    assert.equal(item.zone,i);
    assert.ok(Math.abs(item.distance-distance)<1);
    assert.ok(item.eta>0);
  }
});
test('passed, away, opposite and off-corridor fixes are excluded',()=>{
  assert.equal(match(h,fix(-120),now),null);
  assert.equal(match(h,fix(100,true),now),null);
  assert.equal(match(h,{...fix(120),heading:null},now,{offset:crossing-70}),null);
  const other=fix(250);other.latitude+=.003;
  assert.equal(match(h,other,now),null);
});
test('no GPS, inaccurate and stale GPS, expired or resolved alerts are ineligible',()=>{
  assert.equal(validFix(null,now),false);
  assert.equal(match(h,{...fix(300),accuracy:140},now),null);
  assert.equal(match(h,{...fix(300),timestamp:now-16000},now),null);
  for(const patch of [{status:'resolved'},{expiresAt:now},{status:'rejected'}])
    assert.equal(match({...h,...patch},fix(180),now),null);
  assert.equal(match(h,{...fix(150),heading:null},now).zone,0);
});
test('voice identity changes with hazard, authority status and escalation only',()=>{
  const a=match(h,fix(430),now);
  assert.equal(speechKey(a),speechKey(match(h,fix(320),now)));
  for(const patch of [{id:'b'},{status:'verified'},{zone:4}])assert.notEqual(speechKey(a),speechKey({...a,...patch}));
  assert.match(phrase(a,'en-IN'),/Possible/);
  assert.match(phrase({...a,status:'verified'},'en-IN'),/Verified/);
});

test('60 km/h reaches preliminary zone in 30 seconds and pending escalates without review',()=>{
  const drive={start:now,offset:0,speed:60};
  for(const [zone,seconds] of [0,31,91,121,139].entries()){
    const remaining=crossing-simulationPosition(drive,now+seconds*1000);
    assert.equal(match(h,fix(remaining),now).zone,zone);
  }
  assert.equal(match(h,fix(-10),now),null);
  assert.equal(match(h,fix(100,true),now),null);
});
