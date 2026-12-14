# MonoDesk — Implementation Plan

## Scope (from `agent_architecture_rules.md` + assessment PDF)
Single-origin Cloudflare Worker (Hono API + static React SPA), D1 via Drizzle, guest checkout,
admin dashboard with signed-cookie session. PHP integer centavos end to end.
Out of scope: payments, shipping, tax, vouchers, refunds, customer accounts, multi-vendor.

## TDD route
Mode: off → decision: **skipped**. Authority: session Aegis config (no explicit TDD request).
Test posture: post-change verification — API acceptance script (`scripts/test-api.ts`),
Playwright UI checks + screenshots at 375px/1280px (`scripts/test-ui.ts`, `scripts/screens.ts`),
plus `tsc --noEmit` and `vite build`.

## Owners / files
- Contract & shared kernel: `src/shared/{money,order-rules,schemas}.ts`
- Data layer: `migrations/0001_init.sql` (authoritative DDL, triggers), `src/server/db/{schema,client}.ts`
- Business logic: `src/server/services/{catalog,order,metrics}.service.ts`
- HTTP: `src/server/routes/{store,admin}.ts`, `src/server/middleware/{security,admin-auth}.ts`
- UI: `src/client/features/store/*`, `src/client/features/admin/*`, `src/client/lib/api.ts`

## Tasks
1. Scaffold Vite + Cloudflare plugin + Tailwind + D1 binding; verify `npm run dev` boots.
2. Shared kernel: centavos math/format, order state machine, Zod schemas.
3. Migration DDL + triggers (stock guard on order_items insert, exactly-once restock on cancel),
   Drizzle schema, idempotent seed with 10 products / 3 categories incl. inactive + zero-stock.
4. Store API: categories, product list search/filter/sort, product detail + related,
   cart preview hydration, atomic order creation with 409 change detection.
5. Admin API: login/logout/me (PBKDF2 + HMAC cookie, constant-time compare), overview KPIs,
   product/category CRUD with delete guards, orders + status machine, customers.
6. Security middleware: secure headers, origin/CSRF check, rate limits, safe errors.
7. Storefront UI (responsive, lazy admin boundary) and Admin UI (lazy-loaded).
8. Product imagery: local WebP < 50 KB, explicit width/height, lazy grid loading.
9. Verification: API acceptance suite, UI checks, screenshots, console-error check.
10. README (setup, storage approach, credentials, limitations), test log, flow summary.

## Verification gates
- Every acceptance check 1–10 in the rules doc exercised by `scripts/test-api.ts` or UI script.
- `npm run typecheck` and `npm run build` clean.
- Aggregates (sales, customers) cross-checked against raw order rows.
- Retirements: none (greenfield).
