import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';

declare module 'express-serve-static-core' {
  interface Request {
    id: string;
  }
}

/** Reuses the caller's X-Request-Id (so tests can trace a request) or generates one, and echoes it back. */
export const requestId: RequestHandler = (req, res, next) => {
  const incoming = req.get('X-Request-Id');
  req.id = incoming && incoming.length <= 200 ? incoming : randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
};
