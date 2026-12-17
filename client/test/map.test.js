import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearFilters, distanceMeters, formatDistance, mapRows, markerStatus, startPolling, toLeaflet } from '../src/utils/mapUtils.js';
import { demoOrigin, noidaScenario } from '../src/data/noidaScenario.js';

const now = 1700000000000;
const rows = noidaScenario(now);
const options = { demo:true, filters:clearFilters, origin:demoOrigin, radius:2000, now };

test('converts GeoJSON to Leaflet coordinates without mutation', () => {
  const pair = [77.391, 28.5355];
  assert.deepEqual(toLeaflet(pair), [28.5355, 77.391]);
  assert.deepEqual(pair, [77.391, 28.5355]);
  assert.deepEqual(toLeaflet([0,0]), [0,0]);
});

test('invalid coordinates are skipped', () => {
  for (const value of [null, [], [1], [1,2,3], [181,1], [12,-91], [NaN,0], [0, Infinity], ['77', 12]]) {
    assert.equal(toLeaflet(value), null);
  }
  assert.deepEqual(mapRows([{...rows[0], location:null}], options), []);
});

test('verified markers expire at the deadline and leave active results without losing history', () => {
  const expiry = Date.parse(rows[0].expiresAt);
  assert.equal(markerStatus(rows[0], expiry-1), 'verified');
  assert.equal(markerStatus(rows[0], expiry), 'expired');
  assert.equal(markerStatus({status:'verified'}, now), 'expired');
  assert.equal(markerStatus({status:'rejected'}, now), null);
  assert.equal(markerStatus({status:'resolved'}, now), 'resolved');
  assert.equal(markerStatus({status:'pending'}, now), 'pending');
  assert.equal(mapRows(rows, {...options, nearby:true, now:expiry}).length, 1);
  assert.equal(mapRows(rows, {...options, now:expiry, filters:{...clearFilters, scope:'history'}}).length, 3);
  assert.equal(rows[0].status, 'verified');
});

test('radius filters active records and orders them by straight-line distance', () => {
  assert.equal(distanceMeters(demoOrigin,demoOrigin),0);
  const matches = mapRows([...rows].reverse(), {...options, nearby:true});
  assert.equal(matches.length, 2);
  assert.ok(matches[0].distance < matches[1].distance);
  assert.equal(mapRows(rows,{...options, nearby:true, radius:500}).length,0);
  assert.equal(mapRows(rows,{...options, nearby:true, radius:1000}).length,1);
});

test('distance units and missing values', () => {
  assert.equal(formatDistance(500),'500 m');
  assert.equal(formatDistance(1250),'1.25 km');
  assert.equal(formatDistance(null),'—');
});

test('demo and database rows never mix and filters combine', () => {
  const mixed = [...rows, {...rows[0], simulated:undefined, _id:'real'}];
  assert.deepEqual(mapRows(mixed,{...options,demo:false}).map(r=>r._id), ['real']);
  assert.equal(mapRows(mixed,options).length, rows.length);
  assert.equal(mapRows(mixed,{...options,filters:{...clearFilters,search:'SECTOR 98',source:'ai',animalType:'cow',status:'verified'}}).length,1);
});

test('polling pauses when hidden and clears timers and visibility listener', () => {
  const tab = new EventTarget();
  const handles = new Set();
  let tick, calls = 0;
  const stop = startPolling(()=>calls++,15000,tab,{
    setTimeout(fn) { handles.add(1); return 1; },
    setInterval(fn,ms) { assert.equal(ms,15000); tick=fn; handles.add(2); return 2; },
    clearTimeout(id) { handles.delete(id); },
    clearInterval(id) { handles.delete(id); },
  });
  tick();
  tab.hidden = true;
  tick();
  assert.equal(calls,1);
  tab.hidden = false;
  tab.dispatchEvent(new Event('visibilitychange'));
  stop();
  tab.dispatchEvent(new Event('visibilitychange'));
  assert.equal(calls,2);
  assert.equal(handles.size,0);
});
