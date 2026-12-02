import { STATUS_CODES } from 'node:http';
import express, { Router, type Request, type RequestHandler } from 'express';
import type { Database } from 'better-sqlite3';
import { XMLBuilder, XMLParser, XMLValidator } from 'fast-xml-parser';
import { z } from 'zod';
import { config } from '../config.js';
import { waitFor } from '../middleware/delay.js';
import { ApiError } from '../middleware/errors.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { resetDatabase } from '../seed.js';
import { parse } from '../validation.js';
import type { ChatRoom } from '../realtime/chat.js';
import { usersSchema } from '../jsonSchemas.js';

/**
 * Endpoints that exist to make tests repeatable (`POST /api/reset`) and to practise HTTP itself:
 * status codes, delays, flaky responses, echoes, headers, cookies, redirects, rate limiting and XML.
 */

const BODY_LIMIT = '1mb';
const XML_TYPES = ['application/xml', 'text/xml', 'application/*+xml'];
const REDIRECT_STATUSES = [301, 302, 303, 307, 308] as const;
const MAX_REDIRECTS = 20;
/** Characters allowed in a cookie name (an RFC 6265 token). */
const COOKIE_NAME = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

/** Parses the `Cookie` header into `{ name: value }`, URI-decoding values where possible. */
function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  for (const part of header?.split(';') ?? []) {
    const eq = part.indexOf('=');
    if (eq < 1) continue;
    const name = part.slice(0, eq).trim();
    let value = part.slice(eq + 1).trim();
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    try {
      value = decodeURIComponent(value);
    } catch {
      // keep the raw value
    }
    if (!(name in cookies)) cookies[name] = value;
  }
  return cookies;
}

/** `"I'm a Teapot"` -> `IM_A_TEAPOT`; codes Node has no name for become `HTTP_599`. */
function statusErrorCode(status: number): string {
  const text = STATUS_CODES[status];
  if (!text) return `HTTP_${status}`;
  return text
    .toUpperCase()
    .replace(/'/g, '')
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

/** Describes how the echoed body was read, so a test can tell `"1"` (text) from `1` (JSON). */
function describeBody(req: Request): { bodyType: string | null; body: unknown } {
  const body: unknown = req.body;
  if (body === undefined) return { bodyType: null, body: null };
  if (Buffer.isBuffer(body)) return { bodyType: 'base64', body: body.toString('base64') };
  if (typeof body === 'string') return { bodyType: 'text', body };
  if (req.is('application/x-www-form-urlencoded')) return { bodyType: 'form', body };
  return { bodyType: 'json', body };
}

/** Counts the elements in a document parsed by fast-xml-parser (attributes and text excluded). */
function countElements(node: unknown): number {
  if (node === null || typeof node !== 'object') return 0;
  let count = 0;
  for (const [key, value] of Object.entries(node)) {
    if (key.startsWith('@_') || key === '#text' || key.startsWith('?')) continue;
    for (const item of Array.isArray(value) ? value : [value]) count += 1 + countElements(item);
  }
  return count;
}

const invalidXml = (reason: string) =>
  new ApiError(400, 'INVALID_XML', 'Request body is not valid XML', [{ message: reason }]);

const xmlOptions = {
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseTagValue: false,
  parseAttributeValue: false,
};
const xmlParser = new XMLParser(xmlOptions);
const xmlBuilder = new XMLBuilder({ ...xmlOptions, format: true, suppressEmptyNode: true });

const statusParams = z.object({
  code: z.coerce.number().int().min(200, 'Must be 200-599').max(599, 'Must be 200-599'),
});
const delayParams = z.object({
  ms: z.coerce.number().int().min(0).max(config.maxDelayMs, `Must be at most ${config.maxDelayMs}`),
});
const flakyQuery = z.object({
  failRate: z.coerce.number().min(0).max(1).default(0.5),
});
const redirectParams = z.object({
  n: z.coerce.number().int().min(0).max(MAX_REDIRECTS, `Must be at most ${MAX_REDIRECTS}`),
});
const redirectQuery = z.object({
  status: z.coerce
    .number()
    .refine((s) => (REDIRECT_STATUSES as readonly number[]).includes(s), {
      message: `Must be one of ${REDIRECT_STATUSES.join(', ')}`,
    })
    .default(302),
});
const cookieBody = z.object({
  name: z.string().regex(COOKIE_NAME, 'Must be a valid cookie name').max(100),
  value: z.string().max(4000),
  /** Lifetime in seconds; omitted means a browser-session cookie. */
  maxAge: z.number().int().positive().max(31_536_000).optional(),
  httpOnly: z.boolean().default(false),
  sameSite: z.enum(['lax', 'strict', 'none']).default('lax'),
});
const cookieParams = z.object({
  name: z.string().regex(COOKIE_NAME, 'Must be a valid cookie name'),
});

export function createTestingRouter(db: Database, chat: Pick<ChatRoom, 'reset'>) {
  const router = Router();
  const rateLimiter = createRateLimiter();

  router.post('/reset', async (_req, res) => {
    const counts = resetDatabase(db);
    await rateLimiter.reset();
    chat.reset();
    res.json({ message: 'Database reset to seed data', counts });
  });

  // ---- Status codes, delays, flakiness ----

  router.get('/status/:code', (req, res) => {
    const { code } = parse(statusParams, req.params);
    const message = STATUS_CODES[code] ?? `Status ${code}`;
    if (code === 204 || code === 205 || code === 304) {
      res.status(code).end();
    } else if (code >= 400) {
      throw new ApiError(code, statusErrorCode(code), message);
    } else {
      if ((REDIRECT_STATUSES as readonly number[]).includes(code)) {
        res.location('/api/status/200');
      }
      res.status(code).json({ status: code, message });
    }
  });

  router.get('/delay/:ms', async (req, res) => {
    const { ms } = parse(delayParams, req.params);
    if (await waitFor(res, ms)) res.json({ delayedMs: ms });
  });

  router.get('/flaky', (req, res) => {
    const { failRate } = parse(flakyQuery, req.query);
    if (Math.random() < failRate) {
      throw new ApiError(
        503,
        'FLAKY_FAILURE',
        'Unlucky: this endpoint failed at random. Try again.',
      );
    }
    res.json({ message: 'Lucky: this request succeeded', failRate });
  });

  // ---- Echo, headers, cookies ----

  const echo: RequestHandler = (req, res) => {
    res.json({
      method: req.method,
      url: req.originalUrl,
      path: req.path,
      query: req.query,
      headers: req.headers,
      cookies: parseCookies(req.get('Cookie')),
      ...describeBody(req),
      requestId: req.id,
    });
  };
  // JSON and form bodies are parsed app-wide; text bodies arrive as strings, anything else as bytes.
  const echoBody = [
    express.text({ type: ['text/*', ...XML_TYPES], limit: BODY_LIMIT }),
    express.raw({ type: () => true, limit: BODY_LIMIT }),
  ];
  router
    .route('/echo')
    .get(echo)
    .post(echoBody, echo)
    .put(echoBody, echo)
    .patch(echoBody, echo)
    .delete(echoBody, echo);

  router.get('/headers', (req, res) => {
    res.json({ headers: req.headers });
  });

  router.get('/cookies', (req, res) => {
    res.json({ cookies: parseCookies(req.get('Cookie')) });
  });

  router.post('/cookies', (req, res) => {
    const cookie = parse(cookieBody, req.body);
    res.cookie(cookie.name, cookie.value, {
      path: '/',
      httpOnly: cookie.httpOnly,
      sameSite: cookie.sameSite,
      // Browsers drop SameSite=None cookies that aren't Secure (localhost counts as secure).
      secure: cookie.sameSite === 'none',
      ...(cookie.maxAge ? { maxAge: cookie.maxAge * 1000 } : {}),
    });
    res.json({ message: `Cookie ${cookie.name} set`, cookie });
  });

  router.delete('/cookies/:name', (req, res) => {
    const { name } = parse(cookieParams, req.params);
    res.clearCookie(name, { path: '/' });
    res.status(204).end();
  });

  // ---- Redirects ----

  router.get('/redirect/:n', (req, res) => {
    const { n } = parse(redirectParams, req.params);
    const { status } = parse(redirectQuery, req.query);
    if (n === 0) {
      res.json({ message: 'Redirect chain finished' });
      return;
    }
    const queryIndex = req.originalUrl.indexOf('?');
    const query = queryIndex >= 0 ? req.originalUrl.slice(queryIndex) : '';
    res.redirect(status, `/api/redirect/${n - 1}${query}`);
  });

  // ---- Rate limiting ----

  router.get('/rate-limited', rateLimiter.middleware, (req, res) => {
    const info = req.rateLimit;
    res.json({
      message: 'Request allowed',
      limit: info.limit,
      remaining: info.remaining,
      resetAt: info.resetTime?.toISOString() ?? null,
    });
  });

  // ---- XML ----

  router.post('/xml', express.text({ type: XML_TYPES, limit: BODY_LIMIT }), (req, res) => {
    // req.is() gives null when there is no body at all, false when the type doesn't match.
    const type = req.is(XML_TYPES);
    if (type === false) {
      throw new ApiError(
        415,
        'UNSUPPORTED_MEDIA_TYPE',
        'Send the body as application/xml or text/xml',
      );
    }
    const text = typeof req.body === 'string' ? req.body.trim() : '';
    if (type === null || !text) throw new ApiError(400, 'EMPTY_BODY', 'Request body is empty');

    const check = XMLValidator.validate(text);
    if (check !== true) {
      const { msg, line, col } = check.err;
      throw invalidXml(
        col === undefined ? `${msg} (line ${line})` : `${msg} (line ${line}, column ${col})`,
      );
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = xmlParser.parse(text) as Record<string, unknown>;
    } catch (err) {
      // e.g. external entities, which are refused, or too many entity expansions.
      throw invalidXml(err instanceof Error ? err.message : String(err));
    }
    const received = Object.fromEntries(
      Object.entries(parsed).filter(([key]) => !key.startsWith('?')),
    );
    if (Object.keys(received).length !== 1) {
      throw invalidXml('A document must have exactly one root element');
    }
    const response = {
      requestId: req.id,
      rootElement: Object.keys(received)[0],
      elementCount: countElements(received),
      received,
    };

    const sendXml = () => {
      res.type('application/xml; charset=utf-8');
      res.send(
        `<?xml version="1.0" encoding="UTF-8"?>\n${xmlBuilder.build({ response }) as string}`,
      );
    };
    // XML unless the client prefers JSON; an Accept header matching neither still gets XML.
    res.format({
      'application/xml': sendXml,
      'application/json': () => res.json({ response }),
      default: sendXml,
    });
  });

  // ---- JSON Schema ----

  router.get('/schema/users', (_req, res) => {
    res.type('application/schema+json');
    res.json(usersSchema);
  });

  return router;
}
