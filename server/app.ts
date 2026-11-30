import cors from 'cors';
import express from 'express';
import type { Database } from 'better-sqlite3';
import { config } from './config.js';
import { apiNotFound, errorHandler } from './middleware/errors.js';
import { requirePageSession, sessionMiddleware } from './middleware/auth.js';
import { requestId } from './middleware/requestId.js';
import { createAdminRouter } from './routes/admin.js';
import { createAuthRouter } from './routes/auth.js';
import { healthRouter } from './routes/health.js';
import { createTestingRouter } from './routes/testing.js';

export function createApp(db: Database) {
  const app = express();
  app.disable('x-powered-by');

  app.use(requestId);
  app.use(
    cors({
      origin: true,
      credentials: true,
      exposedHeaders: ['X-Request-Id', 'ETag', 'Retry-After'],
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(sessionMiddleware);

  app.use('/api', healthRouter);
  app.use('/api', createTestingRouter(db));
  app.use('/api', createAuthRouter(db));
  app.use('/api', createAdminRouter(db));
  app.use('/api', apiNotFound);

  // Pages that need a logged-in session; checked before static files are served.
  app.get('/pages/dashboard.html', requirePageSession(db));
  app.use(express.static(config.publicDir));

  app.use(errorHandler);
  return app;
}
