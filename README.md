# TestLab

A self-hosted practice site for test automation. It has 17 deliberately tricky UI pages for Playwright and Selenium, and a documented REST API for Postman. You write all the tests; TestLab is the thing under test.

- Every interactive element has a stable `data-testid`.
- **Hard mode** (`?hard=1`, or the switch in the header) removes test IDs and scrambles every `id` and `class`, so you have to use role, text and XPath locators.
- `POST /api/reset` puts the database back to exactly the seeded state, so tests can start clean.
- Everything is local (fonts, images, Swagger UI), so it works offline.

## Run it

### With the start script (Node 24+)

The script checks your Node version, installs dependencies the first time, builds and starts the server at <http://localhost:3000>.

```bash
./start.sh            # Linux / macOS
start.cmd             # Windows (cmd or PowerShell, or double-click it)
```

Options for both: `--dev` runs with auto-reload instead of building, `--seed` wipes and reseeds the database before starting.

### With npm

```bash
npm ci
npm run dev        # auto-reload, http://localhost:3000
# or
npm run build && npm start
```

| Script              | What it does                        |
| ------------------- | ----------------------------------- |
| `npm run dev`       | Run with `tsx watch` (auto-reload)  |
| `npm run build`     | Compile TypeScript to `dist/`       |
| `npm start`         | Run the build                       |
| `npm run seed`      | Wipe and reseed the SQLite database |
| `npm run lint`      | ESLint and Prettier check           |
| `npm run typecheck` | Type-check without emitting         |

### With Docker

```bash
docker compose up --build
```

The app is served on <http://localhost:3000>. The SQLite database and uploaded files live in the `testlab-data` volume, so they survive restarts. Other commands:

```bash
docker compose exec testlab node dist/seed-cli.js   # reseed the database
docker compose down -v                              # stop and delete the data volume
PORT=8080 docker compose up                         # publish on another host port
```

Without Compose: `docker build -t testlab . && docker run -p 3000:3000 -v testlab-data:/app/data testlab`.

## Configuration

Settings come from environment variables or a `.env` file in the project root (copy `.env.example`). All have working defaults.

| Variable                                      | Default                  | Meaning                                               |
| --------------------------------------------- | ------------------------ | ----------------------------------------------------- |
| `PORT`                                        | `3000`                   | HTTP port                                             |
| `DB_FILE`                                     | `data/testlab.db`        | SQLite file (`:memory:` for a throwaway database)     |
| `UPLOAD_DIR`                                  | `uploads` next to the DB | Where uploaded files are stored                       |
| `MAX_UPLOAD_BYTES`                            | `5242880` (5 MB)         | Largest accepted upload                               |
| `SESSION_SECRET`, `JWT_SECRET`                | `change-me-…`            | Signing secrets; change them if the site is reachable |
| `API_KEY`                                     | `testlab-api-key`        | Value expected in `X-API-Key` on `/api/admin/*`       |
| `ACCESS_TOKEN_TTL`                            | `900`                    | JWT lifetime in seconds                               |
| `REFRESH_TOKEN_TTL_DAYS`, `REMEMBER_ME_DAYS`  | `7`, `30`                | Refresh token and "remember me" cookie lifetimes      |
| `MAX_DELAY_MS`                                | `30000`                  | Longest wait for `/api/delay/:ms` and the slow page   |
| `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_SECONDS` | `5`, `10`                | Limit for `/api/rate-limited`                         |

The server seeds an empty database on start-up. Seeding hashes passwords with bcrypt, so the first start takes a few seconds. Wait for `GET /api/health` to answer 200 before sending requests.

## Seed accounts

| Email                | Password    | Notes                                 |
| -------------------- | ----------- | ------------------------------------- |
| `admin@testlab.dev`  | `Admin123!` | Admin role                            |
| `user@testlab.dev`   | `User123!`  | Regular user, owns 6 of the 20 orders |
| `locked@testlab.dev` |             | Locked; every login answers 423       |

There are also 9 more regular users (password `User123!`), 50 products in 5 categories (7 out of stock) and 20 orders. Seed data is deterministic: the same IDs and values come back after every reset. Three failed logins in a row lock an account; `POST /api/reset` unlocks it.

## Pages

The home page (<http://localhost:3000>) links to every page. Each one opens with a note naming its deliberate tricks.

| Group            | Page                      | URL                           | Practise                                                           |
| ---------------- | ------------------------- | ----------------------------- | ------------------------------------------------------------------ |
| Input            | Login and accounts        | `/pages/login.html`           | Credentials, validation messages, lockout, remember me             |
|                  | Forms                     | `/pages/forms.html`           | Every native input type, disabled and read-only fields             |
|                  | Buttons and clicks        | `/pages/buttons.html`         | Double, right and long clicks, delayed, covered and moving targets |
|                  | Drag and drop             | `/pages/drag-drop.html`       | Lists, reordering, sliders, resizing                               |
|                  | Mouse and keyboard        | `/pages/mouse-keyboard.html`  | Hover, key presses, focus and blur, clipboard                      |
| Data and timing  | Tables                    | `/pages/tables.html`          | Row and cell locators, sorting, paging, editing                    |
|                  | Dynamic content and waits | `/pages/dynamic.html`         | Late, changing and disappearing content                            |
| Browser surfaces | Alerts and dialogs        | `/pages/dialogs.html`         | `alert`, `confirm`, `prompt`, modal dialogs                        |
|                  | Frames and windows        | `/pages/frames.html`          | Iframes, nested frames, new tabs and popups                        |
|                  | Shadow DOM                | `/pages/shadow-dom.html`      | Open and closed shadow roots, custom elements                      |
|                  | Upload and download       | `/pages/upload-download.html` | File inputs, drop zones, downloaded files                          |
|                  | Storage and cookies       | `/pages/storage.html`         | `localStorage`, `sessionStorage`, cookies                          |
|                  | Network and realtime      | `/pages/network.html`         | Slow and failing requests, retries, geolocation, WebSocket, SSE    |
| Whole features   | Widgets                   | `/pages/widgets.html`         | Date pickers, comboboxes, tabs, sliders and other widgets          |
|                  | Mini shop                 | `/pages/shop.html`            | An end-to-end flow: browse, cart, log in, checkout, orders         |
| Quality          | Accessibility and visual  | `/pages/accessibility.html`   | ARIA, live regions, deliberate a11y bugs, mobile menu, screenshots |
|                  | Broken things             | `/pages/broken.html`          | Broken images and links, console errors, a slow page               |

Useful query parameters: `?hard=1` (Hard mode) on any page; `?fixed=1` and `?variant=b` on the Accessibility page; `/pages/slow.html?ms=5000` for a slow navigation.

## API

Interactive docs: **<http://localhost:3000/api-docs>** (Swagger UI). The spec is at `/api-docs/openapi.yaml` and `/api-docs/openapi.json`; import either into Postman to get a ready-made collection.

Errors always have the same shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "…",
    "details": [{ "field": "email", "message": "…" }]
  }
}
```

List endpoints take `page`, `limit` (default 10, max 100) and `sort` (`field` or `-field`), and return `{ data, pagination: { page, limit, total, totalPages } }` with an `X-Total-Count` header. JSON GETs carry an ETag and answer `If-None-Match` with 304.

**Authentication**: `POST /api/auth/login` returns a JWT (send it as `Authorization: Bearer …`) and a refresh token, and also sets a session cookie for the UI. `/api/admin/*` needs `X-API-Key: testlab-api-key`. `GET /api/basic-auth` uses HTTP Basic auth with any account.

| Area     | Endpoints                                                                                                                                                                                                                 |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Health   | `GET /api/health`, `POST /api/reset`                                                                                                                                                                                      |
| Auth     | `POST /api/auth/register`, `/login`, `/forgot-password`, `/refresh`, `/logout`; `GET /api/auth/me`, `/session`, `/admin`; `GET /api/basic-auth`                                                                           |
| Admin    | `GET /api/admin/stats` (API key)                                                                                                                                                                                          |
| Users    | `GET`, `POST /api/users`; `GET`, `PUT`, `PATCH`, `DELETE /api/users/:id` (admin only)                                                                                                                                     |
| Products | `GET`, `POST /api/products` (filters `q`, `category`, `minPrice`, `maxPrice`, `inStock`); `GET`, `PUT`, `PATCH`, `DELETE /api/products/:id` (writes are admin only)                                                       |
| Orders   | `GET`, `POST /api/orders`; `GET /api/orders/:id`; `POST /api/orders/:id/cancel`; `PATCH /api/orders/:id/status`                                                                                                           |
| Files    | `POST /api/files` (multipart); `GET`, `DELETE /api/files/:id`; `GET /api/download/report.csv`, `report.txt`, `report.pdf`                                                                                                 |
| Helpers  | `GET /api/status/:code`, `/delay/:ms`, `/flaky`, `/headers`, `/redirect/:n`, `/rate-limited`; `/api/echo` (any method); `GET`, `POST /api/cookies`, `DELETE /api/cookies/:name`; `POST /api/xml`; `GET /api/schema/users` |
| Realtime | `GET /api/stream/ticker` (server-sent events); WebSocket chat at `ws://localhost:3000/ws/chat`                                                                                                                            |

Status codes follow one rule set: 400 for a malformed request, 401 without valid credentials, 403 for someone else's resource or the wrong role, 404 when missing, 409 for a duplicate or an invalid state change, 422 for a broken business rule (stock, price range), 423 for a locked account and 429 when rate-limited.

## Project layout

```
server/     Express + TypeScript API, SQLite schema and seed, openapi.yaml
public/     The frontend: plain HTML, CSS and ES modules, no build step
docs/       plan.md, the build plan
data/       SQLite database and uploads (created on first start, not committed)
```
