import {policy,readEvidence} from '../services/evidence.service.js';
import { officerOnly, csrf } from '../middleware/auth.middleware.js';
import { reviewList, reviewDetail, assignTeam } from '../services/review.service.js';
import { Router } from 'express';
import {
  createIncident,
  getIncidents,
  getIncidentById,
  getNearbyIncidents,
  updateIncidentStatus,
} from '../controllers/incident.controller.js';
import {
  detectAndCreateIncidents,
  detectAnnotatedImage,
} from '../controllers/detection.controller.js';
import {
  analyzeFrame,
  reportDetection,
} from '../controllers/driverMode.controller.js';
import uploadSingleImage from '../middleware/upload.middleware.js';

const router = Router();

router.post('/analyze', uploadSingleImage, analyzeFrame);
router.post('/report-detection', reportDetection);
router.post('/detect/annotated', uploadSingleImage, detectAnnotatedImage);
router.post('/detect', uploadSingleImage, detectAndCreateIncidents);
router.post('/', createIncident);
router.get('/', getIncidents);
router.get('/nearby', getNearbyIncidents);
router.get('/evidence-policy', (req,res)=>res.json(policy()));
router.get('/:id/evidence/:image',officerOnly,async(req,res)=>{
  res.set('Cache-Control','private, no-store').set('X-Content-Type-Options','nosniff');
  res.type('jpeg').send(await readEvidence(req.params.id,req.params.image));
});
router.get('/review', officerOnly, async (req,res) =>
  res.json({ success:true, data:await reviewList(req.query) }));
router.get('/:id/history', officerOnly, async (req,res) =>
  res.json({ success:true, data:await reviewDetail(req.params.id) }));
router.patch('/:id/assignment', officerOnly, csrf, async (req,res) =>
  res.json({ success:true, data:await assignTeam(req.params.id,req.body,req.officer._id) }));
router.patch('/:id/status', officerOnly, csrf, updateIncidentStatus);
router.get('/:id', getIncidentById);

export default router;
