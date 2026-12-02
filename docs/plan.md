# TestLab — a practice site for test automation

> **How to track progress:** each module has a checkbox. When a module is fully built and its "Done when" checks pass, change its `[ ]` to `[x]`, both in the module heading and in the Progress table. Sub-items are ticked one by one as they are finished.
> This file lives at `docs/plan.md` in the project.

## Context
You want one self-hosted site for practising UI automation (Playwright, Selenium) and API testing (Postman). The site should cover every common HTML/JS/CSS pattern, including the awkward ones. It also needs a documented REST API with realistic auth, validation and errors. The project lives in `/home/msnd/Workspace/TestLab_AI_ver2` (GitHub: `m0tt/TestLab`). Node 24 is installed via `nvm` (M0); Python 3 and Docker are also available.

Choices made: **Node + Express + TypeScript** backend, **vanilla HTML/CSS/JS** frontend, **SQLite** with a reset endpoint. **No test code is written**: you write all Playwright, Selenium and Postman tests yourself.

---

## Progress

| # | Module | Status |
|---|---|---|
| M0 | Project setup | [x] |
| M1 | Database & seed data | [x] |
| M2 | Authentication | [x] |
| M3 | Core API: users, products, orders | [x] |
| M4 | Files API | [x] |
| M5 | Testing-helper API | [x] |
| M6 | API documentation (OpenAPI + Swagger UI) | [x] |
| M7 | Frontend foundation (layout, styles, home page, Hard mode) | [x] |
| M8 | Pages: Login & Forms | [x] |
| M9 | Pages: Buttons, Drag & drop, Mouse & keyboard | [x] |
| M10 | Pages: Tables, Dynamic content / waits | [x] |
| M11 | Pages: Alerts & dialogs, Frames & windows, Shadow DOM | [x] |
| M12 | Pages: Upload & download, Widgets | [x] |
| M13 | Page: Mini shop (end-to-end flow) | [x] |
| M14 | Pages: Storage & cookies, Network & realtime (+ WebSocket/SSE server) | [x] |
| M15 | Pages: Accessibility & visual, Broken things | [x] |
| M16 | Docker & README | [x] |

---

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Runtime | Node.js 24 LTS (installed via `nvm`), plus a Docker image | Current LTS; same language your Playwright tests will use |
| Server | Express 5 + TypeScript; `tsx` in dev, `tsc` for build | Simple, well known, handles async errors natively |
| Validation | `zod` | Clear 400/422 error bodies to assert on |
| DB | SQLite via `better-sqlite3` | No setup; `POST /api/reset` restores a known state |
| Auth | `express-session` (UI cookie), `jsonwebtoken` (Bearer), API key header, Basic auth; `bcryptjs` for passwords | Covers the auth types testers usually meet |
| Other server libs | `multer` (uploads), `pdfkit` (PDF download), `fast-xml-parser` (XML endpoint), `express-rate-limit` (429s), `ws` (WebSocket), `cors`, `dotenv` | |
| API docs | `openapi.yaml` + `swagger-ui-express` at `/api-docs` | Can be imported straight into Postman |
| Frontend | Plain HTML5, CSS custom properties, ES modules, no build step, no external CDNs | Predictable DOM for learning locators; works offline |
| Quality | ESLint + Prettier | |

**Tools used during the build**
- The `frontend-design` skill is loaded at the start of M7 to set the site's visual style.
- Only three Markdown files are created: `docs/plan.md` (this plan), `README.md` and `CLAUDE.md` (working notes for Claude Code).

## Project structure
```
TestLab_AI_ver2/
├─ package.json            # scripts: dev, build, start, seed, lint, format, typecheck
├─ tsconfig.json, eslint.config.js, .prettierrc, .env.example
├─ Dockerfile, docker-compose.yml, .dockerignore   (M16)
├─ start.sh, start.cmd     # one-step start for Unix and Windows (M16)
├─ CLAUDE.md, docs/plan.md
├─ server/
│  ├─ index.ts             # bootstrap: open DB, seed if empty, listen, attach the /ws/chat WebSocket
│  ├─ app.ts               # createApp(db): middleware, routers, static serving
│  ├─ config.ts            # PORT, DB_FILE, secrets, API_KEY, token lifetimes from .env
│  ├─ db.ts, seed.ts, seed-cli.ts
│  ├─ auth.ts              # credential checks + lockout, JWT, refresh tokens
│  ├─ validation.ts        # zod parse() helper and shared field rules
│  ├─ listing.ts           # pagination, sorting and search helpers for list endpoints
│  ├─ middleware/          # auth, errors, requestId (delay, rateLimit in M5)
│  ├─ uploads.ts           # on-disk storage for uploaded files
│  ├─ realtime/chat.ts     # the /ws/chat WebSocket room (M14)
│  ├─ routes/              # health, testing, auth, admin, users, products, orders, files, download, stream, docs
│  └─ openapi.yaml         # OpenAPI spec served at /api-docs (M6)
├─ public/
│  ├─ index.html           # home page and catalogue of all pages
│  ├─ css/                 # base.css, components.css
│  ├─ js/                  # app, layout, hardmode, xray, api, ui, catalogue; pages/<slug>.js per page
│  ├─ fonts/               # Recursive variable font (OFL)
│  ├─ img/                 # local SVG product images
│  └─ pages/*.html         # one file per page; login, register, forgot-password and dashboard form page 1
└─ README.md               (M16)
```

## Rules that apply to every page
- Every interactive element has a stable `data-testid`.
- **Hard mode** (`?hard=1`, or the toggle in the header) removes `data-testid` attributes and randomises `id` and `class` values, so you can practise role, text and XPath locators.
- Each page has a heading, a short description of what it's for, and a link back to the home page.

---

## M0 — Project setup  [x]
- [x] Install Node 24 LTS with `nvm`
- [x] `package.json` with scripts, TypeScript, ESLint, Prettier, `.env.example`, `.gitignore`
- [x] Express skeleton: static serving of `public/`, `GET /api/health`, request-ID middleware, JSON error handler `{ error: { code, message, details[] } }`, CORS

**Done when:** `npm run dev` starts on port 3000, `curl localhost:3000/api/health` returns 200, and `npm run lint` is clean.

## M1 — Database & seed data  [x]
- [x] Schema: users, products, orders, order_items, files, refresh_tokens
- [x] Seed: `admin@testlab.dev / Admin123!` (admin), `user@testlab.dev / User123!`, `locked@testlab.dev` (locked), 9 more regular users (password `User123!`), 50 products across 5 categories (7 out of stock), 20 orders (`user@testlab.dev` owns 6). Fully deterministic: same IDs and values on every reset
- [x] `POST /api/reset` and `npm run seed`

**Done when:** reset brings back exactly the seeded rows, even after changes.

## M2 — Authentication  [x]
- [x] `POST /api/auth/register`, `/login` (JWT + refresh token), `/refresh`, `/logout`, `GET /api/auth/me`
- [x] Cookie session for the UI, with a protected `/pages/dashboard.html`
- [x] Account locks after 3 failed logins; "remember me" sets a longer cookie
- [x] `X-API-Key` on `/api/admin/*`; Basic auth on `GET /api/basic-auth`
- [x] Roles: admin vs user (403 when not allowed)
- [x] zod validation brought forward from M3 for the auth bodies (`server/validation.ts`, reused by M3)

**Decisions made while building:**
- `POST /api/auth/login` returns the JWT (15 min) and refresh token (7 days, rotated on every refresh) and also sets the `testlab.sid` session cookie. `/me` accepts either.
- Wrong password and unknown email both give `401 INVALID_CREDENTIALS`. The failure that locks an account and every later attempt give `423 ACCOUNT_LOCKED`. Basic auth shares the same counter. Only `POST /api/reset` or an admin `PATCH /api/users/:id {"isLocked":false}` unlocks.
- "Remember me" gives a 30-day cookie; without it the cookie ends with the browser session. Sessions are in memory.
- `GET /api/auth/admin` demonstrates the 403; `GET /api/admin/stats` is the API-key endpoint.
- `/pages/dashboard.html` redirects to `/pages/login.html?next=…` when logged out; it is a minimal placeholder until M8.

**Done when:** each auth type returns 401 without credentials and 200 with them, and the locked account is refused.

## M3 — Core API: users, products, orders  [x]
- [x] `users`: list (`page`, `limit`, `sort`, `q`), get, POST, PUT, PATCH, DELETE (admin only)
- [x] `products`: CRUD + filters (`category`, `minPrice`, `maxPrice`, `inStock`), ETag / `If-None-Match` → 304
- [x] `orders`: create, list own, get, cancel. Status flow pending → paid → shipped; an invalid change returns 409. Status changes via `PATCH /api/orders/:id/status` (shipping is admin only); `POST /api/orders/:id/cancel` restores stock
- [x] zod validation on every body and query (400/422 with field details)

**Decisions made while building:**
- Lists return `{ data, pagination: { page, limit, total, totalPages } }` and `X-Total-Count`. `limit` defaults to 10 (max 100); `sort=field` or `sort=-field` from an allowed list.
- 400 means a malformed request (missing fields, wrong types, unknown sort, non-numeric `:id`). 422 means a well-formed request that breaks a business rule (`minPrice > maxPrice`, not enough stock, unknown product in an order).
- Product reads are public; writes are admin only. A product used in any order cannot be deleted (409). Express's built-in weak ETag covers every JSON GET.
- Users see only their own orders (someone else's gives 403); admins see all. Paying is for the owner or an admin, shipping for an admin only.

**Done when:** every endpoint answers with the right status codes for success, validation errors, not found (404) and forbidden (403).

## M4 — Files API  [x]
- [x] `POST /api/files` (multipart, type and size limits → 413/415), `GET /api/files/:id` (download), `DELETE /api/files/:id`
- [x] Generated downloads: `/api/download/report.csv`, `.pdf`, `.txt`

**Decisions made while building:**
- Upload needs no login; a logged-in upload records the owner (`userId`). Files go in the multipart field `file`, 1–5 per request. The answer is always `201 { data: [file, …] }`; `Location` is set when exactly one file was sent. One bad file rejects the whole request and nothing is stored.
- Allowed: `.txt .csv .json .pdf .png .jpg .jpeg .gif .webp`. An unknown extension, or a declared Content-Type that doesn't match the extension, gives `415 UNSUPPORTED_FILE_TYPE`; a non-multipart body gives `415 UNSUPPORTED_MEDIA_TYPE`. `application/octet-stream` is accepted as "type unknown" (curl sends it) and stored with the extension's usual type. Over `MAX_UPLOAD_BYTES` (default 5 MB) per file gives `413 FILE_TOO_LARGE`; an empty file, no file, a wrong field name or more than 5 files give 400.
- File IDs are UUIDs; a malformed ID is 400, an unknown one 404. Anyone with the ID can download; `?inline=true` switches `Content-Disposition` to inline. Downloads support ETag and Range.
- Deleting an owned file needs the owner or an admin (401 anonymous, 403 another user); an anonymous upload can be deleted by anyone with its ID.
- Files are stored on disk in an `uploads` folder next to the DB file (`UPLOAD_DIR` overrides). `POST /api/reset` and `npm run seed` delete them; the seed has no files.
- The reports are public and built from the current products with no timestamps, so after a reset they are byte-identical on every request (CSV: one row per product; TXT: per-category inventory summary; PDF: product table).

**Done when:** an upload followed by a download returns the identical file, and an oversize file returns 413.

## M5 — Testing-helper API  [x]
- [x] `GET /api/status/:code`, `GET /api/delay/:ms`, `GET /api/flaky` (fails about 50% of the time)
- [x] `GET|POST /api/echo`, `GET /api/headers`, `GET /api/cookies`, `GET /api/redirect/:n`
- [x] `GET /api/rate-limited` (429 + `Retry-After`)
- [x] `POST /api/xml` (XML in and out), `GET /api/schema/users` (JSON Schema)

**Decisions made while building:**
- `/status/:code` accepts 200–599. 2xx/3xx answer `{ status, message }` (204, 205 and 304 have no body; 301/302/303/307/308 add `Location: /api/status/200`). 4xx/5xx use the normal error body with the status text as the code (`418` → `IM_A_TEAPOT`, unnamed codes → `HTTP_599`). 401 sends no `WWW-Authenticate`, so browsers don't pop up a login box.
- `/delay/:ms` waits up to `MAX_DELAY_MS` (default 30 000) and answers `{ delayedMs }`. `/flaky` returns `503 FLAKY_FAILURE` at random; `?failRate=0..1` (default 0.5) sets the odds, so 0 and 1 make it deterministic.
- `/echo` takes GET, POST, PUT, PATCH and DELETE and returns method, URL, path, query, headers, parsed cookies, body and `bodyType` (`json`, `form`, `text` for `text/*` and XML, `base64` for anything else, `null` with no body).
- Cookies: `GET /api/cookies` lists what was sent; `POST /api/cookies { name, value, maxAge?, httpOnly?, sameSite? }` sets one (`maxAge` in seconds, `sameSite: "none"` also makes it `Secure`); `DELETE /api/cookies/:name` clears it (204).
- `/redirect/:n` chains n redirects (max 20) to `/api/redirect/0`, which answers 200. `?status=301|302|303|307|308` (default 302) is kept along the chain.
- `/rate-limited` allows `RATE_LIMIT_MAX` requests (default 5) per IP per `RATE_LIMIT_WINDOW_SECONDS` (default 10). Beyond that: `429 RATE_LIMITED` with `Retry-After`, plus IETF `RateLimit` / `RateLimit-Policy` headers on every answer. `POST /api/reset` clears the counters.
- `/xml` needs `application/xml` or `text/xml` (otherwise 415). It answers in XML (or JSON when `Accept: application/json` is preferred) with `requestId`, `rootElement`, `elementCount` and the received document. Empty body is `400 EMPTY_BODY`; malformed XML, several roots or external entities give `400 INVALID_XML`. Errors stay JSON like everywhere else.
- `/schema/users` is a draft-07 schema (served as `application/schema+json`) for the `GET /api/users` body; a single user matches `#/definitions/user`.

**Done when:** each helper behaves as described when called with curl.

## M6 — API documentation  [x]
- [x] `server/openapi.yaml` covering M2–M5, with examples and security schemes
- [x] Swagger UI at `/api-docs`; raw spec at `/api-docs/openapi.yaml`

**Decisions made while building:**
- OpenAPI 3.0.3 (the version every tool imports cleanly). The server URL is `http://localhost:{port}/api` (default port 3000), so the paths are `/products`, `/orders`, ... and Postman's `baseUrl` variable already includes `/api`. In Swagger UI a "This server" entry (`/api`) comes first, so "Try it out" works on whatever host and port served the page.
- Security schemes: `bearerAuth` (JWT), `cookieAuth` (`testlab.sid`), `apiKeyAuth` (`X-API-Key`), `basicAuth`. Endpoints are public unless they list their own security. Logging in through "Try it out" sets the cookie, so protected endpoints work in Swagger UI without pasting a token.
- Swagger UI's assets come from the `swagger-ui-dist` package (no CDN) and it keeps authorisations across reloads. The spec is also served as JSON at `/api-docs/openapi.json`.
- Postman: import `http://localhost:3000/api-docs/openapi.yaml` and pick "Folder organization: Tags" to get one folder per area (Testing, Auth, Admin, Users, Products, Orders, Files, HTTP helpers).
- The XML request body is described by a small XML-mapped schema, because Swagger UI builds XML examples from the schema and ignores string examples.
- Checked with Redocly lint and swagger-parser (valid), and the Postman converter (49 requests). Real responses were validated against the response schemas.

**Done when:** "Try it out" works in Swagger UI, and Postman imports the spec without errors.

## M7 — Frontend foundation  [x]
- [x] Load the `frontend-design` skill and set the visual direction (colours, type, spacing)
- [x] `base.css`, `components.css`, light and dark themes
- [x] Shared header and nav, footer, `api.js` fetch helper, `hardmode.js`
- [x] Home page: a card for each page with a short description

**Decisions made while building:**
- Visual direction, "the inspector's bench": engineering-pad green paper (`#EDF2E8`), ink (`#18222F`) and the browser inspector's blue (`#2B6CDF`) for links, focus and highlights; hazard amber only for the Hard mode band. Each catalogue group has its own colour (Input violet, Data and timing teal, Browser surfaces raspberry, Whole features moss, Quality orange), shown on the home page's group index and worn by every page in the group as `--accent`. One local variable font, Recursive (OFL, `public/fonts/`): casual heavy headings, linear sans for text, its mono axis for code. Hovering a page entry draws the inspector highlight with the entry's `getByTestId(...)` locator.
- Every page uses the same skeleton: `<div data-slot="header">`, `<main class="wrap">`, `<div data-slot="footer">`, `base.css` + `components.css`, `theme-init.js` in `<head>`, and one module script that calls `startPage({ init })` from `/js/app.js`. `startPage` renders the header and footer, runs `init`, then applies Hard mode and the test-ID overlay.
- Header switches: **Show test IDs** (outlines every `data-testid` element with its ID, in a layer that ignores the mouse), **Hard mode** and **Dark theme**. All three are remembered in localStorage (`testlab.showTestIds`, `testlab.hardMode`, `testlab.theme`); without a saved theme the system setting is used.
- Hard mode: `?hard=1` turns it on for that load and `?hard=0` off, overriding the saved switch. It removes `data-testid` and `data-hook`, gives every `id` and `class` a random name (new on each load), rewrites the stylesheets to match, and rewrites id references (`for`, `aria-labelledby`, `aria-describedby`, `aria-controls`, `list`, `href="#..."`, ...). Elements added later are handled by a MutationObserver; open shadow roots call `applyHardMode(root)`. Page scripts therefore keep element references from `init` and style state with ARIA or `data-state`, never classes.
- The footer shows the server version and has a **Reset practice data** button (`POST /api/reset`, then a toast).
- Shared helpers: `api.js` (`api.get/post/put/patch/delete`, `request()` with status and headers, `ApiRequestError` carrying the error code and details), `ui.js` (`h()` element builder, `toast()`), `catalogue.js` (the 17 pages; set `built: true` when a page lands so its entry becomes a link). Unbuilt pages are listed but are not links.

**Done when:** the home page lists all 17 pages, and Hard mode visibly strips test IDs.

## M8 — Pages: Login & Forms  [x]
- [x] **1. Login / Register / Forgot password**: good and bad credentials, validation messages, lockout, remember me, logout, Dashboard. The login page lives at `/pages/login.html` and honours `?next=` (the dashboard guard redirects there); replace the M2 placeholder `dashboard.html`
- [x] **2. Forms**: every native input type (text, email, password with show/hide, number, tel, url, search, date, time, datetime-local, month, week, color, range, textarea with counter, select single and multi, optgroup, datalist, checkbox incl. indeterminate, radio, readonly, disabled, pattern, fieldset); submit shows the sent JSON

**Decisions made while building:**
- Login is four pages: `/pages/login.html`, `register.html`, `forgot-password.html` and `dashboard.html` (the catalogue entry links to the login page). Login honours `?next=` but only for paths on this site (`//host` and absolute URLs fall back to the dashboard). After registering you are sent to the login page with the email filled in (`?registered=`); logging out lands on `?loggedOut=1`.
- These pages validate in their own script (`novalidate`) so messages are the same in every browser, show errors under the fields (`aria-invalid` + `aria-describedby`) and also show the API's field errors (e.g. "already registered"). The Forms page deliberately uses the browser's native validation instead.
- Two endpoints were added for the UI (and documented in the spec): `POST /api/auth/forgot-password` (validates the email and always answers 202 with the same message; nothing is sent) and `GET /api/auth/session` (always 200 with `{ authenticated, user }`, so the login page can check the cookie without a 401 in the console).
- The dashboard shows the account, the five newest orders (all orders for an admin) and an admin-only section; a 401 from the API sends you back to log in.
- The Forms page posts to `POST /api/echo` and shows the body the server received. Numbers and ranges are sent as numbers, multi-selects and checkbox groups as arrays, a lone checkbox as true/false; disabled fields are left out.
- Console: page loads are clean. A deliberately failed request (wrong password, locked account, taken email) shows up as the browser's own "failed to load resource" line; the pages say so.

## M9 — Pages: Buttons, Drag & drop, Mouse & keyboard  [x]
- [x] **3. Buttons & clicks**: double-click, right-click menu, click-and-hold, a button enabled after a delay, a button that dodges the mouse, a hidden-then-shown button, a button covered by an overlay
- [x] **9. Drag & drop**: move items between lists, reorder a list, a slider, a resizable box
- [x] **10. Mouse & keyboard**: hover menus, tooltips, a key logger (key and code), shortcuts, focus and blur, copy/paste

**Decisions made while building:**
- Pages: `/pages/buttons.html`, `/pages/drag-drop.html`, `/pages/mouse-keyboard.html`. Each is a grid of small exercises (instruction, stage, and an outcome line with `role="status"` and a `*-result` test ID to assert on), styled by a new `public/css/exercises.css`.
- Buttons: click counter, double-click (single clicks reported too), the page's own right-click menu (also <kbd>Shift</kbd>+<kbd>F10</kbd>, arrow keys, <kbd>Esc</kbd>), click-and-hold for 2 s (mouse or <kbd>Space</kbd>), a button enabled after a random 2–5 s, a dodging button that gives up after five jumps, three buttons hidden three ways (`hidden`, `visibility`, `opacity: 0`; the last is clickable while invisible), and a button under a cookie overlay.
- Drag and drop: a three-column board using native HTML5 drag and drop; a reorderable list, a custom `role="slider"` and a resize handle using pointer events. All of them except the board also work from the keyboard. Found while testing: if the page scrolls during a native drag, Chromium starts the drag from whatever is under the pointer afterwards; the page says to scroll the board into view first.
- Mouse and keyboard: a two-level hover menu (0.3 s close delay; a click pins it open), a custom tooltip with a 0.5 s delay next to a native `title` tooltip, a key logger (`key`, `code`, modifiers), page shortcuts (<kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>Shift</kbd>+<kbd>L</kbd>, <kbd>?</kbd>, the sequence <kbd>g</kbd> <kbd>h</kbd>) that are ignored in text fields, focus/blur logging with a field skipped by <kbd>Tab</kbd> and blur validation, and copy/paste through the Clipboard API (needs `clipboard-read`/`clipboard-write`).
- Random elements (the 2–5 s delay, the dodge positions) are deliberate and described on the page.

## M10 — Pages: Tables, Dynamic content / waits  [x]
- [x] **4. Tables**: static, sortable, filterable, paged, editable cells, row checkboxes with "select all", nested header, API-loaded with a spinner
- [x] **5. Dynamic content / waits**: element appears after a random 1–5 s delay, element disappears, text changes, spinner then result, infinite scroll, lazy images, "load more", progress bar

**Decisions made while building:**
- Pages: `/pages/tables.html` and `/pages/dynamic.html`, in the same exercise-grid layout as M9 (every exercise has a `*-result` outcome line). Table rows built in JS get test IDs like `sortable-row-<id>`, `paged-row-<order>`, `api-row-<productId>`.
- Tables: a static team table (two people called Alex); a client-side sortable table (header buttons, `aria-sort`, values that sort differently from their displayed text); a bug list with a 300 ms debounced search, a severity select and an "open only" box; 47 orders paged client-side (5/10/25 per page, numbered page buttons with `aria-current`); editable Item and Quantity cells (double-click, or <kbd>Enter</kbd>/<kbd>F2</kbd>; <kbd>Esc</kbd> cancels; invalid input keeps the editor open with `aria-invalid`; the total updates); row checkboxes with an indeterminate "select all", Delete selected and Restore; a two-row nested header (`colspan`/`rowspan`) where clicking a number names its headers; and `GET /api/products` with server-side sort, search and paging, a 0.5–1.5 s client-side delay, a spinner and `aria-busy` on the table.
- Dynamic: a box created 1–5 s after Start; two boxes that vanish 1–5 s after Start (one removed from the DOM, one `hidden`); a deploy status that reads "Not deployed yet" before "Deployed" (substring trap); a quote fetched from `GET /api/delay/:ms` (1–3 s) behind a spinner; an infinite feed of 100 items inside its own scroll box (IntersectionObserver, 10 per batch); 12 lazy images whose `src` is set only when they scroll into the gallery; "Load more" over `GET /api/products` (6 per page) that hides itself at the end; a progress bar (`role="progressbar"`) with uneven steps and Cancel.
- Both pages fire only requests that succeed on load (`GET /api/products`), so page loads have no console errors.
- Found while testing: visually hidden text inside a horizontally scrolling table escaped the scroll box and widened the page at 390px; `.table-wrap` is now `position: relative`.

## M11 — Pages: Alerts & dialogs, Frames & windows, Shadow DOM  [x]
- [x] **6. Alerts & dialogs**: alert, confirm, prompt, native `<dialog>`, custom modal, auto-dismissing toasts, `beforeunload`
- [x] **7. Frames & windows**: iframe, nested iframes, srcdoc iframe, new-tab link, `window.open` popup
- [x] **8. Shadow DOM**: open and closed shadow roots, the `<tl-rating>` custom element, slots

**Decisions made while building:**
- Pages: `/pages/dialogs.html`, `/pages/frames.html`, `/pages/shadow-dom.html`, in the exercise-grid layout.
- Alerts and dialogs: `alert` (now, or 2 s after the click), `confirm`, `prompt` (default “Tester”); a native `<dialog>` opened with `showModal()` whose `returnValue` tells Save, Cancel and <kbd>Esc</kbd> apart (its `close` event is asynchronous, so the outcome updates a moment after the click); a custom `role="dialog"` modal that fades in (0.3 s), traps focus, makes the rest of the page `inert`, and closes on <kbd>Esc</kbd>, ×, Decline or a click outside, with Accept disabled until a box is ticked; toasts from the shared `toast()` helper (2 s, 6 s, and a 5 s one with an Undo button); and a `beforeunload` warning while a note has unsaved changes.
- Frames and windows: the frame documents live in `public/frames/` (`form.html`, `outer.html` with `inner.html` inside it, `popup.html`, `new-tab.html`) and boot with `startFrame()` from `public/js/frame.js` (no header or footer). Frames report to the page with `postMessage` (`{ source: 'testlab-frame', frame, text }`, checked against the page's origin), so results can be checked inside the frame or on the page. The srcdoc frame's document is set from `frames.js`. The popup is opened with `window.open(…, 'popup')`, sends its message to `window.opener` and closes itself; the page also notices when it is closed without sending anything.
- Hard mode in frames: a frame has no `?hard=` of its own, so `frame.js` takes the nearest `?hard=` up the parent chain, then the saved switch. The new tab and the popup get `?hard=` added to their URL when the page has it.
- Shadow DOM: a coupon form in an open root and the same form in a closed root (its result is mirrored outside the root; it can be reached with <kbd>Tab</kbd>), an open root inside another, `<tl-rating>` and `<tl-panel>`. Shadow roots carry their own `<style>` (the page's tokens still inherit into them) and call `applyHardMode(root)`.
- `<tl-rating>` lives in `public/js/components/tl-rating.js` so the Widgets and Shop pages can reuse it: open shadow root, `value` / `max` / `label` / `readonly` attributes, a `role="radiogroup"` of `role="radio"` star buttons named “N stars” (test IDs `rating-star-N`), arrow keys, Home and End, and a bubbling, composed `change` event with `detail.value`.
- `<tl-panel>` (defined in `shadow-dom.js`) has `title`, default and `actions` slots with fallback content, and a Collapse button inside its shadow root that fires `panel-toggle`.
- The modal `<dialog>` needs `margin: auto` back, because the base reset removes it.

## M12 — Pages: Upload & download, Widgets  [x]
- [x] **11. Upload & download**: single and multiple upload, drag-drop zone with progress, type and size errors, CSV, PDF and TXT downloads
- [x] **12. Widgets**: tabs, accordion, carousel, custom date picker, autocomplete (API, debounced), multi-step wizard, star rating, toggles, breadcrumbs, tree view

**Decisions made while building:**
- Pages: `/pages/upload-download.html` and `/pages/widgets.html`, in the exercise-grid layout. Styles are in `exercises.css`.
- Upload and download: a single file input (its `accept` list only filters the dialog; the server's 413/415 answers are shown with their code), a multi-file input that lists the chosen files and sends them in one request (six files gives the server's 400), and a drop zone. The drop zone checks files in the browser before sending (images and PDFs, up to 1 MB each), has its input hidden behind a Choose files button, and uploads accepted files one at a time with `XMLHttpRequest` so each gets real progress (`role="progressbar"`). Everything uploaded lands in a table with Download (`/api/files/:id`) and Delete (`DELETE /api/files/:id`); rows are numbered per visit (`uploaded-row-N`), since file IDs are random. The reports are plain `download` links to `/api/download/report.*`; `notes.txt` is made in the browser from a Blob and causes no request. A file dropped outside the zone is ignored instead of opening in the tab.
- Widgets: tabs (arrow keys, Home/End; Reviews loads 1 s after first opening), a one-open-at-a-time accordion, a carousel (5 tips, every 5 s, held while hovered or focused, Pause/Play, dots; hidden slides stay in the DOM with `aria-hidden` and `inert`), a date picker (non-modal `role="dialog"` with a `role="grid"`; weekdays from today to today + 60 days; other days are `aria-disabled`, still focusable, and say why when chosen; arrows, Home/End, PageUp/PageDown, Esc; typed `YYYY-MM-DD` is validated; day test IDs `date-YYYY-MM-DD`), an autocomplete combobox over `GET /api/products?q=` (300 ms debounce, 2 characters minimum, stale requests aborted, a visible request counter, `aria-activedescendant`), a three-step sign-up wizard (per-step validation, seats only for paid plans, `aria-current="step"`), `<tl-rating>` with Clear, switches (two `button role="switch"`, one `input type="checkbox" role="switch"`, one disabled, Auto-save busy for 1 s) and a `role="tree"` file tree whose selection drives the breadcrumbs (`tree-item-<path>`, `breadcrumb-<path>`, root is `root`).
- The date picker depends on the real date on purpose; the page says so. Playwright counts `aria-disabled` as disabled, so clicking an unavailable day needs `force`; also noted on the page.
- Both pages fire no failing requests on load. Failed uploads after a deliberate action show in the console, as the page says.

## M13 — Page: Mini shop  [x]
- [x] **13. Mini shop**: product list with search and filters → product detail → cart (localStorage) → checkout form with validation → order confirmation → order history (requires login)

**Decisions made while building:**
- Six real pages, so every step has its own URL: `/pages/shop.html` (list), `product.html?id=`, `cart.html`, `checkout.html`, `order.html?id=` (confirmation) and `orders.html` (history). A trail at the top of each (Products › Cart › Checkout › Confirmation, with the cart count and a "Your orders" link) ties them together. Shared code is in `public/js/shop.js`, styles in `public/css/shop.css`. No API changes.
- Browsing and the cart work logged out. Checkout, order and orders are guarded on the server like the dashboard (redirect to `login.html?next=…`, then back); the cart waits in `localStorage['testlab.cart']` as `[{ productId, quantity }]`. Names, prices and stock are always loaded fresh.
- List: search (300 ms debounce, name or SKU), category, price range, in stock only and sort, 12 per page. All filters live in the URL (`pushState`, so Back steps through them; a deep link survives reload); invalid URL values are dropped, and a minimum above the maximum is caught before any request.
- Adding is capped at stock (and 99) minus what is already in the cart, and at 20 different products (the API's limits). Deliberate trick: if stock drops after that (another order, an admin `PATCH`), the cart and checkout warn per line but still let you place the order; the server's `422 UNPROCESSABLE_ORDER` is shown and the refused lines are marked.
- Checkout validates in its own script: name (prefilled from the account), street, city, a postcode whose format depends on the country (Poland, Germany, United Kingdom, France, Spain, United States), country and a terms checkbox. A placed order empties the cart and opens `order.html?id=N&placed=1`.
- The confirmation is a till receipt with the status as a stamp. Pending orders can be paid (`PATCH /api/orders/:id/status` → `paid`); pending and paid ones can be cancelled there or in the history (stock goes back). Another user's order shows the 403, an unknown one the 404.
- History: `GET /api/orders` newest first, 10 per page, with a server-side status filter; an admin sees every customer's orders and the page says so.
- Found while testing and reviewing: a cart quantity is committed on blur, so rebuilding the table then would swallow the click that caused the blur (mousedown and mouseup land on different elements). The cart updates its rows and total in place instead. Browsers already fire `change` on Enter, so the cart doesn't add its own. Hard mode strips `data-hook` right after `init`, so every hook is looked up there, including ones only filled after the product loads.

**Done when:** an order placed in the UI shows up in `GET /api/orders`.

## M14 — Pages: Storage & cookies, Network & realtime  [x]
- [x] WebSocket server (`/ws/chat`) and SSE stream (`/api/stream/ticker`)
- [x] **14. Storage & cookies**: set and clear localStorage, sessionStorage, cookies and IndexedDB, with a live viewer
- [x] **15. Network & realtime**: buttons that call the slow, failing and flaky endpoints; live chat; live ticker; a geolocation permission prompt

**Decisions made while building:**
- Chat (`server/realtime/chat.ts`, the `ws` package): one shared room at `ws://<host>/ws/chat?name=<nickname>` (no name gives "Guest N"), so two tabs or browser contexts can talk. JSON frames: send `{ type: "message", text }` (1–500 characters); receive `welcome` (you, users, last 50 messages), `message`, `join`, `leave`, `bot`, `system` and `error` (`INVALID_JSON`, `INVALID_MESSAGE`; the socket stays open). Text starting with `/` goes to a bot that answers only the sender and isn't stored: `/help`, `/users`, `/echo`, `/slow` (2 s), `/time`. History is in memory; `POST /api/reset` clears it and tells connected clients (message IDs keep counting, so a connected page never gets two messages with the same ID). Other `/ws` paths answer 404. `index.ts` creates the room, passes it to `createApp(db, chat)` and wires `upgrade`; shutdown closes sockets and open streams so the process exits at once.
- Ticker (`GET /api/stream/ticker`, `server/routes/stream.ts`): server-sent events for four made-up symbols from a seeded sequence, so tick N is identical on every run. `?interval=` (100–10 000 ms, default 1000), `?limit=` (then an `end` event and the stream closes; otherwise endless), resume with `Last-Event-ID` or `?lastEventId=` (at most 1 000 000: the sequence is replayed to get there, so a larger query value is a 400 and a larger header is ignored). Documented in the spec under a new Realtime tag, which also describes the chat protocol (OpenAPI 3.0 can't model a WebSocket).
- Pages: `/pages/storage.html` and `/pages/network.html`, in the exercise-grid layout.
- Storage: local and session storage (save, remove a key, clear all; clearing local storage also forgets the site's own settings and the cart, as the page says), browser cookies via `document.cookie` (URL-encoded values, optional lifetime), server cookies via `POST/GET/DELETE /api/cookies` (HttpOnly ones only show in the server's list), and IndexedDB notes (`testlab-practice` database, `notes` store; add, delete one, clear, delete the database). The storage and browser cookie tables poll every second and re-render only when something changed, so values set by test code appear without a reload.
- Network: a slow request (1/3/5 s, Cancel aborts it), a failing request for a chosen status, the flaky endpoint with optional three retries listing every attempt, geolocation (grant and fake it in the test; denied, unavailable and timeout are reported), the chat (connect with a nickname, prefilled from the account; a lost connection is not reopened by itself) and the ticker (30 events; Stop then Start resumes from the last ID). Clipboard permissions were left out here because the Mouse and keyboard page already covers them.
- Found while testing: in a `.stage` turned into a column, `flex-wrap: wrap` makes each line as wide as its content, so the chat spilled out of its box at 390px; these stages use `nowrap`.

## M15 — Pages: Accessibility & visual, Broken things  [x]
- [x] **16. Accessibility & visual**: correct ARIA and live regions, a section with deliberate a11y bugs, a mobile menu below 768px, dark-mode toggle, a stable page for screenshot comparison
- [x] **17. Broken things**: broken images, 404/500 links, console errors, an uncaught JS exception, a slow-loading page

**Decisions made while building:**
- Pages: `/pages/accessibility.html`, `/pages/broken.html` and `/pages/slow.html` (reached from Broken things), in the exercise-grid layout.
- Accessibility: a theme choice (follow the system, light, dark) that drives the same setting as the header switch (`layout.js` now exports `setTheme`, `themeChoice` and `isDark`, and the header switch also follows an emulated `prefers-color-scheme`); live regions (a polite task count, an assertive alert); a form whose errors are tied to fields with `aria-invalid`/`aria-describedby` plus a focused error summary; a demo nav bar whose links fold behind a Menu button (`aria-expanded`, Esc) below 768px.
- Mistakes: nine deliberate ones, each outlined in the fail colour with the WCAG rule it breaks (missing alt, unlabelled field, low contrast, a `div` posing as a button, an icon-only link, a positive tabindex, a focusable element inside `aria-hidden`, a skipped heading level, `role="checkbox"` without `aria-checked`). axe finds eight; the `div` button needs a keyboard test, and the page says so. "Show the fixed version" (or `?fixed=1`) swaps in correct markup, and the whole page then scans clean with axe in light and dark.
- Screenshot card: fixed size and content, no motion; identical across reloads. `?variant=b` changes the failed bar's colour, 4px of padding and one word. Found while testing: content added above the card moves it by a fraction of a pixel, which changes the anti-aliasing, so the page says to compare on a fresh load.
- Broken things, on every load: two images fail with 404 and 500, a third is a stylesheet served with 200 that fails only as an image (`naturalWidth` 0), plus one `console.error`, one `console.warn` and one uncaught exception (thrown from a timer, so the page keeps working). Buttons add a logged error, a warning, an error with an object, a thrown error and an unhandled rejection. Links go to a working page, a missing page (404), `/api/status/500` and a missing anchor; "Check the links" sends a HEAD request per link. "What the page caught" records what the page itself saw (console calls still reach the console).
- Slow page: `server/routes/pages.ts` (which now also holds the login guards) holds `/pages/slow.html` back for `?ms=` (default 3000, at most `MAX_DELAY_MS`; out of range is a 400) before the static file is sent, so the navigation itself is slow.

## M16 — Docker & README  [x]
- [x] `Dockerfile` (multi-stage, Node 24 slim) and `docker-compose.yml` (port 3000, a volume for the SQLite file)
- [x] `README.md`: how to run locally and in Docker, seed accounts, the page list, the endpoint list, a link to `/api-docs`
- [x] Start scripts: `start.sh` (Linux/macOS) and `start.cmd` (Windows)

**Decisions made while building:**
- The build stage runs `npm ci`, `tsc` and `npm prune --omit=dev`; the runtime stage copies `dist/`, the production `node_modules`, `public/` and `server/openapi.yaml`, and runs as the `node` user. The build stage has `python3 make g++` only in case no prebuilt `better-sqlite3` binary matches the platform.
- `/app/data` holds the SQLite file and `uploads/`; Compose mounts the `testlab-data` named volume there. The secrets and `API_KEY` can be overridden from the shell or a `.env` file, and `PORT` changes only the host port. The image has a `HEALTHCHECK` on `/api/health`, and Compose sets `init: true`.
- `NODE_ENV` is left unset: the app does not read it, and in production `express-session` logs a MemoryStore warning on every start.
- The start scripts check for Node 24+ (`start.sh` loads nvm if `node` is not on the PATH), run `npm ci` when `node_modules` is missing (or, in `start.sh`, older than the lockfile), build and run `npm start`. `--dev` runs `npm run dev` instead, `--seed` reseeds first. `.gitattributes` keeps `start.cmd` in CRLF and `start.sh` in LF.

**Done when:** `docker compose up` serves the full app on port 3000.

---

## Done when (each UI page module, M8–M15)
- The page loads with no console errors, except page 17 where they're intentional.
- Every interactive element has a `data-testid`, and Hard mode works.
- The page works in Chrome and Firefox.

## Final verification
- `npm run dev` → open `http://localhost:3000`, then click through all 17 pages
- `curl -X POST localhost:3000/api/reset`, then confirm the seeded data is back
- Import `/api-docs/openapi.yaml` into Postman and run a few requests against localhost
- `docker compose up` gives the same result

## Later (out of scope for now)
- Small GraphQL endpoint
- Built-in example test suites
