import { Router } from 'express';
import type { Database } from 'better-sqlite3';
import { resetDatabase } from '../seed.js';

/** Endpoints that exist to make tests repeatable. More helpers are added in M5. */
export function createTestingRouter(db: Database) {
  const router = Router();

  router.post('/reset', (_req, res) => {
    const counts = resetDatabase(db);
    res.json({ message: 'Database reset to seed data', counts });
  });

  return router;
}
