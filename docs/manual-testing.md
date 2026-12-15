# Manual testing guide — MonoDesk

This is the working method behind the test log in this repository: how to test the store by hand, what to look for, and how to record it. Automated checks catch regressions; manual testing answers a different question — *would a real person understand and complete this task without getting stuck?*

## 1. The basic idea

Manual testing is a short, repeatable experiment:

1. **Read the requirement.** Turn it into one observable promise, such as "a product referenced by an order cannot be deleted".
2. **Set up a known state.** Start from a clean seed so you know the expected stock and order counts.
3. **Write the steps and the expected result *before* you execute them.** This stops you from adjusting the expectation to whatever the app happens to do.
4. **Execute slowly and watch everything**: the page, the browser Console, the Network tab, and the URL. A "working" screen can hide a 500 response or stale data.
5. **Compare actual with expected.** Record **Pass**, **Fail**, or **Not tested**, plus one sentence of evidence. A failure is useful; a vague "looks fine" is not.
6. **After a fix, retest the exact failure and the surrounding happy path.** That is regression testing.

Test the **boundaries** (zero, maximum, empty, too long), the **negative path** (wrong email, stale price, illegal status), **state changes** (refresh, back button, second tab), and **different roles** (guest, signed-in customer, admin). Do not only click the happy path.

## 2. Prepare the environment

```bash
npm install
npm run db:reset     # clean local data: 90 products, 4 categories, 3 promos
npm run dev          # http://localhost:5173
```

- Customer demo login: `qa.customer@monodesk.demo` / `DeskCustomer2026!`
- Admin demo login: `admin@monodesk.demo` / `MonoDeskDemo2026`
- Use **two browser contexts** — for example a normal window for the store and a private window for the admin dashboard — so the sessions do not overwrite each other.
- Open DevTools (F12): **Console** for JavaScript errors, **Network** for request status and response bodies, **Application → Local Storage → `monodesk.cart.v1`** to inspect the cart.
- For responsive checks, use the device toolbar and enter **375 × 812**, **768 × 1024** and **1280 × 800**.
- `npm run db:reset` destroys local data. Never run it against the deployed site, and never test with real personal data or real credentials.

A useful test case has this shape:

| Field | Example |
| --- | --- |
| ID | TC-CART-02 |
| Precondition | Clean seed; cart empty |
| Steps | Add the Graphite Rollerball Pen twice, then add the Sticky Note Trio once |
| Expected | Two lines; pen quantity 2; subtotal and total PHP 325.50 |
| Actual | What you observed |
| Result | Pass / Fail / Not tested |
| Evidence | Screenshot, Console/Network note, order number |

For a bug report, always include: environment, precondition, exact steps, expected, actual, severity, and evidence. "Checkout is broken" cannot be actioned; "Place order returns 409 after an admin changes the price, and the cart is kept" can.

## 3. The ten acceptance checks, step by step

Use these alongside the recorded results in `docs/evidence/acceptance-test-log.md`.

### 01 — Search, category filter, and both price sorts

1. Go to **Shop all**.
2. Search `pen`; then choose **Writing tools**; check every result is a pen and a writing tool.
3. Sort **Price: low to high**; verify the prices never decrease as you read down.
4. Sort **Price: high to low**; verify they never increase.
5. Search `zzzz-no-such-product`; verify a clear empty state, not a blank page.
6. Open **Desk accessories** as a category; verify the results narrow.
7. Visit `/products/oak-pen-tray` (the seeded inactive product). It must not be purchasable and must not appear in listings.
8. Visit `/products/walnut-monitor-riser` (active, zero stock). It should stay visible with **Out of stock** and a disabled Add button.

**Pass when** all three controls combine correctly, the empty state is clear, and invalid states cannot be ordered.

### 02 — Cart merge, persistence, and the PHP 325.50 example

1. Open **Graphite Rollerball Pen** (PHP 120.00) and add it.
2. Open **Sticky Note Trio** (PHP 85.50) and add one.
3. Open the cart, set the pen quantity to **2**.
4. Check the two lines, unit prices, line totals, subtotal, and total. The expected total is **PHP 325.50**.
5. Add the pen once more. It must update the existing line, not create a second pen line.
6. Refresh the page. The same lines and quantities must still be there.
7. Try to set quantity to 0, a negative value, a fraction, or more than the displayed stock. It must be rejected or clamped, not accepted.
8. Remove everything; checkout must be blocked while the cart is empty.

**Pass when** there are no duplicate lines, the total is exactly PHP 325.50, the cart survives refresh, and invalid quantities cannot be submitted. The API suite repeats the arithmetic in integer centavos.

### 03 — Checkout validation and quantity guards

1. With an empty cart, open `/checkout`; the page must explain the empty cart and not show a payable form.
2. Add a product and go to checkout.
3. Submit with a blank name, whitespace-only name, malformed email, blank contact, blank address, and no payment method. Each must be rejected with a field-level message.
4. Enter an invalid email again; the form must show the problem before any order is created.
5. Check quantity limits from the cart in both the UI and the request body (Network tab). The server must reject zero, negative, fractional, and above-stock quantities even if the browser is bypassed.

**Pass when** nothing reaches "order saved" while invalid and the interface explains what to fix.

### 04 — Inactive / out-of-stock items and checkout rechecks

1. Try a direct link to an inactive product; it must be blocked. Try an out-of-stock product; Add must be disabled.
2. Add an in-stock product to the cart and open checkout (do not submit yet).
3. In the admin window, change that product's price or hide it.
4. In the customer window, try to place the order. The server must detect the change and show the specific change; you must review before trying again. No order should be saved.
5. Put the product back to its old state and retry.

**Pass when** stale prices, stock, or availability cannot be ordered and the customer is told what changed.

### 05 — Successful order, failed save, cart clearing

1. Fill checkout with a valid name, email, contact, address, payment method, and optional notes.
2. Before submitting, note the product's stock and the cart contents.
3. Click **Place order** once. The button should disable while saving.
4. Expected: a unique order number, initial **Pending** status, customer details, payment, items, and total; the cart badge becomes empty; the admin **Orders** list shows the same order and total.
5. Refresh the product page; the stock must have dropped by the ordered quantity.
6. Failure case: repeat the stale-price situation from check 04, or stop the server before submitting. No confirmation may appear, and the cart must still contain the items when you return.

**Pass when** success is complete on both sides and failure never loses the cart or fakes a confirmation.

### 06 — Admin changes, refresh, and delete guards

1. In admin, create a category (for example "QA Testing") and a new active product in it with a valid price and stock.
2. In the customer window, refresh the catalogue and search for it. It must appear.
3. Edit its name, price, description, and stock; refresh the storefront; the changes must be visible.
4. Hide it; refresh; it must disappear and its direct URL must be blocked.
5. Try deleting a category that still has products: it must be blocked with an explanation.
6. Place an order containing a product (for example Contour Mechanical Pencil). In admin, delete that product. The hard delete must be refused and the interface must offer **Mark inactive instead**. Dismiss it and verify the order history is intact.
7. Restart `npm run dev`; verify the category, product, and order still exist.

**Pass when** the two interfaces agree, referenced records are preserved, and data survives a restart.

### 07 — Status machine and one-time restock

1. Place a fresh order and open it in admin. Only legal next steps should be available.
2. Accept it (Pending → Confirmed), then advance Confirmed → Preparing → Shipped → Completed. Remove the ability to jump over a step; a direct invalid request (for example Pending → Shipped in the API) must return **409**.
3. Cancel a **Pending** or **Confirmed** order from the customer account or the guest tracking page (a Completed order must not offer cancellation).
4. Note the stock before the order and after cancellation. It must be restored exactly once.
5. Refresh the tracking page and the admin page. The status must still be **Cancelled** and stock must not increase again.
6. Try cancelling again (the button should be gone; an API retry must be rejected). The stock must stay the same.

**Pass when** only legal transitions save, cancel is one-time, and refresh does not duplicate the restock.

### 08 — Overview totals and unique customers

1. In admin, count and sum the orders in **Orders** for a small controlled set: complete one order, cancel another, and leave a third pending.
2. Open **Overview**. Check all six figures against your own list:
   - Total products — every record, including hidden products.
   - Total orders — every saved order, including cancelled ones.
   - Pending and Completed counts — the matching statuses.
   - Total customers — unique normalized checkout emails. Place two orders with `Case.User@Example.com` and `case.user@example.com`; they should count as one customer.
   - Total sales — only Completed orders, never Pending, Cancelled, Shipped, etc.
3. Refresh and compare again. The numbers must not drift.
4. Optional: use the admin orders CSV export and sum the completed totals in a spreadsheet.

**Pass when** every figure matches the underlying orders and the definitions are exactly those in the brief.

### 09 — Order snapshots and persistence

1. Place an order for a product at its current price and note the product name and price on the confirmation/tracking page.
2. In admin, change that product's name and price.
3. Reopen the old order in admin and on the customer tracking page. The line must still show the **original** name and unit price and the original total; new orders use the new price.
4. Refresh both windows.
5. Restart the dev server (Ctrl+C, then `npm run dev`), and check again. With the D1 backend the data survives. (A LocalStorage-only build would survive only in that same browser profile; this project uses D1.)

**Pass when** historical orders never change and the data survives both refresh and restart.

### 10 — Responsive and console checks

1. At **375 px**, **768 px** and **1280 px**, open every customer page (home, products, a product with variants, the bundle, cart, checkout, confirmation, track order, account, login) and every admin page (login, overview, products, orders, order detail, returns, categories, customers, promos, reviews).
2. At 375 px and 768 px, open the mobile menu; verify every link is reachable (the panel scrolls on short viewports), and confirm the footer link groups are in 2 columns at 375 px and 3 at 768 px. At 1024 px and above, confirm the desktop nav stays on one line, then use the account and cart links.
3. Check that no control is cut off and the page never scrolls horizontally. At 375 px and 768 px the admin products, categories, promos, orders and customers lists use cards with their row actions visible without sideways scrolling; at 1280 px the tables return. On the catalogue confirm one sort control, aligned cards, and View details / purchase actions stacked at 375 and 768 px but side by side at 1280 px. On checkout the payment cards are one column at 375 px, two at 768 px and three at 1280 px. At phone width the admin nav shows all eight sections in two rows; from 768 px the sidebar is used.
4. On a phone every input should be at least 16 px tall text (to avoid iOS zoom) and tappable controls at least 44 px. Tab through the main form and confirm the focus outline is visible.
5. Keep the Console open: zero uncaught errors on each page. In Network, no unexpected 4xx/5xx during normal navigation.

**Pass when** all three widths are usable and the console stays clean. The automated sweep checks seven widths from 360 to 1280 and records screenshots; the responsive shell is also reviewed there at 1024 px.

## 4. Exploratory passes worth doing

After the checklist passes, spend ten minutes trying to break it:

- Double-click **Place order** quickly; refresh mid-request; use the browser Back button after confirmation.
- Keep checkout open while an admin changes price, stock, or visibility.
- Add the same product in two tabs; refresh; then place an order in one tab.
- Submit long names/notes, Unicode, leading/trailing spaces, and malformed phone numbers.
- Open an admin URL while signed out; log out in one tab and use the other.
- Search with punctuation and SQL-like text; confirm nothing leaks and the empty state is graceful.
- Use the site on a slow connection (DevTools Network throttling); check that buttons say what is happening and do not double-submit.
- Take a screenshot before and after each state change so the evidence is easy to follow.

Record anything surprising even if it turns out to be by design — it may be a wording or discoverability bug.

## 5. Finishing a test session

1. Put the results in a log next to the requirement ID (see `docs/evidence/acceptance-test-log.md`).
2. Include environment, date, build/commit, and whether data was clean at the start.
3. Separate **Fail** from **Not tested**. Never mark something Pass because "it should work" — cite what you actually observed.
4. List known issues honestly; the assessment rewards understanding over pretending everything is finished.
5. Keep the clean seed command in the README so a reviewer can reproduce your run.
