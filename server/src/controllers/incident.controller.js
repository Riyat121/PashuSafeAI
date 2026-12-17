import { publicIncident } from '../middleware/deployment.js';
import ApiResponse from '../utils/ApiResponse.js';
import asyncHandler from '../utils/asyncHandler.js';
import {
  createIncident as createIncidentService,
  getIncidents as getIncidentsService,
  getIncidentById as getIncidentByIdService,
  getNearbyIncidents as getNearbyIncidentsService,
  updateIncidentStatus as updateIncidentStatusService,
} from '../services/incident.service.js';

const createIncident = asyncHandler(async (req, res) => {
  const incident = await createIncidentService(req.body,{key:req.get("Idempotency-Key")});
  return res
    .status(201)
    .json(new ApiResponse(201, 'Sighting recorded', publicIncident(incident)));
});

const getIncidents = asyncHandler(async (req, res) => {
  const results = await getIncidentsService(req.query);
  return res
    .status(200)
    .json(new ApiResponse(200, 'Incidents retrieved successfully', { ...results, incidents:results.incidents.map(publicIncident) }));
});

const getIncidentById = asyncHandler(async (req, res) => {
  const incident = await getIncidentByIdService(req.params.id);
  return res
    .status(200)
    .json(new ApiResponse(200, 'Incident retrieved successfully', publicIncident(incident)));
});

const getNearbyIncidents = asyncHandler(async (req, res) => {
  const incidents = await getNearbyIncidentsService(req.query);
  return res
    .status(200)
    .json(new ApiResponse(200, 'Nearby incidents retrieved successfully', incidents.map(publicIncident)));
});

const updateIncidentStatus = asyncHandler(async (req, res) => {
  const incident = await updateIncidentStatusService(
    req.params.id,
    req.body,
    req.officer._id,
  );
  return res
    .status(200)
    .json(new ApiResponse(200, 'Incident status updated successfully', incident));
});

export {
  createIncident,
  getIncidents,
  getIncidentById,
  getNearbyIncidents,
  updateIncidentStatus,
};
