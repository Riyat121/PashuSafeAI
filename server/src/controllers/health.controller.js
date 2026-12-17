import mongoose from 'mongoose';
import ApiResponse from '../utils/ApiResponse.js';
import asyncHandler from '../utils/asyncHandler.js';

const getHealth = asyncHandler(async (_req, res) => {
  const databaseStatus =
    mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';

  if (process.env.NODE_ENV === 'production' && databaseStatus !== 'connected')
    return res.status(503).json({success:false, message:'Database unavailable'});
  return res.status(200).json(
    new ApiResponse(200, 'PashuSafe AI API is healthy', {
      databaseStatus,
      timestamp: new Date().toISOString(),
    }),
  );
});

export { getHealth };
