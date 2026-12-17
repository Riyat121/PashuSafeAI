import jwt from 'jsonwebtoken';
import { randomBytes } from 'node:crypto';
import Authority from '../models/authority.model.js';
import ApiError from '../utils/ApiError.js';

const cookie = 'pashu_authority';
const issuer = 'pashusafe-api';
const audience = 'pashusafe-authority';
function secret() {
  const key = process.env.JWT_SECRET;
  if (!key || Buffer.byteLength(key) < 32) throw new ApiError(503,'Authority access is not configured.');
  return key;
}
const options = () => ({
  path:'/api/v1', httpOnly:true, sameSite:'strict', secure:process.env.NODE_ENV === 'production',
});

export function issueSession(res, account) {
  const minutes = Number(process.env.JWT_TTL_MINUTES || 60);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)
    throw new ApiError(503,'Invalid session configuration.');
  const csrf = randomBytes(32).toString('hex');
  const token = jwt.sign({ csrf, version:account.sessionVersion },secret(),{
    algorithm:'HS256', issuer, audience, subject:String(account._id), expiresIn:minutes*60,
  });
  res.cookie(cookie,token,{ ...options(), maxAge:minutes*60000 });
  return csrf;
}
export function clearSession(res) { res.clearCookie(cookie,options()); }

export async function authenticate(req,res,next) {
  res.set('Cache-Control','no-store');
  const invalid = () => new ApiError(401,'Sign in to the authority portal.');
  const token = req.cookies?.[cookie];
  if (!token) throw invalid();
  const key = secret();
  let claims;
  try {
    claims = jwt.verify(token,key,{ algorithms:['HS256'],issuer,audience });
  } catch { throw invalid(); }
  if (!/^[a-f\d]{24}$/i.test(claims.sub) || !claims.exp || !claims.csrf) throw invalid();
  const account = await Authority.findById(claims.sub);
  if (!account?.isActive || account.sessionVersion !== claims.version) throw invalid();
  req.officer = account;
  req.csrf = claims.csrf;
  next();
}

export const requireRole = (...allowed) => (req,_res,next) => {
  if (!allowed.includes(req.officer.role)) throw new ApiError(403,'Officer access required.');
  next();
};
export function checkOrigin(req,_res,next) {
  const origin = req.get('Origin');
  if (origin && origin !== (process.env.CLIENT_URL || 'http://localhost:5173'))
    throw new ApiError(403,'Untrusted request origin.');
  next();
}
export function csrf(req,res,next) {
  if (!req.csrf || req.get('X-CSRF-Token') !== req.csrf)
    throw new ApiError(403,'Invalid session confirmation. Reload the portal.');
  checkOrigin(req,res,next);
}
export const officerOnly = [authenticate,requireRole('authority')];
