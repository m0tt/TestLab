import bcrypt from 'bcryptjs';
import { Router, type Request, type Response } from 'express';
import type { Database } from 'better-sqlite3';
import { z } from 'zod';
import {
  findUserByEmail,
  findUserById,
  issueRefreshToken,
  revokeRefreshToken,
  rotateRefreshToken,
  signAccessToken,
  toPublicUser,
  verifyCredentials,
  type UserRow,
} from '../auth.js';
import { config } from '../config.js';
import { ApiError } from '../middleware/errors.js';
import { SESSION_COOKIE, requireAuth, requireRole } from '../middleware/auth.js';
import { emailField, nameField, parse, passwordField } from '../validation.js';

const registerSchema = z.object({
  email: emailField,
  password: passwordField,
  firstName: nameField,
  lastName: nameField,
});

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Is required'),
  password: z.string().min(1, 'Is required'),
  rememberMe: z.boolean().optional().default(false),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Is required'),
});

const forgotSchema = z.object({ email: emailField });

const logoutSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});

function tokenResponse(db: Database, user: UserRow, refreshToken = issueRefreshToken(db, user.id)) {
  return {
    accessToken: signAccessToken(user),
    refreshToken,
    tokenType: 'Bearer',
    expiresIn: config.accessTokenTtl,
    user: toPublicUser(user),
  };
}

/** Starts a fresh session (new ID, so an old cookie can't be fixed onto the login) for the user. */
function startSession(req: Request, userId: number, rememberMe: boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = userId;
      if (rememberMe) req.session.cookie.maxAge = config.rememberMeDays * 86_400_000;
      req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });
}

function endSession(req: Request, res: Response): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.destroy((err) => {
      if (err) return reject(err);
      res.clearCookie(SESSION_COOKIE);
      resolve();
    });
  });
}

/** Decodes `Authorization: Basic base64(email:password)`, or returns undefined if malformed. */
function parseBasicAuth(header: string | undefined) {
  const [scheme, encoded] = header?.split(' ') ?? [];
  if (scheme !== 'Basic' || !encoded) return undefined;
  const decoded = Buffer.from(encoded, 'base64').toString('utf8');
  const separator = decoded.indexOf(':');
  if (separator < 1) return undefined;
  return { email: decoded.slice(0, separator), password: decoded.slice(separator + 1) };
}

export function createAuthRouter(db: Database) {
  const router = Router();
  const authenticated = requireAuth(db);

  router.post('/auth/register', async (req, res) => {
    const body = parse(registerSchema, req.body);
    if (findUserByEmail(db, body.email)) {
      throw new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists', [
        { field: 'email', message: 'Already registered' },
      ]);
    }
    const now = new Date().toISOString();
    const passwordHash = await bcrypt.hash(body.password, 10);
    const { lastInsertRowid } = db
      .prepare(
        `INSERT INTO users (email, password_hash, first_name, last_name, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(body.email, passwordHash, body.firstName, body.lastName, now, now);
    const user = findUserById(db, Number(lastInsertRowid))!;
    res.status(201).json({ user: toPublicUser(user) });
  });

  /** Returns a JWT + refresh token for API clients and also sets the session cookie for the UI. */
  router.post('/auth/login', async (req, res) => {
    const { email, password, rememberMe } = parse(loginSchema, req.body);
    const user = verifyCredentials(db, email, password);
    await startSession(req, user.id, rememberMe);
    res.json(tokenResponse(db, user));
  });

  router.post('/auth/refresh', (req, res) => {
    const { refreshToken } = parse(refreshSchema, req.body);
    const rotated = rotateRefreshToken(db, refreshToken);
    res.json(tokenResponse(db, rotated.user, rotated.refreshToken));
  });

  /**
   * Starts a password reset. TestLab sends no email, and the answer is the same whether or not
   * the account exists, so the endpoint can't be used to find out which emails are registered.
   */
  router.post('/auth/forgot-password', (req, res) => {
    parse(forgotSchema, req.body);
    res.status(202).json({
      message: 'If an account exists for this email, a password reset link has been sent.',
    });
  });

  /** Ends the cookie session and revokes the refresh token if one is sent. Always 204. */
  router.post('/auth/logout', async (req, res) => {
    const { refreshToken } = parse(logoutSchema, req.body);
    if (refreshToken) revokeRefreshToken(db, refreshToken);
    await endSession(req, res);
    res.status(204).end();
  });

  router.get('/auth/me', authenticated, (req, res) => {
    res.json({ user: toPublicUser(req.user!) });
  });

  /**
   * Whether the session cookie belongs to a logged-in user. Always 200 (unlike `/auth/me`), so a
   * page can check without a 401 showing up as a console error. Cookie only; no Bearer token.
   */
  router.get('/auth/session', (req, res) => {
    const userId = req.session.userId;
    const user = userId === undefined ? undefined : findUserById(db, userId);
    if (!user || user.is_locked) {
      res.json({ authenticated: false, user: null });
      return;
    }
    res.json({ authenticated: true, user: toPublicUser(user) });
  });

  /** Exists to practise role checks: 200 for admins, 403 for everyone else. */
  router.get('/auth/admin', authenticated, requireRole('admin'), (req, res) => {
    res.json({ message: 'Welcome, admin', user: toPublicUser(req.user!) });
  });

  /** HTTP Basic auth against the user accounts. Shares the lockout rules with login. */
  router.get('/basic-auth', (req, res) => {
    try {
      const credentials = parseBasicAuth(req.get('Authorization'));
      if (!credentials) {
        throw new ApiError(401, 'UNAUTHORIZED', 'Send an Authorization: Basic header');
      }
      const user = verifyCredentials(db, credentials.email, credentials.password);
      res.json({ authenticated: true, user: toPublicUser(user) });
    } catch (err) {
      // A 401 must tell the client which scheme to use (browsers then show a login prompt).
      if (err instanceof ApiError && err.status === 401) {
        res.set('WWW-Authenticate', 'Basic realm="TestLab", charset="UTF-8"');
      }
      throw err;
    }
  });

  return router;
}
