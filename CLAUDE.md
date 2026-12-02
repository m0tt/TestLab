# TestLab

A self-hosted practice site for test automation: UI pages for Playwright/Selenium and a REST API for Postman. The site is the product; the user writes all tests themselves.

## Plan and progress

- `docs/plan.md` is the source of truth for scope. Work one module (M0–M16) at a time, and only the module asked for.
- When a module is finished and its "Done when" checks pass, tick `[x]` on its sub-items, its heading and its row in the Progress table.
- If scope changes while building, update `docs/plan.md` in the same commit.
- Skills: `frontend-design` for M7, M12, M13 and M15. Do not load it for backend modules.

## Commands

Node 24 is installed via nvm. In a fresh shell, run `. ~/.nvm/nvm.sh` before any `npm`/`node` command.

```bash
npm run dev        # tsx watch, http://localhost:3000
npm run build      # tsc -> dist/
npm start          # run dist/index.js
npm run seed       # wipe and reseed the SQLite DB
npm run lint       # eslint + prettier --check
npm run format     # prettier --write
npm run typecheck
./start.sh         # (start.cmd on Windows) check Node, install, build, start; --dev, --seed
docker compose up --build   # the Docker image; data in the testlab-data volume
```

Before calling a module done, run `npm run lint && npm run typecheck && npm run build`, then exercise the new endpoints/pages against the running server (curl or a browser). For throwaway checks, run with `DB_FILE=<scratch path>` (uploads then go next to it) and a non-default `PORT` so the dev DB is untouched. The server seeds itself on start (bcrypt is slow), so wait for `/api/health` before sending requests. The user may have `npm run dev` running on port 3000; don't kill it. To stop a scratch server, match `pkill -f '^node dist/index'` (a bare `pkill -f "node dist/index.js"` also kills the calling shell).

## Architecture

- `server/index.ts`: entry point; opens the DB, seeds if empty, creates the chat room, starts listening and routes WebSocket `upgrade`s to it. Shutdown closes sockets and open streams first.
- `server/app.ts`: `createApp(db, chat?)` builds the Express app (the chat room is passed in so `POST /api/reset` can clear it). Mount new routers here under `/api`, **before** `apiNotFound`.
- `server/config.ts`: all env-driven settings (`PORT`, `DB_FILE`, `UPLOAD_DIR`, `MAX_UPLOAD_BYTES`, secrets, `API_KEY`, token lifetimes, `maxFailedLogins`, `MAX_DELAY_MS`, rate-limit settings). Read config from here, never from `process.env` directly; add new settings to `.env.example` too.
- `server/db.ts`: schema (`CREATE TABLE IF NOT EXISTS`) and `TABLES` delete order. There are no migrations: change the schema here and run `npm run seed`. A new table must also be added to `TABLES`.
- `server/seed.ts`: deterministic seed data and `resetDatabase()` (also clears stored uploads); `seed-cli.ts` backs `npm run seed`.
- `server/uploads.ts`: on-disk upload storage (UUID-named files in `config.uploadDir`, by default `uploads/` next to the DB file).
- `server/auth.ts`: `verifyCredentials` (lockout rules), JWT and refresh-token helpers, `UserRow`, `toPublicUser`, `findUserById/ByEmail`.
- `server/validation.ts`: `parse(schema, data)`, `parseId(req.params)`, `nonEmpty(schema)` for PATCH, shared field rules, `toCents`/`toPrice`.
- `server/jsonSchemas.ts`: JSON Schemas served by `/api/schema/*`; keep them in step with the response shapes.
- `server/listing.ts`: list-endpoint helpers (`listQuery`, `orderBy`, `sendPage`, `searchQuery`, `booleanQuery`, `likePattern`).
- `server/routes/*.ts`: one router per area (`health`, `testing` (reset plus the M5 HTTP helpers), `auth`, `admin`, `users`, `products`, `orders`, `files`, `download`, `stream` (the SSE ticker), `pages` (HTML routes mounted before `express.static`: the login guards and the delayed `slow.html`), `docs`). Routers that need the DB are factories: `createXRouter(db)`.
- `server/openapi.yaml`: the API spec (OpenAPI 3.0.3). `routes/docs.ts` reads it once at start-up and serves Swagger UI at `/api-docs` plus the spec at `/api-docs/openapi.yaml` and `.json`. Paths are relative to the `/api` server URL (`/products`, not `/api/products`). The file is not compiled, so the `Dockerfile` copies `server/openapi.yaml` separately. Restart the server after editing it.
- `server/realtime/chat.ts`: `createChatRoom()`, the `/ws/chat` WebSocket room (`ws` package): `handleUpgrade`, `reset`, `close`.
- `server/middleware/`: `requestId`, `errors` (`ApiError`, `apiNotFound`, `errorHandler`), `auth` (`sessionMiddleware`, `requireAuth(db)`, `optionalAuth(db)`, `requireRole(...)`, `requireApiKey`, `requirePageSession(db)`), `delay` (`waitFor(res, ms)`, abort-aware), `rateLimit` (`createRateLimiter()` returns `{ middleware, reset }`; its 429 uses the normal error body).
- `Dockerfile`, `docker-compose.yml`, `.dockerignore`: a two-stage Node 24 slim image; anything the server reads at runtime outside `dist/` and `public/` must be copied explicitly. `start.sh`/`start.cmd`: start scripts (keep them in step with each other and with the README).
- `public/`: static frontend served as-is. Vanilla HTML/CSS/ES modules, no build step. `css/base.css` (tokens, light/dark, type), `css/components.css`, `css/exercises.css` (exercise-grid pages from M9: `.exercises` > `.exercise` with a `.stage` and an `.outcome` line) and `css/shop.css` (the M13 mini shop pages); `js/app.js` (`startPage`), `layout.js` (header/footer; exports `setTheme('light'|'dark'|'system')`, `themeChoice`, `isDark`), `hardmode.js`, `xray.js` (Show test IDs), `api.js`, `ui.js` (`h()`, `toast()`), `forms.js` (field errors, `validate`, API field errors, password toggle, busy buttons, `safeNext`), `catalogue.js` (the 17 pages; flip `built: true` when one lands); `shop.js` (mini shop cart in `localStorage['testlab.cart']`, money format, product loader, the checkout trail); `js/pages/<slug>.js` per page. Frame and popup documents live in `public/frames/` and call `startFrame({ init })` from `js/frame.js` instead of `startPage` (Hard mode follows the parent's `?hard=`). Reusable custom elements live in `js/components/` (`tl-rating.js`). Protected pages (`dashboard.html`, and the shop's `checkout.html`, `order.html`, `orders.html`) get a `requirePageSession` guard in `routes/pages.ts`, mounted before `express.static`, which redirects to `/pages/login.html?next=…`.

## Conventions

**API**

- Errors are always `{ error: { code, message, details[] } }`. Throw `new ApiError(status, 'UPPER_SNAKE_CODE', message, details)`; Express 5 forwards async throws, so no try/catch is needed in routes.
- Validate every body and query with `zod` via `parse(schema, data)` from `server/validation.ts`; it maps issues to `details: [{ field, message }]`. Shared field rules (`emailField`, `passwordField`, `priceField`, ...) live there too.
- 400 = malformed request (shape, types, unknown sort, bad `:id`); 422 = well-formed but breaks a business rule (stock, price range). Another user's resource is 403, a missing one 404, a duplicate or invalid state change 409, a locked account 423.
- Protect routes with `requireAuth(db)` (Bearer token or session cookie; reloads the user from the DB) and `requireRole('admin')` after it. `/api/admin/*` uses `requireApiKey` instead.
- List endpoints use the `listing.ts` helpers and return `{ data, pagination: { page, limit, total, totalPages } }` plus `X-Total-Count`. Unknown body/query fields are ignored, not rejected.
- Create endpoints answer 201 with a `Location` header; deletes answer 204.
- Express adds a weak ETag to every JSON GET and answers `If-None-Match` with 304; don't hand-roll ETags.
- Prices are stored as integer `*_cents` columns and returned as decimal numbers (`price: 49.99`). JSON fields are camelCase; DB columns are snake_case.
- Timestamps are ISO-8601 UTC strings.
- Every new or changed endpoint must also be updated in `server/openapi.yaml` (request, responses with their error codes, examples, security). Keep it passing `npx @redocly/cli lint server/openapi.yaml` (run it from a scratch folder; it is not a project dependency).

**Seed data**

- Must stay deterministic: fixed timestamps from `BASE_TIME` and the seeded `createRandom(42)`. Never use `Date.now()`, `Math.random()` or UUIDs in seed data. Tests depend on exact IDs and values.
- Seed accounts: `admin@testlab.dev / Admin123!`, `user@testlab.dev / User123!`, `locked@testlab.dev` (locked). Don't change these; they are in the plan and the README.
- `POST /api/reset` must restore the DB to exactly the seeded state.

**Frontend (M7 onwards)**

- Every interactive element has a stable, unique `data-testid` (kebab-case, e.g. `login-submit`).
- Every page must work in Hard mode (`?hard=1`), which removes `data-testid` and `data-hook` and renames every `id` and `class` (stylesheets and id references such as `for`/`aria-*` are rewritten to match). So: grab elements via `data-hook` only inside `init` and keep the references; never look elements up by id or class; style state with ARIA or `data-state` attributes, never by toggling classes; never style by `[data-testid]`. Custom elements with open shadow roots call `applyHardMode(shadowRoot)`.
- Exercise pages (M9 onwards) also load `exercises.css`: each exercise has an `h2`, a one-line instruction, a `.stage`, and an `.outcome` paragraph (`role="status"`, test ID `<name>-result`) that says what happened, with `data-state="done"`/`"warn"`. Randomness (delays, positions) is fine when it is the point of the exercise and the tricks note says so.
- Page skeleton: copy `public/index.html` (header/footer slots, both stylesheets, `theme-init.js` in `<head>`, one module that calls `startPage({ init })`). Open `<main>` with `.page-intro`: an `h1` (`data-testid="page-title"`), a `.lede` saying what the page is for, and a `.tricks` note naming the deliberate tricks.
- Visual language: Recursive only (headings casual and heavy via `--casl: 1`, code via `--mono: 1`); colours only from the tokens in `base.css`; inspector blue for focus and highlights, hazard amber only for Hard mode and trick notes. Each catalogue group has a colour (`--group-*`, keyed by `key` in `catalogue.js`); a page sets `data-group="<key>"` on its `<html>` and its group colour reaches components as `--accent` (header band, title marker, panel and exercise tops, exercise headings, stages). A new page must carry its group's `data-group`. Check light, dark and a 390px viewport.
- No external CDNs, fonts or images: everything is local so the site works offline.
- Page loads must be free of console errors, and browsers log every 4xx/5xx fetch as one. So don't fire requests on load that are expected to fail: check the login state with `GET /api/auth/session` (always 200), not `/api/auth/me` (401 when logged out). Failures after a deliberate user action are fine; say so in the page's tricks note.
- Pages are deliberately tricky (delays, overlays, shadow DOM), but the tricks must be intentional and described on the page. Unintended flakiness is a bug.

## Don'ts

- Don't write test code (Playwright, Selenium, Postman collections). That is the user's practice work.
- Don't create Markdown files other than `CLAUDE.md`, `docs/plan.md` and `README.md`.
- Don't commit `.env`, `data/`, `dist/` or `node_modules/`.
- npm 11 blocks install scripts. A new dependency with a native or postinstall step needs `npm install-scripts approve <pkg>`, which records it in `package.json` under `allowScripts`.

## Git

- Remote: `git@github.com:m0tt/TestLab.git` (SSH; HTTPS has no credentials on this machine). Branch: `main`.
- Commit and push only when asked. One commit per module is the norm, with a message like `Add authentication (M2)`.
