import auth from './slices/authSlice.js';
import { configureStore } from '@reduxjs/toolkit';
import incidentReducer from './slices/incidentSlice.js';
import detectionReducer from './slices/detectionSlice.js';

export const store = configureStore({
  reducer: {
    auth,
    incidents: incidentReducer,
    detection: detectionReducer,
  },
});
