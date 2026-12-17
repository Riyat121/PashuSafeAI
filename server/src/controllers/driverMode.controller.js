import { publicIncident } from '../middleware/deployment.js';
import ApiError from '../utils/ApiError.js';
import ApiResponse from '../utils/ApiResponse.js';
import asyncHandler from '../utils/asyncHandler.js';
import {
  analyzeFrame as analyzeFrameService,
  reportDetection as reportDetectionService,
} from '../services/driverMode.service.js';

const analyzeFrame = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'A frame image is required.');
  }

  const result = await analyzeFrameService(req.file, req.body);
  return res
    .status(200)
    .json(new ApiResponse(200, 'Frame analyzed successfully', result));
});

const reportDetection = asyncHandler(async (req, res) => {
  const result = await reportDetectionService(req.body);
  return res
    .status(result.statusCode)
    .json(new ApiResponse(result.statusCode, result.message, { ...result.data, incidents:result.data.incidents.map(publicIncident) }));
});

export { analyzeFrame, reportDetection };
