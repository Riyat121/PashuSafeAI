import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDriverReporter } from '../src/services/driverReporter.js';
import incidents, { fetchIncidents, fetchIncidentById, fetchDashboardData } from '../src/redux/slices/incidentSlice.js';
import detection, { clearDetection, submitDetection } from '../src/redux/slices/detectionSlice.js';

const flush = () => new Promise(resolve => setImmediate(resolve));
function setup(failures = 0) {
  const calls = [];
  const timers = [];
  let time = 100000;
  const reporter = createDriverReporter({
    now: () => time, cooldownMs: 60000, presenceMs: 3000,
    schedule: (fn, delay) => timers.push({ fn, delay }), cancel: () => {},
    notify() {}, saved() {},
    async send(payload, signal) {
      calls.push({ payload, signal });
      if (calls.length <= failures) throw { response: { status: 503 } };
      return { incidents: payload.animalTypes.map(animalType => ({ animalType })) };
    },
  });
  return {
    calls, timers, reporter, advance(ms) { time += ms; },
    gps(age = 0, latitude = 12) { reporter.locate({ timestamp: time - age, latitude, longitude: 77 }); },
    frame(id, types = ['cow'], ended = [], ttl = 120000) {
      reporter.frame({ result: { detectionId: id, expiresAt: time + ttl }, types, ended });
    },
  };
}

test('late GPS sends only latest stable species and ignores stale fixes', () => {
  const t = setup();
  t.frame('first');
  t.gps(16000);
  t.frame('latest', ['dog']);
  assert.equal(t.calls.length, 0);
  t.gps();
  assert.equal(t.calls[0].payload.detectionId, 'latest');
  assert.deepEqual(t.calls[0].payload.animalTypes, ['dog']);
});

test('expired, disappeared or stale sightings cannot trigger late reports', () => {
  for (const cause of ['expiry', 'missing', 'age']) {
    const t = setup();
    t.frame('first', ['cow'], [], cause === 'expiry' ? 10 : 120000);
    if (cause === 'missing') t.frame(null, []);
    t.advance(cause === 'age' ? 3100 : 20);
    t.gps();
    assert.equal(t.calls.length, 0);
  }
});

test('retry backoff is bounded, pins the reference and stops on cancellation', async () => {
  const t = setup(10);
  t.gps();
  t.frame('original');
  for (const delay of [1000, 2000, 4000]) {
    await flush();
    const timer = t.timers.shift();
    assert.equal(timer.delay, delay);
    t.advance(delay);
    t.frame('newer');
    timer.fn();
  }
  await flush();
  assert.equal(t.timers.length, 0);
  assert.deepEqual(t.calls.map(c => c.payload.detectionId), Array(4).fill('original'));
  const other = setup(1);
  other.gps();
  other.frame('stop');
  await flush();
  other.reporter.stop();
  other.timers[0].fn();
  assert.equal(other.calls.length, 1);
  assert.ok(other.calls[0].signal.aborted);
});

test('cooldowns separate species and locations', async () => {
  const t = setup();
  t.gps();
  t.frame('cow');
  await flush();
  t.frame(null, [], ['cow']);
  t.frame('both', ['cow', 'dog']);
  await flush();
  t.gps(0, 13);
  t.frame('moved');
  assert.deepEqual(t.calls.map(c => c.payload.animalTypes), [['cow'], ['dog'], ['cow']]);
});

test('late Redux successes and failures cannot replace a newer request', () => {
  for (const [reducer, thunk] of [[incidents, fetchIncidents], [incidents, fetchIncidentById],
    [incidents, fetchDashboardData], [detection, submitDetection]]) {
    let state = reducer(undefined, thunk.pending('old'));
    state = reducer(state, thunk.pending('new'));
    assert.equal(reducer(state, thunk.fulfilled({}, 'old')), state);
    assert.equal(reducer(state, thunk.rejected(new Error(), 'old')), state);
  }
  const cleared = detection(detection(undefined, submitDetection.pending('id')), clearDetection());
  assert.equal(detection(cleared, submitDetection.fulfilled({}, 'id')), cleared);
});

test('backoff never sends a retry after expiry or disappearance', async () => {
  for (const cause of ['expiry', 'disappeared']) {
    const t = setup(1);
    t.gps();
    t.frame('original', ['cow'], [], 1500);
    await flush();
    if (cause === 'expiry') t.advance(1600);
    else t.frame(null, []);
    t.timers[0].fn();
    assert.equal(t.calls.length, 1);
  }
});

test('failed attempts do not start a cooldown for a new sighting', async () => {
  const t = setup(1);
  t.gps();
  t.frame('first', ['cow'], [], 500);
  await flush();
  t.frame(null, [], ['cow']);
  t.frame('second');
  assert.equal(t.calls.length, 2);
});
