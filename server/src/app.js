import livestockRoutes from './routes/livestock.routes.js';
import analyticsRoutes from './routes/analytics.routes.js';
import cookieParser from 'cookie-parser';
import authRoutes from './routes/auth.routes.js';
import express from 'express';
import cors from 'cors';
import healthRoutes from './routes/health.routes.js';
import incidentRoutes from './routes/incident.routes.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';

const app = express();

// Only allow the configured frontend origin to make cross-origin requests.
app.use(
  cors({
    credentials: true,
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
  }),
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(cookieParser());
app.use('/api/v1/livestock',livestockRoutes);
app.use('/api/v1/analytics',analyticsRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/health', healthRoutes);
app.use('/api/v1/incidents', incidentRoutes);

// Keep the 404 handler after all routes and the error handler last.
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
