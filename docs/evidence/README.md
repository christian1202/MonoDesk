# Evidence

Everything in this folder was produced by running the application in this repository against a real D1 database, locally and on Cloudflare. Nothing is a mock-up.

The deployed instance is <https://monodesk.flowcheck.workers.dev>; `test-log.txt` sections 8, 12, 13, 14 and 15 record the deploys and the post-deploy checks against that origin, and `live/` holds the captures taken from it.

| Artifact | What it proves | Reproduce with |
| --- | --- | --- |
| `acceptance-test-log.md` | Pass, Fail or Not tested for each of the ten assessment checks, with its evidence | follow `docs/manual-testing.md`; the automated evidence is cited in each row |
| `../manual-testing.md` | The manual-testing method and a step-by-step walkthrough for each of the ten checks, including the bug-report format | read `docs/manual-testing.md` |
| `api-test-log.txt` | 230 API acceptance checks pass against a live dev server | `npm run test:api` (with `npm run dev` running) |
| `load-test-log.txt` | 1,000 concurrent reads (all 200, 0 errors) and an oversell race (3 of 10 win) | `npm run test:load` (with `npm run dev` running) |
| `admin-nav-performance.json` | Live admin navigation before and after the shell fix: 379-1,040 ms heading times and 1-2 session re-checks per click before, 65-134 ms and zero session re-checks after | Playwright against the deployed origin; method and raw timings are in the file and transcribed in `test-log.txt` section 8 |
| `rating-picker-probe.log`, `performance-probe.log`, `cache-invalidation-probe.log`, `cross-tab-cache-probe.log`, `prefetch-stale-probe.log`, `live-rating-performance.log`, `live-prefetch-stale-probe.log`, `image-cache-probe.json`, `image-revalidate-probe.json` | Star-picker interaction, local and live navigation timings (including idle prefetch and stale initial paint), cache headers, cache invalidation after admin writes and across tabs, and the live image-cache diagnosis (cold 87 images p50 193 ms / p95 336 ms; normal reload 87/87 from cache at 0 ms, 0 conditional requests) | Playwright probes against the local dev server and the deployed origin; transcribed in `test-log.txt` sections 14 and 15 |
| `test-log.txt` | The full verification transcript: typecheck, production build, API suite, UI sweep, load probe, deploy packaging, live checks, live admin-navigation timings, the latest assessment polish pass in section 12, the mobile/tablet responsive pass in section 13, the star-rating and layered-caching performance pass in section 14, and the idle-prefetch, stale-paint and 50-80 ms performance pass in section 15 | the commands in that file |
| `ui-report.json` | Machine-readable UI sweep: per-route overflow, clipped controls, undersized taps, console errors, password/registration/international checkout checks, header icon, Google Maps, admin skeleton, inline order processing, variants/bundles, overview alerts and chart, pagination/export, guest cancellation, the return lifecycle, and responsive shell checks (header mode and single-line desktop nav, scrollable menu links, exact footer columns, single sort control, aligned and stacked card actions, review empty state, payment columns, admin nav rows and overflow) | `npm run test:ui` |
| `screenshots/` | Every storefront, account and admin screen at 390 px, 768 px and 1280 px | `npm run test:ui` |
| `public/images/products/` | The catalogue art: 264 deterministic WebP renders (88 base product entries x 3 views; the two bundles reuse component photographs) | `python3 scripts/render-products.py` |
| `video/monodesk-demo.mp4` | The end-to-end walkthrough (desktop + mobile) | `npm run evidence:video` then `npm run evidence:mp4` |
| `live/` | 55 captures of the deployed Worker at <https://monodesk.flowcheck.workers.dev> (home, catalogue, product with reviews, the variant and bundle pages at 1280 and 390 px, login, register, checkout with promo or a Google Maps link, the redesigned order confirmation at 1280 and 390 px, Track an order empty/result/cancelled at 1280 and 390 px, the mobile/tablet responsive shell at 390, 768 and 1024 px (open menus, the 1024 header, the 768 checkout payment grid, the 768 admin card lists), Terms, the account page, admin sign-in with its simulation notice, admin overview with alerts and the 14-day sales chart at 1280 and 390 px, admin products with pagination/export, the admin delete-guard offer, admin orders with the Payment column, admin returns, admin promos/reviews, the admin order detail with its timeline and map link, and the live Google Play-style rating picker at 390, 768 and 1280 px plus refreshed product-review captures) | open the live URL; the checks are transcribed in `test-log.txt` sections 8, 12, 13, 14 and 15 |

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
- variants and bundles: cheapest active variant price, variant order/cancel restoring variant stock and `units_sold`, bundle component stock and restore, bundle unavailable, admin variant/bundle CRUD and validation, and the `product-options` picker;
- self-service cancellations and returns: signed-in and guest cancellation, return eligibility/reasons, one open return, Requested/Approved/Declined/Received lifecycle, one-time restock and `units_sold` restore, wrong email rejected;
- timeline and notes: Pending placed event, admin status notes, private notes hidden from customer surfaces, customer-visible notes shown, guest and account filtering;
- admin operations: overview sales series/alerts/returns fields, order and product pagination and filters, CSV export headers/BOM/escaping, product export;
- guest order tracking: matching details `200`, wrong email `404`, another customer `404`;
- security: cross-origin POST `403`, brute-force `429` with retry-after, JSON 404, CSP and `X-Frame-Options` headers.
- public cache policy: public JSON uses `public, max-age=0, must-revalidate`, security headers are present on edge misses, the first read is `x-edge-cache: MISS` and the second `HIT` with the same body, and failed public reads plus `/api/auth/me` and `/api/admin/overview` are `no-store`.

The last run ends with `230 passed, 0 failed`.

## Rating and performance probes

These logs cover the star-picker control, the caching work, idle prefetch, stale initial paint and the image-cache diagnosis; the same results are in `test-log.txt` sections 14 and 15.

- `rating-picker-probe.log` - Chromium at 390 and 1280 px: the picker starts at 5, hovering star 3 fills three, clicking 2 selects 2, ArrowRight selects 3, the focus ring is visible and there are no console errors.
- `performance-probe.log` - local dev server: cold home load 981 ms; cached in-app navigation 35-101 ms (first product click 260 ms with one detail request); after hover prefetch 63 ms with 0 API calls; warm reload 853 ms; store reads report `x-edge-cache` MISS then HIT.
- `cache-invalidation-probe.log` - categories go MISS then HIT; an admin-created category makes the next public read a MISS with the new data and the following read a HIT; deletion likewise; `/api/auth/me` and `/api/admin/overview` are `no-store`; CSP and `X-Frame-Options` are present on hits and misses.
- `cross-tab-cache-probe.log` - after the second tab signs in (a non-GET), the first tab's next in-app catalogue navigation refetches promos, categories and products.
- `live-rating-performance.log` - the deployed origin: picker behavior at 390, 768 and 1280 px; HTML revalidates, hashed assets cache for a year, product images for 30 days with stale-while-revalidate, public APIs go MISS then HIT, auth is `no-store`; cached in-app navigation 23-68 ms with no list/category/promo/auth requests (background detail prefetches only), product open after hover prefetch 59 ms, first product click 339 ms, warm reload 1,000 ms, cold load 1,646 ms; a normal image reload served 87/87 from cache at 0 ms.
- `prefetch-stale-probe.log` - local dev server: 2 visible-card idle prefetches at 390 px (6 at 1280 px); a mobile tap opened the product in 98 ms and a desktop no-hover programmatic click in 75 ms, both with 0 detail requests; after 16.5 s (past the 15 s catalogue TTL) with `/api/store/products` delayed 900 ms, the stale first card painted in 27 ms before the list response, which returned at 1,111 ms.
- `live-prefetch-stale-probe.log` - the deployed origin: 2 visible-card idle prefetches at 390 px and 6 at 1280 px; mobile tap open 108 ms and desktop no-hover click 43 ms, both with 0 detail requests; the stale first card painted in 28 ms before a 900 ms delayed catalogue revalidation returned at 1,088 ms.
- `image-cache-probe.json` / `image-revalidate-probe.json` - the deployed origin: a cold catalogue visit requested 87 images, all 200, p50 193 ms, p95 336 ms, slowest 577 ms, with `Cache-Control: public, max-age=2592000, stale-while-revalidate=86400`; a normal reload served 87/87 from cache at 0 ms with 0 conditional requests. The attempted CDP hard-reload bypass did not bypass the cache, so the exact 304 rows from the DevTools trace were not reproduced; a 304 carries headers only and is bounded by the 562.5 ms Fast 3G round-trip time.

## ui-report.json and screenshots

Full-page captures from `scripts/ui-check.mjs` (Chromium, real dev server). The sweep runs every route at **seven viewports** - 360x780, 390x844, 430x932, 768x1024, 834x1112, 1024x768 and 1280x900 - and saves PNGs at 390 px (phone), 768 px (tablet) and 1280 px (desktop). Two mid-flow states (pre-filled checkout, tracking result) are desktop-only:

**Storefront** - `home`, `products`, `products-q-pen-sort-price-asc` (search + category + sort at once), `products-brass-task-lamp` (product detail, including the three-view gallery, reviews and review form), `products-brass-pen-cup` (variant options), `products-writers-desk-set` (bundle contents), `cart`, `cart-after-add`, `checkout`, `checkout-prefilled`, `order-confirmation`, `order-confirmation-international`, `track-order`, `track-order-result`, `terms`, `support-shipping-returns`, `studio-materials`.

**Accounts** - `login`, `register`, `forgot-password`, `account` (delivery details; password and "Need a hand?" help card; order history).

**Admin console** - `admin-login`, `admin-overview`, `admin-products`, `admin-categories`, `admin-orders`, `admin-returns`, `admin-customers`, `admin-promos`, `admin-reviews`, plus individual order detail captures (`admin-orders-<id>`).

Each file is prefixed with the viewport width: `390-*.png` (phone), `768-*.png` (tablet) and `1280-*.png` (desktop). The audit behind these shots asserts, per page: zero console errors, zero uncaught page errors, no horizontal page overflow (`scrollWidth - clientWidth <= scrollbar`), no controls clipped outside the viewport, and exactly one `h1`. On widths below 768 px it additionally asserts that no text field computes below 16 px - the threshold at which iOS Safari zooms on focus - and that no tap target is under 44 px. Below `md` the admin mobile nav becomes a two-row grid of all eight sections, with no horizontal nav scroll or page overflow. Below `xl` the five admin list tables (products, categories, promos, orders and customers) use their stacked card layout so row actions stay on screen; the compact Overview low-stock table switches below `md`.

Nothing is staged: the script registers a customer (first with a mismatched confirmation, then for real), reads the strength meter, registers a US and a GB phone number, adds products to the cart, signs in as the demo customer, checks the pre-filled checkout, clicks *Place order*, waits for the real `/order/ORD-...` route, then places an international order to confirm only Bank Transfer is offered, and finally tracks the guest order from `/track-order`. At desktop width it also applies an unknown promo code (message shown, total intact) and then WELCOME10 (PHP 475.00 off a PHP 4,750.00 lamp, total PHP 4,275.00); on a phone it publishes a real review on the lamp page, confirms it appears on the product, then removes that QA review through the admin API so the seed data stays clean. Every width checks that the header has a visible cart icon and a visible profile icon. The checkout and confirmation pages must render a Google Maps link carrying the typed address, opening in a new tab with the map icon; the signed-in account page and the admin order detail must render one too. The account page is audited at every width with its delivery, password, help and order-history cards. The assessment pass also checks that product cards show a View details link and their purchase action (Add to cart, Choose options or Out of stock), that the admin login states it is simulated and not for production, that the six Overview labels are present, that the confirmation page has no email-arrival claim and shows the order summary, delivery, next steps and timeline, that Track an order explains what the page can do and renders progress, that admin order rows carry a Payment column, and that deleting an order-referenced product offers Mark inactive instead. The responsive pass measures the shared shell at every width: below 1024 px the header must show the menu (seven links inside the viewport, scrollable) and hide the desktop nav, while 1024 px and wider do the reverse and keep every visible nav label on one line without overflow; the footer must use exactly 2 columns below 640 px, 3 below 1024 px and 4 from 1024 px; the filtered catalogue must have exactly one visible sort control, aligned card action rows, and stacked card actions below 1280 px (side by side at 1280 px); the product review column must not repeat the "No reviews yet" empty state at 390/768 px; checkout payment cards must form 3 rows on phones, 2 on tablets and small laptops, and 1 from xl, with no card under 160 px wide; and every visible admin nav must contain all eight sections inside the viewport with no nav scroll overflow, in exactly two rows below 768 px. On tablets and small laptops the products, categories, promos, orders and customers lists must hide their tables and show cards below xl, and no interactive control may be clipped at the viewport edge on any audited route.

At desktop width the sweep exercises the new release end to end. A variant product must show two radio options, keep Add to cart disabled until one is chosen, then add the chosen option to the cart as its own line; a bundle product must show "What's inside", three components and a bundle line in the cart. The admin overview must show three alert cards (pending orders, low stock, open returns) with links, the `Sales, last 14 days` heading and an SVG chart with an accessible label and 14 daily bars. Products must paginate to page 2 and expose an Export CSV link; orders must expose an Export CSV link and a status filter. The admin orders list is put under a delayed API response to observe its loading skeleton, then the freshly placed order is accepted with the row-level *Accept order* button (status read back as Confirmed). The script then advances it through Preparing, Shipped and Completed with a customer-visible note, requests a return from guest tracking (Damaged or defective), approves it and marks it Received in `/admin/returns`, and audits the resulting Completed admin detail: five timeline entries, a private note, the return history and a Google Maps link. It also cancels a second guest order from tracking and confirms the status is Cancelled. Last run: 172 audited pages at seven widths, 79 screenshots at 390/768/1280, 0 console errors, 0 page errors, 0 overflow, 0 small inputs, 0 small tap targets, violations none.

## video

`monodesk-demo.mp4` is assembled from two Playwright screen recordings, in order:

1. **Desktop, 1280 x 800** - chapter cards between segments: home page, catalogue filtering across 88 products, a product page with its three-view gallery, the server-side cart, signing in to an account, a pre-filled checkout, the confirmation, order history plus guest tracking, admin login, the KPI dashboard, a product price edit reflected on the storefront, the order lifecycle, the customer list, and the closing card. The price edit is reverted at the end so the seed data is left as it was.
2. **Mobile, 390 x 844** - the phone menu, the two-column catalogue, a product page, sign-in and the account page, order tracking, and the stacked admin cards.

The assembled cut is **3 min 53 s at 1280x800, 5.6 MB** - inside the 3-5 minute brief. It predates the reviews, promo-code and Terms changes, the admin UX round (header icons, Google Maps links, skeletons and inline order actions), the admin performance and account-page redesign, the variants/bundles/returns release, the assessment polish pass (the redesigned confirmation and Track an order pages), and the mobile/tablet responsive pass (header menu, product-card actions, checkout payment grid and admin card layout), the rating-picker and layered-caching performance pass, and the idle-prefetch and stale-paint performance pass, so those screens are proven by `ui-report.json`, `screenshots/`, `api-test-log.txt`, `test-log.txt` and the live captures instead. The raw `.webm` recordings are intermediate and git-ignored; `npm run evidence:mp4` rebuilds the MP4 from them, padding the mobile clip onto the desktop canvas and speeding up only if the total would exceed the brief.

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
| + | Google Play-style rating picker, layered storefront caching, idle prefetch and stale initial paint | `rating-picker-probe.log`, `performance-probe.log`, `prefetch-stale-probe.log`, `live-prefetch-stale-probe.log`, `image-cache-probe.json`, `image-revalidate-probe.json`, `live-rating-performance.log`, `test-log.txt` sections 14 and 15, `live-390-rating-picker.png` |
| + | Promo codes verified server-side, applied atomically, admin-managed | `api-test-log.txt` (promos), `ui-report.json` (promo check), `1280-checkout.png`, `1280-admin-promos.png` |
| + | Terms & Conditions page | `390-terms.png`, `1280-terms.png`, `768-terms.png` |
| + | Holds 1,000 concurrent shoppers; no oversell under a race | `load-test-log.txt` |
| + | Guest order tracking | `api-test-log.txt` (tracking), `1280-track-order.png`, `1280-track-order-result.png` |
| + | Admin can accept and process a new order from the list | `ui-report.json` (`checks.adminOrders`: inline Accept order -> Confirmed), `1280-admin-orders.png` |
| + | Admin pages lazy-load their data with skeletons and server-paginated lists | `ui-report.json` (`checks.adminOrders.skeletonShown`, `checks.adminProducts.pagination`/`page2`, `checks.adminOrders.pagination`), `admin.tsx` (`AdminPageSkeleton`, `LazyListFooter`) |
| + | Product variants (finish, colour, material) and bundles | `api-test-log.txt` (variants and bundles), `ui-report.json` (`checks.productOptions`), `1280-products-brass-pen-cup.png`, `1280-products-writers-desk-set.png`, `1280-cart.png`, `1280-admin-products.png` |
| + | Customer self-service cancellations and return requests | `api-test-log.txt` (self-service), `ui-report.json` (`checks.customerActions`: guest cancel, return lifecycle), `1280-track-order-result.png`, `1280-account.png`, `1280-admin-returns.png`, `1280-admin-orders-<id>.png` |
| + | Order status timeline and customer-visible / private notes | `api-test-log.txt` (timeline and notes), `ui-report.json` (`checks.adminOrderTimeline`, `checks.customerActions.timeline`), `1280-admin-orders-<id>.png`, `1280-track-order-result.png` |
| + | Admin low-stock / pending-order / open-return alerts and sales chart | `api-test-log.txt` (admin operations), `ui-report.json` (`checks.adminOverview`), `1280-admin-overview.png` |
| + | CSV export and server-side pagination | `api-test-log.txt` (admin operations: exports, pagination), `ui-report.json` (`checks.adminProducts`, `checks.adminOrders`), `1280-admin-products.png`, `1280-admin-orders.png` |
| + | Storefront visual consistency pass | `ui-report.json` (0 console/page errors, 0 overflow, 0 undersized inputs or tap targets at seven widths), all `390-*.png`, `768-*.png`, `1280-*.png` |
| + | Addresses open in Google Maps from storefront and admin | `ui-report.json` (`checks.maps`: checkout, confirmation, account, admin order), `1280-checkout.png`, `1280-account.png`, `1280-admin-orders-<id>.png` |
| + | Profile and cart are icons in the header, with labelled mobile links | `ui-report.json` (`checks.headerIcons` at all seven widths), `390-home.png`, `1280-home.png` |
| + | Admin clicks stay fast: the shell stays mounted and the session is checked once | `admin-nav-performance.json`, `test-log.txt` section 8.1 |
| + | The account page is balanced, mobile-friendly and keeps the Maps helper separate from Save | `1280-account.png`, `390-account.png`, `live-1280-account.png`, `live-390-account.png` |

## A note on state

The screenshots and video were captured against the local D1 database after scripted purchases, so the dashboard shows non-zero numbers instead of an empty console. Both are real reads of D1; the counts differ between runs only because each run places its own orders. To get back to a clean seed:

```bash
npm run db:reset
```

`db:reset` deletes only `.wrangler/state/v3/d1` (it refuses to run outside the project), re-applies all six migrations and re-seeds 4 categories, 90 products (88 base products plus 2 bundles, with 10 variants on 5 products), 3 promo codes, 132 fictional sample reviews and the demo customer.
