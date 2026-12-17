import { Router } from 'express';
import bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import Authority, { validPassword } from '../models/authority.model.js';
import { authenticate, issueSession, clearSession, csrf, checkOrigin, officerOnly } from '../middleware/auth.middleware.js';
import ApiError from '../utils/ApiError.js';

const router = Router();
const limiter = rateLimit({
  windowMs:15*60*1000, limit:10, skipSuccessfulRequests:true,
  standardHeaders:true, legacyHeaders:false,
  message:{ success:false, message:'Too many login attempts. Try again in 15 minutes.' },
});
const dummy = bcrypt.hash(randomBytes(32).toString('hex'),12);
function session(account,csrfToken) {
  const { name,email,role,department,designation,jurisdiction,lastLogin } = account;
  return { success:true, data:{ officer:{ name,email,role,department,designation,jurisdiction,lastLogin }, csrfToken } };
}

router.post('/login',limiter,checkOrigin,async (req,res) => {
  res.set('Cache-Control','no-store');
  const { email,password } = req.body || {};
  const invalid = () => new ApiError(401,'Invalid email or password.');
  if (!req.is('application/json') || typeof email !== 'string' || email.length > 254 ||
      !validPassword(password) || Object.keys(req.body).some(k => !['email','password'].includes(k))) throw invalid();
  const account = await Authority.findOne({email:email.trim().toLowerCase()}).select('+password');
  const matches = await bcrypt.compare(password,account?.password || await dummy);
  if (!matches || !account?.isActive) throw invalid();
  if (account.role !== 'authority') throw new ApiError(403,'Officer access required.');
  account.lastLogin = new Date();
  await account.save();
  res.json(session(account,issueSession(res,account)));
});
router.get('/me',officerOnly,(req,res) => res.json(session(req.officer,req.csrf)));
router.post('/logout',authenticate,csrf,async (req,res) => {
  await Authority.updateOne({ _id:req.officer._id },{ $inc:{sessionVersion:1} });
  clearSession(res);
  res.json({success:true});
});
export default router;
