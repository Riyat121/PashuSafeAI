import '../scripts/reportMocks.js';
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import axios from 'axios';
import mongoose from 'mongoose';
import app from '../src/app.js';
import Incident from '../src/models/incident.model.js';
import {
  createDetectionReferenceStore,
  createReportCooldownGate,
  detectionReferenceStore,
  reportCooldownGate,
} from '../src/services/detectionReference.service.js';

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/incidents`;
});

beforeEach(() => {
  detectionReferenceStore.clear();
  reportCooldownGate.clear();
});

after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
});

const request = async (path, options = {}) =>
  fetch(`${baseUrl}${path}`, options);

const requestJson = async (path, body) => {
  const response = await request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { response, body: await response.json() };
};

const detectionItem = (animalType = 'cow', confidence = 0.9) => ({
  animalType,
  confidence,
  boundingBox: [1, 2, 11, 12],
});

const createDetectionResponse = (detections = [detectionItem()]) => {
  const animalCountsByType = {};
  for (const detection of detections) {
    animalCountsByType[detection.animalType] =
      (animalCountsByType[detection.animalType] || 0) + 1;
  }
  return {
    success: true,
    animalDetected: detections.length > 0,
    animalCount: detections.length,
    animalCountsByType,
    detections,
    processingTimeMs: 125.5,
    imageWidth: 32,
    imageHeight: 24,
    modelName: 'yolo26n',
  };
};

const validFrame = (mode = 'live') => {
  const body = new FormData();
  body.append('file', new Blob(['frame bytes'], { type: 'image/jpeg' }), 'frame.jpg');
  body.append('mode', mode);
  return body;
};

const fakeAiPost = (payload) => async (url) => {
  assert.match(url, /\/api\/v1\/detect$/);
  return { status: 200, data: payload };
};

const createSession = (events) => ({
  async withTransaction(callback) {
    events.transactionStarted = true;
    const result = await callback();
    events.transactionCommitted = true;
    return result;
  },
  async endSession() {
    events.sessionEnded = true;
  },
});

const saveValidatedIncident = async function saveValidatedIncident(options) {
  assert.ok(options?.session);
  await this.validate();
  return this.toObject();
};

const withStubs = async (stubs, run) => {
  const originals = stubs.map(({ target, key }) => ({
    target,
    key,
    hadOwnProperty: Object.prototype.hasOwnProperty.call(target, key),
    value: target[key],
  }));
  try {
    for (const { target, key, value } of stubs) target[key] = value;
    await run();
  } finally {
    for (const original of originals.reverse()) {
      if (original.hadOwnProperty) original.target[original.key] = original.value;
      else delete original.target[original.key];
    }
  }
};

const reportingStubs = (events, counters) => [
  {
    target: mongoose,
    key: 'startSession',
    value: async () => {
      counters.sessions += 1;
      return createSession(events);
    },
  },
  {
    target: Incident.prototype,
    key: 'save',
    value: async function saveIncident(options) {
      counters.saves += 1;
      return saveValidatedIncident.call(this, options);
    },
  },
];

test('analyze endpoint returns trusted detections without creating incidents', async () => {
  const counters = { sessions: 0, saves: 0 };

  await withStubs(
    [
      { target: axios, key: 'post', value: fakeAiPost(createDetectionResponse()) },
      ...reportingStubs({}, counters),
    ],
    async () => {
      const response = await request('/analyze', {
        method: 'POST',
        body: validFrame(),
      });
      const body = await response.json();

      assert.equal(response.status, 200);
      assert.equal(body.success, true);
      assert.equal(body.data.animalDetected, true);
      assert.equal(body.data.animalCount, 1);
      assert.equal(body.data.detections[0].animalType, 'cow');
      assert.equal(body.data.imageWidth, 32);
      assert.equal(body.data.processingTimeMs, 125.5);
      assert.ok(body.data.expiresAt > Date.now());
      assert.match(body.data.detectionId, /^[0-9a-f-]{36}$/i);
      assert.equal(counters.sessions, 0);
      assert.equal(counters.saves, 0);
    },
  );
});

test('detection references expire and the store remains bounded', () => {
  let now = 100;
  let nextId = 0;
  const store = createDetectionReferenceStore({
    ttlMs: 10,
    maxEntries: 1,
    now: () => now,
    createId: () => `reference-${++nextId}`,
  });
  const detection = createDetectionResponse();

  const firstId = store.create({ detection, mode: 'live' });
  assert.ok(store.get(firstId));
  const secondId = store.create({ detection, mode: 'live' });
  assert.equal(store.get(firstId), null);
  assert.ok(store.get(secondId));
  now += 11;
  assert.equal(store.get(secondId), null);
  assert.equal(store.size, 0);
});

test('does not evict an in-progress report reference when the cache is full', () => {
  const store = createDetectionReferenceStore({
    ttlMs: 1000,
    maxEntries: 1,
    createId: () => 'only-reference',
  });
  const id = store.create({
    detection: createDetectionResponse(),
    mode: 'live',
  });

  assert.equal(store.beginReport(id).state, 'claimed');
  assert.equal(
    store.create({ detection: createDetectionResponse(), mode: 'live' }),
    null,
  );
  assert.equal(store.beginReport(id).state, 'reporting');
});

test('rejects malformed, expired, and invalid-coordinate detection reports', async () => {
  const malformed = await requestJson('/report-detection', {
    detectionId: 'not-a-detection-id',
    latitude: 12,
    longitude: 77,
  });
  assert.equal(malformed.response.status, 400);

  const expired = await requestJson('/report-detection', {
    detectionId: '123e4567-e89b-42d3-a456-426614174000',
    latitude: 12,
    longitude: 77,
  });
  assert.equal(expired.response.status, 404);

  await withStubs(
    [{ target: axios, key: 'post', value: fakeAiPost(createDetectionResponse()) }],
    async () => {
      const analyzed = await request('/analyze', {
        method: 'POST',
        body: validFrame(),
      });
      const detectionId = (await analyzed.json()).data.detectionId;
      const invalidCoordinate = await requestJson('/report-detection', {
        detectionId,
        latitude: 91,
        longitude: 77,
      });
      assert.equal(invalidCoordinate.response.status, 400);
    },
  );
});

test('does not persist simulation reports', async () => {
  const counters = { sessions: 0, saves: 0 };

  await withStubs(
    [
      { target: axios, key: 'post', value: fakeAiPost(createDetectionResponse()) },
      ...reportingStubs({}, counters),
    ],
    async () => {
      const analyzed = await request('/analyze', {
        method: 'POST',
        body: validFrame('simulation'),
      });
      const analyzedBody = await analyzed.json();
      const report = await requestJson('/report-detection', {
        detectionId: analyzedBody.data.detectionId,
        latitude: 12.9716,
        longitude: 77.5946,
      });

      assert.equal(report.response.status, 200);
      assert.equal(report.body.data.dryRun, true);
      assert.deepEqual(report.body.data.incidents, []);
      assert.equal(counters.sessions, 0);
      assert.equal(counters.saves, 0);
    },
  );
});

test('unmarked analyze requests are safe dry runs by default', async () => {
  const counters = { sessions: 0, saves: 0 };
  const body = new FormData();
  body.append('file', new Blob(['frame bytes'], { type: 'image/jpeg' }), 'frame.jpg');

  await withStubs(
    [
      { target: axios, key: 'post', value: fakeAiPost(createDetectionResponse()) },
      ...reportingStubs({}, counters),
    ],
    async () => {
      const analyzed = await request('/analyze', {
        method: 'POST',
        body,
      });
      const analyzedBody = await analyzed.json();
      const report = await requestJson('/report-detection', {
        detectionId: analyzedBody.data.detectionId,
        latitude: 12.9716,
        longitude: 77.5946,
      });

      assert.equal(report.response.status, 200);
      assert.equal(report.body.data.dryRun, true);
      assert.equal(counters.sessions, 0);
      assert.equal(counters.saves, 0);
    },
  );
});

test('creates incidents once and suppresses repeated reports during cooldown', async () => {
  const events = {};
  const counters = { sessions: 0, saves: 0 };
  const stubs = [
    { target: axios, key: 'post', value: fakeAiPost(createDetectionResponse()) },
    ...reportingStubs(events, counters),
  ];

  await withStubs(stubs, async () => {
    const analyze = async () => {
      const response = await request('/analyze', {
        method: 'POST',
        body: validFrame(),
      });
      return (await response.json()).data.detectionId;
    };
    const report = (detectionId) =>
      requestJson('/report-detection', {
        detectionId,
        latitude: 12.9716,
        longitude: 77.5946,
      });

    const firstId = await analyze();
    const first = await report(firstId);
    assert.equal(first.response.status, 201);
    assert.equal(first.body.data.incidents.length, 1);

    const duplicate = await report(firstId);
    assert.equal(duplicate.response.status, 200);
    assert.equal(duplicate.body.data.duplicate, true);

    const secondId = await analyze();
    const cooldown = await report(secondId);
    assert.equal(cooldown.response.status, 200);
    assert.equal(cooldown.body.data.cooldownSuppressed, true);
    assert.equal(counters.sessions, 1);
    assert.equal(counters.saves, 1);
    assert.equal(events.transactionCommitted, true);
    const independent = await requestJson('/report-detection',{
      detectionId:await analyze(), latitude:12.9716, longitude:77.5946, journeyId:'other-car'
    });
    assert.equal(independent.response.status,201);
    assert.equal(counters.saves,2);
  });
});

test('maps an unavailable AI service to a safe upstream error', async () => {
  await withStubs(
    [{
      target: axios,
      key: 'post',
      value: async () => {
        const error = new Error('connection details must not be exposed');
        error.code = 'ECONNREFUSED';
        throw error;
      },
    }],
    async () => {
      const response = await request('/analyze', {
        method: 'POST',
        body: validFrame(),
      });
      const body = await response.json();
      assert.equal(response.status, 503);
      assert.doesNotMatch(body.message, /connection details/);
    },
  );
});

test('selected stable species must match trusted detections and fresh location', async () => {
  const detection = createDetectionResponse([detectionItem(), detectionItem('dog')]);
  const makeId = () => detectionReferenceStore.create({ detection, mode: 'live' });
  const payload = { detectionId: makeId(), latitude: 12, longitude: 77 };
  const report = extra => requestJson('/report-detection', { ...payload, ...extra });
  const counters = { sessions: 0, saves: 0 };
  await withStubs(reportingStubs({}, counters), async () => {
    for (const animalTypes of [undefined, [], ['horse'], ['cow', 'cow']]) {
      assert.equal((await report({ animalTypes })).response.status, 400);
    }
    assert.equal((await report({ animalTypes: ['cow'], locationTimestamp: Date.now() - 16000 })).response.status, 400);
    const cow = await report({ animalTypes: ['cow'] });
    assert.deepEqual(cow.body.data.incidents.map(row => row.animalType), ['cow']);
    const mixed = await report({ detectionId: makeId(), animalTypes: ['cow', 'dog'] });
    assert.deepEqual(mixed.body.data.incidents.map(row => row.animalType), ['dog']);
    const moved = await report({ detectionId: makeId(), latitude: 13, animalTypes: ['cow'] });
    assert.equal(moved.response.status, 201);
    assert.equal(counters.saves, 3);
  });
});

test('failure releases reservation and retries reuse the same Mongo ID', async () => {
  const ids = [];
  const stubs = reportingStubs({}, { sessions: 0, saves: 0 });
  stubs[1].value = async function (options) {
    ids.push(String(this._id));
    if (ids.length === 1) throw new Error('temporary');
    return saveValidatedIncident.call(this, options);
  };
  const payload = { latitude: 12, longitude: 77, animalTypes: ['cow'],
    detectionId: detectionReferenceStore.create({ detection: createDetectionResponse(), mode: 'live' }) };
  await withStubs(stubs, async () => {
    for (const status of [500, 201, 200]) {
      assert.equal((await requestJson('/report-detection', payload)).response.status, status);
    }
    assert.equal(ids.length, 2);
    assert.equal(ids[0], ids[1]);
  });
});

test('reservations prevent concurrent writes and cooldown time begins at commit', () => {
  let time = 0;
  const gate = createReportCooldownGate({ cooldownMs: 100, maxEntries: 5, now: () => time });
  assert.deepEqual(gate.reserve(['cow']), ['cow']);
  time += 200;
  assert.equal(gate.reserve(['cow']), null);
  gate.commit('cow');
  time += 99;
  assert.deepEqual(gate.reserve(['cow', 'dog']), ['dog']);
  time += 1;
  assert.deepEqual(gate.reserve(['cow']), ['cow']);
});
