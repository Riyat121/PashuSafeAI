import test from 'node:test';
import assert from 'node:assert/strict';
import {groups,modes,section} from '../src/routes/navigation.js';
import {milestones} from '../src/cctv/milestones.js';

test('eight primary destinations and legacy route grouping',()=>{
  assert.deepEqual(groups.flatMap(([,links])=>links.map(([,url])=>url)),
    ['/','/monitoring','/map','/driver-mode','/authority','/analytics','/livestock','/cctv-demo']);
  assert.deepEqual(['/journey','/detection','/authority/cctv','/simulation','/incidents'].map(section),
    ['/driver-mode','/monitoring','/monitoring','/cctv-demo','/authority']);
});

test('GPS is primary and dashcam is opt-in',()=>{
  assert.equal(modes.driver[0][0],'GPS-Based Safety Alerts');
  assert.equal(modes.driver[1][1],'/driver-mode?mode=dashcam');
  assert.equal(modes.monitoring.length,3);
});

test('driver banner needs a matching journey acknowledgement, even after resolution',()=>{
  const state={hazards:[]};
  const flags=()=>milestones(state,10).map(([,value])=>value);
  assert.ok(flags().every(v=>!v));
  state.lastFrame=1;state.lastDetection=2;
  const h={status:'pending'};
  state.hazards.push(h);
  assert.deepEqual(flags(),[true,true,true,false,false,false]);
  h.status='resolved';h.bannerSession=9;
  assert.deepEqual(flags(),[true,true,true,false,true,true]);
  h.bannerSession=10;
  assert.ok(flags().every(Boolean));
});
