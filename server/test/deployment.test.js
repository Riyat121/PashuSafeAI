import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { publicIncident, validateDeployment } from '../src/middleware/deployment.js';

test('hosted demo rejects insecure origins, missing secrets, evidence and unrelated databases', () => {
  const env = {
    NODE_ENV:'production', RENDER:'true', CLIENT_URL:'https://demo.example',
    AI_SERVICE_URL:'https://ai.example', JWT_SECRET:randomBytes(32).toString('hex'),
    AI_SERVICE_SECRET:randomBytes(32).toString('hex'),
    MONGO_URI:'mongodb+srv://db.example/pashusafe_test_demo',
  };
  validateDeployment(env);
  for (const change of [{ AI_SERVICE_URL:'http://ai.example' }, { CLIENT_URL:'*' },
    { AI_SERVICE_SECRET:'' }, { JWT_SECRET:env.AI_SERVICE_SECRET }, { EVIDENCE_ENABLED:'true' },
    { MONGO_URI:'mongodb+srv://db.example/other' }]) {
    assert.throws(() => validateDeployment({...env,...change}));
  }
});

test('public demo reports exclude notes and exact positions without changing the stored record', t => {
  const old = process.env.NODE_ENV;
  t.after(() => { if (old === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = old; });
  process.env.NODE_ENV = 'production';
  const row = { _id:'sample', status:'verified', animalType:'cow', address:'private',
    description:'private', roadName:'private', distanceInMeters:12, statusHistory:[{}],
    location:{ coordinates:[77.36528,28.52879] } };
  const visible = publicIncident(row);
  assert.deepEqual(visible.location.coordinates,[77.365,28.529]);
  assert.equal(row.location.coordinates[0],77.36528);
  for (const name of ['address','description','roadName','distanceInMeters','statusHistory'])
    assert.equal(name in visible,false);
  assert.equal(publicIncident({...row,status:'rejected'}).location,undefined);
});
