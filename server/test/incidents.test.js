import '../scripts/reportMocks.js';
import { randomBytes } from 'node:crypto';
import Authority from '../src/models/authority.model.js';
import { issueSession } from '../src/middleware/auth.middleware.js';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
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

const requestJson = async (path, options = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'content-type': 'application/json' } : {}),
      ...options.headers,
    },
  });

  return { response, body: await response.json() };
};

const withModelStubs = async (stubs, run) => {
  const originals = stubs.map(({ target, key }) => ({
    target,
    key,
    hadOwnProperty: Object.prototype.hasOwnProperty.call(target, key),
    value: target[key],
  }));

  try {
    for (const { target, key, value } of stubs) {
      target[key] = value;
    }
    await run();
  } finally {
    for (const original of originals.reverse()) {
      if (original.hadOwnProperty) {
        original.target[original.key] = original.value;
      } else {
        delete original.target[original.key];
      }
    }
  }
};

const validIncident = {
  animalType: 'cow',
  animalCount: 2,
  latitude: 12.9716,
  longitude: 77.5946,
};

test('creates an incident and converts coordinates to GeoJSON', async () => {
  await withModelStubs(
    [{
      target: Incident.prototype,
      key: 'save',
      value: async function saveWithoutDatabase() {
        await this.validate();
        return this;
      },
    }],
    async () => {
      const { response, body } = await requestJson('', {
        method: 'POST',
        body: JSON.stringify(validIncident),
      });

      assert.equal(response.status, 201);
      assert.equal(body.success, true);
      assert.deepEqual(body.data.location, {
        type: 'Point',
        coordinates: [validIncident.longitude, validIncident.latitude],
      });
      assert.equal(body.data.status, 'pending');
      assert.equal(body.data.animalCount, 2);
    },
  );
});

test('rejects invalid coordinates and a missing animal type', async () => {
  const invalidCoordinates = await requestJson('', {
    method: 'POST',
    body: JSON.stringify({ ...validIncident, latitude: 91 }),
  });
  assert.equal(invalidCoordinates.response.status, 400);

  const missingAnimalType = await requestJson('', {
    method: 'POST',
    body: JSON.stringify({ ...validIncident, animalType: undefined }),
  });
  assert.equal(missingAnimalType.response.status, 400);
});

test('model validation enforces GeoJSON coordinates and AI-only confidence', async () => {
  const invalidCoordinateCount = new Incident({
    animalType: 'cow',
    location: { type: 'Point', coordinates: [77.5] },
  });
  await assert.rejects(invalidCoordinateCount.validate());

  const invalidLongitude = new Incident({
    animalType: 'cow',
    location: { type: 'Point', coordinates: [181, 12] },
  });
  await assert.rejects(invalidLongitude.validate());

  const manualConfidence = new Incident({
    animalType: 'cow',
    source: 'manual',
    confidence: 0.9,
    location: { type: 'Point', coordinates: [77.5, 12] },
  });
  await assert.rejects(manualConfidence.validate());
});

test('does not allow clients to set administrative incident fields', async () => {
  const { response } = await requestJson('', {
    method: 'POST',
    body: JSON.stringify({ ...validIncident, status: 'verified' }),
  });

  assert.equal(response.status, 400);
});

test('validates incident IDs and returns 404 for a missing incident', async () => {
  const malformed = await requestJson('/not-an-object-id');
  assert.equal(malformed.response.status, 400);

  await withModelStubs(
    [{
      target: Incident,
      key: 'findById',
      value: async () => null,
    }],
    async () => {
      const missing = await requestJson('/507f1f77bcf86cd799439011');
      assert.equal(missing.response.status, 404);
    },
  );
});

test('filters and paginates incident results', async () => {
  let observedFilter;
  let observedSkip;
  let observedLimit;

  const query = {
    sort(sortOrder) {
      assert.deepEqual(sortOrder, { reportedAt: -1 });
      return this;
    },
    skip(value) {
      observedSkip = value;
      return this;
    },
    limit(value) {
      observedLimit = value;
      return this;
    },
    then(resolve, reject) {
      return Promise.resolve([{ animalType: 'cow' }]).then(resolve, reject);
    },
  };

  await withModelStubs(
    [
      {
        target: Incident,
        key: 'find',
        value: (filter) => {
          observedFilter = filter;
          return query;
        },
      },
      {
        target: Incident,
        key: 'countDocuments',
        value: async (filter) => {
          assert.deepEqual(filter, observedFilter);
          return 25;
        },
      },
    ],
    async () => {
      const { response, body } = await requestJson(
        '?page=2&limit=3&animalType=cow&status=pending',
      );

      assert.equal(response.status, 200);
      assert.deepEqual(observedFilter, { animalType: 'cow', status: 'pending' });
      assert.equal(observedSkip, 3);
      assert.equal(observedLimit, 3);
      assert.deepEqual(
        {
          totalRecords: body.data.totalRecords,
          currentPage: body.data.currentPage,
          totalPages: body.data.totalPages,
          limit: body.data.limit,
        },
        { totalRecords: 25, currentPage: 2, totalPages: 9, limit: 3 },
      );
    },
  );
});

test('applies only allowed atomic status transitions and sets timestamps', async () => {
  const id = '507f1f77bcf86cd799439011';
  process.env.JWT_SECRET = randomBytes(48).toString('hex');
  const officer = new Authority();
  let cookie;
  const csrf = issueSession({cookie(name,value) { cookie = name+'='+value; }},officer);
  const headers = {cookie,'X-CSRF-Token':csrf};
  const rejectedId = '507f1f77bcf86cd799439012';
  const records = new Map([
    [id, { _id: id, status: 'pending' }],
    [rejectedId, { _id: rejectedId, status: 'pending' }],
  ]);
  let observedFilter;

  await withModelStubs(
    [
      {target:Incident,key:'findById',value:()=>({select:()=>({lean:async()=>({})})})},
      {target:Authority,key:'findById',value:async()=>officer},
      {
        target: Incident,
        key: 'findOneAndUpdate',
        value: async (filter, update) => {
          observedFilter = filter;
          const record = records.get(String(filter._id));
          if (!record || !filter.status.$in.includes(record.status)) {
            return null;
          }
          Object.assign(record, update.$set);
          return { ...record };
        },
      },
      {
        target: Incident,
        key: 'exists',
        value: async ({ _id }) => records.has(String(_id)),
      },
    ],
    async () => {
      const verified = await requestJson(`/${id}/status`, {
        method: 'PATCH', headers,
        body: JSON.stringify({ status: 'verified', verificationNotes:'Checked in person' }),
      });
      assert.equal(verified.response.status, 200);
      assert.deepEqual(observedFilter.status.$in, ['pending']);
      assert.equal(
        Date.parse(verified.body.data.expiresAt) -
          Date.parse(verified.body.data.verifiedAt),
        10 * 60 * 1000,
      );

      const invalidTransition = await requestJson(`/${id}/status`, {
        method: 'PATCH', headers,
        body: JSON.stringify({ status: 'rejected', rejectionReason:'Duplicate' }),
      });
      assert.equal(invalidTransition.response.status, 409);

      const resolved = await requestJson(`/${id}/status`, {
        method: 'PATCH', headers,
        body: JSON.stringify({ status: 'resolved', resolutionType:'other', resolutionNotes:'Cleared' }),
      });
      assert.equal(resolved.response.status, 200);
      assert.equal(resolved.body.data.status, 'resolved');
      assert.ok(resolved.body.data.resolvedAt);

      const rejected = await requestJson(`/${rejectedId}/status`, {
        method: 'PATCH', headers,
        body: JSON.stringify({ status: 'rejected', rejectionReason:'Duplicate' }),
      });
      assert.equal(rejected.response.status, 200);
      assert.equal(rejected.body.data.status, 'rejected');
    },
  );
});

test('returns nearby verified unexpired incidents and excludes expired or resolved records', async () => {
  const now = Date.now();
  const fixtures = [
    {
      _id: 'nearby',
      status: 'verified',
      expiresAt: new Date(now + 60000),
      location: { type: 'Point', coordinates: [77.595, 12.9716] },
    },
    {
      _id: 'expired',
      status: 'verified',
      expiresAt: new Date(now - 60000),
      location: { type: 'Point', coordinates: [77.5947, 12.9716] },
    },
    {
      _id: 'resolved',
      status: 'resolved',
      expiresAt: new Date(now + 60000),
      location: { type: 'Point', coordinates: [77.5948, 12.9716] },
    },
  ];
  let observedPipeline;

  const distanceInMeters = (left, right) => {
    const radians = (degrees) => (degrees * Math.PI) / 180;
    const [leftLongitude, leftLatitude] = left;
    const [rightLongitude, rightLatitude] = right;
    const latitudeDelta = radians(rightLatitude - leftLatitude);
    const longitudeDelta = radians(rightLongitude - leftLongitude);
    const calculation =
      Math.sin(latitudeDelta / 2) ** 2 +
      Math.cos(radians(leftLatitude)) *
        Math.cos(radians(rightLatitude)) *
        Math.sin(longitudeDelta / 2) ** 2;
    return 6371000 * 2 * Math.atan2(Math.sqrt(calculation), Math.sqrt(1 - calculation));
  };

  await withModelStubs(
    [{
      target: Incident,
      key: 'aggregate',
      value: async (pipeline) => {
        observedPipeline = pipeline;
        const geoNear = pipeline[0].$geoNear;
        return fixtures
          .filter(
            (incident) =>
              incident.status === geoNear.query.status &&
              incident.expiresAt > geoNear.query.expiresAt.$gt,
          )
          .map((incident) => ({
            ...incident,
            distanceInMeters: distanceInMeters(
              geoNear.near.coordinates,
              incident.location.coordinates,
            ),
          }))
          .filter((incident) => incident.distanceInMeters <= geoNear.maxDistance)
          .sort((left, right) => left.distanceInMeters - right.distanceInMeters);
      },
    }],
    async () => {
      const { response, body } = await requestJson(
        '/nearby?latitude=12.9716&longitude=77.5946&radius=2000',
      );

      assert.equal(response.status, 200);
      assert.equal(observedPipeline[0].$geoNear.spherical, true);
      assert.deepEqual(observedPipeline[0].$geoNear.near.coordinates, [77.5946, 12.9716]);
      assert.deepEqual(body.data.map((incident) => incident._id), ['nearby']);
      assert.ok(body.data[0].distanceInMeters > 0);
    },
  );
});

test('rejects a nearby radius greater than 50,000 metres', async () => {
  const { response } = await requestJson(
    '/nearby?latitude=12.9716&longitude=77.5946&radius=50001',
  );
  assert.equal(response.status, 400);
});

test('public creation cannot claim AI provenance or supply confidence', async () => {
  for (const extra of [{ source: 'ai' }, { confidence: 0.8 }, { source: 'ai', confidence: 0.95 }]) {
    const { response } = await requestJson('', {
      method: 'POST', body: JSON.stringify({ ...validIncident, ...extra }),
    });
    assert.equal(response.status, 400);
  }
});

test('map pagination omits rejected records and sorts ties by ID', async () => {
  await withModelStubs([
    { target: Incident, key: 'find', value(filters) {
      assert.deepEqual(filters.status.$in, ['pending', 'verified', 'resolved']);
      return {
        sort(order) { assert.deepEqual(order, { reportedAt: -1, _id: -1 }); return this; },
        skip(n) { assert.equal(n, 100); return this; },
        limit(n) { assert.equal(n, 100); return []; },
      };
    } },
    { target: Incident, key: 'countDocuments', value: async () => 201 },
  ], async () => {
    const result = await requestJson('?map=true&page=2&limit=100');
    assert.equal(result.body.data.totalPages, 3);
  });
});

test('nearby map limit applies after geospatial lookup and is capped', async () => {
  await withModelStubs([{ target: Incident, key: 'aggregate', value: async pipeline => {
    assert.equal(pipeline[0].$geoNear.query.status, 'verified');
    assert.deepEqual(pipeline[1], { $limit: 301 });
    return [];
  } }], async () => {
    const url = '/nearby?latitude=12&longitude=77&limit=';
    assert.equal((await requestJson(url + '900')).response.status, 200);
    assert.equal((await requestJson(url + '0')).response.status, 400);
  });
});
