import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { categoryFor, configureStartup } from '../src/config/startup.js';

const demo = () => ({
  NODE_ENV:'production', RENDER:'true', RENDER_EXTERNAL_URL:'https://web.example/',
  AI_SERVICE_URL:'https://ai.example/', JWT_SECRET:'a'.repeat(48),
  AI_SERVICE_SECRET:'b'.repeat(64), MONGO_URI:'mongodb+srv://db.example/pashusafe_demo?retryWrites=true',
});

test('Render provides the web origin and both origins normalize before app imports', () => {
  const env = demo();
  assert.equal(configureStartup(env), 5000);
  assert.equal(env.CLIENT_URL, 'https://web.example');
  assert.equal(env.AI_SERVICE_URL, 'https://ai.example');
  assert.equal(configureStartup({MONGO_URI:'mongodb://localhost/test',PORT:'5050'}),5050);
});

test('Render accepts only the exact hosted demo database path', () => {
  for (const suffix of ['', '?retryWrites=true&w=majority']) {
    configureStartup({ ...demo(), MONGO_URI:'mongodb+srv://db.example/pashusafe_demo' + suffix });
  }
  for (const name of ['pashusafe_test_demo', 'pashusafe_demo_backup', 'PashuSafe_demo', 'pashusafe_demo/other']) {
    assert.throws(() => configureStartup({ ...demo(), MONGO_URI:'mongodb+srv://db.example/' + name }),
      error => categoryFor('configuration', error) === 'unexpected_demo_database');
  }
});

test('invalid setup fails closed with distinct fixed categories', () => {
  for (const [patch,expected] of [
    [{RENDER_EXTERNAL_URL:''}, 'missing_CLIENT_URL'],
    [{CLIENT_URL:'https://web.example/app'}, 'invalid_CLIENT_URL'],
    [{AI_SERVICE_URL:'https://'}, 'invalid_AI_SERVICE_URL'],
    [{AI_SERVICE_URL:'http://ai.example'}, 'invalid_AI_SERVICE_URL'],
    [{JWT_SECRET:'x'}, 'invalid_JWT_SECRET'],
    [{AI_SERVICE_SECRET:'x'}, 'invalid_AI_SERVICE_SECRET'],
    [{AI_SERVICE_SECRET:demo().JWT_SECRET}, 'shared_service_secrets'],
    [{MONGO_URI:''}, 'missing_MONGO_URI'],
    [{MONGO_URI:'wrong'}, 'invalid_MONGO_URI'],
    [{MONGO_URI:'mongodb+srv://db.example/?retryWrites=true'}, 'missing_demo_database'],
    [{MONGO_URI:'mongodb+srv://db.example/other'}, 'unexpected_demo_database'],
    [{PORT:'65536'}, 'invalid_PORT'],
    [{NODE_ENV:'development'}, 'invalid_NODE_ENV'],
  ]) assert.throws(() => configureStartup({...demo(),...patch}),
    error => categoryFor('configuration',error) === expected);
});

test('database and listener errors never echo untrusted fields', () => {
  const nested = {name:'MongooseServerSelectionError',reason:{servers:new Map()}};
  nested.reason.servers.set('private',{error:{cause:{code:18}}});
  nested.cause = nested;
  assert.equal(categoryFor('mongodb',nested),'mongodb_authentication_failed');
  for (const [error,expected] of [
    [{code:8000,message:'bad auth : authentication failed'}, 'mongodb_authentication_failed'],
    [{name:'MongoParseError'}, 'invalid_MONGO_URI'],
    [{name:'MongoServerSelectionError', message:'Server selection timed out'}, 'mongodb_connection_timeout'],
    [{cause:{code:'ETIMEDOUT'}}, 'mongodb_connection_timeout'],
    [{code:'ENOTFOUND'}, 'mongodb_dns_failed'],
    [{code:'CERT_HAS_EXPIRED'}, 'mongodb_tls_failed'],
    [{code:13}, 'mongodb_permission_denied'],
    [{code:'private',message:'private'}, 'mongodb_connection_failed'],
  ]) assert.equal(categoryFor('mongodb',error),expected);
  assert.equal(categoryFor('listen',{code:'EADDRINUSE'}),'port_in_use');
  assert.equal(categoryFor('application',new Error('private')),'initialization_failed');
});

test('entry point logs only stage and category and exits before connecting', () => {
  const result = spawnSync(process.execPath,[fileURLToPath(new URL('../src/server.js',import.meta.url))],
    {encoding:'utf8',env:{...demo(),MONGO_URI:'mongodb+srv://private.example/',NODE_DEBUG:''}});
  assert.equal(result.status,1);
  assert.equal(result.stdout.trim(),'[startup] stage=configuration');
  assert.equal(result.stderr.trim(),'[startup] failed stage=configuration category=missing_demo_database');
});
