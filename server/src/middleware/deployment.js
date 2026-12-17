import { rateLimit } from 'express-rate-limit';
import { checkOrigin } from './auth.middleware.js';

export { validateDeployment } from '../config/startup.js';

const limit = count => rateLimit({
  windowMs: 60000, limit: count, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { success: false, message: 'Demo request limit reached. Retry shortly.' },
});

export function protectPublicRoutes(app) {
  app.disable('x-powered-by');
  // Only enable this on the single ingress path, never on a directly reachable host.
  if (process.env.RENDER === 'true') app.set('trust proxy', 1);
  app.use('/api', checkOrigin, (_req, res, next) => {
    res.set('Cache-Control','no-store');
    next();
  });
  const base = '/api/v1/incidents';
  app.use(base, limit(240));
  app.post([base, base+'/detect', base+'/report-detection'], limit(15));
  let inflight = 0;
  app.post([base+'/detect', base+'/detect/annotated', base+'/analyze'], limit(60),
    (req,res,next) => {
      if (inflight >= 2)
        return res.status(503).json({success:false, message:'Detection busy. Retry shortly.'});
      inflight++;
      res.once('close', () => { inflight--; });
      next();
    });
}

const fields = ['_id','animalType','animalCount','latestAnimalCount','confidence',
  'source','status','reportedAt','lastSeenAt','expiresAt','reportCount','isRecurring',
  'verifiedAt','resolvedAt','recurrenceCount'];

// Apply at the public response boundary, including merged and replayed reports.
export function publicIncident(row) {
  if (process.env.NODE_ENV !== 'production' || !row) return row;
  const result = Object.fromEntries(fields.map(key => [key,row[key]]));
  if (row.status !== 'rejected' && row.location?.coordinates?.length === 2) {
    result.location = { type:'Point', coordinates:row.location.coordinates.map(v => Number(v.toFixed(3))) };
  }
  return result;
}
