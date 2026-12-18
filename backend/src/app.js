import cors from 'cors';
import express from 'express';
import env from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import apiV1Routes from './routes/index.js';

const app = express();

// Middleware global CORS dan parsing body JSON
app.use(
  cors({
    origin: env.corsOrigin,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));

// Routing utama API versi 1
app.use('/api/v1', apiV1Routes);

// Penanganan rute tidak dikenal (404) dan error global
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
