import {Router} from 'express';
import {officerOnly,csrf} from '../middleware/auth.middleware.js';
import {analytics} from '../controllers/analytics.controller.js';
const router=Router();
router.use(...officerOnly);
router.get(['/dashboard','/overview','/hotspots','/trends','/species','/peak-hours'],analytics);
router.get('/hotspots/:id',analytics);
router.post('/hotspots/:id',csrf,analytics);
export default router;
