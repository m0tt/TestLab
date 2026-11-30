import { Router } from 'express';
import type { Database } from 'better-sqlite3';
import { TABLES } from '../db.js';
import { requireApiKey } from '../middleware/auth.js';

/** `/api/admin/*`: protected by the `X-API-Key` header rather than a user login. */
export function createAdminRouter(db: Database) {
  const router = Router();
  router.use('/admin', requireApiKey);

  router.get('/admin/stats', (_req, res) => {
    const counts = Object.fromEntries(
      TABLES.map((table) => {
        const row = db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number };
        return [table, row.n];
      }),
    );
    res.json({ counts });
  });

  return router;
}
