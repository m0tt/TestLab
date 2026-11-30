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
```

Before calling a module done, run `npm run lint && npm run typecheck && npm run build`, then exercise the new endpoints/pages against the running server (curl or a browser). For throwaway checks, run with `DB_FILE=<scratch path>` and a non-default `PORT` so the dev DB is untouched. The server seeds itself on start (bcrypt is slow), so wait for `/api/health` before sending requests.

## Architecture

- `server/index.ts`: entry point; opens the DB, seeds if empty, starts listening.
- `server/app.ts`: `createApp(db)` builds the Express app. Mount new routers here under `/api`, **before** `apiNotFound`.
- `server/config.ts`: all env-driven settings (`PORT`, `DB_FILE`, secrets, `API_KEY`). Read config from here, never from `process.env` directly.
- `server/db.ts`: schema (`CREATE TABLE IF NOT EXISTS`) and `TABLES` delete order. There are no migrations: change the schema here and run `npm run seed`. A new table must also be added to `TABLES`.
- `server/seed.ts`: deterministic seed data and `resetDatabase()`.
- `server/listing.ts`: list-endpoint helpers (`listQuery`, `orderBy`, `sendPage`, `searchQuery`, `booleanQuery`, `likePattern`). Lists return `{ data, pagination }` plus `X-Total-Count`.
- `server/routes/*.ts`: one router per area. Routers that need the DB are factories: `createXRouter(db)`.
- `server/auth.ts`: credential checks with lockout, JWT and refresh-token helpers, `toPublicUser`.
- `server/middleware/`: `requestId`, `errors` (`ApiError`, `apiNotFound`, `errorHandler`), `auth` (`sessionMiddleware`, `requireAuth(db)`, `requireRole(...)`, `requireApiKey`, `requirePageSession(db)`). Rate limiting and delays go here as they arrive.
- `public/`: static frontend served as-is. Vanilla HTML/CSS/ES modules, no build step.

## Conventions

**API**

- Errors are always `{ error: { code, message, details[] } }`. Throw `new ApiError(status, 'UPPER_SNAKE_CODE', message, details)`; Express 5 forwards async throws, so no try/catch is needed in routes.
- Validate every body and query with `zod` via `parse(schema, data)` from `server/validation.ts`; it maps issues to `details: [{ field, message }]`. Shared field rules (`emailField`, `passwordField`, `priceField`, ...) live there too.
- 400 = malformed request (shape, types, unknown sort, bad `:id`); 422 = well-formed but breaks a business rule (stock, price range). Another user's resource is 403, a missing one 404.
- Express adds a weak ETag to every JSON GET and answers `If-None-Match` with 304; don't hand-roll ETags.
- Prices are stored as integer `*_cents` columns and returned as decimal numbers (`price: 49.99`). JSON fields are camelCase; DB columns are snake_case.
- Timestamps are ISO-8601 UTC strings.
- Once M6 exists, every new or changed endpoint must also be updated in `server/openapi.yaml`.

**Seed data**

- Must stay deterministic: fixed timestamps from `BASE_TIME` and the seeded `createRandom(42)`. Never use `Date.now()`, `Math.random()` or UUIDs in seed data. Tests depend on exact IDs and values.
- Seed accounts: `admin@testlab.dev / Admin123!`, `user@testlab.dev / User123!`, `locked@testlab.dev` (locked). Don't change these; they are in the plan and the README.
- `POST /api/reset` must restore the DB to exactly the seeded state.

**Frontend (M7 onwards)**

- Every interactive element has a stable, unique `data-testid` (kebab-case, e.g. `login-submit`).
- Every page must work in Hard mode (`?hard=1`), which strips test IDs and randomises `id`/`class` values. Don't rely on ids or classes in page JS; use `data-*` hooks or element references.
- No external CDNs, fonts or images: everything is local so the site works offline.
- Pages are deliberately tricky (delays, overlays, shadow DOM), but the tricks must be intentional and described on the page. Unintended flakiness is a bug.

## Don'ts

- Don't write test code (Playwright, Selenium, Postman collections). That is the user's practice work.
- Don't create Markdown files other than `CLAUDE.md`, `docs/plan.md` and `README.md`.
- Don't commit `.env`, `data/`, `dist/` or `node_modules/`.
- npm 11 blocks install scripts. A new dependency with a native or postinstall step needs `npm install-scripts approve <pkg>`, which records it in `package.json` under `allowScripts`.

## Git

- Remote: `git@github.com:m0tt/TestLab.git` (SSH; HTTPS has no credentials on this machine). Branch: `main`.
- Commit and push only when asked. One commit per module is the norm, with a message like `Add authentication (M2)`.
