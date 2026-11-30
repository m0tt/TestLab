import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Database } from 'better-sqlite3';
import { config } from './config.js';
import { ApiError } from './middleware/errors.js';

/** Shared authentication logic used by the login endpoint, Basic auth and the auth middleware. */

export interface UserRow {
  id: number;
  email: string;
  password_hash: string;
  first_name: string;
  last_name: string;
  role: 'admin' | 'user';
  is_locked: 0 | 1;
  failed_login_attempts: number;
  created_at: string;
  updated_at: string;
}

export type PublicUser = ReturnType<typeof toPublicUser>;

export function toPublicUser(row: UserRow) {
  return {
    id: row.id,
    email: row.email,
    firstName: row.first_name,
    lastName: row.last_name,
    role: row.role,
    isLocked: row.is_locked === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function findUserById(db: Database, id: number): UserRow | undefined {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined;
}

export function findUserByEmail(db: Database, email: string): UserRow | undefined {
  return db.prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRow | undefined;
}

export const invalidCredentials = () =>
  new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');

export const accountLocked = () =>
  new ApiError(423, 'ACCOUNT_LOCKED', 'This account is locked. Reset the database to unlock it.');

/**
 * Checks an email and password and applies the lockout rules:
 * - unknown email or wrong password → 401 INVALID_CREDENTIALS (same answer, so emails can't be probed)
 * - a locked account → 423 ACCOUNT_LOCKED, even with the right password
 * - the failure that reaches `config.maxFailedLogins` locks the account and also answers 423
 * - a successful login resets the failure counter
 */
export function verifyCredentials(db: Database, email: string, password: string): UserRow {
  const user = findUserByEmail(db, email);
  if (!user) throw invalidCredentials();
  if (user.is_locked) throw accountLocked();

  const now = new Date().toISOString();
  if (!bcrypt.compareSync(password, user.password_hash)) {
    const attempts = user.failed_login_attempts + 1;
    const lock = attempts >= config.maxFailedLogins;
    db.prepare(
      'UPDATE users SET failed_login_attempts = ?, is_locked = ?, updated_at = ? WHERE id = ?',
    ).run(attempts, lock ? 1 : 0, now, user.id);
    throw lock ? accountLocked() : invalidCredentials();
  }

  if (user.failed_login_attempts > 0) {
    db.prepare('UPDATE users SET failed_login_attempts = 0, updated_at = ? WHERE id = ?').run(
      now,
      user.id,
    );
  }
  return user;
}

// ---- Access tokens (JWT) ----

export function signAccessToken(user: UserRow): string {
  return jwt.sign({ role: user.role }, config.jwtSecret, {
    subject: String(user.id),
    expiresIn: config.accessTokenTtl,
  });
}

/** Returns the user ID from a valid access token, or throws 401 INVALID_TOKEN. */
export function verifyAccessToken(token: string): number {
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const id = typeof payload === 'object' ? Number(payload.sub) : NaN;
    if (!Number.isInteger(id)) throw new Error('Token has no user ID');
    return id;
  } catch {
    throw new ApiError(401, 'INVALID_TOKEN', 'Access token is invalid or expired');
  }
}

// ---- Refresh tokens (opaque, stored hashed) ----

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function issueRefreshToken(db: Database, userId: number): string {
  const token = randomBytes(32).toString('base64url');
  const now = new Date();
  const expires = new Date(now.getTime() + config.refreshTokenTtlDays * 86_400_000);
  db.prepare(
    'INSERT INTO refresh_tokens (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)',
  ).run(userId, hashToken(token), expires.toISOString(), now.toISOString());
  return token;
}

/** Marks a refresh token as revoked. Returns false if it was unknown or already revoked. */
export function revokeRefreshToken(db: Database, token: string): boolean {
  const result = db
    .prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL')
    .run(new Date().toISOString(), hashToken(token));
  return result.changes > 0;
}

/**
 * Exchanges a refresh token for a new one (rotation): the old token is revoked, so using it
 * a second time is refused. Returns the user and the new refresh token.
 */
export function rotateRefreshToken(db: Database, token: string) {
  return db.transaction(() => {
    const row = db
      .prepare(
        `SELECT user_id FROM refresh_tokens
         WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > ?`,
      )
      .get(hashToken(token), new Date().toISOString()) as { user_id: number } | undefined;
    if (!row) {
      throw new ApiError(
        401,
        'INVALID_REFRESH_TOKEN',
        'Refresh token is invalid, expired or already used',
      );
    }
    revokeRefreshToken(db, token);

    const user = findUserById(db, row.user_id);
    if (!user) throw invalidCredentials();
    if (user.is_locked) throw accountLocked();
    return { user, refreshToken: issueRefreshToken(db, user.id) };
  })();
}
