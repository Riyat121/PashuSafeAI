import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalRows, distanceMeters } from '../src/utils/mapUtils.js';
import { direction, route, alongRoute, reportMetres, routeLength } from '../src/utils/distanceUtils.js';
import { zoneFor, nearest, warningKey, rememberWarning } from '../src/utils/alertUtils.js';
import { reportPoint } from '../src/data/noidaScenario.js';

const fix = { latitude:28.523, longitude:77.365 };
const active = {
  _id:'one', status:'verified', expiresAt:new Date(60000).toISOString(),
  location:{coordinates:[77.365,28.524]}, animalType:'dog',
};

test('geographical and simulated route distances agree at known waypoints', () => {
  assert.ok(Math.abs(distanceMeters([0,0],[1,0])-111195)<1);
  assert.deepEqual(alongRoute(0),route[0]);
  assert.deepEqual(alongRoute(reportMetres),reportPoint);
  assert.deepEqual(alongRoute(routeLength+30),route.at(-1));
  assert.ok(reportMetres > 1000 && reportMetres < 2000);
  assert.equal(zoneFor(reportMetres-(reportMetres+1)),null);
});

test('only one zone is selected at each threshold crossing', () => {
  assert.deepEqual([2001,2000,1000,500,200,0,-1].map(zoneFor),
    [null,'Monitoring','Advisory','Near','Close','Close',null]);
});

test('approaching existing incidents updates warnings without a socket event', () => {
  const result = [28.516,28.52,28.523].map(latitude =>
    nearest([active],{...fix,latitude},new Map(),0)?.zone);
  assert.deepEqual(result,['Advisory','Near','Close']);
});

test('past expiry, pending, resolved and simulated reports are suppressed', () => {
  for (const patch of [{status:'pending'},{status:'resolved'},{status:'rejected'},
    {simulated:true},{expiresAt:null},{location:null}]) {
    assert.equal(nearest([{...active,...patch}],fix,new Map(),0),null);
  }
  assert.equal(nearest([active],fix,new Map(),60000),null);
});

test('heading and distance trend suppress receding hazards and prioritize nearest relevant one', () => {
  assert.equal(direction([0,0],[1,0],180,null,10),'Moving away');
  assert.equal(direction([0,0],[1,0],180,20,10),'Approaching');
  const other = {...active,_id:'two',location:{coordinates:[77.365,28.526]}};
  assert.equal(nearest([other,active],fix,new Map(),0).id,'one');
  const prior = new Map([['one',40]]);
  assert.equal(warningKey(nearest([active],fix,prior,0)),null);
  assert.equal(nearest([active,other],fix,prior,0).id,'two');
});

test('same ID and zone after reconnect cannot replay, closer levels and distinct IDs can', () => {
  const seen = new Set();
  const alert = {id:'1',zone:'Near'};
  assert.equal(rememberWarning(seen,alert),true);
  assert.equal(rememberWarning(seen,{...alert}),false);
  assert.equal(rememberWarning(seen,{...alert,zone:'Advisory'}),false);
  assert.equal(rememberWarning(seen,{...alert,zone:'Close'}),true);
  assert.equal(rememberWarning(seen,{...alert,id:'2'}),true);
  assert.equal(rememberWarning(seen,{id:'3',zone:'Monitoring'}),false);
});

test('one marker and voice memory survive a merged sighting, recurrence gets a new key',()=>{
  const rows=canonicalRows([active,{...active,reportCount:2}]);
  assert.equal(rows.length,1);
  assert.equal(rows[0].reportCount,2);
  const seen=new Set();
  for (const [record,expected] of [[active,true],[rows[0],false],[{...active,_id:'repeat'},true]])
    assert.equal(rememberWarning(seen,nearest([record],fix,new Map(),1)),expected);
});
