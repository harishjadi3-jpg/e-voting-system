import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { protect } from './middleware/authMiddleware.js';
import { requireAdmin, requireSuperAdmin } from './middleware/adminMiddleware.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import { errorHandler, notFound } from './middleware/errorMiddleware.js';
import { sanitizeInput } from './utils/sanitize.js';
import { HttpError } from './utils/HttpError.js';
import authRoutes from './routes/authRoutes.js';
import superAdminRoutes from './routes/superAdminRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import registrationRoutes from './routes/registrationRoutes.js';
import candidateRoutes from './routes/candidateRoutes.js';
import electionRoutes from './routes/electionRoutes.js';
import faceRoutes from './routes/faceRoutes.js';
import webauthnRoutes from './routes/webauthnRoutes.js';
import votingRoutes from './routes/votingRoutes.js';
import resultsRoutes from './routes/resultsRoutes.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({
  origin: (origin, cb) => {
    const allowedOrigins = env.CLIENT_URLS;

    if (!origin || allowedOrigins.includes(origin)) {
      return cb(null, true);
    }

    return cb(new HttpError(403, 'Origin not allowed by CORS', 'CORS_BLOCKED'));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Voting-Token'],
  credentials: true
}));
  app.use('/api/face', express.json({ limit: '8mb' }));
  app.use(express.json({ limit: '100kb' }));
  app.use(sanitizeInput);
  app.use('/api', apiLimiter);

  app.get('/api/health', (req, res) => res.json({ ok: true, serverTime: new Date().toISOString() }));
  app.use('/api/auth', authRoutes);
  app.use('/api/super-admin', protect, requireSuperAdmin, superAdminRoutes);
  app.use('/api/admin', protect, requireAdmin, adminRoutes, registrationRoutes, candidateRoutes);
  app.use('/api/elections', electionRoutes);
  app.use('/api/face', faceRoutes);
  app.use('/api/webauthn', webauthnRoutes);
  app.use('/api/voting', votingRoutes);
  app.use('/api/results', resultsRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\/]/).pop())) {
  connectDB()
    .then(() => {
      if (!env.FACE_REQUIRED) console.warn('[security] Face verification is NOT enabled. Voting is protected by WebAuthn only.');
      return createApp().listen(env.PORT, () => console.log(`API listening on :${env.PORT} (${env.NODE_ENV})`));
    })
    .catch((e) => { console.error('Startup failed:', e.message); process.exit(1); });
}
