import { persist } from './dedup.service.js';
import mongoose from 'mongoose';
import ApiError from '../utils/ApiError.js';
import Incident, { privateFields } from '../models/incident.model.js';

const animalTypes = ['cow', 'buffalo', 'dog', 'goat', 'horse', 'sheep', 'other'];
const sources = ['manual', 'ai', 'patrol', 'fleet'];
const statuses = ['pending', 'verified', 'resolved', 'rejected'];
const createFields = new Set([
  'animalType',
  'animalCount',
  'latitude',
  'longitude',
  'source',
  'confidence',
  'address',
  'roadName','roadId','roadDirection',
  'description',
]);
const protectedCreateFields = new Set([
  'status',
  'reportCount',
  'isRecurring',
  'verifiedAt',
  'resolvedAt',
  'expiresAt',
  'reportedAt',
  'createdAt',
  'updatedAt',
]);

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const requireCoordinate = (value, name, minimum, maximum) => {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < minimum ||
    value > maximum
  ) {
    throw new ApiError(400, `${name} must be a number between ${minimum} and ${maximum}`);
  }
};

const validateOptionalText = (value, name) => {
  if (value !== undefined && typeof value !== 'string') {
    throw new ApiError(400, `${name} must be a string`);
  }
};

const parsePositiveInteger = (value, name, defaultValue) => {
  if (value === undefined) {
    return defaultValue;
  }

  const parsedValue = Number(value);
  if (
    typeof value !== 'string' ||
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(parsedValue) ||
    parsedValue < 1
  ) {
    throw new ApiError(400, `${name} must be a positive integer`);
  }

  return parsedValue;
};

const parseQueryCoordinate = (value, name, minimum, maximum) => {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ApiError(400, `${name} is required and must be a valid number`);
  }

  const number = Number(value);
  requireCoordinate(number, name, minimum, maximum);
  return number;
};

const validateObjectId = (id) => {
  if (!/^[\da-fA-F]{24}$/.test(id) || !mongoose.isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid incident ID');
  }

  return new mongoose.Types.ObjectId(id);
};

const prepareIncident = (input, options = {}) => {
  if (!isPlainObject(input)) {
    throw new ApiError(400, 'Request body must be a JSON object');
  }

  if (!options.internal && (input.source === 'ai' || Object.hasOwn(input, 'confidence'))) {
    throw new ApiError(400, 'AI source and confidence are reserved for model detections.');
  }

  const protectedField = Object.keys(input).find((key) =>
    protectedCreateFields.has(key),
  );
  if (protectedField) {
    throw new ApiError(400, `${protectedField} cannot be set when creating an incident`);
  }

  const unknownField = Object.keys(input).find((key) => !createFields.has(key));
  if (unknownField) {
    throw new ApiError(400, `Unknown incident field: ${unknownField}`);
  }

  if (!animalTypes.includes(input.animalType)) {
    throw new ApiError(400, 'animalType is required and must be a supported animal type');
  }

  const animalCount = input.animalCount === undefined ? 1 : input.animalCount;
  if (!Number.isSafeInteger(animalCount) || animalCount < 1) {
    throw new ApiError(400, 'animalCount must be a positive integer');
  }

  requireCoordinate(input.longitude, 'longitude', -180, 180);
  requireCoordinate(input.latitude, 'latitude', -90, 90);

  const source = input.source === undefined ? 'manual' : input.source;
  if (!sources.includes(source)) {
    throw new ApiError(400, 'source must be manual, ai, patrol, or fleet');
  }

  if (input.confidence !== undefined) {
    if (
      typeof input.confidence !== 'number' ||
      !Number.isFinite(input.confidence) ||
      input.confidence < 0 ||
      input.confidence > 1
    ) {
      throw new ApiError(400, 'confidence must be a number between 0 and 1');
    }

    if (source !== 'ai') {
      throw new ApiError(400, 'confidence can only be provided for AI incidents');
    }
  }

  validateOptionalText(input.address, 'address');
  validateOptionalText(input.roadName, 'roadName');
  validateOptionalText(input.description, 'description');

  for (const k of ['roadId','roadDirection']) validateOptionalText(input[k],k);
  const incidentData = {
    roadId:input.roadId?.trim(),roadDirection:input.roadDirection?.trim(),
    animalType: input.animalType,
    animalCount,
    location: {
      type: 'Point',
      coordinates: [input.longitude, input.latitude],
    },
    source,
    ...(input.confidence === undefined ? {} : { confidence: input.confidence }),
    ...(input.address === undefined ? {} : { address: input.address }),
    ...(input.roadName === undefined ? {} : { roadName: input.roadName }),
    ...(input.description === undefined ? {} : { description: input.description }),
  };

  if (options.reportedAt instanceof Date) {
    incidentData.reportedAt = options.reportedAt;
  }

  if (options.id) incidentData._id = options.id;
  incidentData.reportedAt ??= new Date();
  return {data:incidentData,options};
};

const createIncident = async (input,options={}) =>
  (await persist([prepareIncident(input,{key:options.key})]))[0];

const validateAiIncidentInput = (input) => {
  if (!isPlainObject(input)) {
    throw new ApiError(400, 'Detection form fields are required');
  }

  const allowedFields = new Set([
    'latitude',
    'longitude',
    'roadName','roadId','roadDirection',
    'address',
    'description',
  ]);
  const unsupportedField = Object.keys(input).find(
    (field) => !allowedFields.has(field),
  );
  if (unsupportedField) {
    throw new ApiError(400, `The ${unsupportedField} field is not allowed`);
  }

  const parseCoordinate = (value, name, minimum, maximum) => {
    if (
      typeof value !== 'string' ||
      value.trim() === '' ||
      !/^-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value.trim())
    ) {
      throw new ApiError(400, `${name} is required and must be a valid coordinate`);
    }

    const coordinate = Number(value.trim());
    requireCoordinate(coordinate, name, minimum, maximum);
    return coordinate;
  };

  const validateText = (value, name) => {
    if (value === undefined) {
      return undefined;
    }
    if (typeof value !== 'string') {
      throw new ApiError(400, `${name} must be a string`);
    }

    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  };

  return {
    latitude: parseCoordinate(input.latitude, 'latitude', -90, 90),
    longitude: parseCoordinate(input.longitude, 'longitude', -180, 180),
    address: validateText(input.address, 'address'),
    roadId: validateText(input.roadId,'roadId'), roadDirection: validateText(input.roadDirection,'roadDirection'),
    roadName: validateText(input.roadName, 'roadName'),
    description: validateText(input.description, 'description'),
  };
};

const createAiIncidents = async (detections, input, ids = new Map(), options = {}) => {
  if (!Array.isArray(detections) || detections.length === 0) {
    return [];
  }

  const groups = new Map();
  for (const detection of detections) {
    let group = groups.get(detection.animalType);
    if (!group) {
      group = { count: 0, confidenceTotal: 0 };
      groups.set(detection.animalType, group);
    }
    group.count += 1;
    group.confidenceTotal += detection.confidence;
  }

  const reportedAt = options.observedAt || new Date();
  const entries = [...groups].map(([animalType,group]) => prepareIncident({
    ...input, animalType, animalCount:group.count,source:'ai',
    confidence:Number((group.confidenceTotal/group.count).toFixed(6)),
  },{...options,internal:true,reportedAt,id:ids.get(animalType)}));
  try { return await persist(entries); }
  catch(error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(500,'Could not save detection incidents. No incident changes were committed.');
  }
};

const getIncidents = async (query) => {
  const currentPage = parsePositiveInteger(query.page, 'page', 1);
  const requestedLimit = parsePositiveInteger(query.limit, 'limit', 10);
  const limit = Math.min(requestedLimit, 100);
  const skip = (currentPage - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    throw new ApiError(400, 'page is too large');
  }
  const filters = {};

  if (query.animalType !== undefined) {
    if (typeof query.animalType !== 'string' || !animalTypes.includes(query.animalType)) {
      throw new ApiError(400, 'animalType filter is invalid');
    }
    filters.animalType = query.animalType;
  }

  if (query.status !== undefined) {
    if (typeof query.status !== 'string' || !statuses.includes(query.status)) {
      throw new ApiError(400, 'status filter is invalid');
    }
    filters.status = query.status;
  }

  if (query.source !== undefined) {
    if (typeof query.source !== 'string' || !sources.includes(query.source)) {
      throw new ApiError(400, 'source filter is invalid');
    }
    filters.source = query.source;
  }

  // Map pagination needs a stable tie-breaker for multi-species reports.
  const mapView = query.map === 'true';
  if (mapView && !filters.status) filters.status = { $in: ['pending', 'verified', 'resolved'] };

  if (query.summary === 'true') {
    const now = new Date();
    const [incidents, groups] = await Promise.all([
      Incident.find(filters).sort({ reportedAt: -1 }).skip(skip).limit(limit),
      Incident.aggregate([
        { $match: filters },
        { $group: {
          _id: { $cond: [
            { $and: [
              { $eq: ['$status', 'verified'] },
              { $lte: [{ $ifNull: ['$expiresAt', null] }, now] },
            ] },
            'expired',
            '$status',
          ] },
          count: { $sum: 1 },
        } },
      ]),
    ]);
    const statusCounts = { pending: 0, verified: 0, expired: 0, resolved: 0, rejected: 0 };
    for (const group of groups) statusCounts[group._id] = group.count;
    const totalRecords = groups.reduce((sum, group) => sum + group.count, 0);
    return { incidents, statusCounts, totalRecords, currentPage, limit,
      totalPages: Math.ceil(totalRecords / limit) };
  }

  const [incidents, totalRecords] = await Promise.all([
    Incident.find(filters)
      .sort(mapView ? { reportedAt: -1, _id: -1 } : { reportedAt: -1 })
      .skip(skip)
      .limit(limit),
    Incident.countDocuments(filters),
  ]);

  return {
    incidents,
    totalRecords,
    currentPage,
    totalPages: Math.ceil(totalRecords / limit),
    limit,
  };
};

const getIncidentById = async (id) => {
  const objectId = validateObjectId(id);
  const incident = await Incident.findById(objectId);

  if (!incident) {
    throw new ApiError(404, 'Incident not found');
  }

  return incident;
};

const getNearbyIncidents = async (query) => {
  const longitude = parseQueryCoordinate(query.longitude, 'longitude', -180, 180);
  const latitude = parseQueryCoordinate(query.latitude, 'latitude', -90, 90);
  const radius = query.radius === undefined
    ? 2000
    : parseQueryCoordinate(query.radius, 'radius', 1, 50000);

  const limit = query.limit === undefined ? null :
    Math.min(301, parsePositiveInteger(query.limit, 'limit'));
  return Incident.aggregate([
    {
      $geoNear: {
        near: {
          type: 'Point',
          coordinates: [longitude, latitude],
        },
        distanceField: 'distanceInMeters',
        maxDistance: radius,
        spherical: true,
        key: 'location',
        query: {
          status: 'verified',
          expiresAt: { $gt: new Date() },
        },
      },
    },
    ...(limit ? [{ $limit: limit }] : []),
    { $project: Object.fromEntries(privateFields.map(field => [field, 0])) },
  ]);
};

export { updateIncidentStatus } from './review.service.js';

export {
  createIncident,
  validateAiIncidentInput,
  createAiIncidents,
  getIncidents,
  getIncidentById,
  getNearbyIncidents,
};
