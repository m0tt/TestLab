import { MemoryStore, rateLimit, type RateLimitInfo } from 'express-rate-limit';
import { config } from '../config.js';
import { ApiError } from './errors.js';

declare module 'express-serve-static-core' {
  interface Request {
    /** Set by the limiter on the routes it guards. */
    rateLimit: RateLimitInfo;
  }
}

/**
 * A fixed-window limiter keyed by client IP. Over the limit it answers `429 RATE_LIMITED` with
 * `Retry-After` (seconds until the window resets) and the IETF `RateLimit` / `RateLimit-Policy`
 * headers. Call `reset()` to forget every client (done by `POST /api/reset`).
 */
export function createRateLimiter(
  limit = config.rateLimitMax,
  windowSeconds = config.rateLimitWindowSeconds,
) {
  const store = new MemoryStore();
  const middleware = rateLimit({
    windowMs: windowSeconds * 1000,
    limit,
    store,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    identifier: 'testlab',
    handler: (_req, _res, next) => {
      next(
        new ApiError(
          429,
          'RATE_LIMITED',
          `Too many requests: at most ${limit} every ${windowSeconds} seconds. See Retry-After.`,
        ),
      );
    },
  });
  return { middleware, reset: () => store.resetAll() };
}
