import { Report } from '../src/services/dedup.service.js';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Incident from '../src/models/incident.model.js';
import {
  createAiIncidents, getNearbyIncidents, getIncidents, updateIncidentStatus,
} from '../src/services/incident.service.js';

// No application startup, dotenv loading, or application URI fallback.
const uri = process.env.TEST_MONGO_URI;
const name = uri?.split('?')[0].split('/').at(-1);
if (!/^mongodb(?:\+srv)?:\/\/[^/]+\/pashusafe_test(?:_\w+)?(?:\?.*)?$/.test(uri || '')) {
  console.error('Set TEST_MONGO_URI with explicit database pashusafe_test or pashusafe_test_<suffix>.');
  process.exit(1);
}
const officer = new mongoose.Types.ObjectId();
const ids = new Map(['cow', 'horse'].map(type => [type, new mongoose.Types.ObjectId()]));
const marker = 'verification-' + ids.get('cow');
const location = { latitude: 12.9716, longitude: 77.5946 };
const nearby = async () => (await getNearbyIncidents({
  latitude: String(location.latitude), longitude: String(location.longitude), radius: '100',
})).map(row => String(row._id));
const cow = String(ids.get('cow'));
const horse = String(ids.get('horse'));
let step = 'connection';
let connected = false;
try {
  await mongoose.connect(uri, { dbName: name, serverSelectionTimeoutMS: 8000 });
  assert.equal(mongoose.connection.name, name);
  connected = true;
  console.log('PASS connection');
  step = '2dsphere index';
  await Incident.init();
  assert.ok((await Incident.listIndexes()).some(index => index.key.location === '2dsphere'));
  console.log('PASS 2dsphere index');
  step = 'transaction, persistence and coordinates';
  // Avoid attaching verification reports to any pre-existing nearby case.
  if (await Incident.exists({animalType:{$in:[...ids.keys()]},location:{$geoWithin:{
    $centerSphere:[[location.longitude,location.latitude], Math.max(200,Number(process.env.DUPLICATE_RADIUS_METERS || 100)+5)/6371000]
  }}})) throw Error('Use an empty verification area.');
  await createAiIncidents([...ids.keys()].map(animalType => ({ animalType, confidence: 0.9 })),
    { ...location, description: marker }, ids);
  for (const id of ids.values()) {
    const row = await Incident.findById(id).lean();
    assert.equal(row.description, marker);
    assert.equal(row.status, 'pending');
    assert.deepEqual(row.location, { type: 'Point', coordinates: [77.5946, 12.9716] });
  }
  console.log('PASS transaction, persistence and GeoJSON');
  step = 'nearby and status transitions';
  assert.ok(!(await nearby()).includes(cow));
  assert.equal((await updateIncidentStatus(cow, { status: 'verified', verificationNotes:'Test verification' }, officer)).status, 'verified');
  assert.ok((await nearby()).includes(cow));
  await updateIncidentStatus(cow, { status: 'resolved', resolutionNotes:'Test resolution', resolutionType:'other' }, officer);
  assert.ok(!(await nearby()).includes(cow));
  console.log('PASS pending exclusion, verification, nearby and resolution');
  step = 'expiry and history';
  await updateIncidentStatus(horse, { status: 'verified', verificationNotes:'Test verification' }, officer);
  assert.ok((await nearby()).includes(horse));
  const summary = async () => (await getIncidents({ summary: 'true', animalType: 'horse' })).statusCounts;
  const before = await summary();
  await Incident.updateOne({ _id: horse, description: marker }, { expiresAt: new Date(Date.now() - 1000) });
  assert.ok(!(await nearby()).includes(horse));
  assert.equal((await Incident.findById(horse)).status, 'verified');
  const after = await summary();
  assert.equal(after.expired, before.expired + 1);
  assert.equal(after.verified, before.verified - 1);
  console.log('PASS expired exclusion, historical retention and dashboard counts');
} catch {
  console.error('FAIL ' + step + '. Check the dedicated replica set, access and index permissions.');
  process.exitCode = 1;
} finally {
  try {
    if (connected) {
      await Report.deleteMany({incidentId:{$in:[...ids.values()]}});
      const result = await Incident.deleteMany({ _id: { $in: [...ids.values()] }, description: marker });
      console.log('Verification records removed', result.deletedCount);
    }
  } catch {
    console.error('Cleanup failed for marker', marker);
    process.exitCode = 1;
  }
  await mongoose.disconnect();
}
