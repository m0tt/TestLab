import cors from 'cors';
import express from 'express';
import type { Database } from 'better-sqlite3';
import { config } from './config.js';
import { apiNotFound, errorHandler } from './middleware/errors.js';
import { requirePageSession, sessionMiddleware } from './middleware/auth.js';
import { requestId } from './middleware/requestId.js';
import { createChatRoom, type ChatRoom } from './realtime/chat.js';
import { createAdminRouter } from './routes/admin.js';
import { createAuthRouter } from './routes/auth.js';
import { createDocsRouter } from './routes/docs.js';
import { createDownloadRouter } from './routes/download.js';
import { createFilesRouter } from './routes/files.js';
import { healthRouter } from './routes/health.js';
import { createOrdersRouter } from './routes/orders.js';
import { createProductsRouter } from './routes/products.js';
import { createStreamRouter } from './routes/stream.js';
import { createTestingRouter } from './routes/testing.js';
import { createUsersRouter } from './routes/users.js';

/**
 * Builds the Express app. The chat room's WebSocket upgrades are wired to the HTTP server in
 * index.ts; the app only needs the room so `POST /api/reset` can clear its history.
 */
export function createApp(db: Database, chat: ChatRoom = createChatRoom()) {
  const app = express();
  app.disable('x-powered-by');

  app.use(requestId);
  app.use(
    cors({
      origin: true,
      credentials: true,
      exposedHeaders: [
        'X-Request-Id',
        'ETag',
        'Retry-After',
        'X-Total-Count',
        'Location',
        'Content-Disposition',
        'RateLimit',
        'RateLimit-Policy',
      ],
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(sessionMiddleware);

  app.use('/api', healthRouter);
  app.use('/api', createTestingRouter(db, chat));
  app.use('/api', createAuthRouter(db));
  app.use('/api', createAdminRouter(db));
  app.use('/api', createUsersRouter(db));
  app.use('/api', createProductsRouter(db));
  app.use('/api', createOrdersRouter(db));
  app.use('/api', createStreamRouter());
  app.use('/api', createFilesRouter(db));
  app.use('/api', createDownloadRouter(db));
  app.use('/api', apiNotFound);
  app.use('/api-docs', createDocsRouter());

  // Pages that need a logged-in session; checked before static files are served.
  app.get(
    ['/pages/dashboard.html', '/pages/checkout.html', '/pages/order.html', '/pages/orders.html'],
    requirePageSession(db),
  );
  app.use(express.static(config.publicDir));

  app.use(errorHandler);
  return app;
}
