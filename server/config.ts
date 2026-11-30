import 'dotenv/config';
import os from 'node:os';
import path from 'node:path';

/** Project root: one level above this file in both `server/` (dev) and `dist/` (build). */
export const ROOT_DIR = path.resolve(import.meta.dirname, '..');

function resolveDbFile(value: string | undefined): string {
  const file = value ?? 'data/testlab.db';
  return file === ':memory:' ? file : path.resolve(ROOT_DIR, file);
}

/**
 * Uploaded files are kept on disk next to the database (`data/uploads` by default), so a scratch
 * DB gets its own folder. An in-memory DB uses a per-process temp folder.
 */
function resolveUploadDir(value: string | undefined, dbFile: string): string {
  if (value) return path.resolve(ROOT_DIR, value);
  if (dbFile === ':memory:') return path.join(os.tmpdir(), `testlab-uploads-${process.pid}`);
  return path.join(path.dirname(dbFile), 'uploads');
}

const dbFile = resolveDbFile(process.env.DB_FILE);

export const config = {
  port: Number(process.env.PORT ?? 3000),
  dbFile,
  uploadDir: resolveUploadDir(process.env.UPLOAD_DIR, dbFile),
  /** Largest accepted upload, per file. */
  maxUploadBytes: Number(process.env.MAX_UPLOAD_BYTES ?? 5 * 1024 * 1024),
  /** Most files accepted in one `POST /api/files` request. */
  maxFilesPerUpload: 5,
  sessionSecret: process.env.SESSION_SECRET ?? 'change-me-session-secret',
  jwtSecret: process.env.JWT_SECRET ?? 'change-me-jwt-secret',
  apiKey: process.env.API_KEY ?? 'testlab-api-key',
  /** Access-token (JWT) lifetime in seconds. */
  accessTokenTtl: Number(process.env.ACCESS_TOKEN_TTL ?? 900),
  refreshTokenTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 7),
  /** Session-cookie lifetime when "remember me" is ticked; otherwise it is a browser-session cookie. */
  rememberMeDays: Number(process.env.REMEMBER_ME_DAYS ?? 30),
  /** Failed logins in a row that lock an account. */
  maxFailedLogins: 3,
  /** Longest wait `GET /api/delay/:ms` accepts. */
  maxDelayMs: Number(process.env.MAX_DELAY_MS ?? 30_000),
  /** `GET /api/rate-limited` allows this many requests per client per window. */
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX ?? 5),
  rateLimitWindowSeconds: Number(process.env.RATE_LIMIT_WINDOW_SECONDS ?? 10),
  publicDir: path.join(ROOT_DIR, 'public'),
  version: '0.1.0',
} as const;
