// Only fixed categories from this module are safe to print. Driver messages,
// stacks, URLs and OS errors can contain credentials or private hostnames.
export const RENDER_DATABASE = 'pashusafe_demo';

const failures = new WeakMap();

function fail(category) {
  const error = new Error(category);
  failures.set(error, category);
  throw error;
}

function required(env, key) {
  const value = env[key];
  if (typeof value !== 'string' || !value.trim()) fail('missing_' + key);
  return value;
}

function origin(env, key) {
  const value = key === 'CLIENT_URL' && !env.CLIENT_URL && env.RENDER_EXTERNAL_URL
    ? env.RENDER_EXTERNAL_URL : required(env, key);
  let url;
  try { url = new URL(value); } catch { fail('invalid_' + key); }
  const loopback = !env.RENDER && /^http:\/\/(localhost|127\.0\.0\.1):\d+\/?$/.test(value);
  if ((!loopback && url.protocol !== 'https:') ||
      (value !== url.origin && value !== url.origin + '/')) fail('invalid_' + key);
  return url.origin;
}

export function validateDeployment(env) {
  if (env.RENDER === 'true' && env.NODE_ENV !== 'production')
    fail(env.NODE_ENV ? 'invalid_NODE_ENV' : 'missing_NODE_ENV');
  if (env.NODE_ENV !== 'production') return;

  const client = origin(env, 'CLIENT_URL');
  const ai = origin(env, 'AI_SERVICE_URL');
  const jwt = required(env, 'JWT_SECRET');
  const key = required(env, 'AI_SERVICE_SECRET');
  if (Buffer.byteLength(jwt.trim()) < 32) fail('invalid_JWT_SECRET');
  if (!/^[!-~]{32,}$/.test(key)) fail('invalid_AI_SERVICE_SECRET');
  if (jwt === key) fail('shared_service_secrets');
  if (env.EVIDENCE_ENABLED === 'true') fail('evidence_enabled');

  const uri = required(env, 'MONGO_URI');
  if (!/^mongodb(?:\+srv)?:\/\/[^/?#\s]+(?:[/?]|$)/.test(uri)) fail('invalid_MONGO_URI');
  if (env.RENDER) {
    if (!uri.startsWith('mongodb+srv://')) fail('atlas_srv_required');
    const match = /^mongodb\+srv:\/\/[^/?#\s]+(\/[^?#\s]*)?(?:\?[^#\s]*)?$/.exec(uri);
    if (!match) fail('invalid_MONGO_URI');
    if (!match[1] || match[1] === '/') fail('missing_demo_database');
    if (match[1] !== '/' + RENDER_DATABASE) fail('unexpected_demo_database');
  }
  return { CLIENT_URL:client, AI_SERVICE_URL:ai };
}

export function configureStartup(env) {
  const origins = validateDeployment(env);
  if (origins) Object.assign(env, origins);
  const uri = required(env, 'MONGO_URI');
  if (!/^mongodb(?:\+srv)?:\/\//.test(uri)) fail('invalid_MONGO_URI');
  const port = env.PORT ?? '5000';
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) fail('invalid_PORT');
  return Number(port);
}

function mongoCategory(error) {
  // Mongoose can wrap a driver's per-server cause in a topology description.
  const pending = [error];
  const seen = new Set();
  let selection = false;
  let timeout = false;
  let network;
  while (pending.length && seen.size < 64) {
    const item = pending.pop();
    if (!item || typeof item !== 'object' || seen.has(item)) continue;
    seen.add(item);
    const { name, code, codeName, message, cause, reason, servers } = item;
    if (code === 18 || codeName === 'AuthenticationFailed' ||
        /bad auth|authentication failed|unable to authenticate/i.test(message || ''))
      return 'mongodb_authentication_failed';
    if (code === 13 || codeName === 'Unauthorized') return 'mongodb_permission_denied';
    if (['MongoParseError','MongoInvalidArgumentError','URIError'].includes(name) ||
        ['ERR_INVALID_URL','ERR_INVALID_ARG_VALUE'].includes(code) ||
        /invalid (?:connection string|scheme|uri)|must be a valid connection string/i.test(message || ''))
      return 'invalid_MONGO_URI';
    if (['ENOTFOUND','ENODATA','EAI_AGAIN','ESERVFAIL'].includes(code)) network = 'mongodb_dns_failed';
    if (code === 'ECONNREFUSED') network = 'mongodb_connection_refused';
    if (/^(?:ERR_TLS_|ERR_SSL_|CERT_|UNABLE_TO_VERIFY|UNABLE_TO_GET_ISSUER)/.test(code || ''))
      network = 'mongodb_tls_failed';
    if (code === 'ETIMEDOUT' || name === 'MongoNetworkTimeoutError' ||
        /timed? ?out|timeout/i.test(message || '')) timeout = true;
    if (name === 'MongoServerSelectionError' || name === 'MongooseServerSelectionError') selection = true;
    pending.push(cause, reason, item.error, item.originalError);
    if (servers instanceof Map) for (const server of servers.values()) pending.push(server);
    if (Array.isArray(item.errors)) pending.push(...item.errors.slice(0, 16));
  }
  if (network) return network;
  if (timeout) return 'mongodb_connection_timeout';
  return selection ? 'mongodb_server_selection_failed' : 'mongodb_connection_failed';
}

export function categoryFor(stage, error) {
  if (failures.has(error)) return failures.get(error);
  if (stage === 'mongodb') return mongoCategory(error);
  if (stage === 'listen') {
    if (error?.code === 'EADDRINUSE') return 'port_in_use';
    if (error?.code === 'EACCES') return 'port_permission_denied';
    return 'http_bind_failed';
  }
  if (['ERR_MODULE_NOT_FOUND','MODULE_NOT_FOUND','ERR_DLOPEN_FAILED'].includes(error?.code))
    return 'dependency_load_failed';
  return 'initialization_failed';
}
