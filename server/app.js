import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import mongoose from 'mongoose';
import apiRoutes from './routes/index.js';
import billingWebhookRoutes from './routes/billingWebhookRoutes.js';
import { env } from './config/env.js';
import { getAiStatus } from './services/aiGateway.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { ApiError } from './utils/ApiError.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const allowedOrigins = new Set(
  [
    env.clientUrl,
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    ...(env.clientUrl ? env.clientUrl.split(',').map((item) => item.trim()) : []),
  ].filter(Boolean)
);

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(
    cors((req, callback) => {
      const origin = req.header('Origin');

      // Requests without an Origin (curl, health checks, navigation) and
      // same-origin requests are always allowed. The latter matters when
      // Express serves the built React app: its assets use `crossorigin`,
      // which makes the browser send an Origin header for same-origin files.
      if (!origin) {
        callback(null, { origin: true, exposedHeaders: ['X-Token-Balance'] });
        return;
      }

      const host = req.get('host');
      const isSameOrigin =
        host && (origin === `http://${host}` || origin === `https://${host}`);

      if (isSameOrigin || allowedOrigins.has(origin)) {
        callback(null, { origin: true, exposedHeaders: ['X-Token-Balance'] });
        return;
      }

      callback(new ApiError(403, 'This origin is not allowed to call the API.', 'CORS_BLOCKED'));
    })
  );

  // Payment webhooks must be verified against the exact raw bytes. Mount them
  // before express.json() so their body is never parsed or rewritten first.
  app.use(
    '/api/billing/webhooks',
    express.raw({ type: 'application/json', limit: '1mb' }),
    billingWebhookRoutes
  );

  app.use(express.json({ limit: '1mb' }));

  if (env.nodeEnv !== 'test') {
    app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));
  }

  app.get('/api/health', (req, res) => {
    const ai = getAiStatus();

    res.json({
      status: 'ok',
      service: 'LifePilot AI API',
      database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      aiConfigured: ai.configured,
      aiProvider: ai.provider,
      aiProviderLabel: ai.label,
      aiModel: ai.model,
      aiFallbacks: ai.fallbacks.map((provider) => provider.name),
      superadminDemoEnabled: env.superadminDemoEnabled,
      // Kept for older clients that read `model` directly.
      model: ai.model,
      time: new Date().toISOString(),
    });
  });

  app.use('/api', apiLimiter, apiRoutes);
  app.use('/api', notFound);

  // In production the built React app can be served by Express.
  const clientDist = path.resolve(__dirname, '../client/dist');
  const indexPath = path.join(clientDist, 'index.html');

  if (fs.existsSync(indexPath)) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/api).*/, (req, res) => res.sendFile(indexPath));
  }

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
