import { Router } from 'express';
import type { Database } from 'better-sqlite3';
import { z } from 'zod';
import { config } from '../config.js';
import { requirePageSession } from '../middleware/auth.js';
import { waitFor } from '../middleware/delay.js';
import { parse } from '../validation.js';

/**
 * Routes for HTML pages that need more than static serving. Mounted before `express.static`;
 * each handler either answers or calls `next()` to let the static file through.
 */

const slowQuery = z.object({
  ms: z.coerce.number().int().min(0).max(config.maxDelayMs).default(3000),
});

export function createPagesRouter(db: Database) {
  const router = Router();

  // Pages that need a logged-in session: a redirect to the login page otherwise.
  router.get(
    ['/pages/dashboard.html', '/pages/checkout.html', '/pages/order.html', '/pages/orders.html'],
    requirePageSession(db),
  );

  // The slow-loading page: nothing is sent until `?ms=` (default 3000) has passed.
  router.get('/pages/slow.html', async (req, res, next) => {
    const { ms } = parse(slowQuery, req.query);
    if (await waitFor(res, ms)) next();
  });

  return router;
}
