# Evidence

Everything in this folder was produced by running the application in this repository against a real D1 database, locally and on Cloudflare. Nothing is a mock-up.

The deployed instance is <https://monodesk.flowcheck.workers.dev>; `test-log.txt` section 8 records the deploy and the post-deploy checks against that origin, and `live/` holds the captures taken from it.

| Artifact | What it proves | Reproduce with |
| --- | --- | --- |
| `api-test-log.txt` | 141 API acceptance checks pass against a live dev server | `npm run test:api` (with `npm run dev` running) |
| `load-test-log.txt` | 1,000 concurrent reads and an oversell race | `npm run test:load` (with `npm run dev` running) |
| `admin-nav-performance.json` | Live admin navigation before and after the shell fix: 379-1,040 ms heading times and 1-2 session re-checks per click before, 65-134 ms and zero session re-checks after | Playwright against the deployed origin; method and raw timings are in the file and transcribed in `test-log.txt` section 8 |
| `test-log.txt` | The full verification transcript: typecheck, production build, API suite, UI sweep, load probe, deploy packaging, live checks and live admin-navigation timings | the commands in that file |
| `ui-report.json` | Machine-readable UI sweep: per-route overflow, clipped controls, undersized taps, console errors, password/registration/international checkout checks, header icon, Google Maps, admin skeleton and inline order-processing checks | `npm run test:ui` |
| `screenshots/` | Every storefront, account and admin screen at 390 px, 768 px and 1280 px | `npm run test:ui` |
| `public/images/products/` | The catalogue art: 264 deterministic WebP renders (88 products x 3 views) | `python3 scripts/render-products.py` |
| `video/monodesk-demo.mp4` | The end-to-end walkthrough (desktop + mobile) | `npm run evidence:video` then `npm run evidence:mp4` |
| `live/` | 32 captures of the deployed Worker at <https://monodesk.flowcheck.workers.dev> (home, catalogue, product with reviews, login, register, checkout with promo or a Google Maps link, order confirmation, Terms, the redesigned account page at 1280 and 390 px, admin promos and reviews, admin sign-in, the admin orders list with inline Accept order actions and the admin order detail with its map link, at 390/768/1280 px) | open the live URL; the checks are transcribed in `test-log.txt` section 8 |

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
- product galleries: 1-6 images accepted, cover first, alt text preserved when a set is edited;
- customer accounts: register, duplicate email `409`, weak password `400`, login, profile update, order history scoping, logout invalidation, "remember me" 30-day cookie, password reset (single use, old password stops working);
- international customers: a US and a GB registration storing E.164 numbers and the delivery country, a too-short US number rejected, a US order refused `422 PAYMENT_METHOD_UNAVAILABLE` when it asks for cash on delivery, a US bank-transfer order accepted;
- reviews: star ratings and sold counts on every listing, a published review moving the summary and its five-star distribution, invalid input `400`, unknown product `404`, and admin deletion;
- promo codes: public list omitting the private code, percent/fixed/minimum previews, unknown-code message with the cart intact, discount stored on the order with subtotal + discount = total, redemption count and sold count increments, exhausted/inactive/duplicate/invalid-code guards, and order refusal `422 PROMO_INVALID` once a code is fully redeemed;
- guest order tracking: matching details `200`, wrong email `404`, another customer `404`;
- security: cross-origin POST `403`, brute-force `429` with retry-after, JSON 404, CSP and `X-Frame-Options` headers.

The last run ends with `141 passed, 0 failed`.

## ui-report.json and screenshots

Full-page captures from `scripts/ui-check.mjs` (Chromium, real dev server). The sweep runs every route at **seven viewports** - 360x780, 390x844, 430x932, 768x1024, 834x1112, 1024x768 and 1280x900 - and saves PNGs at 390 px (phone), 768 px (tablet) and 1280 px (desktop). Two mid-flow states (pre-filled checkout, tracking result) are desktop-only:

**Storefront** - `home`, `products`, `products-q-pen-sort-price-asc` (search + category + sort at once), `products-brass-task-lamp` (product detail, including the three-view gallery, reviews and review form), `cart`, `cart-after-add`, `checkout`, `checkout-prefilled`, `order-confirmation`, `order-confirmation-international`, `track-order`, `track-order-result`, `terms`, `support-shipping-returns`, `studio-materials`.

**Accounts** - `login`, `register`, `forgot-password`, `account` (delivery details; password and "Need a hand?" help card; order history).

**Admin console** - `admin-login`, `admin-overview`, `admin-products`, `admin-categories`, `admin-orders`, `admin-customers`, `admin-promos`, `admin-reviews`, plus individual order detail captures (`admin-orders-<id>`).

Each file is prefixed with the viewport width: `390-*.png` (phone), `768-*.png` (tablet) and `1280-*.png` (desktop). The audit behind these shots asserts, per page: zero console errors, zero uncaught page errors, no horizontal page overflow (`scrollWidth - clientWidth <= scrollbar`), no controls clipped outside the viewport, and exactly one `h1`. On widths below 768 px it additionally asserts that no text field computes below 16 px - the threshold at which iOS Safari zooms on focus - and that no tap target is under 44 px. The admin mobile nav scrolls horizontally inside its own row, which causes no page-level overflow.

Nothing is staged: the script registers a customer (first with a mismatched confirmation, then for real), reads the strength meter, registers a US and a GB phone number, adds products to the cart, signs in as the demo customer, checks the pre-filled checkout, clicks *Place order*, waits for the real `/order/ORD-...` route, then places an international order to confirm only Bank Transfer is offered, and finally tracks the guest order from `/track-order`. At desktop width it also applies an unknown promo code (message shown, total intact) and then WELCOME10 (PHP 475.00 off a PHP 4,750.00 lamp, total PHP 4,275.00); on a phone it publishes a real review on the lamp page, confirms it appears on the product, then removes that QA review through the admin API so the seed data stays clean. Every width checks that the header has a visible cart icon and a visible profile icon. The checkout and confirmation pages must render a Google Maps link carrying the typed address, opening in a new tab with the map icon; the signed-in account page and the admin order detail must render one too. The account page is audited at every width with its delivery, password, help and order-history cards. At desktop width the admin orders list is put under a delayed API response to observe its loading skeleton, must show the lazy-list Show more control when there are more than 12 orders, and the freshly placed order is accepted with the row-level *Accept order* button; the status is then read back from the API as Confirmed.

## video

`monodesk-demo.mp4` is assembled from two Playwright screen recordings, in order:

1. **Desktop, 1280 x 800** - chapter cards between segments: home page, catalogue filtering across 88 products, a product page with its three-view gallery, the server-side cart, signing in to an account, a pre-filled checkout, the confirmation, order history plus guest tracking, admin login, the KPI dashboard, a product price edit reflected on the storefront, the order lifecycle, the customer list, and the closing card. The price edit is reverted at the end so the seed data is left as it was.
2. **Mobile, 390 x 844** - the phone menu, the two-column catalogue, a product page, sign-in and the account page, order tracking, and the stacked admin cards.

The assembled cut is **3 min 53 s at 1280x800, 5.6 MB** - inside the 3-5 minute brief. It predates the reviews, promo-code and Terms changes, the admin UX round (header icons, Google Maps links, skeletons and inline order actions) and this round's admin performance and account-page redesign, so those screens are proven by `ui-report.json`, `screenshots/`, `api-test-log.txt`, `test-log.txt` and the live captures instead. The raw `.webm` recordings are intermediate and git-ignored; `npm run evidence:mp4` rebuilds the MP4 from them, padding the mobile clip onto the desktop canvas and speeding up only if the total would exceed the brief.

## How the brief's checks map to evidence

| # | Check in the brief | Where it is proven |
| --- | --- | --- |
| 1 | Search, category filter and price sort combine; empty and invalid states | `api-test-log.txt` (store catalogue), `1280-products-q-pen-sort-price-asc.png`, `1280-products.png` |
| 2 | Cart merges duplicates, persists, and the 325.50 math is exact | `api-test-log.txt` (cart preview, money), `1280-cart.png`, `1280-cart-after-add.png` |
| 3 | Empty checkout, invalid fields and invalid quantities are blocked | `api-test-log.txt` (checkout validation), `1280-checkout.png` |
| 4 | Inactive and zero-stock products cannot be ordered; changes are detected | `api-test-log.txt` (409 out_of_stock / price_changed), `1280-order-confirmation.png` |
| 5 | Success shows a confirmation, reaches admin, reduces stock, clears the cart | `api-test-log.txt` (order creation), `1280-order-confirmation.png`, `1280-admin-overview.png` |
| 6 | Admin edits appear on the storefront; referenced records cannot be deleted | `api-test-log.txt` (CRUD guards, immutability), `video` chapter 9-10 |
| 7 | Valid status transitions save, invalid ones fail, cancel restocks once | `api-test-log.txt` (status machine, cancellation), `1280-admin-orders-<id>.png` |
| 8 | Completed totals and unique-email counts match | `api-test-log.txt` (overview), `1280-admin-overview.png`, `1280-admin-customers.png` |
| 9 | Order snapshots stay immutable; data persists across restarts | `api-test-log.txt` (immutability), `1280-admin-orders-<id>.png` |
| 10 | All screens clean at phone, tablet and desktop widths, no console errors | `ui-report.json` (0 console errors, 0 page errors, no layout issues, 0 fields under 16 px), all `390-*.png`, `768-*.png` and `1280-*.png` |
| + | Accounts: register, sign in, remember me, forgot/reset, profile, order history | `api-test-log.txt` (customer accounts), `390-register.png`, `1280-login.png`, `1280-account.png` |
| + | One password policy everywhere, with a confirm field and a strength meter | `ui-report.json` (password checks), `390-register.png`, `1280-register.png` |
| + | International delivery and phone numbers | `api-test-log.txt` (international customers), `ui-report.json` (US/GB registration, US checkout), `1280-checkout.png` |
| + | Every product has three matching views, browsable on the product page | `api-test-log.txt` (gallery), `1280-products-brass-task-lamp.png`, `video` chapter 2 |
| + | Star ratings, reviews and sold counts per product | `api-test-log.txt` (reviews), `ui-report.json` (review publish check), `1280-products-brass-task-lamp.png` |
| + | Promo codes verified server-side, applied atomically, admin-managed | `api-test-log.txt` (promos), `ui-report.json` (promo check), `1280-checkout.png`, `1280-admin-promos.png` |
| + | Terms & Conditions page | `390-terms.png`, `1280-terms.png`, `768-terms.png` |
| + | Holds 1,000 concurrent shoppers; no oversell under a race | `load-test-log.txt` |
| + | Guest order tracking | `api-test-log.txt` (tracking), `1280-track-order.png`, `1280-track-order-result.png` |
| + | Admin can accept and process a new order from the list | `ui-report.json` (`checks.adminOrders`: inline Accept order -> Confirmed), `1280-admin-orders.png` |
| + | Admin pages lazy-load their data with skeletons and progressive lists | `ui-report.json` (`checks.adminOrders.skeletonShown`, `showMore`), `admin.tsx` (`AdminPageSkeleton`, `LazyListFooter`) |
| + | Addresses open in Google Maps from storefront and admin | `ui-report.json` (`checks.maps`: checkout, confirmation, account, admin order), `1280-checkout.png`, `1280-account.png`, `1280-admin-orders-<id>.png` |
| + | Profile and cart are icons in the header, with labelled mobile links | `ui-report.json` (`checks.headerIcons` at all seven widths), `390-home.png`, `1280-home.png` |
| + | Admin clicks stay fast: the shell stays mounted and the session is checked once | `admin-nav-performance.json`, `test-log.txt` section 8.1 |
| + | The account page is balanced, mobile-friendly and keeps the Maps helper separate from Save | `1280-account.png`, `390-account.png`, `live-1280-account.png`, `live-390-account.png` |

## A note on state

The screenshots and video were captured against the local D1 database after scripted purchases, so the dashboard shows non-zero numbers instead of an empty console. Both are real reads of D1; the counts differ between runs only because each run places its own orders. To get back to a clean seed:

```bash
npm run db:reset
```

`db:reset` deletes only `.wrangler/state/v3/d1` (it refuses to run outside the project), re-applies all five migrations and re-seeds 4 categories, 88 products with galleries, 3 promo codes, 132 fictional sample reviews and the demo customer.
