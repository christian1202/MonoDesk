# Evidence

Everything in this folder was produced by running the application in this repository. Nothing is a mock-up.

| Artifact | What it proves | Reproduce with |
| --- | --- | --- |
| `api-test-log.txt` | 76 API acceptance checks pass against a live dev server | `npm run test:api` (with `npm run dev` running) |
| `screenshots/` | Every storefront and admin screen at 1280 px and 375 px, no console errors, no overflow | `npm run test:ui` |
| `video/monodesk-demo.mp4` | The end-to-end walkthrough: browse, filter, cart, checkout, admin, order lifecycle, mobile | `npm run evidence:video` then `npm run evidence:mp4` |

## api-test-log.txt

The full stdout of `scripts/test-api.ts`, which drives the real HTTP API with `fetch` - no mocks, no in-process shortcuts. It covers:

- catalogue search + category filter + price sort combined in one query, with inactive products hidden;
- the money rule from the brief (2 x PHP 120.00 + 1 x PHP 85.50 = 32550 centavos);
- cart preview guards (duplicate merge, out of stock, stale price) and checkout validation;
- order creation: `ORD-YYYYMMDD-XXXX` number, immutable name/price snapshots, atomic stock decrement;
- admin auth: 401 without a cookie, wrong password rejected, cookie is `HttpOnly` / `Path=/api/admin` / `SameSite=Lax`;
- the six overview KPIs, including completed-only sales and distinct normalised emails;
- the status machine: legal chain, backward transition `409` with an allowed list, terminal states;
- cancellation restocking exactly once - and a second cancel rejected without a second restock;
- CRUD guards (duplicate names, referenced deletes) and product-snapshot immutability;
- security: cross-origin POST `403`, login brute-force `429` with retry-after, JSON 404, CSP and `X-Frame-Options` headers.

The last run ends with `76 passed, 0 failed`.

## screenshots

Full-page captures from `scripts/ui-check.mjs` (Chromium, real dev server). Every page is captured at both widths:

**Storefront** - `home`, `products`, `products-q-pen-sort-price-asc` (search + category + sort at once), `products-brass-task-lamp` (product detail), `cart`, `cart-after-add`, `checkout`, `order-confirmation`.

**Admin console** - `admin-login`, `admin-overview`, `admin-products`, `admin-categories`, `admin-orders`, `admin-customers`, plus individual order detail captures (`admin-orders-<id>`).

Each file is prefixed with the viewport width: `1280-*.png` (desktop) and `375-*.png` (mobile). The audit behind these shots asserts, per page: zero console errors, zero uncaught page errors, no horizontal page overflow (`scrollWidth - clientWidth <= scrollbar`), no controls clipped outside the viewport, and exactly one `h1`. The only intentional exception is the admin mobile nav row, which scrolls horizontally on purpose.

The confirmation screenshot is not staged: the script adds two products to the cart, fills the checkout form, clicks *Place order*, and waits for the real `/order/ORD-...` route before capturing.

## video

`monodesk-demo.mp4` is assembled from two Playwright screen recordings, in order:

1. **Desktop, 1280 x 800** - title cards between chapters, then home page, catalogue filtering, a product page, cart preview, checkout, the confirmation page, admin login, the KPI dashboard, a product price edit reflected on the storefront, the order lifecycle, the customer list, and the closing card. The price edit is reverted at the end so the seed data is left as it was.
2. **Mobile, 375 x 812** - the phone menu, the two-column catalogue, a product page, and the stacked admin cards.

The raw `.webm` recordings are intermediate and git-ignored; `npm run evidence:mp4` rebuilds the MP4 from them, padding the mobile clip onto the desktop canvas and speeding up only if the total would exceed the 3-5 minute brief.

## A note on state

The screenshots and video were captured against the local D1 database after scripted purchases, so the dashboard shows non-zero numbers instead of an empty console. The screenshot set was taken with 8 orders on file (PHP 725.50 completed, 3 customers); the video was recorded after its own checkout, so it shows 12 orders. Both are real reads of D1 - the counts differ only because each run places its own orders. To get back to a clean seed:

`@bash
npm run db:reset
`@

`db:reset` deletes only `.wrangler/state/v3/d1` (it refuses to run outside the project), re-applies migrations and re-seeds.
