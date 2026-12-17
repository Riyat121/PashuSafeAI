import '../scripts/reportMocks.js';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import axios from 'axios';
import mongoose from 'mongoose';
import app from '../src/app.js';
import Incident from '../src/models/incident.model.js';

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/incidents`;
});

after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
});

const request = async (path, options = {}) => {
  const response = await fetch(`${baseUrl}${path}`, options);
  return response;
};

const createDetectionResponse = (detections) => {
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

const detection = (animalType, confidence, x = 1) => ({
  animalType,
  confidence,
  boundingBox: [x, 2, x + 10, 12],
});

const validMultipart = (fields = {}) => {
  const body = new FormData();
  body.append('file', new Blob(['image bytes'], { type: 'image/png' }), 'road.png');
  body.append('latitude', '12.9716');
  body.append('longitude', '77.5946');
  for (const [key, value] of Object.entries(fields)) {
    body.append(key, value);
  }
  return body;
};

const withStubs = async (
  { axiosPost, startSession, saveIncident },
  run,
) => {
  const originals = [
    { target: axios, key: 'post', value: axios.post },
    { target: mongoose, key: 'startSession', value: mongoose.startSession },
    {
      target: Incident.prototype,
      key: 'save',
      value: Incident.prototype.save,
    },
  ];

  try {
    if (axiosPost) {
      axios.post = axiosPost;
    }
    if (startSession) {
      mongoose.startSession = startSession;
    }
    if (saveIncident) {
      Incident.prototype.save = saveIncident;
    }
    await run();
  } finally {
    for (const original of originals.reverse()) {
      original.target[original.key] = original.value;
    }
  }
};

const createSession = (events = {}) => ({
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
  assert.ok(options?.session, 'AI-created incidents should share a transaction session');
  await this.validate();
  return this.toObject();
};

const fakeAiPost = (payload, calls = []) => async (url, form, options) => {
  calls.push({ url, form, options });
  return {
    status: 200,
    headers: { 'content-type': 'application/json' },
    data: payload,
  };
};

test('creates one pending incident for multiple animals of the same species', async () => {
  const events = {};
  const calls = [];

  await withStubs(
    {
      axiosPost: fakeAiPost(
        createDetectionResponse([
          detection('cow', 0.8),
          detection('cow', 0.9, 15),
        ]),
        calls,
      ),
      startSession: async () => createSession(events),
      saveIncident: saveValidatedIncident,
    },
    async () => {
      const response = await request('/detect', {
        method: 'POST',
        body: validMultipart({ roadName: 'MG Road', address: 'North entrance' }),
      });
      const body = await response.json();

      assert.equal(response.status, 201);
      assert.equal(body.success, true);
      assert.equal(body.data.animalCount, 2);
      assert.equal(body.data.incidents.length, 1);
      assert.equal(body.data.incidents[0].animalType, 'cow');
      assert.equal(body.data.incidents[0].animalCount, 2);
      assert.equal(body.data.incidents[0].source, 'ai');
      assert.equal(body.data.incidents[0].confidence, 0.85);
      assert.equal(body.data.incidents[0].status, 'pending');
      assert.deepEqual(body.data.incidents[0].location.coordinates, [77.5946, 12.9716]);
      assert.ok(body.data.incidents[0].reportedAt);
      assert.equal(events.transactionCommitted, true);
      assert.equal(events.sessionEnded, true);
      assert.equal(calls.length, 1);
      assert.match(calls[0].url, /\/api\/v1\/detect$/);
      assert.equal(calls[0].options.timeout, 30000);
      assert.match(calls[0].options.headers['content-type'], /^multipart\/form-data; boundary=/);
      assert.equal(calls[0].form.getBuffer().includes(Buffer.from('road.png')), true);
    },
  );
});

test('creates one incident per detected species in a shared transaction', async () => {
  const events = {};

  await withStubs(
    {
      axiosPost: fakeAiPost(
        createDetectionResponse([
          detection('cow', 0.8),
          detection('dog', 0.7),
          detection('cow', 1.0, 15),
        ]),
      ),
      startSession: async () => createSession(events),
      saveIncident: saveValidatedIncident,
    },
    async () => {
      const response = await request('/detect', {
        method: 'POST',
        body: validMultipart(),
      });
      const body = await response.json();

      assert.equal(response.status, 201);
      assert.equal(body.data.incidents.length, 2);
      assert.deepEqual(
        body.data.incidents.map(({ animalType, animalCount, confidence }) => ({
          animalType,
          animalCount,
          confidence,
        })),
        [
          { animalType: 'cow', animalCount: 2, confidence: 0.9 },
          { animalType: 'dog', animalCount: 1, confidence: 0.7 },
        ],
      );
      assert.ok(body.data.incidents.every((incident) => incident.status === 'pending'));
      assert.equal(events.transactionCommitted, true);
    },
  );
});

test('returns HTTP 200 without creating incidents when no supported animals are detected', async () => {
  let sessionStarted = false;

  await withStubs(
    {
      axiosPost: fakeAiPost(createDetectionResponse([])),
      startSession: async () => {
        sessionStarted = true;
        return createSession();
      },
    },
    async () => {
      const response = await request('/detect', {
        method: 'POST',
        body: validMultipart(),
      });
      const body = await response.json();

      assert.equal(response.status, 200);
      assert.equal(body.data.animalDetected, false);
      assert.equal(body.data.animalCount, 0);
      assert.deepEqual(body.data.detections, []);
      assert.deepEqual(body.data.incidents, []);
      assert.equal(sessionStarted, false);
    },
  );
});

test('rejects a missing image and unsupported MIME type', async () => {
  const missing = await request('/detect', {
    method: 'POST',
    body: new FormData(),
  });
  assert.equal(missing.status, 400);

  const unsupportedBody = new FormData();
  unsupportedBody.append(
    'file',
    new Blob(['not a supported image'], { type: 'image/gif' }),
    'image.gif',
  );
  unsupportedBody.append('latitude', '12');
  unsupportedBody.append('longitude', '77');
  const unsupported = await request('/detect', {
    method: 'POST',
    body: unsupportedBody,
  });
  assert.equal(unsupported.status, 415);
});

test('rejects invalid coordinates before contacting the AI service', async () => {
  let aiServiceCalled = false;

  await withStubs(
    {
      axiosPost: async () => {
        aiServiceCalled = true;
        return { data: createDetectionResponse([]) };
      },
    },
    async () => {
      const response = await request('/detect', {
        method: 'POST',
        body: validMultipart({ latitude: ' ' }),
      });
      assert.equal(response.status, 400);
      assert.equal(aiServiceCalled, false);
    },
  );
});

test('rejects client-supplied detection and administrative fields', async () => {
  let aiServiceCalled = false;

  await withStubs(
    {
      axiosPost: async () => {
        aiServiceCalled = true;
        return { data: createDetectionResponse([]) };
      },
    },
    async () => {
      const response = await request('/detect', {
        method: 'POST',
        body: validMultipart({ source: 'manual' }),
      });
      assert.equal(response.status, 400);
      assert.equal(aiServiceCalled, false);
    },
  );
});

test('maps unavailable and timed-out AI service requests to safe errors', async () => {
  for (const [code, expectedStatus] of [
    ['ECONNREFUSED', 503],
    ['ECONNABORTED', 504],
  ]) {
    await withStubs(
      {
        axiosPost: async () => {
          const error = new Error('private upstream details');
          error.code = code;
          throw error;
        },
      },
      async () => {
        const response = await request('/detect', {
          method: 'POST',
          body: validMultipart(),
        });
        const body = await response.json();
        assert.equal(response.status, expectedStatus);
        assert.equal(body.stack, undefined);
        assert.doesNotMatch(JSON.stringify(body), /private upstream details/);
      },
    );
  }
});

test('maps FastAPI image validation errors to the documented status codes', async () => {
  for (const [upstreamStatus, expectedStatus] of [
    [400, 422],
    [415, 415],
    [422, 400],
  ]) {
    await withStubs(
      {
        axiosPost: async () => {
          const error = new Error('private FastAPI details');
          error.response = { status: upstreamStatus };
          throw error;
        },
      },
      async () => {
        const response = await request('/detect', {
          method: 'POST',
          body: validMultipart(),
        });
        assert.equal(response.status, expectedStatus);
        assert.doesNotMatch(await response.text(), /private FastAPI details/);
      },
    );
  }
});

test('rejects invalid upstream detection responses', async () => {
  await withStubs(
    {
      axiosPost: fakeAiPost({
        ...createDetectionResponse([detection('cow', 0.9)]),
        animalCount: 2,
      }),
    },
    async () => {
      const response = await request('/detect', {
        method: 'POST',
        body: validMultipart(),
      });
      assert.equal(response.status, 502);
    },
  );
});

test('rolls back multi-species persistence on a database failure', async () => {
  const events = {};
  let savedCount = 0;

  await withStubs(
    {
      axiosPost: fakeAiPost(
        createDetectionResponse([
          detection('cow', 0.9),
          detection('dog', 0.8),
        ]),
      ),
      startSession: async () => createSession(events),
      saveIncident: async function failOnSecondSave(options) {
        assert.ok(options?.session);
        savedCount += 1;
        if (savedCount === 2) {
          throw new Error('private database details');
        }
        await this.validate();
        return this.toObject();
      },
    },
    async () => {
      const response = await request('/detect', {
        method: 'POST',
        body: validMultipart(),
      });
      const body = await response.json();
      assert.equal(response.status, 500);
      assert.equal(body.data, undefined);
      assert.equal(body.stack, undefined);
      assert.doesNotMatch(JSON.stringify(body), /private database details/);
      assert.equal(events.transactionStarted, true);
      assert.equal(events.transactionCommitted, undefined);
      assert.equal(events.sessionEnded, true);
    },
  );
});

test('returns the upstream annotated JPEG without creating database incidents', async () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0x11, 0xff, 0xd9]);
  const calls = [];
  let sessionStarted = false;

  await withStubs(
    {
      axiosPost: async (url, form, options) => {
        calls.push({ url, form, options });
        return {
          status: 200,
          headers: { 'content-type': 'image/jpeg' },
          data: jpeg,
        };
      },
      startSession: async () => {
        sessionStarted = true;
        return createSession();
      },
    },
    async () => {
      const response = await request('/detect/annotated', {
        method: 'POST',
        body: validMultipart(),
      });

      assert.equal(response.status, 200);
      assert.equal(response.headers.get('content-type'), 'image/jpeg');
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), jpeg);
      assert.match(calls[0].url, /\/api\/v1\/detect\/annotated$/);
      assert.equal(calls[0].options.responseType, 'arraybuffer');
      assert.equal(sessionStarted, false);
    },
  );
});

test('rejects oversized image uploads before calling FastAPI', async () => {
  let aiServiceCalled = false;
  const body = new FormData();
  body.append(
    'file',
    new Blob([new Uint8Array(10 * 1024 * 1024 + 1)], { type: 'image/png' }),
    'large.png',
  );
  body.append('latitude', '12');
  body.append('longitude', '77');

  await withStubs(
    {
      axiosPost: async () => {
        aiServiceCalled = true;
        return { data: createDetectionResponse([]) };
      },
    },
    async () => {
      const response = await request('/detect', { method: 'POST', body });
      assert.equal(response.status, 413);
      assert.equal(aiServiceCalled, false);
    },
  );
});
