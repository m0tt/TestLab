import 'dotenv/config';
import path from 'node:path';

/** Project root: one level above this file in both `server/` (dev) and `dist/` (build). */
export const ROOT_DIR = path.resolve(import.meta.dirname, '..');

function resolveDbFile(value: string | undefined): string {
  const file = value ?? 'data/testlab.db';
  return file === ':memory:' ? file : path.resolve(ROOT_DIR, file);
}

export const config = {
  port: Number(process.env.PORT ?? 3000),
  dbFile: resolveDbFile(process.env.DB_FILE),
  sessionSecret: process.env.SESSION_SECRET ?? 'change-me-session-secret',
  jwtSecret: process.env.JWT_SECRET ?? 'change-me-jwt-secret',
  apiKey: process.env.API_KEY ?? 'testlab-api-key',
  publicDir: path.join(ROOT_DIR, 'public'),
  version: '0.1.0',
} as const;
