import session from 'express-session';
import type { Database } from 'better-sqlite3';
import type { Request, RequestHandler } from 'express';
import { accountLocked, findUserById, verifyAccessToken, type UserRow } from '../auth.js';
import { config } from '../config.js';
import { ApiError } from './errors.js';

declare module 'express-session' {
  interface SessionData {
    userId: number;
  }
}

declare module 'express-serve-static-core' {
  interface Request {
    /** Set by `requireAuth`. */
    user?: UserRow;
  }
}

export const SESSION_COOKIE = 'testlab.sid';

/**
 * Cookie session for the UI. Sessions live in memory, so a server restart logs everyone out.
 * The cookie is a browser-session cookie unless login sets `maxAge` ("remember me").
 */
export const sessionMiddleware = session({
  name: SESSION_COOKIE,
  secret: config.sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: false },
});

/**
 * Finds the logged-in user from `Authorization: Bearer <jwt>` or the session cookie.
 * Returns undefined when neither is sent. If an Authorization header is sent it must be valid;
 * the cookie is not used as a fallback. The user is always reloaded from the DB, so a deleted
 * or locked user (or a DB reset) takes effect immediately.
 */
function authenticate(db: Database, req: Request): UserRow | undefined {
  const header = req.get('Authorization');
  let userId: number | undefined;

  if (header) {
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new ApiError(401, 'INVALID_TOKEN', 'Authorization header must be "Bearer <token>"');
    }
    userId = verifyAccessToken(token);
  } else {
    userId = req.session.userId;
    if (userId === undefined) return undefined;
  }

  const user = findUserById(db, userId);
  if (!user) throw new ApiError(401, 'UNAUTHORIZED', 'User no longer exists');
  if (user.is_locked) throw accountLocked();
  return user;
}

/** Accepts a Bearer token or the session cookie (see `authenticate`); 401 without either. */
export function requireAuth(db: Database): RequestHandler {
  return (req, _res, next) => {
    const user = authenticate(db, req);
    if (!user) throw new ApiError(401, 'UNAUTHORIZED', 'Log in or send a Bearer token');
    req.user = user;
    next();
  };
}

/** Like `requireAuth`, but anonymous requests pass through with `req.user` unset. */
export function optionalAuth(db: Database): RequestHandler {
  return (req, _res, next) => {
    req.user = authenticate(db, req);
    next();
  };
}

/** Use after `requireAuth`. Answers 403 when the user's role is not allowed. */
export function requireRole(...roles: UserRow['role'][]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      throw new ApiError(403, 'FORBIDDEN', `Requires role: ${roles.join(' or ')}`);
    }
    next();
  };
}

export const requireApiKey: RequestHandler = (req, _res, next) => {
  if (req.get('X-API-Key') !== config.apiKey) {
    throw new ApiError(401, 'INVALID_API_KEY', 'Missing or invalid X-API-Key header');
  }
  next();
};

/** Guards an HTML page: without a valid session, redirects to the login page and back afterwards. */
export function requirePageSession(db: Database): RequestHandler {
  return (req, res, next) => {
    const userId = req.session.userId;
    const user = userId === undefined ? undefined : findUserById(db, userId);
    if (!user || user.is_locked) {
      res.redirect(302, `/pages/login.html?next=${encodeURIComponent(req.originalUrl)}`);
      return;
    }
    next();
  };
}
