# MonoDesk

A single-origin e-commerce application for a fictional Manila desk-goods studio, built for the CubeTech Web Development Intern assessment.

One Cloudflare Worker serves both the React storefront and the JSON API from the same origin. There is no separate backend, no second deployment and no CORS layer: `/api/*` runs in the Worker, everything else is served from Static Assets with SPA fallback.

- **Storefront:** a 90-product catalogue (88 single products plus two bundles) with SQL-backed search / category filter / price sort, product pages with a three-view photograph gallery, variants (finish, colour, material) and bundle contents, related items, star ratings, customer reviews and a live "N sold" badge, a server-price-checked cart, guest or signed-in checkout with promo codes, an order confirmation, guest order tracking with self-service cancellation and return requests, a Terms & Conditions page and seven other storefront content pages. The header uses profile and cart icons, with a labelled icon-only account link below 1024 px (phones and tablets).
- **Customer accounts:** register with a password rule set and a live strength meter, sign in, "remember me for 30 days", forgot/reset password, a profile page with saved delivery details and a country calling code, password change, and order history. Orders can be cancelled while Pending/Confirmed and a return can be requested once an order is Completed, from the account or from guest tracking; the account page keeps delivery details on the left, password and a "Need a hand?" help card on the right, and order history below with expandable details, a status timeline and the cancel/return controls. The Google Maps check sits in its own helper row above the Save button, and every action stacks full-width on phones. Checkout works without an account; signing in only saves details and history.
- **International delivery:** 63 destination countries, phone numbers stored as E.164 with per-country length checks, and cash on delivery restricted to the Philippines (everything else pays by bank transfer). Every saved or typed delivery address carries a Google Maps link that opens the address in a new tab, on checkout, the confirmation page, the account page and in the admin console.
- **Admin console:** cookie-authenticated dashboard with six KPIs, a 14-day sales chart, low-stock / pending-order / open-return alerts, product and category CRUD (including variants and bundles), promo-code management, review moderation, a return-request queue, an order lifecycle with a real status machine, a customer-visible status timeline with internal notes, CSV exports, and a customer list derived from orders. Admin pages lazy-load their route code, show skeletons while data loads, and prefetch their chunks once the session is ready. Orders and products are server-paginated (12 per page) with filters, while customers, promos and reviews render progressively in the browser. Orders can be accepted and advanced with one click directly from the orders list as well as on the detail page. The console checks the admin session once when the shell mounts (not on every route change) and swaps only the inner content while the shell stays mounted, so section-to-section clicks no longer tear down the page or repeat `/api/admin/me`.

> **Live deployment:** <https://monodesk.flowcheck.workers.dev> - the same Worker build, backed by a Cloudflare D1 database created for this assessment and seeded with the catalogue below. The admin console is at `/admin`; both demo logins are under [Demo credentials](#demo-credentials).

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
10. [Deployment](#deployment)
11. [Demo credentials](#demo-credentials)
12. [Routes](#routes)
13. [API reference](#api-reference)
14. [Testing and evidence](#testing-and-evidence)
15. [Responsive and accessibility notes](#responsive-and-accessibility-notes)
16. [Scalability and load](#scalability-and-load)
17. [Security notes](#security-notes)
18. [Limitations and deliberate deviations](#limitations-and-deliberate-deviations)
19. [AI tool disclosure](#ai-tool-disclosure)
20. [Repository and submission](#repository-and-submission)

---

## Tech stack

| Layer             | Choice                                                    | Why                                                                          |
| ----------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Runtime           | Cloudflare Workers (Static Assets)                        | One origin, one deploy; API and SPA ship together                            |
| Server framework  | Hono                                                      | Tiny, typed, Web-standard request/response objects                           |
| Database          | Cloudflare D1 (SQLite)                                    | Serverless SQL with real constraints and transactions                        |
| ORM               | Drizzle ORM + Drizzle Kit                                 | Typed schema, generated SQL migrations, no runtime magic                     |
| Validation        | Zod (shared client + server)                              | One schema set imported by both sides                                        |
| Client            | React 19 + Vite + TypeScript                              | Fast HMR, route-level code splitting                                         |
| Styling           | Tailwind CSS v4 (`theme` tokens)                          | Plain CSS output, no component library                                       |
| Routing           | React Router 7                                            | Storefront and lazy-loaded admin bundle                                      |
| Passwords         | Web Crypto PBKDF2-SHA256, 100,000 iterations              | The brief's floor and the Workers runtime's ceiling - no native dependencies |
| Admin sessions    | HMAC-SHA256 signed stateless cookie                       | HttpOnly, Secure, SameSite=Lax, 4 hour expiry                                |
| Customer sessions | Random 256-bit token, SHA-256 hashed at rest              | Revocable server-side; 12 hours, or 30 days with "remember me"               |
| Images            | Local WebP, 1200x900, three views per product, ~4-35 KB   | Explicit dimensions, lazy loading, thumbnail gallery, no external image host |
| Tests             | Node + tsx acceptance harness, Playwright for UI evidence | No test framework overhead                                                   |

No UI kit, no animation library, no lodash, no CSS-in-JS. Everything is hand-built from Tailwind tokens in `src/client/index.css`.

**One visual system.** Three radius roles and one border colour are tokens, not per-component choices: `--radius-control` (10 px) for inputs, selects, textareas and buttons; `--radius-surface` (14 px) for cards, tiles, alerts and thumbnails; `--radius-panel` (20 px) for page-level panels such as the auth card and the cart summary. `--radius-pill` is reserved for badges, avatars and counters. Every control shares `border-line-strong` and the same 3 px accent focus ring, so a login field and an admin filter are drawn by one rule.

**Two typefaces.** A serif (`--font-display`, Georgia and the Iowan/Palatino/Noto Serif stack) for headings and display numbers, and the platform UI sans (`--font-sans`) for everything else, including form controls and tabular figures. No webfont is downloaded, so there is no font-swap flicker and no third-party connection on first paint.

## Architecture

A **single-origin edge modular monolith**. The Worker is the only deployable; modules are separated by responsibility, not by network boundary.

```
Request -> Worker entry (src/server/index.ts)
             |  withDb            - one Drizzle client per request
             |  securityHeaders   - CSP, HSTS, nosniff, frame-ancestors
             |  attachUser        - optional customer session on /api/*
             |  originGuard       - CSRF check on /api/* state changes
             +-> /api/store/*    -> routes/store.ts   -> services/*.ts -> db/
             +-> /api/auth/*     -> routes/auth.ts    -> services/accounts.ts
             +-> /api/account/*  -> routes/account.ts -> services/orders.ts   (requireUser)
             +-> /api/admin/*    -> routes/admin.ts   -> services/*.ts -> db/
                                     |
                                     +- adminAuth middleware (signed cookie)
Everything else ---> Static Assets (dist/client) with SPA fallback
```

Layering rules the codebase actually follows:

- **`src/server/routes`** are thin adapters: parse input with a Zod schema, call one service, serialise the result, map errors to status codes. No SQL, no business rules.
- **`src/server/services`** own business logic and database access: catalog queries, cart/checkout validation, the order state machine, stock writes, KPI aggregation, accounts and password resets.
- **`src/server/db`** holds the Drizzle schema and client. The schema - not the UI - is the final integrity guard: CHECK constraints, foreign keys with `ON DELETE RESTRICT`, unique and case-insensitive unique indexes, and five triggers.
- **`src/shared`** is a zero-dependency kernel imported by both worker and browser: money helpers, order rules, Zod schemas, DTO types.
- **Client imports and config** use the `@/*` path alias for `src/*` across the TypeScript configs and `vite.config.ts` (which also dedupes React, React DOM and React Router).

The admin bundle is loaded with `React.lazy`; `src/client/pages/admin/AdminLayout.tsx` adds its own `Suspense` boundary around the page content so switching sections never tears down the shell, and it prefetches the admin chunks once the session is ready. `npm run build` emits a separate chunk per admin page, and the storefront never downloads admin code.

## Data model

Fourteen tables. Catalog and orders live in `migrations/0001_init.sql`, accounts in `migrations/0002_accounts.sql`, product galleries in `migrations/0003_product_images.sql`, international delivery in `migrations/0004_international.sql`, reviews/sold counts/promo codes in `migrations/0005_reviews_promos.sql`, and variants, bundles, order events and returns in `migrations/0006_variants_returns_ops.sql`. All are mirrored in `src/server/db/schema.ts`.

| Table              | Key columns                                                                                                                                                                                                                                                                                 | Integrity                                                                                                                                                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `categories`       | `id`, `name` (UNIQUE COLLATE NOCASE), `slug` (UNIQUE), `created_at`                                                                                                                                                                                                                         | Case-insensitive duplicate names impossible                                                                                                                                                                                           |
| `products`         | `id`, `category_id` FK, `name`, `slug` UNIQUE, `description`, `image_url`, `price_centavos`, `stock`, `units_sold`, `is_active`, `is_bundle`, timestamps                                                                                                                                    | `CHECK price_centavos > 0`, `CHECK stock >= 0`, `CHECK units_sold >= 0`, `CHECK is_active IN (0,1)`, `CHECK is_bundle IN (0,1)`, FK `ON DELETE RESTRICT`, index `(is_active, category_id, price_centavos)`                            |
| `product_images`   | `id`, `product_id` FK CASCADE, `image_url`, `alt_text`, `position`, `created_at`                                                                                                                                                                                                            | `CHECK position >= 0`, UNIQUE `(product_id, position)`, deleted with its product                                                                                                                                                      |
| `product_variants` | `id`, `product_id` FK CASCADE, `name` UNIQUE per product, `finish`, `color`, `material`, `sku`, `price_centavos`, `stock`, `image_url`, `is_active`, `position`, timestamps                                                                                                                 | `CHECK price_centavos > 0`, `CHECK stock >= 0`, UNIQUE `(product_id, name)`, index on `product_id`; a product with variants takes its storefront price from the cheapest active variant and its stock from the sum of active variants |
| `bundle_items`     | `bundle_product_id` FK CASCADE, `component_product_id` FK RESTRICT, `quantity`                                                                                                                                                                                                              | composite primary key, `CHECK quantity > 0`, `CHECK` the two ids differ, index on the component; components must be active non-bundle, non-variant products                                                                           |
| `orders`           | `id`, `order_number` UNIQUE, customer fields, `delivery_country` (ISO-3166 alpha-2, `NOT NULL DEFAULT 'PH'`), `customer_email_normalized`, `payment_method`, `notes`, `status`, `subtotal_centavos`, `discount_centavos`, `promo_code`, `total_centavos`, `user_id` FK SET NULL, timestamps | `CHECK payment_method IN (...)`, `CHECK status IN (...)` with `DEFAULT 'Pending'`, `CHECK total_centavos > 0`, indexes on `created_at DESC`, `status`, `customer_email_normalized`, `delivery_country`, `user_id`                     |
| `order_items`      | `id`, `order_id` FK CASCADE, `product_id` FK RESTRICT, `variant_id` FK SET NULL, `product_name_snapshot`, `variant_name`, `unit_price_centavos`, `quantity`, `line_total_centavos`                                                                                                          | `CHECK` on every money and quantity column                                                                                                                                                                                            |
| `order_events`     | `id`, `order_id` FK CASCADE, `status`, `note`, `is_customer_visible`, `created_by` (`system`/`admin`/`customer`), `created_at`                                                                                                                                                              | status CHECK, index on `order_id`; customer routes filter to `is_customer_visible = 1`, admin sees every entry                                                                                                                        |
| `order_returns`    | `id`, `order_id` FK CASCADE, `order_number`, `user_id` FK SET NULL, `customer_email_normalized`, `reason`, `details`, `status` (`Requested`/`Approved`/`Declined`/`Received`), `admin_note`, timestamps, `resolved_at`                                                                      | five allowed reasons, `CHECK` status, partial unique index `order_returns_one_open` so an order has at most one `Requested`/`Approved` return at a time, index on `status`                                                            |
| `users`            | `id`, `name`, `email`, `email_normalized` UNIQUE, `password_hash`, `contact_number` (stored E.164), `delivery_country`, `delivery_address`, timestamps                                                                                                                                      | Case-insensitive email uniqueness, PBKDF2 hash string only                                                                                                                                                                            |
| `user_sessions`    | `id` (SHA-256 of the cookie token), `user_id` FK CASCADE, `expires_at`, `remember`, `created_at`                                                                                                                                                                                            | Delete cascade on user; index on `user_id` and `expires_at`                                                                                                                                                                           |
| `password_resets`  | `token_hash` PK, `user_id` FK CASCADE, `expires_at`, `used_at`, `created_at`                                                                                                                                                                                                                | Single-use, 30 minute lifetime                                                                                                                                                                                                        |
| `reviews`          | `id`, `product_id` FK CASCADE, `user_id` FK SET NULL (nullable), `author_name`, `rating`, `title`, `body`, `created_at`                                                                                                                                                                     | `CHECK rating BETWEEN 1 AND 5`, index `(product_id, created_at DESC)`, deleted with its product                                                                                                                                       |
| `promo_codes`      | `id`, `code` UNIQUE COLLATE NOCASE, `description`, `kind` (`percent`/`fixed`), `value`, `min_subtotal_centavos`, `max_redemptions` (nullable), `redemption_count`, `is_active`, `is_public`, timestamps                                                                                     | `CHECK value > 0`, `CHECK redemption_count <= max_redemptions` when a cap is set, index `(is_active, is_public)`                                                                                                                      |

Five triggers enforce rules that must survive direct SQL:

1. `order_items_require_active_product` - a new order line may only reference a product that is still `is_active = 1`.
2. `order_items_require_active_variant` - a line naming a variant is aborted with `VARIANT_UNAVAILABLE` unless that variant belongs to the product and is active (and the product itself is active).
3. `orders_cancel_restock` - when an order moves to `Cancelled` from `Pending`/`Confirmed`, stock is added back exactly once for a simple product, the chosen variant (plus the product roll-up) or each bundle component (`quantity x bundle quantity`), and `units_sold` is reduced in the same statement that changes the status.
4. `order_returns_restock` - when a return moves to `Received` for the first time, the same one-time stock restoration runs for that order's lines and `units_sold` is reduced; a repeat `Received` does nothing.
5. `orders_promo_guard` - a new order naming a promo code is aborted with `PROMO_UNAVAILABLE` unless the code is active and has redemptions left, so two simultaneous checkouts cannot both spend the last use.

Writes go through Drizzle, so every value is a bound parameter. There is no string-concatenated SQL anywhere in the codebase.

## Business rules that matter

**Money is integer centavos, everywhere.** No floats in storage, in the API or in totals. `src/shared/money.ts` formats `32550` as `PHP 325.50`; the assessment's example - 2 x PHP 120.00 plus 1 x PHP 85.50 - is asserted to equal exactly `32550` in the test suite.

**Cart preview is a server round trip, not local arithmetic.** `POST /api/store/cart/preview` merges duplicate lines and reports a per-line `issue` (`missing`, `inactive`, `out_of_stock`, `insufficient_stock`, `price_changed`) plus a human message. Checkout is disabled while any line has an issue.

**Checkout is all-or-nothing.** `POST /api/store/orders` re-validates every line, then performs one `db.batch()`:

1. one conditional update per line - a simple product decrements `products.stock` and increments `units_sold`; a variant line decrements the selected `product_variants.stock` and the product roll-up/`units_sold`; a bundle line decrements each component's stock by `quantity x bundle quantity` and increments the bundle product's `units_sold`. Each update carries the availability condition and must report exactly one changed row;
2. `INSERT INTO orders` (with `user_id` when the request carries a customer session, plus `subtotal_centavos`, `discount_centavos` and `promo_code`);
3. when a promo code was used, `UPDATE promo_codes SET redemption_count = redemption_count + 1` - inserted after the order so the trigger checks pre-increment availability, and after the order insert so a failed increment aborts the whole batch;
4. `INSERT INTO order_items` with `product_name_snapshot`, `variant_name` (when a variant was chosen) and `unit_price_centavos` copied from the product or variant at that instant;
5. `INSERT INTO order_events` with `Pending` and "Order placed.", the first entry of the customer-visible timeline.

If anything fails the batch rolls back and the client gets a `409` with `details.changes` naming what moved. Stock can never go negative, and an order can never exist without its items.

**The order status machine is a shared constant, not UI state.**

```
Pending    -> Confirmed -> Preparing -> Shipped -> Completed
   |              |
   +--------------+----> Cancelled            (Completed and Cancelled are terminal)
```

Invalid or backward transitions return `409 INVALID_TRANSITION` with `details.allowed`, and the console only offers legal next steps. Cancellation restores stock exactly once - immediately and after a page refresh - because the restore lives in a trigger, not in the React handler. Re-cancelling an already cancelled order is rejected before it reaches the database.

**Order snapshots are immutable.** Editing a product's price or name later does not rewrite history: admin order detail shows the snapshotted name and unit price.

**Deletion is guarded.** A product referenced by any order line cannot be deleted (`409 PRODUCT_REFERENCED`, offer to hide it instead); a category with products cannot be deleted (`409 CATEGORY_IN_USE`). Foreign keys use `RESTRICT`, so the API's behaviour and the database's behaviour agree.

**KPIs mean what they say.** `total_sales` sums only `Completed` orders. `unique_customers` counts distinct normalised emails across all orders, including cancelled ones.

**Accounts are additive.** Guest checkout stays the default path. A signed-in checkout stores `user_id` on the order, which is what makes order history work. Sessions live in `user_sessions` keyed by the SHA-256 of the cookie token, so signing out (or changing the password) revokes them server-side. "Remember me" switches the cookie and row lifetime from 12 hours to 30 days. Password reset tokens are random, stored hashed, single-use, valid for 30 minutes, and resetting a password deletes every session for that user.

**Passwords are checked by rule, on both sides.** `src/shared/password.ts` holds the single rule set - at least 8 characters with a lowercase letter, an uppercase letter, a digit and a symbol - and both the Zod schema and the React form read it. The account and registration forms show a live strength meter, ask for the password twice, and only report "Passwords do not match." once the confirmation is at least as long as the password, so the message never fires on a half-typed field. Submit is never disabled: pressing it surfaces exactly which rule failed, which is friendlier than a dead button.

**International delivery is data, not a branch in the form.** `src/shared/countries.ts` lists 63 destination countries with their dial code, the minimum and maximum national-number length, and an example number. `src/shared/phone.ts` validates on digit count rather than on a per-country pattern and stores E.164 (`+14155550132`), which is what makes the number usable on a label later. Payment follows the destination: cash on delivery is Philippines-only, so a non-PH order that asks for it is rejected server-side with `422 PAYMENT_METHOD_UNAVAILABLE` and the checkout radio list only offers bank transfer.

**Reviews are immediate and computed in SQL.** Any visitor, signed in or not, can publish a review from the product page: `POST /api/store/products/:slug/reviews` takes an author name (2-80 characters), an integer star rating 1-5, a title (3-100) and a body (10-1500), validated by `reviewInputSchema` in `src/shared/schemas.ts`. The review is stored and shown at once, and the product's `ratingAverage`, `reviewCount` and five-star `distribution` are aggregated by the database query rather than cached in a column. An admin can delete any review from `/admin/reviews`. The seed adds 3 fictional sample reviews to 44 products (132 in total) so the storefront shows real averages out of the box; the README and Terms page both say those seeded reviews are demo content. The review form's five-star control (`StarRatingInput` in `src/client/components/StarRating.tsx`) is a native radio group styled like a Google Play rating: 44 px hit areas, outline stars that fill brass up to the hovered or focused star, arrow-key/Home/End selection and a visible focus ring, with the selected integer submitted as the rating.

**Promo codes are priced by the server, enforced by the database.** `src/shared/promo.ts` holds one pure `evaluatePromo` function used by both preview and order creation: a `percent` code takes `floor(subtotal * value / 100)` (capped at 90%), a `fixed` code takes `value` centavos, both respect `min_subtotal_centavos`, and the discount can never exceed `subtotal - 1` centavo. Codes are case-insensitive and stored uppercase. `POST /api/store/cart/preview` and `POST /api/store/orders` accept `promoCode`; an unknown code previews as a `promoError` message while the cart total stays intact, and an order naming an inactive, exhausted or below-minimum code returns `422 PROMO_INVALID` (or `409 PROMO_UNAVAILABLE`/`PROMO_EXHAUSTED` when it runs out mid-checkout). `redemption_count` is incremented in the same D1 batch that inserts the order, and `orders_promo_guard` plus a table `CHECK` make over-redemption impossible. Promo codes have no start/end date window - a deliberate scope limit. Seeded codes: `WELCOME10` (10% off, minimum PHP 1,000, public), `STUDY15` (15% off, minimum PHP 3,000, 100 uses, public), `DESK250` (PHP 250 off, minimum PHP 1,500, 200 uses, private). Admins manage them at `/admin/promos`.

**Variants price from the cheapest option, stock rolls up to the product.** Five seeded products (the graphite pencil set, kraft pocket notebook, felt desk mat, brass pen cup and cork tealight set) carry two options each, with a name and optional finish, colour, material, SKU, price, stock, image and active flag. The storefront price of a variant product is its cheapest active option (cards show "From"), its effective stock is the sum of active options, and the product page renders accessible radio options that update price, gallery, SKU and availability before Add to cart. The cart and order carry `variantId` plus a `variantName` snapshot, and `checked product_variants.stock` enforces the last unit. A variant line is rejected with `variant_required`/`variant_unavailable` when the option is missing or inactive.

**Bundles sell components as one kit.** Two seeded products are bundles: the Writer's Desk Set (rollerball pen, A5 dot-grid notebook, bookmark set) and the Starter Desk Kit (cork coaster set, cable keeper set, felt keyboard rest). A bundle has a fixed kit price; its availability is `min(floor(component stock / quantity))`, it cannot have variants, and each component must be an active, non-bundle, non-variant product. Ordering a bundle decrements every component's stock in the same D1 batch, and cancellation or a received return restores each component. The product page lists "What's inside" with the components and the saving versus buying separately.

**Customers can cancel and request returns without an account.** A signed-in customer uses `/api/account/orders/:orderNumber/cancel` and `/return`; a guest proves ownership with the order number and checkout email and uses `/api/store/orders/cancel` and `/return`. Cancelling is allowed while the order is `Pending` or `Confirmed` (the same statuses the admin can cancel from), records a customer timeline event, restores stock exactly once and writes an audit note. A return can be requested only on a `Completed` order; the customer picks one of five reasons and a 10-1000 character description. `order_returns` allows at most one open (`Requested`/`Approved`) return per order. Admins work the queue at `/admin/returns`: `Requested -> Approved|Declined`, `Approved -> Received`, and only the first move to `Received` restocks the order (simple, variant or bundle components) and decrements `units_sold`.

**Every order has a timeline; notes can be private or customer-visible.** `order_events` gets a `Pending` "Order placed." entry at checkout and one row per status change. An admin changing a status may add a note, and can add standalone notes from the order detail page with a "Visible to customer" checkbox. The admin detail and the storefront account, tracking and confirmation pages render the same timeline component; customer-facing surfaces filter to `is_customer_visible = 1`, so internal notes never leak.

**The admin overview is an operations board, not just six numbers.** `GET /api/admin/overview` keeps the six KPIs and adds a 14-day `salesSeries` (orders by Manila day, excluding `Cancelled`), a low-stock preview (`stock <= 5`, active products only, up to 5), the latest 5 `Pending` orders, and open/requested return counts. The client draws the series as an inline SVG bar-and-line chart with a text summary, an accessible `role="img"` label and a fallback daily table - no chart dependency. `GET /api/admin/orders` and `/products` accept `page` and `pageSize` (1-100, default 100) with their existing filters and return `{ items, total, page, pageSize, totalPages }`; the console requests 12 per page. `GET /api/admin/orders/export` and `/products/export` stream CSV with a UTF-8 BOM, RFC 4180 escaping and a formula-injection guard, honouring the current filters.

**Public reads are cached in three layers, private reads are never cached.** The browser keeps a small in-memory cache in `src/client/lib/api.ts` for the four public collections only (categories and promos for 30 seconds, the product list and a product detail for 15 seconds), coalesces duplicate requests and prefetches a product when its card is hovered or focused, so in-app navigation usually needs no network call. A successful catalogue-affecting write clears that cache and a `BroadcastChannel` tells other open tabs to drop theirs, while failed and non-catalogue writes keep it; never cached are auth, cart, account, order and admin responses. Behind it, `src/server/middleware/storefront-cache.ts` uses Cloudflare's Cache API for a 5-second shared, per-colo copy (`x-edge-cache: HIT|MISS`), and `src/server/lib/micro-cache.ts` keeps the original 5-second per-isolate cache with request coalescing (`x-cache`). Public JSON is sent with `Cache-Control: public, max-age=0, must-revalidate` so a reload checks with the Worker; `public/_headers` caches fingerprinted `/assets/*` for a year as immutable, product images for 30 days with a day of stale-while-revalidate, and forces `/` and `/index.html` to revalidate so a deploy is picked up immediately. Only successful 2xx catalogue-affecting writes purge the affected edge group after in-flight cache writes drain; failed, checkout and cart-preview writes leave caches intact, and cart preview and checkout always read D1 directly. The reasoning and the measured numbers are in the scalability section below.

**Order tracking is a two-factor lookup.** `POST /api/store/orders/track` requires the exact order number and the email used at checkout; either one alone returns `404 ORDER_NOT_FOUND`. The signed-in account route (`GET /api/account/orders/:orderNumber`) is scoped by `user_id` instead.

## Project structure

```
migrations/0001_init.sql        Schema, indexes and triggers
migrations/0002_accounts.sql    users, user_sessions, password_resets, orders.user_id
scripts/seed.ts                 Idempotent seed (catalog, reviews, promos, demo customer), local or remote
scripts/reset-db.ts             Wipes local D1 state, then re-migrate and re-seed
scripts/hash-password.ts        PBKDF2 hash generator for ADMIN_PASSWORD_HASH
migrations/0003_product_images.sql  product_images: one row per gallery view
migrations/0004_international.sql    orders.delivery_country, users.delivery_country, index
migrations/0005_reviews_promos.sql    reviews, promo_codes, products.units_sold, order discount columns and triggers
migrations/0006_variants_returns_ops.sql  variants, bundles, order_events, order_returns and the updated restock triggers
scripts/catalog-data.ts         The 88 base products: names, prices, stock, alt text (seed adds 10 variants and 2 bundles)
scripts/render-products.py      Renders the three gallery views per product to WebP
scripts/test-api.ts             239-check acceptance suite against a running dev server
scripts/load-test.ts            1,000 concurrent reads plus an oversell race against a running server
scripts/ui-check.mjs            Playwright sweep: 7 viewports, screenshots, console errors, overflow, iOS-zoom and touch-target checks
scripts/record-demo.mjs         Playwright screen recording of the walkthrough
scripts/assemble-video.mjs      Concatenates the recordings into docs/evidence/video/monodesk-demo.mp4
src/shared/                     money.ts, order-rules.ts, promo.ts, password.ts, phone.ts, countries.ts, schemas.ts, dto.ts (no dependencies)
src/server/index.ts             Worker entry: middleware, route mounts, error mapping
src/server/routes/              store.ts, admin.ts, auth.ts, account.ts - thin HTTP adapters
src/server/services/            catalog.ts, orders.ts, returns.ts, metrics.ts, accounts.ts, reviews.ts, promos.ts, mail.ts
src/server/db/                  schema.ts, client.ts
src/server/lib/                 errors, crypto, password, session, user-session, rate-limit, slug, time, http, micro-cache
src/server/middleware/          security.ts, storefront-cache.ts, admin-auth.ts, session.ts, db.ts
src/client/                     main.tsx, App.tsx, components/, lib/, pages/store/, pages/admin/
src/client/pages/admin/product-form.ts  Pure product form state, validation and payload builder
src/client/pages/store/checkout/use-checkout-promo.ts  Checkout promo quote/recheck hook
src/client/components/           ui.tsx, SiteHeader (profile/cart icons), icons.tsx, MapsLink.tsx, OrderTimeline.tsx, AdminSalesChart.tsx, admin.tsx (AdminPageSkeleton, AdminDetailSkeleton, LazyListFooter)
src/client/lib/                  api, auth, cart, format, use-lazy-list.ts, order-actions.ts
public/images/products/         264 rendered WebP images (88 products x 3 views, 1200x900, ~4-35 KB) plus 528 responsive -480/-800 variants
docs/evidence/                  screenshots, test log, video, sweep report
```

## Running it locally

Prerequisites: Node 20.19+ or 22.12+ (Vite's requirement; developed on Node 24), npm, and no global Wrangler install required.

```bash
npm install

# 1. secrets for local dev
cp .dev.vars.example .dev.vars
npm run hash:password -- "MonoDeskDemo2026"   # paste into ADMIN_PASSWORD_HASH
openssl rand -base64 32                       # paste into SESSION_SECRET

# 2. database
npm run db:migrate                            # applies migrations/ to local D1
npm run db:seed                               # 4 categories, 90 products (2 bundles, 10 variants), 3 promos, 132 reviews, 1 demo customer

# 3. dev server (Worker + Vite in one process, http://localhost:5173)
npm run dev
```

The dev server binds `localhost`; on some machines that resolves to `::1` only, so use `http://localhost:5173` rather than `127.0.0.1`.

Other scripts:

```bash
npm run typecheck        # tsc over the worker and client configs
npm run build            # production build to dist/
npm run preview          # preview the built app
npm run deploy           # build + wrangler deploy

npm run db:migrate:remote   # apply migrations to the remote D1
npm run db:seed:remote      # seed the remote D1
npm run test:api            # 239 acceptance checks against the running dev server
npm run test:cart           # 66 cart rules, purchase state and cross-tab sync checks
npm run test:cache          # 43 edge-cache and invalidation-policy checks
npm run test:load           # 1,000 concurrent reads and an oversell race
npm run test:ui             # screenshots plus console/overflow audit (Playwright)
npm run images:responsive   # rebuild the 480/800 px WebP variants
npm run format              # Prettier over src and scripts
npm run format:check        # verify formatting without writing
npm run lint                # oxlint over src and scripts
npm run evidence:video      # records the demo walkthrough (desktop + mobile)
npm run evidence:mp4        # assembles those recordings into the demo MP4
```

Playwright needs a browser once: `PLAYWRIGHT_BROWSERS_PATH=.cache/pw npx playwright install chromium` - the package scripts hardcode that browser path.

If `~/.npm` or `~/.config` is read-only (some sandboxes), set `npm_config_cache`, `XDG_CONFIG_HOME` and `WRANGLER_LOG_PATH` inside the project, as the test scripts already do.

## Environment variables

Secrets live in `.dev.vars` locally (git-ignored) and in `wrangler secret put` in production. `.dev.vars.example` documents every key.

| Variable              | Purpose                                                  | Notes                                                                |
| --------------------- | -------------------------------------------------------- | -------------------------------------------------------------------- |
| `ADMIN_EMAIL`         | The single admin account                                 | Compared to the session payload                                      |
| `ADMIN_PASSWORD_HASH` | PBKDF2 string `pbkdf2-sha256$iterations$saltB64$hashB64` | 100,000 iterations, 256-bit output                                   |
| `SESSION_SECRET`      | HMAC-SHA256 key for the admin cookie                     | 32+ random bytes, base64                                             |
| `APP_ENV`             | `development` or `production`                            | In production the forgot-password response never echoes a reset link |
| `APP_ORIGIN`          | Public origin, e.g. `https://monodesk.example`           | Used to build reset links                                            |
| `RESEND_API_KEY`      | Optional Resend key                                      | When present (with `MAIL_FROM`) reset emails are actually sent       |
| `MAIL_FROM`           | Optional From address                                    | e.g. `MonoDesk <hello@monodesk.ph>`                                  |

Rate limiting uses Cloudflare's rate-limit bindings declared in `wrangler.jsonc` (`LOGIN_RATE_LIMITER`, `AUTH_RATE_LIMITER`, `ORDER_RATE_LIMITER`) - no extra secret required. D1 is bound as `DB` in the same file.

These values are already set as Worker secrets on the live deployment. Locally they come from `.dev.vars`.

## Seed data

`npm run db:seed` is idempotent (`ON CONFLICT (slug) DO UPDATE` for catalog rows that refreshes metadata but preserves live stock, an upsert for the demo user, insert-only for sample reviews and promo codes) and inserts:

- **4 categories:** Desk Accessories, Writing Tools, Paper Goods, Lighting.
- **90 products** across four shelves (29 desk accessories, 24 writing tools, 21 paper goods, 16 lighting): the 88 base products plus two bundles, each with three rendered gallery views, alt text, a description and a price in centavos.
- **1 inactive product:** Oak Pen Tray (hidden from the storefront, visible in the admin console).
- **10 variants on 5 products:** two options each for the graphite pencil set, kraft pocket notebook, felt desk mat, brass pen cup and cork tealight set. Variant stock is preserved on re-seed (only metadata and price are refreshed).
- **2 bundles:** the Writer's Desk Set (rollerball pen + A5 dot-grid notebook + bookmark set, PHP 749.00) and the Starter Desk Kit (cork coaster set + cable keeper set + felt keyboard rest, PHP 1,590.00). The bundles reuse component photographs and their `bundle_items` rows are refreshed on every seed.
- **Re-seeding preserves inventory.** Base-product stock is no longer overwritten on conflict, so real orders and live stock survive a re-seed; the seed only inserts the starting stock for a new row. Starting `units_sold` is also set on insert only.
- **Re-seeding refreshes the demo customer.** The account row is upserted, so a password-policy change can rotate the demo hash without a manual `DELETE`.
- **1 active product with zero stock:** Walnut Monitor Riser - it lists on the storefront, cannot be added to the cart, and produces an `out_of_stock` preview issue.
- **A photo gallery per product:** the product page shows a thumbnail strip (arrow-key navigable, ARIA labelled), a "1 / 3" counter and a distinct `alt` for every view; the admin form edits the set as one URL per line, cover first.
- **1 customer account:** `qa.customer@monodesk.demo` (see demo credentials) with saved contact details.
- **3 promo codes:** `WELCOME10`, `STUDY15` and the private `DESK250` (details in the promo paragraph above).
- **132 fictional sample reviews:** 3 on each of 44 products, spread across all five demo reviewers and all four shelves, so ratings, star distributions and "sold" badges are populated. They are clearly demo content, not real opinions, and any of them can be deleted in `/admin/reviews`.
- **Sold counts:** the seed sets a starting `units_sold` on insert only; real orders add to it and a cancellation or received return puts it back.

That spread is deliberate: it gives the storefront, the cart, the account area and the admin console each something real to show.

## Resetting the database

```bash
npm run db:reset     # deletes .wrangler/state/v3/d1, re-applies migrations, re-seeds
```

The script refuses to run unless it is deleting inside this project's `.wrangler` directory.

For a deployed database, delete the rows with `wrangler d1 execute monodesk-db --remote` and seed again.

## Deployment

The live instance runs at <https://monodesk.flowcheck.workers.dev>, Worker name `monodesk`, on the account that owns the D1 database (region APAC). It was built from this repository with `npm run deploy` and runs Worker version `1c7e4155-5dcc-4383-b1e6-aa39a2982a22`; the current local cleanup pass has not been deployed.

```bash
npx wrangler d1 create monodesk-db          # once: prints the database_id for wrangler.jsonc
npm run db:migrate:remote                   # 0001_init through 0006_variants_returns_ops
npm run db:seed:remote                      # 4 categories, 90 products (2 bundles, 10 variants), 3 promos, 132 reviews, demo customer
printf '%s' "$ADMIN_EMAIL"          | npx wrangler secret put ADMIN_EMAIL
printf '%s' "$ADMIN_PASSWORD_HASH"  | npx wrangler secret put ADMIN_PASSWORD_HASH
printf '%s' "$SESSION_SECRET"       | npx wrangler secret put SESSION_SECRET
npm run deploy                              # vite build + wrangler deploy
```

Two details worth knowing:

- Static assets are served by the assets layer rather than by the Worker, so the security headers for HTML, CSS, JS and images come from `public/_headers`; `/api/*` responses get the same headers from `src/server/middleware/security.ts`. Both were verified on the live origin.
- `wrangler secret put` stores stdin verbatim, so the values are piped through `printf '%s'` - a trailing newline, or the quotes used in `.dev.vars`, would silently break the password comparison.

Post-deploy checks against the live origin (full transcript in `docs/evidence/test-log.txt`):

```
GET  /                                         200 text/html, CSP, X-Frame-Options DENY, Referrer-Policy, HSTS
GET  /api/health                               200 {"ok":true,"service":"monodesk"}
GET  /api/store/products                   200, 89 active (90 minus the inactive Oak Pen Tray), variants and bundles included, rating/sold fields
GET  /api/store/products?q=pen&sort=price_asc  200, 26 results, cheapest first
GET  /api/store/products/brass-task-lamp       200, 3 gallery views, 3 related products, reviews summary
GET  /api/store/products/felt-desk-mat-charcoal 200, 2 variants (Charcoal, Forest), stock 22, price from PHP 1,290.00
GET  /api/store/products/writers-desk-set      200, bundle, 3 components, price PHP 749.00, stock 27
GET  /images/products/brass-task-lamp-1.webp   200 image/webp, 11.9 KB
GET  /api/store/promos                         200, WELCOME10 + STUDY15 (private DESK250 omitted)
POST /api/store/cart/preview (WELCOME10)       200, 475000 - 47500 = 427500 centavos
POST /api/store/products/brass-task-lamp/reviews 201, summary count moves; admin DELETE 200
POST /api/admin/login (correct password)       200, HttpOnly + Secure + Path=/api/admin cookie
POST /api/admin/login (wrong password)         401 INVALID_CREDENTIALS
GET  /api/admin/overview                       200, totalProducts 90, salesSeries 14 days, lowStockCount 4, openReturns 0
GET  /api/admin/products?page=1&pageSize=5     200, total 90, totalPages 18
GET  /api/admin/orders                         200, total 1 (the genuine order)
GET  /api/admin/orders/export                  200 text/csv, UTF-8 BOM, attachment, 504 bytes
GET  /api/admin/products/export                200 text/csv, UTF-8 BOM, attachment, 9,930 bytes
POST /api/store/orders (WELCOME10)             201, subtotal 475000, discount 47500, total 427500
POST /api/store/orders (variant)               201 variant line; guest cancel 200 restores variant stock and units_sold
POST /api/store/orders (US + Cash on Delivery) 422 PAYMENT_METHOD_UNAVAILABLE
PATCH /api/admin/orders/:id/status -> Cancelled 200, stock and units_sold restored
POST /api/store/orders (cross-origin Origin)   403 CROSS_ORIGIN_BLOCKED
GET  /api/nope                                 404 NOT_FOUND
```

The probe orders and probe review created by earlier checks were cancelled/deleted, the WELCOME10 redemption count was reset, and the remote database holds 90 products (88 base products plus 2 bundles), 10 variants on 5 products, 6 bundle items, 266 product_images (264 base product photographs plus 2 bundle gallery rows), 133 reviews (the 132 seeded demo reviews plus one later customer review), 3 promo codes and one genuine order (ORD-20261214-ABS9), which the shop owner has since accepted and is now Confirmed. The release verification created a variant order and cancelled it from guest tracking, which restored variant stock and units_sold, then deleted the probe order; no probe data remains. Captures of the deployed origin - including the variant and bundle pages, the admin overview with its alerts and 14-day sales chart, admin products with pagination and CSV export, admin returns, the admin order detail with its timeline and map link, the redesigned account page, the checkout/confirmation pages and the mobile/tablet responsive shell at 390, 768 and 1024 px (open menu, desktop header, checkout payment grid and admin card lists) - are in `docs/evidence/live/`.

## Demo credentials

**Customer account** (works at `/login`):

```
Email:    qa.customer@monodesk.demo
Password: DeskCustomer2026!
```

Registration, "remember me", forgot password and password reset are all real flows. When `APP_ENV=development` and no mail provider is configured (`RESEND_API_KEY` and `MAIL_FROM` are not both set), the reset flow cannot send email, so `POST /api/auth/forgot` returns the reset link in the response and the UI shows it as a "Local development link". With both configured, the link is emailed instead and never returned to the browser.

**Admin console** at `/admin` (the footer link was removed on request, the route still works). The sign-in page itself does not display these credentials:

```
Email:    admin@monodesk.demo
Password: MonoDeskDemo2026
```

Admin login is **simulated for the assessment** - a single operator account, no roles and no invitation flow; it is not suitable for production. The login page says so in a visible notice. All demo values live in `.dev.vars` (git-ignored) and the seed script, exactly like a real deployment's secrets would.

## Routes

| Area             | Routes                                                                                                                                                                                   |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Storefront       | `/`, `/products`, `/products/:slug`, `/cart`, `/checkout`, `/order/:orderNumber`                                                                                                         |
| Customer account | `/login`, `/register`, `/forgot-password`, `/reset-password`, `/account`, `/track-order`                                                                                                 |
| Content          | `/terms`, `/support/:slug` (shipping-returns, product-care, contact), `/studio/:slug` (our-studio, materials, sustainability, careers)                                                   |
| Admin console    | `/admin/login`, `/admin/overview`, `/admin/products`, `/admin/categories`, `/admin/orders`, `/admin/orders/:id`, `/admin/returns`, `/admin/customers`, `/admin/promos`, `/admin/reviews` |

The admin console lives under `/admin`; `/admin` and every child route redirect to the sign-in page without a valid admin session cookie. Unknown paths render the Not found page inside the storefront shell.

## API reference

All endpoints are JSON. Errors share one shape: `{ "error": { "code", "message", "details"? } }`.

### Store

| Method | Path                                | Notes                                                                                                                                                                                                                                                                                                                               |
| ------ | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/store/categories`             | With active product counts                                                                                                                                                                                                                                                                                                          |
| GET    | `/api/store/products`               | `?q=&category=&sort=price_asc                                                                                                                                                                                                                                                                                                       | price_desc`- active products only, all filters combine in one query; each row carries`ratingAverage`, `reviewCount`, `soldCount`, `isBundle`, `hasVariants`, effective variant price/stock and (for bundles) derived stock |
| GET    | `/api/store/promos`                 | Public, active promo codes with description, kind, value and minimum subtotal                                                                                                                                                                                                                                                       |
| GET    | `/api/store/products/:slug`         | Product with its active `variants` or bundle `bundleItems`, its reviews summary and newest 12 reviews, plus up to 3 related active products from the same category                                                                                                                                                                  |
| POST   | `/api/store/products/:slug/reviews` | Publishes a review immediately (`authorName`, `rating` 1-5, `title`, `body`); rate limited; `404` for an unknown product                                                                                                                                                                                                            |
| POST   | `/api/store/cart/preview`           | Merges duplicates by product and variant, re-checks stock/active/price, returns per-line issues (`variant_required`, `variant_unavailable`, `bundle_unavailable`); optional `promoCode` returns `discountCentavos`, `totalCentavos`, `promo` and a human `promoError`                                                               |
| POST   | `/api/store/orders`                 | Creates the order atomically; `409` with `details.changes` when the cart moved. Takes `deliveryCountry` (default `PH`; non-PH with cash on delivery gets `422 PAYMENT_METHOD_UNAVAILABLE`) and optional `promoCode` (invalid code `422 PROMO_INVALID`; a code that runs out mid-checkout `409 PROMO_UNAVAILABLE`/`PROMO_EXHAUSTED`) |
| POST   | `/api/store/orders/track`           | `{orderNumber, email}`; `404` unless both match; the response includes `events`, `latestReturn`, `canCancel` and `canReturnRequest`                                                                                                                                                                                                 |
| POST   | `/api/store/orders/cancel`          | Guest cancellation `{orderNumber, email}`; only `Pending`/`Confirmed`, rate limited, restores stock once                                                                                                                                                                                                                            |
| POST   | `/api/store/orders/return`          | Guest return request `{orderNumber, email, reason, details}`; only a `Completed` order, one open return, returns `201 {return, order}`                                                                                                                                                                                              |
| GET    | `/api/health`                       | Liveness for the test harness                                                                                                                                                                                                                                                                                                       |

### Customer accounts

| Method | Path                                      | Notes                                                                                                                                                   |
| ------ | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/api/auth/register`                      | `201` with the session cookie set; `409 EMAIL_TAKEN` on a duplicate; `400` when the password misses a rule or the number does not fit its country       |
| POST   | `/api/auth/login`                         | `{email, password, remember}`; rate limited per IP                                                                                                      |
| POST   | `/api/auth/logout`                        | Deletes the session row and clears the cookie                                                                                                           |
| GET    | `/api/auth/me`                            | `200 {user}` or `200 {user: null}` - never a 401 on page load                                                                                           |
| PATCH  | `/api/auth/profile`                       | Name, contact number (stored E.164), delivery country and address                                                                                       |
| POST   | `/api/auth/password`                      | Change password; requires the current one, revokes other sessions                                                                                       |
| POST   | `/api/auth/forgot`                        | Always `200`; returns `resetUrl` only when `APP_ENV=development` and no mail provider is configured (`RESEND_API_KEY` and `MAIL_FROM` are not both set) |
| POST   | `/api/auth/reset`                         | `{token, password}`; single-use, 30 minutes                                                                                                             |
| GET    | `/api/account/orders`                     | The signed-in customer's orders, newest first                                                                                                           |
| GET    | `/api/account/orders/:orderNumber`        | One order, scoped by `user_id`, with timeline events and return state                                                                                   |
| POST   | `/api/account/orders/:orderNumber/cancel` | Cancels the signed-in customer's own `Pending`/`Confirmed` order                                                                                        |
| POST   | `/api/account/orders/:orderNumber/return` | Requests a return for the customer's own `Completed` order (`reason`, `details`)                                                                        |

### Admin (all require the session cookie except login)

| Method           | Path                           | Notes                                                                                                                                                                                                        |
| ---------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| POST             | `/api/admin/login`             | Sets the HttpOnly cookie; `Path=/api/admin`, `SameSite=Lax`, 4h                                                                                                                                              |
| POST             | `/api/admin/logout`            | Clears the cookie                                                                                                                                                                                            |
| GET              | `/api/admin/me`                | Session probe used by the console shell                                                                                                                                                                      |
| GET              | `/api/admin/overview`          | Six KPIs plus a 14-day `salesSeries`, low-stock preview (`stock <= 5`), latest 5 pending orders, open/requested return counts                                                                                |
| GET/POST         | `/api/admin/products`          | Paginated list (`page`, `pageSize` 1-100, `?q=&categoryId=&status=&lowStock=1`) returning `{products, categories, total, page, pageSize, totalPages}`; create with `isBundle`, `variants[]`, `bundleItems[]` |
| GET              | `/api/admin/product-options`   | Active non-bundle, non-variant products for the bundle picker                                                                                                                                                |
| GET              | `/api/admin/products/export`   | CSV of every filtered product (BOM, RFC 4180 escaping, formula guard, `Content-Disposition`)                                                                                                                 |
| GET/PATCH/DELETE | `/api/admin/products/:id`      | Update (variants reconciled by id, bundle items replaced); delete blocked while referenced by order items, a bundle or a variant order                                                                       |
| GET/POST         | `/api/admin/categories`        | List with product counts; create (409 on case-insensitive duplicate)                                                                                                                                         |
| PATCH/DELETE     | `/api/admin/categories/:id`    | Rename; delete blocked while products are assigned                                                                                                                                                           |
| GET              | `/api/admin/orders`            | Paginated list (`page`, `pageSize` 1-100, `?q=&status=`) with item counts and phase totals; newest first                                                                                                     |
| GET              | `/api/admin/orders/export`     | CSV of every filtered order with items, totals, discount, promo code and delivery address                                                                                                                    |
| GET              | `/api/admin/orders/:id`        | Items (incl. `variantName`), customer, `availableStatuses`, full timeline with internal notes, latest return                                                                                                 |
| PATCH            | `/api/admin/orders/:id/status` | Status machine plus optional `note` appended to the timeline; `409` on illegal transitions; restock on cancel                                                                                                |
| POST             | `/api/admin/orders/:id/notes`  | Adds a timeline note with `isCustomerVisible` (customer-visible or internal)                                                                                                                                 |
| GET              | `/api/admin/returns`           | Return requests (`?status=Requested                                                                                                                                                                          | Approved                                                                        | Declined | Received`) with order, customer, total and item count |
| GET/PATCH        | `/api/admin/returns/:id`       | One request; advance `Requested -> Approved                                                                                                                                                                  | Declined`, `Approved -> Received`(one-time restock) with an optional`adminNote` |
| GET              | `/api/admin/customers`         | Grouped by normalised email, latest contact details, order count, completed value                                                                                                                            |
| GET/DELETE       | `/api/admin/reviews`           | Newest reviews with product name and slug; delete a review                                                                                                                                                   |
| GET/POST         | `/api/admin/promos`            | List every promo code; create one (`409 PROMO_CODE_TAKEN` on a duplicate code)                                                                                                                               |
| PATCH/DELETE     | `/api/admin/promos/:id`        | Edit or delete a promo code; merging an edit can lower a cap only to the current redemption count or above                                                                                                   |

## Testing and evidence

**API acceptance suite - `npm run test:api`, 239 checks, all passing.**

```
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
Accounts               register/login/logout, duplicate email 409, weak password 400, profile update,
                       remember-me 30 day cookie, reset flow single-use, session dead after logout
Reviews                create 201, summary count/distribution moves, invalid 400, unknown 404, admin delete
Promos                 public list, preview percent/fixed/minimum/unknown, order discount stored, redemption
                       increment, exhausted/inactive/invalid 422/409, admin CRUD guards
Tracking               matching details 200, wrong email 404, another customer 404
Variants & bundles     cheapest active variant price, variant order and cancel stock/units_sold, bundle component stock and restore, bundle unavailable, admin variant/bundle CRUD and validation, product-options
Self-service           signed-in and guest cancellation, return request eligibility/reasons, one open return, Requested/Approved/Declined/Received lifecycle, one-time restock and units_sold restore, wrong email rejected
Timeline & notes       Pending placed event, admin status notes, private notes hidden from customer surfaces, customer-visible notes shown, guest and account filtering
Admin operations       overview series/alerts/returns fields, order and product pagination, filters, CSV export headers/BOM/escaping, product export
Security               cross-origin POST 403, 429 with retry-after on brute force, JSON 404, CSP/XFO headers
Public cache policy    public responses revalidate in the browser, edge MISS then HIT with the same body,
                        security headers on both, 404/private/auth/admin responses no-store
```

**UI sweep - `npm run test:ui`.** Drives real Chromium at seven viewports - 360x780, 390x844, 430x932, 768x1024, 834x1112, 1024x768 and 1280x900 - across 24 routes at every width, plus desktop-only checks for the signed-in account page and the order flow, then asserts per page: zero console errors, zero uncaught page errors, no horizontal overflow, no controls clipped outside the viewport, one `h1`, and on phones that no text field computes below 16 px (the iOS focus-zoom threshold) and no tap target is under 44 px. It registers a customer with a mismatched confirmation, checks the strength meter, registers a US and a GB phone number and confirms both are stored as E.164, walks a real purchase (product -> cart -> checkout -> confirmation), verifies checkout pre-fill from the saved profile, places an international order and confirms only Bank Transfer is offered, tracks the guest order on `/track-order`, signs in to the console, applies a valid and an invalid promo code at checkout (WELCOME10 shows a PHP 475.00 discount and a PHP 4,275.00 total), and publishes a review that it then confirms is stored and removes from the admin API. It also checks the profile and cart icons in the header at every width, the Google Maps link on checkout, confirmation, the account page and the admin order detail, the admin orders loading skeleton under a delayed API response, and accepts the fresh order with the row-level Accept order button (status read back as Confirmed). After accepting, it drives the order through Preparing/Shipped/Completed with a customer-visible note, requests a return from guest tracking (Damaged or defective), approves it and marks it Received in `/admin/returns`, then checks the resulting Completed admin detail with its 5-entry timeline, private note and return history. It exercises a variant product (two radio options, primary action labelled Choose an option and disabled with a hint until a choice, then Add to cart, variant line in the cart), a bundle product ("What's inside", 3 components, bundle line in the cart), the admin overview's 3 alert cards, links, 14-bar sales chart and accessible label, product pagination to page 2, order/product CSV export links, order filter, and the Returns filter tabs. It cancels a second guest order from tracking. The account page is audited at desktop width only (1280 px), including its delivery, password, help and order-history cards. The assessment pass adds assertions that every product card shows a View details link and its purchase action (Add to cart, Choose options or Out of stock, depending on the product), that the admin login page states the login is simulated and not suitable for production, that the six Overview labels are present, that the confirmation page shows Order summary, Delivery details and What happens next without claiming an email is on its way, that Track an order explains what the page can do and renders the order progress and timeline, that admin order rows include the Payment column, and that deleting a product referenced by an order offers Mark inactive instead. A listing-card purchase check adds Brass Task Lamp from the catalogue and asserts the card's status feedback, the persisted cart line and the header count. Last run: 172 audited pages at seven widths, 79 screenshot files (72 from the 24 routes at 390, 768 and 1280 px plus 7 desktop-only captures), 0 console errors, 0 page errors, 0 non-navigation failed requests, no layout issues, 0 fields under 16 px and 0 tap targets under 44 px on a phone, violations: none. The final responsive assertions also require the 1024 px+ header nav to stay on one line without overflow, the opened mobile menu to be scrollable, the footer to use exactly 2/3/4 columns, product card actions to stack below xl, the admin mobile nav to form two rows below 768 px, and no interactive control to be clipped at the viewport edge on any audited route.

**Responsive polish.** The storefront header collapses to a scrollable menu below 1024 px instead of squeezing the desktop nav, and the footer groups its link columns instead of one long stack: 2 columns on phones, 3 from `sm`, and 4 from `lg`. Product cards share a bottom-pinned footer and stack View details above their purchase action below xl (Add to cart for simple products, Choose options or Out of stock for variants); the catalogue shows a single visible sort control; the review column hides the duplicate no-reviews empty state under 1024 px so it leaves no blank row; and checkout uses one payment column on phones, two from `sm` through small laptops, and three from `xl` (domestic orders show three methods). On the console, below 768 px a sticky top bar holds the brand and a hamburger that opens the two-row grid of all eight sections with its compact account bar; the bar stays pinned while scrolling and the 768 px+ sidebar is unchanged. Admin list tables (products, categories, promos, orders and customers) use their stacked card layout below xl so row actions stay on screen at tablet and small-laptop widths; 1280 px and wider use the tables. The sweep asserts the header mode and single-line desktop nav, exact footer columns, menu links and scrollability, one sort control and aligned card action rows, card-action stacking below xl, no duplicate review empty state at 390/768 px, payment rows of 3/2/1 (with cards at least 160 px wide), and, below md, the sticky admin bar (pinned after scrolling) with a labelled hamburger that opens the two-row grid of all eight sections inside the viewport with no overflow, closes on Escape with focus returned, and closes on navigation.

**Assessment polish.** The order confirmation page now has the order summary, delivery details, a three-step "What happens next" section and the timeline. Track an order uses a two-column layout with the form, what-you-can-do guidance and order-number help, and renders the progress steps, timeline and management controls after tracking. Admin order rows include the payment method, product cards expose View details and the product's purchase action, the admin sign-in is labelled simulated and not for production, and a delete blocked by existing orders offers Mark inactive.

**Manual testing.** `docs/manual-testing.md` explains the method step by step - precondition, steps, expected result, actual result, pass/fail, evidence - and gives a walkthrough for each of the ten acceptance checks using the seeded catalogue. `docs/evidence/acceptance-test-log.md` records the result of those checks for this submission.

**Performance and ratings.** The review form's star control (`StarRatingInput`) is a native five-radio picker with 44 px hit areas, outline stars that fill brass up to the hovered or focused star, arrow-key/Home/End selection and a visible focus ring. The live probe at 390, 768 and 1280 px confirmed the default 5, hover fills 3, click selects 2, ArrowRight selects 3 and the focus ring, with zero console errors. Public reads are cached in three layers - a 5 s edge Cache API entry per colo (`x-edge-cache`), a 5 s / 200-entry per-isolate micro-cache (`x-cache`), and a browser memory cache (categories and promos 30 s, catalogue list/detail 15 s, single-flight, cleared only after successful catalogue-affecting writes and broadcast to other tabs) - while product detail is prefetched on card hover/focus, and visible cards (up to six on the catalogue page) idle-prefetch their detail for touch and keyboard users; an expired cached list paints immediately while a normal request revalidates. Hashed assets are immutable for a year, product images cache for 30 days with stale-while-revalidate, and the HTML shell revalidates; private and admin routes stay `no-store`. Against the deployed origin on 2026-12-15, cached in-app navigation took 32-97 ms with no list, category, promo or auth requests (home to catalogue 32 ms, back 76 ms, product opened after hover prefetch 59 ms, product to home 42 ms, repeat home to catalogue 66 ms and products to home 97 ms); a first catalogue-to-product click before the four background detail prefetches finished took 318 ms. After the idle-prefetch window, a no-hover product open took 66 ms on desktop and 104 ms through a mobile tap, both with no detail request. A 900 ms delayed catalogue revalidation still painted the cached list in 24 ms and returned at 1,134 ms. A warm full reload took 983 ms with its store reads served from the edge cache; a cold full load still took 1,690 ms because it is network- and startup-bound. A second post-sweep run of the same probes under heavier shared-host and network load measured home to catalogue 40 ms, the hover-prefetched product 59 ms, back 85 ms, product to home 44 ms, repeat catalogue 64 ms and home 113 ms, no-hover desktop 40 ms and mobile tap 116 ms, stale list paint 41 ms with the delayed revalidation returning at 1,172 ms, warm reload 1,425 ms and cold load 3,077 ms; its first catalogue-to-product click before the idle prefetches finished took 1,140 ms (four detail requests). Those differences between the two probes are runtime variance, not a behavioral change. The 304 image rows in a Fast 3G DevTools trace are conditional revalidations bounded by the 562.5 ms throttled round-trip time, not server latency. The section 15 local dev measurements were 981 ms cold, 853 ms warm, 35-101 ms cached in-app navigation, 63 ms after hover prefetch, 98/75 ms mobile-tap/desktop no-hover opens and a 27 ms stale paint before a 900 ms delayed revalidation. The local numbers, cache headers, invalidation, cross-tab, image-cache and prefetch/stale checks are in `rating-picker-probe.log`, `performance-probe.log`, `cache-invalidation-probe.log`, `cross-tab-cache-probe.log`, `prefetch-stale-probe.log`, `image-cache-probe.json` and `image-revalidate-probe.json`; the live runs are in `live-rating-performance.log`, `live-prefetch-stale-probe.log` and `live-image-cart-probe.log`, and every result is transcribed in test-log sections 15, 16 and 17 (section 14 covers the earlier rating and caching pass).

**Storefront performance, cart feedback and readability pass.** Route-level splitting keeps Home, catalogue and product pages in the entry bundle while Cart, Checkout, Account, Track an order, Confirmation, Login and the admin console load on demand: the entry script fell from 431.81 kB raw / 128.71 kB gzip to 347.29 kB / 107.58 kB gzip. The 264 product photographs now ship with 480 px and 800 px WebP variants (528 derived files, 2.69 MB) built by `npm run images:responsive`; a shared `ProductImage` emits `srcset`/`sizes` so cards, the home hero, gallery, bundle rows and cart choose a display-appropriate file, with lazy loading below the fold and high fetch priority on the hero and main image. Add to cart now returns a typed result: the cart clamps to sellable stock, reports full/unavailable/out-of-stock outcomes, shows an inline status message with a View cart link, and stays in sync across tabs through a `storage` listener; the variant page's primary action reads Choose an option (disabled with an explanatory hint) until a valid option is selected, and related-product cards use the real stock cap. Caching was narrowed to effective work: the browser cache clears and notifies other tabs only after a successful catalogue-affecting write, the edge layer purges only the affected catalog/products/promos group (order creation purges products and promos, customer cancellation included), HEAD is read-only, failed and private responses stay no-store, and the micro-cache carries an epoch so a pre-purge producer cannot repopulate a purged key; storefront availability treats inactive variants as absent and cart preview ignores them. Shared cart/DTO helpers replace the duplicated line builders, `ProductReviewsSection`, `ProductImage`, `useStoreCategories` and the auth state machine (loading/authenticated/anonymous/unavailable plus retry) split entangled UI, order preview/write helpers split long transactions, the checkout promo recheck reports its failure and removes a stale quote, and Prettier plus oxlint are configured (`format`, `format:check`, `lint`). Verification is in test-log section 16: test-cart 66/66, test-cache 43/43, the 230-check API suite as of that pass (now 239), a cart UI probe (listing add, stock cap, full cart, variant, bundle, cross-tab), an auth-outage probe, and the 172-page UI sweep; live results are in `live-image-cart-probe.log`.

**Full-codebase quality sweep.** A follow-up pass across every server, shared, storefront, admin, script and config module applied the same standards end to end. Boundary validation now shares the product, variant, promo and order limits, phone normalization and return eligibility in `src/shared`; password reset consumes its token, changes the password and revokes sessions in one guarded D1 batch; order status plus its timeline event and the product/variant/bundle writes are atomic, with the timeline insert tied to the same batch's update so a same-millisecond collision cannot leave a duplicate event; catalogue writes are prevalidated and scoped unique errors are translated, while admin lists move filters, count and pagination into SQL; catalogue mutations purge only their affected cache group after a race-safe drain and a failed purge is logged without failing the write. The client got a full auth state machine (including an explicit unavailable state with retry), failed sign-out and promo reconditions that surface safe errors, best-effort order handoff, per-key store-cache eviction, an account page split into profile, password and order sections, shared admin list/pagination and return badges, and a shared `order-lookup` module for guest order matching. Tooling: `npm run typecheck` now covers `tsconfig.node.json`, `ui-check` fails on console errors, page errors, non-navigation failed requests or violations, `test:api` retries rate-limited setup calls, `load-test` validates its numeric arguments, `hash-password` reuses the server hasher and the obsolete image fetcher was removed; Prettier and oxlint remain the formatters. Verified in test-log section 17: typecheck, oxlint 0/0, Prettier, `test:cart` 66/66, `test:cache` 43/43, API 235/235, the 172-page/79-screenshot UI sweep with 0 errors, local cart/auth probes and the load/oversell race. This refactor did not add catalogue pagination, a Service Worker or responsive admin images; the entry bundle is 354.84 kB raw / 109.73 kB gzip.

**Admin navigation performance - `docs/evidence/admin-nav-performance.json`.** A Playwright run against the deployed origin clicked through all eight admin sections (before the Returns section was added it was seven; the navigation timings cover the same shell) before and after the shell fix. Before: 379-1,040 ms to render the section heading, 1-2 `/api/admin/me` calls and repeated section APIs on every click. After: 65-134 ms, zero `/api/admin/me` calls and one section request per click (two for Overview). The method and raw timings are in the JSON; the summary is in `test-log.txt` section 8.

**Evidence folder - `docs/evidence/`:**

- `acceptance-test-log.md` - Pass/Fail/Not tested result for each of the ten assessment checks, with its evidence.
- `api-test-log.txt` - full output of the last passing suite (239/239).
- `cart-test-log.txt` and `cache-test-log.txt` - the pure cart/purchase-state/cross-tab checks (66/66) and the edge-cache/invalidation-policy checks (43/43).
- `load-test-log.txt` - the last load run: 1,000 concurrent reads and the oversell race.
- `rating-picker-probe.log`, `performance-probe.log`, `cache-invalidation-probe.log`, `cross-tab-cache-probe.log`, `prefetch-stale-probe.log`, `cart-ui-probe.log`, `auth-unavailable-probe.log`, `admin-nav-probe.log`, `live-admin-nav-probe.log`, `live-admin-products-probe.log`, `live-rating-performance.log`, `live-prefetch-stale-probe.log`, `live-image-cart-probe.log`, `admin-product-form-probe.log`, `image-cache-probe.json` and `image-revalidate-probe.json` - the local and live measurements behind the rating picker, layered caching, idle prefetch, stale initial paint, add-to-cart feedback, the account-outage retry, responsive images, the image-revalidation diagnosis, the live admin Out of Stock filter and the cleanup-pass admin product form smoke, transcribed in test-log sections 14, 15, 16, 17, 18, 19 and 21.
- `ui-report.json` and `test-log.txt` - the UI sweep summary (including the responsive shell, filter, review, add-to-cart, payment, admin hamburger/sticky-bar, admin out-of-stock filter/label and admin-nav checks, plus console/page/request failure counts) and the verification transcript.
- `screenshots/` - 79 captures: 24 routes at 390, 768 and 1280 px (72) plus 7 desktop-only captures (account, cart-after-add, checkout-prefilled, order-confirmation, order-confirmation-international, track-order-result, admin-orders-1); only `1280-account.png` exists for the account page. Also includes the variant/bundle pages, admin returns, the timeline/return flow and the pagination/export controls.
- `video/monodesk-demo.mp4` - the recorded walkthrough (a desktop pass and a mobile pass), assembled into one 4 min 20 s MP4. It was recorded on 18 December 2026 with the current UI: catalogue search/filter/sort, variant options, a bundle, the server-recalculated cart, account sign-in, pre-filled checkout and confirmation, order history and guest tracking, the admin KPI dashboard, a product price/stock edit reflected on the storefront, order acceptance, the customer list and the responsive hamburger menus. The price edit is restored at the end so the seed data is unchanged; `npm run evidence:video` re-records both passes against a local dev server and `npm run evidence:mp4` assembles them.
- `admin-nav-performance.json` - live before/after admin section-switch timings (login, heading render, total and `/api/admin/me` count per click).
- `live/` - 64 captures of the deployed origin (including the variant and bundle pages at 1280 and 390 px, the admin Out of Stock filter at 1280 and 390 px, the admin overview with alerts and sales chart at 1280 and 390 px, admin products, orders, returns and order detail, the admin delete-guard offer, the redesigned order confirmation at 1280 and 390 px, Track an order empty, result and cancelled at 1280 plus 390, the mobile/tablet responsive shell at 390, 768 and 1024 px - open menus, the 1024 header, the 768 checkout payment grid and the 768 admin card lists, and the sticky admin bar with its closed, open and scrolled menu at 390 and 440 px plus the 768 admin sidebar - plus home, catalogue, product with reviews, auth panels, checkout, Terms and the account page, the live rating picker at 390, 768 and 1280 px plus refreshed product-review captures), 0 page errors and no horizontal overflow.
- `README.md` - the index that maps each check in the brief to its evidence file.

## Responsive and accessibility notes

- Seven widths are exercised at runtime: 360, 390 and 430 px (phones), 768 and 834 px (tablets), 1024 and 1280 px (desktop). Below 1024 px the storefront header switches to a scrollable, full-width menu (seven links when signed out) and the footer lays its link groups out in 2 columns on phones, 3 from `sm` and 4 from `lg`; product cards stack their two actions below `xl` and align them side by side at `xl`+; the admin sidebar stays fixed from `md` and below `md` a sticky dark bar holds the brand and a hamburger whose menu is the two-row grid of all eight sections plus the account actions. Admin list tables (products, categories, promos, orders and customers) become stacked cards below `xl` so their row actions stay on screen at tablet and small-laptop widths, while the compact Overview low-stock table switches below `md`; there is no horizontal page scroll at any width.
- On phones every text field computes at least 16 px, so iOS Safari does not zoom a focused input, and every control is at least 44 px tall. Buttons, steppers and filter pills all grow on small screens and shrink from `sm` up.
- The type system is two families and no webfont: a serif display face for headings and a system sans for interface text, so nothing waits on a font download.
- Every product image carries `width`/`height` (1200x900) and a real `alt`. Local product photos expose 480w, 800w and 1200w WebP sources through `ProductImage`'s `srcset`/`sizes` (cards, home hero, gallery, bundle rows and cart; admin thumbnails still use plain `img`), so a phone downloads the small variant. The first home card and the first three catalogue cards load eagerly, the rest use `loading="lazy"` below the fold, and the hero and main product image use `fetchPriority="high"`.
- One `h1` per page, labelled form fields, `aria-label` on icon buttons, a visible skip link, and a 2 px accent `focus-visible` outline.
- Errors are announced with `role="alert"`; buttons expose a disabled/loading state instead of silently ignoring clicks.
- Motion is limited to colour, opacity and a 3% image scale on hover. No `backdrop-filter`, no heavy shadows, no transitions on layout properties.
- The account menu is a native `<details>`/`<summary>` element, so it works with the keyboard and without JavaScript-specific ARIA.

## Scalability and load

The system is built to hold 1,000 concurrent shoppers on Cloudflare Workers without a stateful server: Workers scale horizontally per request, D1 serialises writes, and the app keeps every hot read off the database's critical path.

- **Layered read caching with request coalescing.** The four public reads (categories, product list, product detail, public promos) are served from a browser memory cache (30 s fresh / 120 s stale for categories and promos, 15 s fresh / 60 s stale for catalogue, single-flight, stale initial paint while revalidating, and up to six visible-card idle prefetches plus hover/focus/down and hero/category warming), then a 5-second Cloudflare Cache API layer per colo (`src/server/middleware/storefront-cache.ts`, `x-edge-cache: HIT|MISS`), then a 5-second, 200-entry per-isolate micro-cache (`src/server/lib/micro-cache.ts`, `x-cache: HIT|MISS`) that coalesces concurrent misses into one D1 query. Only successful catalogue-affecting mutations clear caches: the client clears its store cache and broadcasts to other tabs after a 2xx product/category/promo/order/review/return write, and the edge layer purges just the affected catalog, products or promos group (order creation purges products and promos), with a micro-cache epoch preventing a pre-purge producer from writing a stale entry; HEAD requests, cart preview, auth and admin reads, failed writes and other non-catalogue writes neither clear nor purge. Private and error responses are `no-store`. Cart preview and checkout never read cached stock or price, so the last unit and current price are always enforced at purchase. Public JSON revalidates in the browser; fingerprinted `/assets/*` and product images are cached by `public/_headers`.
- **Writes are cheap and serialised safely.** Checkout is one conditional stock update per line inside a single D1 batch with the order, items and timeline event; variant stock decrements on its own row, a bundle decrements each component, and promo redemption increments in that same batch. Two shoppers racing for the last unit cannot both win: the loser gets `409 INSUFFICIENT_STOCK` or `CART_CHANGED` after the stock moved. No stock and promo caps are enforced in JavaScript-only state.
- **Measured load test (`npm run test:load`, `scripts/load-test.ts`).** 1,000 concurrent requests spread over six public URLs against the local Worker: all 1,000 returned `200`, 0 errors, 994 cache hits / 6 misses; the final sweep run on 2026-12-15 measured 126 requests/second, p50 7,506 ms, p95 7,878 ms, p99 7,892 ms on a single local wrangler process. Read-burst timings on the shared local dev process varied from 97 to 368 requests/second and p50 2.4-10.0 s between runs (a 368 req/s / p50 2,421 ms run on 2026-12-14 and a 218 req/s / p50 3,597 ms warm run on 2026-12-15), while the status, cache-hit and oversell results were identical. A separate race fired 10 simultaneous checkouts for a product with stock 3: exactly 3 succeeded (`201`), 7 failed with `409` (1 `INSUFFICIENT_STOCK` and 6 `CART_CHANGED`), final stock 0 and `units_sold` 3; after cancelling the 3 orders, stock returned to 3 and `units_sold` to 0. The log is `docs/evidence/load-test-log.txt`.
- **Live-origin burst.** On the deployed Worker, 1,000 read requests at 250-way concurrency finished in 2.0 s: 1,000 x `200`, 0 errors, 500 req/s, p50 134 ms, p95 903 ms, p99 1,410 ms, 851 cache hits / 149 misses across isolates. A harsher attempt - 1,000 simultaneous sockets from one laptop - returned 876 x `200` with 124 client-side `ETIMEDOUT` in the first run and 745 / 255 in the second; both numbers are recorded here because that limit is the client's connection burst, not a verified 1,000-socket pass. The Workers runtime and D1 are the same code paths measured locally above.
- **Rate limits** protect the write paths independently of scale: admin login 5/min, customer auth 20/min, review creation, tracking, guest cancellation, guest return and order creation 10/min per IP, all via Cloudflare binding counters with `Retry-After`.
- **Honest scope:** a single D1 database in APAC is the write bottleneck for very high order throughput; read traffic, which is the overwhelming majority of a storefront, is served from the browser, edge and per-isolate caches plus Static Assets. An admin edit appears immediately in the tab that made it (its cache is cleared and other tabs are notified), within about 5 s in other colos through the edge TTL, and up to 15 s (catalogue) or 30 s (categories and promos) in a visitor's already-warm browser memory cache. After that fresh window an expired entry can still paint for up to 60 s (catalogue) or 120 s (categories and promos) while the normal request revalidates, so on a slow or offline connection old data can remain on screen for that stale window; catalogue pages also issue up to six speculative detail requests, skipped on save-data and 2G connections. Cached in-app transitions, hover-prefetched opens and no-hover opens measured roughly 32-113 ms, 40-66 ms and 40-116 ms across the live probes; cold full loads took 1.7-3.1 s and warm reloads 1.0-1.4 s under varying host and network load, and a cold or revalidated network request cannot beat the round-trip time. Image filenames are not content-hashed, so replacing artwork at the same path can stay cached for up to 30 days; change the path or shorten the `/images/*` max-age in `public/_headers` when replacing an image in place.

## Security notes

- Admin session cookies are signed with HMAC-SHA256, `HttpOnly`, `Secure`, `SameSite=Lax`, scoped to `/api/admin`, 4 hour expiry. Customer cookies use a separate name, `/` path and random server-side sessions.
- Passwords are PBKDF2-SHA256 with a random 16-byte salt and 100,000 iterations (Cloudflare's Web Crypto rejects anything above 100,000, and the brief's floor is exactly that), compared in constant time. Admin login checks both email and password unconditionally, so timing does not reveal which one was wrong.
- Password reset tokens are 256-bit random values stored only as SHA-256 hashes, single-use and time-limited; changing a password revokes every other session.
- Rate limits: admin login 5/min, customer auth 20/min, review creation, tracking, guest cancellation, guest return and order creation 10/min per IP, all via Cloudflare rate-limit bindings, returning `429` with `Retry-After`.
- Every state-changing `/api/*` request is origin-guarded: cross-site `Sec-Fetch-Site` or a mismatched `Origin` is rejected with `403`.
- The CSP is `default-src 'self'; script-src 'self'; img-src 'self' https:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'`, plus `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` and HSTS.
- All SQL is parameterised through Drizzle. Client errors never contain stack traces or internal identifiers.
- Image URLs are validated to start with `/images/` or `https://` (no `javascript:`, no traversal), and no component uses `dangerouslySetInnerHTML`.

## Limitations and deliberate deviations

- **Rate-limit windows are burst, not long.** The brief asked for 5 logins per 15 minutes and 10 orders per 10 minutes. Cloudflare's rate-limit binding only accepts 10 s or 60 s periods, so the app enforces 5/min and 10/min and leaves the longer windows to a WAF rule - documented here rather than faked with a counter table, which would add a write to every login.
- **Storefront JavaScript is still above the 90 kB gzip target.** Route splitting moved the entry from 128.71 kB to 107.58 kB gzip while keeping Home, catalogue and product pages eager; the full-codebase refactor's shared validation, auth and cart modules brought it to 109.73 kB gzip, and the cleanup pass leaves it at 109.76 kB gzip. Going lower needs component-level splitting inside those three entry routes. There is still no Service Worker, no server pagination for the 89-card catalogue grid (images are responsive and lazy below the fold), and admin thumbnails remain plain `img` elements. A bundle added from a listing card also omits its component count in the cart, because the list DTO carries no component list; the bundle detail page carries it.
- **Missing assets still fall back to the SPA shell.** Because static assets bypass the Worker, a missing `/assets/*` or `/images/*` request returns the HTML shell with that path's cache headers instead of `404`; fixing it needs selective Worker routing for those prefixes and is deferred.
- **Deployed, but to a `workers.dev` subdomain.** The live instance is <https://monodesk.flowcheck.workers.dev> on Cloudflare's free plan; no custom domain was attached because the studio, the brand and the contact details are fictional. Deployment packaging reports `Total Upload: 541.96 KiB / gzip: 114.80 KiB` and 833 static asset files (version `1c7e4155-5dcc-4383-b1e6-aa39a2982a22`, worker startup 33 ms), and the free-plan limits (100k requests/day, 5 GB D1) are far above assessment traffic.
- **One admin account.** No roles, no invitations - the brief asked for a single signed-cookie admin. Customer accounts are separate and self-service.
- **No payment gateway.** Payment methods are recorded on the order; no money is charged.
- **Email needs a provider.** With `RESEND_API_KEY` + `MAIL_FROM` password reset emails are sent through Resend. Without them, development returns the reset link in the API response and the UI labels it as a local development link.
- **Server pagination covers orders and products; the other admin lists stay client-side.** Orders and products are paged on the server (`page`, `pageSize`, 12 per page in the console, up to 100 per request) with CSV exports that cover the whole filtered set. Customers, promos and reviews still render 12 at a time (10 for reviews) with an IntersectionObserver sentinel and a Show more fallback; their APIs still return the full list, so server-side pagination there remains the next step for much larger volumes.
- **Product photography is rendered, not licensed stock.** All 264 images (88 base products x 3 views) are generated by `scripts/render-products.py` from the same geometry as the product copy, so a picture always matches its title, price and description; the two bundles reuse component photographs and variant options use the product gallery unless an option image is set. They are flat WebP renders at 1200x900 (~4-35 KB each), served locally, plus 528 derived 480 px and 800 px WebP variants (2.69 MB) built by `scripts/render-responsive-images.py`; the catalogue copy, prices and company details are fictional. Stock libraries were evaluated first and rejected: Shopify Burst (24,403 photos) carries no laptop stand, desk mat, monitor riser, clip light or bookmark, and the previous covers were regex-matched lifestyle photos that did not match their products. To switch to real photography, replace the 1200x900 originals in `public/images/products/` using the same filenames, run `npm run images:responsive` to rebuild the small variants, and re-seed if gallery rows changed: no code changes are needed.

## AI tool disclosure

In line with the assessment's disclosure requirement: this application was built with the assistance of an AI coding agent (DeepSeek Harness). The agent scaffolded the repository and wrote the schema, services, routes, React pages, seed data, tests and evidence scripts under my direction; I reviewed the architecture, ran the verification, and made the product and design decisions. All code in `src/`, `migrations/` and `scripts/`, and the evidence in `docs/evidence/`, was produced and executed in this repository during the build and can be re-run with the scripts documented above. No third-party application code was copied in, and no third-party templates or tutorials were used: the layout and components were authored for this repository.

## Repository and submission

- **Source:** <https://github.com/christian1202/MonoDesk.git> (default branch `main`).
- **Live demo:** <https://monodesk.flowcheck.workers.dev>; admin console at `/admin`.
- **Demo credentials:** both logins are listed under [Demo credentials](#demo-credentials). The admin sign-in uses one assessment-only operator account with real password verification and a signed session cookie; it has no roles or multi-user account management and is not suitable for production. The credentials are fictional and only work against the seeded demo data.
- **Submission:** send the repository link, live link and demo-video link to <admin@sales-cubetech.cloud> with the subject `Web Development Intern Assessment - Christian Jay Basinillo`, plus any access instructions. The demo video is also included in this repository at [`docs/evidence/video/monodesk-demo.mp4`](docs/evidence/video/monodesk-demo.mp4).
- **No secrets or customer personal data:** no API keys, passwords or tokens are committed; copy `.dev.vars.example` to `.dev.vars` and fill in your own values locally, and set production secrets with `wrangler secret put`. The tracked seed and evidence use fictional customer names and addresses only.
