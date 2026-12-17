import mongoose from 'mongoose';
import Authority, { validPassword } from '../src/models/authority.model.js';

// No dotenv and no fallback to the application's connection string.
const env = process.env;
const uri = env.DEMO_MONGO_URI;
const dbName = 'pashusafe_test_demo';
const fields = ['name','email','password','department','designation','jurisdiction'];
const account = Object.fromEntries(fields.map(k => [k,env['AUTHORITY_'+k.toUpperCase()]]));
if (!/^mongodb(?:\+srv)?:\/\/[^/]+\/pashusafe_test_demo(?:\?.*)?$/.test(uri || '') ||
    !fields.every(k => account[k]?.trim()) || !validPassword(account.password)) {
  console.error('Set DEMO_MONGO_URI for pashusafe_test_demo and all AUTHORITY_* fields. Use 12+ characters and at most 72 password bytes.');
  process.exit(1);
}
try {
  await mongoose.connect(uri,{ dbName,serverSelectionTimeoutMS:8000 });
  await Authority.init();
  await Authority.create(account);
  console.log('Demo authority created.');
} catch (error) {
  console.error(error.code === 11000 ? 'Email already exists. No account changed.' :
    'Could not create account. Check the demo database and account fields.');
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
