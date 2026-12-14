# E-Commerce System Architecture & Agent Rules

You are building a fast, lightweight, full-stack e-commerce web application with two connected interfaces: a **Customer Storefront** and an **Admin Dashboard**.
Follow every rule in this document strictly. Do not add out-of-scope features until all core requirements and acceptance checks pass.

---

## 1. Architectural Pattern: Single-Origin Edge Modular Monolith

This project uses a **Single-Origin Edge Modular Monolith** deployed as a single Cloudflare Worker serving both static frontend assets and the backend API from the same domain.

```text
Browser (Phone / Low-End PC)
   │
   ├── GET /products, /cart, /admin  ──► Cloudflare Worker Static Assets (CDN)
   │                                     (Compressed HTML/CSS/JS/WebP)
   │
   └── GET/POST /api/store/*, /api/admin/* ──► Hono API (Cloudflare Worker)
                                                  │
                                                  └── Direct Binding (env.DB) ──► Cloudflare D1 (SQLite)
```

### Internal Code Pillars (Strict Separation of Concerns)

1. **Layered Backend (`src/server/`):**
   * **Middleware (`middleware/`):** Guards every request before routes execute (security headers, CSRF/Origin checks, rate limiting, and signed admin cookie verification).
   * **Routes / Controllers (`routes/`):** Thin HTTP adapters only. Parse parameters/JSON, validate with Zod, invoke a Service, and return HTTP status codes (`200`, `201`, `400`, `401`, `409`). **Never put business logic or raw database queries in route handlers.**
   * **Services (`services/`):** Pure business logic layer. Handles live price/stock revalidation, atomic `db.batch()` checkout, status state-machine enforcement, one-time restock on cancellation, and dashboard aggregations.
   * **Data Access (`db/`):** Drizzle ORM schema and SQLite constraints (`ON DELETE RESTRICT`, `CHECK` constraints, case-insensitive unique indexes) acting as the final data integrity guard.

2. **Feature-Sliced, Code-Split Frontend (`src/client/`):**
   * Split by domain into `features/store/` (public storefront) and `features/admin/` (protected dashboard).
   * Lazy-load all `/admin/*` routes (`React.lazy`) so storefront shoppers never download admin code.
   * Keep the UI "dumb": never compute authoritative totals, stock availability, or analytics in the browser—render server responses and send user intent.

3. **Shared Kernel (`src/shared/`):**
   * Zero-dependency TypeScript modules imported by **both** frontend and backend: Zod validation schemas (`schemas.ts`), integer centavos math/formatting (`money.ts`), and the order status transition map (`order-rules.ts`).

### End-to-End Request Flow (Order Trace Example)

1. **Client (`features/store/Checkout`):** Validates form inputs with `src/shared/schemas.ts`, disables the submit button, and sends customer details + `{ productId, quantity, seenPriceCentavos }` to `POST /api/store/orders`.
2. **Middleware (`server/middleware/`):** Enforces CSRF/Origin check and rate limit.
3. **Route (`server/routes/store.ts`):** Re-validates the JSON payload with Zod and calls `orderService.createOrder()`.
4. **Service (`server/services/order.service.ts`):** Fetches live rows from D1 via Drizzle, checks for inactive/out-of-stock/price-changed items (returning `409 Conflict` if any changed), computes authoritative totals in centavos, and executes a single atomic `db.batch()` to deduct stock and insert `orders` + `order_items`.
5. **Client Confirmation:** Clears `localStorage` cart **only** after receiving `201 Created`, then displays the confirmation screen.

---

## 2. Tech Stack (Mandatory)

* **Runtime & Hosting:** Cloudflare Workers with Workers Static Assets (single-origin deployment: frontend + API served from the same domain, no CORS needed).
* **Database:** Cloudflare D1 (Serverless SQLite via native `env.DB` binding).
* **ORM & Migrations:** Drizzle ORM + Drizzle Kit (`migrations/` folder + idempotent `scripts/seed.ts`).
* **Backend Framework:** Hono (`src/server/`) — native Web Standard APIs, ~14 KB, zero cold-start overhead.
* **Validation:** Zod (`src/shared/schemas.ts`), shared between client and server.
* **Frontend:** React + Vite + Tailwind CSS (`src/client/`).
* **Admin Authentication:** Signed `HttpOnly; Secure; SameSite=Lax` session cookie using the Web Crypto API (`HMAC-SHA256` + `PBKDF2`).

### Strictly Out of Scope

Do **NOT** implement: real payment gateways, QR payments, shipping integrations, tax rules, vouchers/coupons, refunds, customer registration/accounts, multi-vendor support, or native mobile apps.

---

## 3. Low-End Device Performance Rules (Mandatory)

The app must run smoothly on low-end laptops, PCs, and budget smartphones.

1. **Code Splitting:** Lazy-load all `/admin/*` routes using `React.lazy()` and `<Suspense>` so storefront shoppers never download admin JavaScript.
2. **No Heavy Libraries:** Do **NOT** install MUI, Chakra UI, Ant Design, Framer Motion, or Lodash. Use semantic HTML (`<dialog>`, `<details>`, native `<select>`) and Tailwind CSS utility classes.
3. **No GPU-Heavy CSS:** Do **NOT** use `backdrop-filter: blur()`, heavy multi-layer box shadows, or CSS transitions on layout properties (`width`, `height`, `top`, `left`). Use solid backgrounds, simple borders, and `transform`/`opacity` only if needed.
4. **Lightweight Media:** All seeded product images must be local WebP files under `50 KB` in `public/images/`, with explicit `width` and `height` attributes and `loading="lazy"` on grid cards.
5. **Server-Side Queries:** Perform product search, category filtering, price sorting, and admin dashboard aggregations in D1 SQL—never load all rows to filter/aggregate in browser memory.
6. **Responsive Viewports:** Must render cleanly at `375px` (mobile) and `1280px` (desktop) with zero horizontal page scrolling and no clipped controls. Convert wide admin tables to stacked cards on mobile.

---

## 4. Repository Structure

Keep routes thin, business logic inside `services/`, and shared types/validation inside `shared/`.

```text
├── wrangler.jsonc                 # Worker, Static Assets, and D1 binding (DB)
├── drizzle.config.ts
├── migrations/                    # Versioned D1 SQL migrations
├── scripts/
│   └── seed.ts                    # Idempotent seed script
├── public/
│   └── images/                    # Optimized WebP product images (<50 KB each)
├── src/
│   ├── shared/
│   │   ├── money.ts               # Integer centavos <-> "PHP 325.50" formatting & math
│   │   ├── order-rules.ts         # Status transition map & payment method constants
│   │   └── schemas.ts             # Zod schemas shared by client & server
│   ├── server/
│   │   ├── index.ts               # Hono app entry, security middleware, route mounting
│   │   ├── db/
│   │   │   ├── schema.ts          # Drizzle D1 schema
│   │   │   └── client.ts          # Drizzle D1 client helper
│   │   ├── middleware/
│   │   │   ├── admin-auth.ts      # Verifies signed HttpOnly cookie on /api/admin/*
│   │   │   └── security.ts        # Security headers, CSRF/Origin check, rate limiting
│   │   ├── routes/
│   │   │   ├── store.ts           # Customer API routes
│   │   │   └── admin.ts           # Admin API routes
│   │   └── services/
│   │       ├── catalog.service.ts # Product/category queries & safe delete checks
│   │       ├── order.service.ts   # Cart preview, atomic checkout, status updates, restock
│   │       └── metrics.service.ts # Dashboard KPIs & derived customer summary
│   └── client/
│       ├── lib/api.ts             # Typed fetch wrapper
│       ├── features/
│       │   ├── store/             # Home, Listing, Details, Cart, Checkout, Confirmation
│       │   └── admin/             # Lazy-loaded Login, Overview, Products, Categories, Orders, Customers
│       └── App.tsx                # Router with lazy /admin/* boundary
```

---

## 5. Database Schema (Cloudflare D1 / SQLite)

Enable foreign keys (`PRAGMA foreign_keys = ON;`). Use **integer centavos** for all money fields (`PHP 120.00` = `12000`, `PHP 85.50` = `8550`) to eliminate floating-point rounding errors.

### Tables

1. **`categories`**
   * `id` (`INTEGER PRIMARY KEY AUTOINCREMENT`)
   * `name` (`TEXT NOT NULL UNIQUE COLLATE NOCASE`) — blocks case-insensitive duplicates.
   * `slug` (`TEXT NOT NULL UNIQUE`)
   * `created_at` (`TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP`)

2. **`products`**
   * `id` (`INTEGER PRIMARY KEY AUTOINCREMENT`)
   * `category_id` (`INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT`)
   * `name` (`TEXT NOT NULL`)
   * `slug` (`TEXT NOT NULL UNIQUE`)
   * `description` (`TEXT NOT NULL`)
   * `image_url` (`TEXT NOT NULL`)
   * `price_centavos` (`INTEGER NOT NULL CHECK (price_centavos > 0)`)
   * `stock` (`INTEGER NOT NULL CHECK (stock >= 0)`)
   * `is_active` (`INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))`)
   * `created_at` (`TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP`)
   * `updated_at` (`TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP`)
   * **Index:** `(is_active, category_id, price_centavos)`

3. **`orders`**
   * `id` (`INTEGER PRIMARY KEY AUTOINCREMENT`)
   * `order_number` (`TEXT NOT NULL UNIQUE`) — e.g. `ORD-20261214-XXXX`
   * `customer_name` (`TEXT NOT NULL`)
   * `customer_email` (`TEXT NOT NULL`)
   * `customer_email_normalized` (`TEXT NOT NULL`) — always `email.trim().toLowerCase()`
   * `contact_number` (`TEXT NOT NULL`)
   * `delivery_address` (`TEXT NOT NULL`)
   * `payment_method` (`TEXT NOT NULL CHECK (payment_method IN ('Cash on Delivery', 'E-Wallet', 'Bank Transfer'))`)
   * `notes` (`TEXT`)
   * `status` (`TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Confirmed', 'Preparing', 'Shipped', 'Completed', 'Cancelled'))`)
   * `total_centavos` (`INTEGER NOT NULL CHECK (total_centavos > 0)`)
   * `created_at` (`TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP`)
   * `updated_at` (`TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP`)
   * **Indexes:** `(created_at DESC)`, `(status)`, `(customer_email_normalized)`

4. **`order_items`**
   * `id` (`INTEGER PRIMARY KEY AUTOINCREMENT`)
   * `order_id` (`INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE`)
   * `product_id` (`INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT`)
   * `product_name_snapshot` (`TEXT NOT NULL`)
   * `unit_price_centavos` (`INTEGER NOT NULL CHECK (unit_price_centavos > 0)`)
   * `quantity` (`INTEGER NOT NULL CHECK (quantity > 0)`)
   * `line_total_centavos` (`INTEGER NOT NULL CHECK (line_total_centavos > 0)`)

### Seed Data Requirements (`scripts/seed.ts`)

* At least **3 categories** and **10 products** with fictional store branding and sample images.
* Must include at least **1 inactive product** (`is_active = 0`) and **1 active product with zero stock** (`is_active = 1, stock = 0`).
* Prices displayed in **PHP** formatted to 2 decimal places (e.g., `PHP 325.50`).

---

## 6. Business Logic & Rules (Server-Authoritative)

Never trust client-submitted prices or totals. All calculations and validations must be enforced on the server.

### Money & Cart Rules

* `subtotal === total` (no shipping, tax, or fees).
* `2 * PHP 120.00 + 1 * PHP 85.50` must equal exactly `PHP 325.50` (`32550` centavos).
* Persist cart in `localStorage` as `Array<{ productId: number; quantity: number; seenPriceCentavos: number }>`.
* Adding an existing product increments its quantity (never duplicates lines).
* Quantities must be positive whole numbers and cannot exceed available stock.
* Block checkout if cart is empty.

### Product Visibility Rules

* **Inactive products (`is_active = 0`):** Hidden from storefront listings, search, and related products. Direct URL access must show an unavailable/not-found state and block ordering.
* **Zero-stock active products (`is_active = 1, stock = 0`):** Visible in storefront with an `Out of Stock` badge; `Add to Cart` must be disabled.
* **Related products:** On product detail pages, show up to 3 active products from the same category excluding the current product. Omit the section if none exist.

### Checkout & Atomic Order Creation (`POST /api/store/orders`)

1. Validate customer fields with Zod:
   * `customerName`: required, reject blank/whitespace-only.
   * `customerEmail`: required, valid email format.
   * `contactNumber`: required, non-empty, allow common phone characters (`+`, `-`, spaces, parentheses, digits).
   * `deliveryAddress`: required, non-empty.
   * `paymentMethod`: required, one of `'Cash on Delivery' | 'E-Wallet' | 'Bank Transfer'`.
   * `notes`: optional.
2. Fetch live product records from D1 for every cart item.
3. **Change detection:** If any item is missing, inactive, out of stock, has `stock < quantity`, or has `price_centavos !== seenPriceCentavos`, return **`409 Conflict`** with the updated item details. Frontend must display what changed and require user review before resubmitting.
4. **Atomic write:** Use `db.batch([...])` to:
   * Deduct stock per item with `WHERE id = ? AND is_active = 1 AND stock >= ?`. Verify `meta.changes === 1` for every item (stock must never go below `0`).
   * Insert into `orders` with server-calculated `total_centavos` and status `'Pending'`.
   * Insert into `order_items` with `product_name_snapshot` and `unit_price_centavos`.
5. Disable the submit button while saving. Clear `localStorage` cart **only** after `201 Created`. On failure, show a clear error and preserve the cart.

### Order Status State Machine & One-Time Restock

Allowed transitions (`src/shared/order-rules.ts`):

* `Pending` → `Confirmed`, `Cancelled`
* `Confirmed` → `Preparing`, `Cancelled`
* `Preparing` → `Shipped`
* `Shipped` → `Completed`
* `Completed`, `Cancelled` → *(terminal; no transitions allowed)*

Rules:
* Reject backward transitions or invalid jumps with `409 Conflict`.
* When transitioning to `Cancelled`, atomically update the order status with `WHERE id = ? AND status IN ('Pending', 'Confirmed')` and restore each `order_items.quantity` back to `products.stock` **exactly once**.

### Safe Deletion Rules

* **Categories:** Block deletion if any product is assigned (`ON DELETE RESTRICT`); return `409 Conflict` with a clear explanation.
* **Products:** Require confirmation before deleting. Block hard deletion if referenced by any `order_items` row; return `409 Conflict` and offer to mark the product **Inactive** instead.

### Admin Dashboard Metrics & Customers

* **Total Products:** Count of all products (including inactive).
* **Total Orders:** Count of all orders (including cancelled).
* **Pending Orders:** Count where `status = 'Pending'`.
* **Completed Orders:** Count where `status = 'Completed'`.
* **Total Customers:** Count of distinct `customer_email_normalized` in `orders`.
* **Total Sales:** `SUM(total_centavos)` of **`Completed` orders only**.
* **Customer Summary (read-only):** Group `orders` by `customer_email_normalized`. Display the latest `customer_name` and `contact_number` for that email, total order count, and total value of `Completed` orders.

---

## 7. Security & Hardening Rules (Mandatory)

Because this app uses a hosted shared database (Cloudflare D1), enforce real server-side security without adding client-side bloat.

### 1. Admin Authentication & Session Hardening
* Store `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` (PBKDF2 with SHA-256, `>= 100,000` iterations, random salt), and `SESSION_SECRET` (at least 32 random bytes) in Wrangler secrets / `.dev.vars`. **Never** commit `.dev.vars` or real secrets; provide `.dev.vars.example` and demo-only credentials in `README.md`.
* Use constant-time comparison (`crypto.subtle.timingSafeEqual`) when verifying password hashes and session HMAC signatures to prevent timing attacks.
* Sign session tokens with `HMAC-SHA256` including an `exp` timestamp (e.g., 4 hours). Set the cookie with `HttpOnly; Secure; SameSite=Lax; Path=/api/admin`.
* Protect all `/api/admin/*` routes (except `/login`) with `adminAuthMiddleware` returning `401 Unauthorized` on missing, expired, or invalid tokens.

### 2. CSRF & Origin Protection
* Enable Hono's `csrf()` middleware (or validate `Origin` against the Worker's host) on all state-changing routes (`POST`, `PATCH`, `PUT`, `DELETE`) so third-party sites cannot forge admin or checkout requests.

### 3. HTTP Security Headers
* Apply Hono's `secureHeaders()` middleware globally with:
  * `Content-Security-Policy`: `default-src 'self'; img-src 'self' https:; style-src 'self' 'unsafe-inline'; script-src 'self'; object-src 'none'; frame-ancestors 'none'`
  * `X-Content-Type-Options: nosniff`
  * `X-Frame-Options: DENY`
  * `Referrer-Policy: strict-origin-when-cross-origin`
  * `Strict-Transport-Security: max-age=31536000; includeSubDomains` (on HTTPS)

### 4. Injection, XSS & Payload Protection
* **SQL Injection:** Always use Drizzle ORM parameterized queries. Never interpolate user input into raw SQL strings.
* **XSS:** Rely on React's default escaping. **Never** use `dangerouslySetInnerHTML`.
* **Safe Image URLs:** In Zod product validation, only allow `image_url` starting with `/images/` or `https://`. Reject `javascript:`, `data:`, and `http://` URLs.
* **Payload Size & String Limits:** Enforce strict `.max()` lengths on all Zod string fields (e.g., name `120`, email `254`, address `500`, notes `500`, description `2000`) and cap cart item count (e.g., max `50` distinct items) to prevent abuse.

### 5. Rate Limiting & Abuse Prevention
* Protect `POST /api/admin/login` (e.g., max 5 attempts per 15 minutes per IP) and `POST /api/store/orders` (e.g., max 10 orders per 10 minutes per IP) using Cloudflare Workers Rate Limiting binding (`ratelimits` in `wrangler.jsonc`) or Cloudflare WAF rules, returning `429 Too Many Requests`.

### 6. Safe Error Handling
* Never return raw stack traces, Drizzle/SQLite error messages, or internal table names to the client. Log detailed errors server-side and return clean JSON (`{ error: "Clear user-safe message" }`) with proper HTTP status codes (`400`, `401`, `403`, `409`, `429`, `500`).

---

## 8. API Endpoints Summary

### Customer (`/api/store/*`)
* `GET /api/store/categories` — list categories.
* `GET /api/store/products?q=&category=&sort=price_asc|price_desc` — active products only, combined search/filter/sort.
* `GET /api/store/products/:slug` — active product details + up to 3 related active products.
* `POST /api/store/cart/preview` — hydrate cart items with live prices, stock, and availability.
* `POST /api/store/orders` — revalidate, atomically deduct stock, create order + items.

### Admin (`/api/admin/*`)
* `POST /api/admin/login` | `POST /api/admin/logout` | `GET /api/admin/me`
* `GET /api/admin/overview` — all 6 KPI summary cards.
* `GET /api/admin/products` | `POST /api/admin/products` | `PATCH /api/admin/products/:id` | `DELETE /api/admin/products/:id`
* `GET /api/admin/categories` | `POST /api/admin/categories` | `PATCH /api/admin/categories/:id` | `DELETE /api/admin/categories/:id`
* `GET /api/admin/orders` (newest first) | `GET /api/admin/orders/:id` | `PATCH /api/admin/orders/:id/status`
* `GET /api/admin/customers` — derived read-only customer summary.

---

## 9. Definition of Done (Acceptance Checks)

Before finishing, verify all 10 checks pass:

1. Combined case-insensitive search, category filter, and price sort (asc/desc) work together; empty & invalid product states handled.
2. Cart merges duplicate products, persists across refresh, and computes `2 × PHP 120.00 + 1 × PHP 85.50 = PHP 325.50`.
3. Empty checkout, invalid customer fields, and invalid/excessive quantities are blocked.
4. Inactive and zero-stock items cannot be ordered; checkout detects price/availability changes before saving (`409`).
5. Successful order shows confirmation, appears in admin, reduces stock, and clears cart; failed saves preserve cart.
6. Admin product/category changes reflect on storefront after refresh; referenced records cannot be deleted.
7. Valid status transitions save; invalid transitions fail; eligible cancellation restores stock exactly once (including after refresh).
8. Completed-order totals and unique-email customer counts match underlying orders.
9. Existing order item names/prices remain unchanged after product edits; data persists across restarts.
10. All customer and admin screens work cleanly at `375px` and `1280px` with no horizontal overflow, clipped controls, or console errors.