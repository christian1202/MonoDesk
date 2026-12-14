# MonoDesk

A single-origin e-commerce application for a fictional Manila desk-goods studio, built for the CubeTech Web Development Intern assessment.

One Cloudflare Worker serves both the React storefront and the JSON API from the same origin. There is no separate backend, no second deployment and no CORS layer: `/api/*` runs in the Worker, everything else is served from Static Assets with SPA fallback.

- **Storefront:** catalogue with SQL-backed search / category filter / price sort, product pages with related items, a server-price-checked cart, checkout, and an order confirmation.
- **Admin console:** cookie-authenticated dashboard with six KPIs, product and category CRUD, an order lifecycle with a real status machine, one-time stock restoration on cancellation, and a customer list derived from orders.

---

## Contents

1. [Tech stack](#tech-stack)
2. [Architecture](#architecture)
3. [Data model](#data-model)
4. [Business rules that matter](#business-rules-that-matter)
5. [Project structure](#project-structure)
6. [Running it locally](#running-it-locally)
7. [Environment variables](#environment-variables)
8. [Seed data](#seed-data)
9. [Resetting the database](#resetting-the-database)
10. [Demo credentials](#demo-credentials)
11. [API reference](#api-reference)
12. [Testing and evidence](#testing-and-evidence)
13. [Responsive and accessibility notes](#responsive-and-accessibility-notes)
14. [Security notes](#security-notes)
15. [Limitations and deliberate deviations](#limitations-and-deliberate-deviations)
16. [AI tool disclosure](#ai-tool-disclosure)

---

## Tech stack

| Layer | Choice | Why |
| --- | --- | --- |
| Runtime | Cloudflare Workers (Static Assets) | One origin, one deploy; API and SPA ship together |
| Server framework | Hono | Tiny, typed, Web-standard request/response objects |
| Database | Cloudflare D1 (SQLite) | Serverless SQL with real constraints and transactions |
| ORM | Drizzle ORM + Drizzle Kit | Typed schema, generated SQL migrations, no runtime magic |
| Validation | Zod (shared client + server) | One schema set imported by both sides |
| Client | React 19 + Vite + TypeScript | Fast HMR, route-level code splitting |
| Styling | Tailwind CSS v4 (`theme` tokens) | Plain CSS output, no component library |
| Routing | React Router 7 | Storefront and lazy-loaded admin bundle |
| Passwords | Web Crypto PBKDF2-SHA256, 100k+ iterations | No native dependencies in the Workers runtime |
| Sessions | HMAC-SHA256 signed cookie | HttpOnly, Secure, SameSite=Lax, 4 hour expiry |
| Tests | Node + tsx acceptance harness, Playwright for UI evidence | No test framework overhead |

No UI kit, no animation library, no lodash, no CSS-in-JS. Everything is hand-built from Tailwind tokens in `src/client/index.css`.

## Architecture

A **single-origin edge modular monolith**. The Worker is the only deployable; modules are separated by responsibility, not by network boundary.

`@
Request -> Worker entry (src/server/index.ts)
             |  withDb            - one Drizzle client per request
             |  securityHeaders   - CSP, HSTS, nosniff, frame-ancestors
             |  originGuard       - CSRF check on /api/* state changes
             +-> /api/store/*    -> routes/store.ts  -> services/*.ts -> db/
             +-> /api/admin/*    -> routes/admin.ts  -> services/*.ts -> db/
                                     |
                                     +- adminAuth middleware (signed cookie)
Everything else ---> Static Assets (dist/client) with SPA fallback
`@

Layering rules the codebase actually follows:

- **`src/server/routes`** are thin adapters: parse input with a Zod schema, call one service, serialise the result, map errors to status codes. No SQL, no business rules.
- **`src/server/services`** own business logic and database access: catalog queries, cart/checkout validation, the order status machine, stock writes, KPI aggregation.
- **`src/server/db`** holds the Drizzle schema and client. The schema - not the UI - is the final integrity guard: CHECK constraints, foreign keys with `ON DELETE RESTRICT`, unique and case-insensitive unique indexes, and two triggers.
- **`src/shared`** is a zero-dependency kernel imported by both worker and browser: money helpers, order rules, Zod schemas, DTO types.

The admin bundle is loaded with `React.lazy` plus a single `Suspense` boundary in `src/client/App.tsx`, so the storefront never downloads admin code. `npm run build` emits a separate chunk per admin page.

## Data model

Four tables in `migrations/0001_init.sql` (mirrored in `src/server/db/schema.ts`):

| Table | Key columns | Integrity |
| --- | --- | --- |
| `categories` | `id`, `name` (UNIQUE COLLATE NOCASE), `slug` (UNIQUE), `created_at` | Case-insensitive duplicate names impossible |
| `products` | `id`, `category_id` FK, `name`, `slug` UNIQUE, `description`, `image_url`, `price_centavos`, `stock`, `is_active`, timestamps | `CHECK price_centavos > 0`, `CHECK stock >= 0`, `CHECK is_active IN (0,1)`, FK `ON DELETE RESTRICT`, index `(is_active, category_id, price_centavos)` |
| `orders` | `id`, `order_number` UNIQUE, customer fields, `customer_email_normalized`, `payment_method`, `notes`, `status`, `total_centavos`, timestamps | `CHECK payment_method IN (...)`, `CHECK status IN (...)` with `DEFAULT 'Pending'`, `CHECK total_centavos > 0`, indexes on `created_at DESC`, `status`, `customer_email_normalized` |
| `order_items` | `id`, `order_id` FK CASCADE, `product_id` FK RESTRICT, `product_name_snapshot`, `unit_price_centavos`, `quantity`, `line_total_centavos` | `CHECK` on every money and quantity column |

Two triggers enforce rules that must survive direct SQL:

1. `order_items_require_active_product` - a new order line may only reference a product that is still `is_active = 1`.
2. `orders_cancel_restock` - when an order moves to `Cancelled` from `Pending`/`Confirmed`, stock is added back exactly once, inside the same statement that changes the status.

Writes go through Drizzle, so every value is a bound parameter. There is no string-concatenated SQL anywhere in the codebase.

## Business rules that matter

**Money is integer centavos, everywhere.** No floats in storage, in the API or in totals. `src/shared/money.ts` formats `32550` as `PHP 325.50`; the assessment's example - 2 x PHP 120.00 plus 1 x PHP 85.50 - is asserted to equal exactly `32550` in the test suite.

**Cart preview is a server round trip, not local arithmetic.** `POST /api/store/cart/preview` merges duplicate lines and reports a per-line `issue` (`missing`, `inactive`, `out_of_stock`, `insufficient_stock`, `price_changed`) plus a human message. Checkout is disabled while any line has an issue.

**Checkout is all-or-nothing.** `POST /api/store/orders` re-validates every line, then performs one `db.batch()`:

1. one conditional update per line - `UPDATE products SET stock = stock - ? WHERE id = ? AND is_active = 1 AND stock >= ?` - each must report exactly one changed row;
2. `INSERT INTO orders`;
3. `INSERT INTO order_items` with `product_name_snapshot` and `unit_price_centavos` copied from the product at that instant.

If anything fails the batch rolls back and the client gets a `409` with `details.changes` naming what moved. Stock can never go negative, and an order can never exist without its items.

**The order status machine is a shared constant, not UI state.**

`@
Pending    -> Confirmed -> Preparing -> Shipped -> Completed
   |              |
   +--------------+----> Cancelled            (Completed and Cancelled are terminal)
`@

Invalid or backward transitions return `409 INVALID_TRANSITION` with `details.allowed`, and the console only offers legal next steps. Cancellation restores stock exactly once - immediately and after a page refresh - because the restore lives in a trigger, not in the React handler. Re-cancelling an already cancelled order is rejected before it reaches the database.

**Order snapshots are immutable.** Editing a product's price or name later does not rewrite history: admin order detail shows the snapshotted name and unit price.

**Deletion is guarded.** A product referenced by any order line cannot be deleted (`409 PRODUCT_REFERENCED`, offer to hide it instead); a category with products cannot be deleted (`409 CATEGORY_IN_USE`). Foreign keys use `RESTRICT`, so the API's behaviour and the database's behaviour agree.

**KPIs mean what they say.** `total_sales` sums only `Completed` orders. `unique_customers` counts distinct normalised emails across all orders, including cancelled ones.

## Project structure

`@
migrations/0001_init.sql        Schema, indexes and triggers
scripts/seed.ts                 Idempotent seed (local or remote)
scripts/reset-db.ts             Wipes local D1 state, then re-migrate and re-seed
scripts/hash-password.ts        PBKDF2 hash generator for ADMIN_PASSWORD_HASH
scripts/make_images.py          Renders the 12 WebP product illustrations
scripts/test-api.ts             76-check acceptance suite against a running dev server
scripts/ui-check.mjs            Playwright sweep: screenshots, console errors, overflow
scripts/record-demo.mjs         Playwright screen recording of the walkthrough
scripts/assemble-video.mjs      Concatenates the recordings into docs/evidence/video/monodesk-demo.mp4
src/shared/                     money.ts, order-rules.ts, schemas.ts, dto.ts (no dependencies)
src/server/index.ts             Worker entry: middleware, route mounts, error mapping
src/server/routes/              store.ts, admin.ts - thin HTTP adapters
src/server/services/            catalog.ts, orders.ts, metrics.ts
src/server/db/                  schema.ts, client.ts
src/server/lib/                 errors, crypto, password, session, rate-limit, slug, time, http
src/server/middleware/          security.ts, admin-auth.ts, db.ts
src/client/                     main.tsx, App.tsx, components/, lib/, pages/store/, pages/admin/
public/images/products/         12 WebP illustrations (3-12 KB each)
docs/evidence/                  screenshots, test log, video
`@

## Running it locally

Prerequisites: Node 20 or newer (developed on Node 24), npm, and no global Wrangler install required.

`@bash
npm install

# 1. secrets for local dev
cp .dev.vars.example .dev.vars
npm run hash:password -- "MonoDeskDemo2026"   # paste into ADMIN_PASSWORD_HASH
openssl rand -base64 32                       # paste into SESSION_SECRET

# 2. database
npm run db:migrate                            # applies migrations/ to local D1
npm run db:seed                               # 4 categories, 12 products (idempotent)

# 3. dev server (Worker + Vite in one process, http://localhost:5173)
npm run dev
`@

The dev server binds `localhost`; on some machines that resolves to `::1` only, so use `http://localhost:5173` rather than `127.0.0.1`.

Other scripts:

`@bash
npm run typecheck        # tsc over the worker and client configs
npm run build            # production build to dist/
npm run preview          # preview the built app
npm run deploy           # build + wrangler deploy

npm run db:migrate:remote   # apply migrations to the remote D1
npm run db:seed:remote      # seed the remote D1
npm run test:api            # 76 acceptance checks against the running dev server
npm run test:ui             # screenshots plus console/overflow audit (Playwright)
npm run evidence:video      # records the demo walkthrough (desktop + mobile)
npm run evidence:mp4        # assembles those recordings into the demo MP4
`@

Playwright needs a browser once: `npx playwright install chromium`. If `~/.cache` is read-only, point `PLAYWRIGHT_BROWSERS_PATH` at a writable directory first.

## Environment variables

Secrets live in `.dev.vars` locally (git-ignored) and in `wrangler secret put` in production. `.dev.vars.example` documents every key.

| Variable | Purpose | Notes |
| --- | --- | --- |
| `ADMIN_EMAIL` | The single admin account | Compared to the session payload |
| `ADMIN_PASSWORD_HASH` | PBKDF2 string `pbkdf2-sha256$iterations$saltB64$hashB64` | 100,000+ iterations, 256-bit output |
| `SESSION_SECRET` | HMAC-SHA256 key for the session cookie | 32+ random bytes, base64 |

Rate limiting uses Cloudflare's rate-limit bindings declared in `wrangler.jsonc` (`LOGIN_RATE_LIMITER`, `ORDER_RATE_LIMITER`) - no extra secret required. D1 is bound as `DB` in the same file.

For a real deployment: create the D1 database, put its id in `wrangler.jsonc`, run `npm run db:migrate:remote`, seed if wanted, then `wrangler secret put` each variable and `npm run deploy`.

## Seed data

`npm run db:seed` is idempotent (`ON CONFLICT (slug) DO UPDATE`) and inserts:

- **4 categories:** Desk Accessories, Writing Tools, Paper Goods, Lighting.
- **12 products**, each with a local WebP illustration, a description and a price in centavos.
- **1 inactive product:** Oak Pen Tray (hidden from the storefront, visible in the admin console).
- **1 active product with zero stock:** Walnut Monitor Riser - it lists on the storefront, cannot be added to the cart, and produces an `out_of_stock` preview issue.

That spread is deliberate: it gives the storefront, the cart and the admin console each something real to show.

## Resetting the database

`@bash
npm run db:reset     # deletes .wrangler/state/v3/d1, re-applies migrations, re-seeds
`@

The script refuses to run unless it is deleting inside this project's `.wrangler` directory.

For a deployed database, delete the rows with `wrangler d1 execute monodesk-db --remote` and seed again.

## Demo credentials

The admin console is at `/admin` (or the "Admin console" link in the footer). Login is **simulated for the assessment** - there is no email delivery, no password reset and no user registration. The form is pre-labelled with the demo credentials.

`@
Email:    admin@monodesk.demo
Password: MonoDeskDemo2026
`@

These are demo values only, and they are stored in `.dev.vars` (git-ignored) exactly like a real deployment's secrets would be.

## API reference

All endpoints are JSON. Errors share one shape: `{ "error": { "code", "message", "details"? } }`.

### Store

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/store/categories` | With active product counts |
| GET | `/api/store/products` | `?q=&category=&sort=price_asc|price_desc` - active products only, all filters combine in one query |
| GET | `/api/store/products/:slug` | Product plus up to 3 related active products from the same category |
| POST | `/api/store/cart/preview` | Merges duplicates, re-checks stock/active/price, returns per-line issues |
| POST | `/api/store/orders` | Creates the order atomically; `409` with `details.changes` when the cart moved |
| GET | `/api/health` | Liveness for the test harness |

### Admin (all require the session cookie except login)

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/admin/login` | Sets the HttpOnly cookie; `Path=/api/admin`, `SameSite=Lax`, 4h |
| POST | `/api/admin/logout` | Clears the cookie |
| GET | `/api/admin/me` | Session probe used by the console shell |
| GET | `/api/admin/overview` | Six KPIs (products, orders, pending, completed, unique customers, completed sales) |
| GET/POST | `/api/admin/products` | List with `?q=&categoryId=&status=`; create |
| GET/PATCH/DELETE | `/api/admin/products/:id` | Update; delete blocked while referenced by order items |
| GET/POST | `/api/admin/categories` | List with product counts; create (409 on case-insensitive duplicate) |
| PATCH/DELETE | `/api/admin/categories/:id` | Rename; delete blocked while products are assigned |
| GET | `/api/admin/orders` | `?q=&status=`, newest first, with item counts |
| GET | `/api/admin/orders/:id` | Items, customer, `availableStatuses` |
| PATCH | `/api/admin/orders/:id/status` | Status machine; `409` on illegal transitions; restock on cancel |
| GET | `/api/admin/customers` | Grouped by normalised email, latest contact details, order count, completed value |

## Testing and evidence

**API acceptance suite - `npm run test:api`, 76 checks, all passing.**

`@
Store catalogue        combined q + category + sort, inactive hidden, invalid sort 400, empty result
Money                  2 x 120.00 + 1 x 85.50 === 32550 centavos; formatted "PHP 325.50"
Cart preview           duplicate lines merged, inactive/zero-stock reported, price change detected
Checkout               validation errors, quantity guards, 409 on out_of_stock and price_changed
Order creation         201, ORD-YYYYMMDD-XXXX, snapshots stored, stock decremented atomically
Admin auth             401 without cookie, 401 on wrong password, HttpOnly/Path/SameSite attributes
Overview               all six KPIs, completed-only sales, distinct normalised emails
Status machine         legal chain, backward transition 409 with allowed list, terminal states
Cancellation           restocks exactly once, repeat cancel rejected without a second restock
CRUD guards            duplicate product/category 409, referenced delete 409, hide hides from store
Immutability           editing a product does not rewrite an existing order's snapshot
Security               cross-origin POST 403, 429 with retry-after on brute force, JSON 404, CSP/XFO headers
`@

**UI sweep - `npm run test:ui`.** Drives real Chromium at 1280x800 and 375x812 across every storefront and admin route, then asserts: zero console errors, zero uncaught page errors, no horizontal overflow, no controls clipped outside the viewport, exactly one `h1` per page. It also walks a real purchase (product -> cart -> checkout -> confirmation) and signs in to the console.

**Evidence folder - `docs/evidence/`:**

- `api-test-log.txt` - full output of the last passing run.
- `screenshots/` - every storefront page and every admin page at desktop and mobile width, plus the order confirmation from a live checkout.
- `video/` - the recorded walkthrough (a desktop pass and a mobile pass), assembled into one MP4.

## Responsive and accessibility notes

- Breakpoints are exercised at exactly 375 px and 1280 px. Admin tables become stacked cards below `md`; there is no horizontal page scroll at either width.
- Every product image carries `width`/`height` (1200x900), `loading="lazy"` below the fold and a real `alt`.
- One `h1` per page, labelled form fields, `aria-label` on icon buttons, a visible skip link, and a 2 px accent `focus-visible` outline.
- Errors announced with `role="alert"`; buttons expose a disabled/loading state instead of silently ignoring clicks.
- Motion is limited to colour and opacity. No `backdrop-filter`, no heavy shadows, no transitions on layout properties.

## Security notes

- Session cookies are signed with HMAC-SHA256, `HttpOnly`, `Secure`, `SameSite=Lax`, scoped to `/api/admin`, 4 hour expiry.
- Passwords are PBKDF2-SHA256 with a random 16-byte salt and 100,000+ iterations, compared in constant time. Login checks both email and password unconditionally, so timing does not reveal which one was wrong.
- Login is rate limited to 5 attempts per minute per IP and order creation to 10 per minute per IP, both via Cloudflare rate-limit bindings, returning `429` with `Retry-After`.
- Every state-changing `/api/*` request is origin-guarded: cross-site `Sec-Fetch-Site` or a mismatched `Origin` is rejected with `403`.
- The CSP is `default-src 'self'; script-src 'self'; img-src 'self' https:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'`, plus `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` and HSTS.
- All SQL is parameterised through Drizzle. Client errors never contain stack traces or internal identifiers.
- Image URLs are validated to start with `/images/` or `https://` (no `javascript:`, no traversal), and no component uses `dangerouslySetInnerHTML`.

## Limitations and deliberate deviations

- **Rate-limit windows are burst, not long.** The brief asked for 5 logins per 15 minutes and 10 orders per 10 minutes. Cloudflare's rate-limit binding only accepts 10 s or 60 s periods, so the app enforces 5/min and 10/min and leaves the longer windows to a WAF rule - documented here rather than faked with a counter table, which would add a write to every login.
- **Local first.** Everything here is verified against local D1. Deployment needs a D1 id, secrets and the remote migrate/seed steps above; nothing else in the code changes.
- **One admin account.** No roles, no invitations, no password reset - the brief asked for a single signed-cookie admin.
- **No payment gateway.** Payment methods are recorded on the order; no money is charged.
- **Order confirmation is intentionally ephemeral.** It reads the just-placed order from router state and session storage, so opening it later in a new tab shows a friendly "not found". A customer-facing lookup by order number plus email would be the next addition; the admin console can always find the order.
- **Product imagery is generated.** `scripts/make_images.py` draws the 12 flat-illustration WebPs (3-12 KB each), so the app has no external image dependency and no oversized assets.
- **No pagination** on admin lists - the seed and assessment volumes are small, and the queries are already ordered and indexed for when it is needed.
- **The admin mobile nav scrolls horizontally**, which is why the UI sweep reports one intentionally overflowing control there (the nav row), with no page-level overflow.

## AI tool disclosure

In line with the assessment's disclosure requirement: this application was built with the assistance of an AI coding agent (DeepSeek Harness). The agent scaffolded the repository and wrote the schema, services, routes, React pages, seed data, tests and evidence scripts under my direction; I reviewed the architecture, ran the verification, and made the product and design decisions. All code in `src/`, `migrations/` and `scripts/`, and the evidence in `docs/evidence/`, was produced and executed in this repository during the build and can be re-run with the scripts documented above. No third-party application code was copied in.
