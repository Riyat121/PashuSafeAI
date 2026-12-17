import { publicIncident } from '../middleware/deployment.js';
import { retain } from '../services/evidence.service.js';
import { hash } from '../services/dedup.service.js';
import ApiError from '../utils/ApiError.js';
import ApiResponse from '../utils/ApiResponse.js';
import asyncHandler from '../utils/asyncHandler.js';
import {
  createAiIncidents,
  validateAiIncidentInput,
} from '../services/incident.service.js';
import {
  detectAnimals,
  getAnnotatedImage,
} from '../services/ai.service.js';

const detectAndCreateIncidents = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'An image file is required.');
  }

  const {consent,requestId,...fields}=req.body;
  const incidentInput = validateAiIncidentInput(fields);
  const reports=[];
  const image=hash(req.file.buffer);
  const options={image,key:req.get('Idempotency-Key') ?? requestId,observedAt:new Date(),
    onReport:(reportId,row)=>reports.push({reportId,row})};
  const detection = await detectAnimals(req.file);
  const incidents = detection.animalDetected
    ? await createAiIncidents(detection.detections, incidentInput, undefined,options)
    : [];
  await retain(consent,image,req.file,detection,reports).catch(()=>console.warn('Evidence unavailable.'));
  const statusCode = incidents.length > 0 ? 201 : 200;

  return res.status(statusCode).json(
    new ApiResponse(
      statusCode,
      incidents.length > 0
        ? 'AI detections processed and reports recorded'
        : 'No supported animals were detected',
      {
        animalDetected: detection.animalDetected,
        animalCount: detection.animalCount,
        animalCountsByType: detection.animalCountsByType,
        detections: detection.detections,
        incidents: incidents.map(publicIncident),
        processingTimeMs: detection.processingTimeMs,
        imageWidth: detection.imageWidth,
        imageHeight: detection.imageHeight,
        modelName: detection.modelName,
      },
    ),
  );
});

const detectAnnotatedImage = asyncHandler(async (req, res) => {
  const image = await getAnnotatedImage(req.file);
  res.set('Content-Type', 'image/jpeg');
  res.set('Content-Disposition', 'inline; filename="annotated.jpg"');
  return res.status(200).send(image);
});

export { detectAndCreateIncidents, detectAnnotatedImage };
