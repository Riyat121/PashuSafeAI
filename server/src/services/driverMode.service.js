import mongoose from 'mongoose';
import ApiError from '../utils/ApiError.js';
import {
  createAiIncidents,
  validateAiIncidentInput,
} from './incident.service.js';
import { detectAnimals } from './ai.service.js';
import {
  detectionReferenceStore,
  reportCooldownGate,
} from './detectionReference.service.js';

const detectionIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const parseMode = (body) => {
  if (!isPlainObject(body)) {
    throw new ApiError(400, 'Request fields are invalid.');
  }
  const unsupportedField = Object.keys(body).find((field) => field !== 'mode');
  if (unsupportedField) {
    throw new ApiError(400, `The ${unsupportedField} field is not allowed.`);
  }

  // Unmarked analysis is dry-run by default; persistence requires explicit live mode.
  const mode = body.mode === undefined ? 'simulation' : body.mode;
  if (!['live', 'simulation'].includes(mode)) {
    throw new ApiError(400, 'mode must be live or simulation.');
  }
  return mode;
};

const analyzeFrame = async (file, body) => {
  if (!file) {
    throw new ApiError(400, 'A frame image is required.');
  }

  const mode = parseMode(body);
  const observedAt=new Date();
  const detection = await detectAnimals(file);
  let detectionId = null;
  if (detection.animalDetected) {
    detectionId = detectionReferenceStore.create({ detection, mode, observedAt });
    if (!detectionId) {
      throw new ApiError(
        503,
        'Detection reference capacity is temporarily full. Try again shortly.',
      );
    }
  }

  return {
    ...detection,
    detectionId,
    expiresAt: detectionId ? detectionReferenceStore.get(detectionId)?.expiresAt : null,
  };
};

const parseCoordinate = (value, name, minimum, maximum) => {
  if (
    (typeof value !== 'number' && typeof value !== 'string') ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    throw new ApiError(400, `${name} must be a valid coordinate.`);
  }
  const coordinate = Number(value);
  if (
    !Number.isFinite(coordinate) ||
    coordinate < minimum ||
    coordinate > maximum
  ) {
    throw new ApiError(
      400,
      `${name} must be between ${minimum} and ${maximum}.`,
    );
  }
  return coordinate;
};

const parseOptionalText = (value, name) => {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new ApiError(400, `${name} must be a string.`);
  }
  return value.trim() || undefined;
};

const getReportConfidenceThreshold = () => {
  const configured = Number(process.env.DRIVER_REPORT_CONFIDENCE_THRESHOLD);
  if (Number.isFinite(configured) && configured >= 0 && configured <= 1) {
    return configured;
  }
  return 0.65;
};

const summarizeDetections = (detections) => {
  const animalCountsByType = {};
  for (const { animalType } of detections) {
    animalCountsByType[animalType] = (animalCountsByType[animalType] || 0) + 1;
  }
  return {
    animalDetected: detections.length > 0,
    animalCount: detections.length,
    animalCountsByType,
  };
};

const reportDetection = async (input) => {
  if (!isPlainObject(input)) {
    throw new ApiError(400, 'Request body must be a JSON object.');
  }
  const allowedFields = new Set([
    'detectionId','journeyId',
    'animalTypes',
    'locationTimestamp',
    'latitude',
    'longitude',
    'roadName','roadId','roadDirection',
    'address',
  ]);
  const unsupportedField = Object.keys(input).find(
    (field) => !allowedFields.has(field),
  );
  if (unsupportedField) {
    throw new ApiError(400, `The ${unsupportedField} field is not allowed.`);
  }
  if (
    typeof input.detectionId !== 'string' ||
    !detectionIdPattern.test(input.detectionId)
  ) {
    throw new ApiError(400, 'detectionId is invalid.');
  }

  const incidentInput = validateAiIncidentInput({
    latitude: String(
      parseCoordinate(input.latitude, 'latitude', -90, 90),
    ),
    longitude: String(
      parseCoordinate(input.longitude, 'longitude', -180, 180),
    ),
    ...(input.roadName === undefined ? {} : { roadName: input.roadName }),
    ...(input.address === undefined ? {} : { address: input.address }),
  });
  incidentInput.roadId = parseOptionalText(input.roadId,'roadId');
  incidentInput.roadDirection = parseOptionalText(input.roadDirection,'roadDirection');
  incidentInput.roadName = parseOptionalText(input.roadName, 'roadName');
  incidentInput.address = parseOptionalText(input.address, 'address');

  if (input.journeyId!==undefined && (typeof input.journeyId!=='string' ||
      !/^[a-zA-Z0-9-]{1,64}$/.test(input.journeyId))) throw new ApiError(400,'Invalid journey ID.');
  const cached = detectionReferenceStore.get(input.detectionId);
  if (!cached || cached.expiresAt <= Date.now()) {
    throw new ApiError(404, 'Detection reference is missing or expired.');
  }
  const known = new Set(cached.detection.detections.map((item) => item.animalType));
  // Older single-species clients can omit the selection.
  const selected = input.animalTypes === undefined && known.size === 1
    ? [...known] : input.animalTypes;
  if (!Array.isArray(selected) || !selected.length ||
      selected.length > known.size || new Set(selected).size !== selected.length ||
      selected.some((type) => !known.has(type))) {
    throw new ApiError(400, 'Select stable species from this detection.');
  }
  if (input.locationTimestamp !== undefined &&
      (!Number.isFinite(input.locationTimestamp) || Date.now() - input.locationTimestamp > 15000 ||
       input.locationTimestamp > Date.now() + 5000)) {
    throw new ApiError(400, 'A recent GPS fix is required.');
  }
  const claim = detectionReferenceStore.beginReport(input.detectionId);
  if (claim.state === 'missing') {
    throw new ApiError(404, 'Detection reference is missing or expired.');
  }
  if (claim.state === 'reporting') {
    throw new ApiError(409, 'This detection is already being reported.');
  }
  if (claim.state === 'reported') {
    return {
      statusCode: 200,
      message: 'This detection was already reported.',
      data: { ...claim.result, duplicate: true },
    };
  }

  const { reference } = claim;
  const cachedDetection = reference.detection;
  const eligible = cachedDetection.detections.filter(
    (item) => selected.includes(item.animalType) && item.confidence >= getReportConfidenceThreshold(),
  );
  const baseResult = {
    ...summarizeDetections(eligible),
    detections: eligible,
    processingTimeMs: cachedDetection.processingTimeMs,
    imageWidth: cachedDetection.imageWidth,
    imageHeight: cachedDetection.imageHeight,
    modelName: cachedDetection.modelName,
    incidents: [],
    dryRun: reference.mode === 'simulation',
    cooldownSuppressed: false,
    duplicate: false,
  };

  if (reference.mode === 'simulation') {
    const data = {
      ...baseResult,
      message: 'Simulation report preview only; no database records were created.',
    };
    detectionReferenceStore.completeReport(input.detectionId, data);
    return {
      statusCode: 200,
      message: 'Simulation report was not persisted.',
      data,
    };
  }

  if (eligible.length === 0) {
    detectionReferenceStore.completeReport(input.detectionId, baseResult);
    return {
      statusCode: 200,
      message: 'No detections met the incident reporting confidence threshold.',
      data: baseResult,
    };
  }

  const keyFor = (type) =>
    JSON.stringify([input.journeyId,incidentInput.latitude.toFixed(3),incidentInput.longitude.toFixed(3),
      type,incidentInput.roadId,incidentInput.roadName,incidentInput.roadDirection]);
  const keys = reportCooldownGate.reserve([...new Set(eligible.map((d) => keyFor(d.animalType)))]);
  if (!keys) {
    detectionReferenceStore.releaseReport(input.detectionId);
    throw new ApiError(409, 'A report for this location is still being saved.');
  }
  if (!keys.length) {
    const data = {
      ...baseResult,
      cooldownSuppressed: true,
    };
    detectionReferenceStore.completeReport(input.detectionId, data);
    return {
      statusCode: 200,
      message: 'A similar report was recently submitted from this location.',
      data,
    };
  }

  try {
    const reportableDetections = eligible.filter((item) => keys.includes(keyFor(item.animalType)));
    // Reuse Mongo IDs even if a commit succeeded but its acknowledgement was lost.
    reference.ids ??= new Map([...known].map((type) => [type, new mongoose.Types.ObjectId()]));
    const incidents = await createAiIncidents(reportableDetections, incidentInput, reference.ids,{observedAt:reference.observedAt});
    for (const key of keys) reportCooldownGate.commit(key);
    const data = {
      ...baseResult,
      animalCount: reportableDetections.length,
      animalCountsByType: summarizeDetections(reportableDetections)
        .animalCountsByType,
      detections: reportableDetections,
      incidents,
    };
    detectionReferenceStore.completeReport(input.detectionId, data);
    return {
      statusCode: incidents.length > 0 ? 201 : 200,
      message:
        incidents.length > 0
          ? 'Detection reference accepted; sightings recorded.'
          : 'No incident records were created.',
      data,
    };
  } catch (error) {
    for (const key of keys) reportCooldownGate.release(key);
    detectionReferenceStore.releaseReport(input.detectionId);
    throw error;
  }
};

export { analyzeFrame, reportDetection };
