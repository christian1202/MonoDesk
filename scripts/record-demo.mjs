import pw from "playwright";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const BASE = process.env.BASE_URL ?? "http://localhost:5173";
const DIR = resolve("docs/evidence/video");
mkdirSync(DIR, { recursive: true });

const ADMIN = {
  email: process.env.ADMIN_EMAIL ?? "admin@monodesk.demo",
  password: process.env.ADMIN_PASSWORD ?? "MonoDeskDemo2026",
};
const CUSTOMER = {
  email: process.env.CUSTOMER_EMAIL ?? "qa.customer@monodesk.demo",
  password: process.env.CUSTOMER_PASSWORD ?? "DeskCustomer2026!",
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForUrl(page, pattern, label, timeout = 20000) {
  try {
    await page.waitForURL(pattern, { timeout });
  } catch (error) {
    throw new Error(`${label} did not reach ${pattern} (stuck at ${page.url()})`, { cause: error });
  }
}

function cardHtml(title, lines) {
  const html =
    '<!doctype html><html><head><meta charset="utf-8"><style>' +
    "html,body{margin:0;height:100%;background:#17181a;color:#f7f5f0;font-family:Georgia,'Times New Roman',serif;display:grid;place-items:center}" +
    ".wrap{max-width:820px;padding:0 56px}" +
    ".eyebrow{font-family:system-ui,sans-serif;font-size:12px;letter-spacing:.28em;text-transform:uppercase;color:#a4783f;margin-bottom:22px}" +
    "h1{font-size:52px;line-height:1.1;margin:0 0 20px;font-weight:400}" +
    "p{font-family:system-ui,sans-serif;font-size:17px;line-height:1.6;color:#cdc6b6;margin:0}" +
    '</style></head><body><div class="wrap"><div class="eyebrow">MonoDesk</div><h1>' +
    title +
    "</h1><p>" +
    lines +
    "</p></div></body></html>";
  return "data:text/html;charset=utf-8," + encodeURIComponent(html);
}

async function scrollThrough(page, hold = 480) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  const step = await page.evaluate(() => window.innerHeight * 0.7);
  for (let y = 0; y < height; y += step) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
    await wait(hold);
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await wait(300);
}

async function typeInto(page, selector, value, delay = 55) {
  await page.click(selector);
  await page.fill(selector, "");
  await page.type(selector, value, { delay });
}

async function recordDesktop(browser) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    recordVideo: { dir: DIR, size: { width: 1280, height: 800 } },
  });
  const page = await context.newPage();
  const video = page.video();

  const showCard = async (title, lines, hold = 3000) => {
    await page.goto(cardHtml(title, lines));
    await wait(hold);
  };

  await showCard(
    "A single-origin store, end to end",
    "Cloudflare Workers / D1 / Drizzle / Hono / React<br/>Assessment walkthrough: storefront, accounts, checkout and the admin console.",
    3400,
  );

  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await wait(2400);
  await scrollThrough(page, 620);

  await showCard(
    "1 - Browsing 88 products",
    "Search, category filter and price sort across four shelves. Filtering and aggregation run in SQL, not in the browser.",
    2400,
  );
  await page.goto(BASE + "/products", { waitUntil: "networkidle" });
  await wait(1800);
  const searchResponse = page.waitForResponse(
    (res) => res.url().includes("/api/store/products") && res.url().includes("q=pen"),
  );
  await typeInto(page, 'input[type="search"]', "pen", 150);
  await searchResponse;
  await wait(2000);
  const categoryResponse = page.waitForResponse(
    (res) => res.url().includes("/api/store/products") && res.url().includes("category=writing-tools"),
  );
  await page.getByRole("button", { name: "Writing Tools" }).first().click();
  await categoryResponse;
  await wait(1600);
  const sortResponse = page.waitForResponse(
    (res) => res.url().includes("/api/store/products") && res.url().includes("sort=price_asc"),
  );
  await page.selectOption("select", "price_asc");
  await sortResponse;
  await wait(1800);
  await page.goto(BASE + "/products", { waitUntil: "networkidle" });
  await wait(1400);

  await showCard(
    "2 - A product page with a gallery",
    "Three views per product, switched from the thumbnail strip. Related objects come from the same category.",
    2200,
  );
  await page.goto(BASE + "/products/contour-mechanical-pencil", { waitUntil: "networkidle" });
  await wait(2200);
  await page
    .getByRole("button", { name: /^View 2/ })
    .first()
    .click()
    .catch(() => {});
  await wait(1500);
  await page
    .getByRole("button", { name: /^View 3/ })
    .first()
    .click()
    .catch(() => {});
  await wait(1500);
  await page
    .getByRole("button", { name: /^View 1/ })
    .first()
    .click()
    .catch(() => {});
  await wait(900);
  await scrollThrough(page, 420).catch(() => {});
  await page
    .getByRole("button", { name: /add to cart/i })
    .first()
    .click();
  await wait(1500);
  await page.goto(BASE + "/products/a5-dot-grid-notebook", { waitUntil: "networkidle" });
  await wait(1500);
  await page
    .getByRole("button", { name: /add to cart/i })
    .first()
    .click();
  await wait(1500);

  await showCard(
    "3 - The cart recalculates server-side",
    "Every change posts the cart to /api/store/cart/preview: stock, active status and price are re-checked, and money is integer centavos.",
    2400,
  );
  await page.goto(BASE + "/cart", { waitUntil: "networkidle" });
  await wait(2000);
  const plus = page.getByRole("button", { name: /increase/i });
  if (await plus.count()) {
    await plus.first().click();
    await wait(1500);
  }
  await scrollThrough(page, 400);

  await showCard(
    "4 - Accounts are optional, not required",
    "Sign in to keep delivery details on file and to see order history. Guest checkout still works exactly as before.",
    2600,
  );
  await page.goto(BASE + "/login", { waitUntil: "networkidle" });
  await wait(1600);
  await typeInto(page, 'input[name="email"]', CUSTOMER.email, 40);
  await typeInto(page, 'input[name="password"]', CUSTOMER.password, 40);
  await Promise.all([waitForUrl(page, /\/account/, "Customer sign-in", 15000), page.click('button[type="submit"]')]);
  await wait(2400);
  await scrollThrough(page, 520);

  await showCard(
    "5 - Checkout, pre-filled from the profile",
    "The form arrives with the saved name, email and address; every field is still editable at checkout.",
    2400,
  );
  await page.goto(BASE + "/checkout", { waitUntil: "networkidle" });
  await wait(2200);
  // Show the international rule: a US delivery offers bank transfer only.
  await page.selectOption('select[name="deliveryCountry"]', "US").catch(() => {});
  await wait(2200);
  await page.selectOption('select[name="deliveryCountry"]', "PH").catch(() => {});
  await wait(1400);
  await page
    .getByText("E-Wallet", { exact: false })
    .first()
    .click()
    .catch(() => {});
  await wait(900);
  await page
    .getByRole("button", { name: /place order/i })
    .first()
    .click();
  await waitForUrl(page, /\/order\//, "Checkout", 20000);
  await wait(2600);
  await scrollThrough(page, 480);
  const orderUrl = page.url();

  await showCard(
    "6 - Order history and order tracking",
    "A signed-in order lands in the account history. Guests can track with the order number plus the email used at checkout.",
    2600,
  );
  await page.goto(BASE + "/account", { waitUntil: "networkidle" });
  await wait(2400);
  await scrollThrough(page, 520);
  const orderNumber = (orderUrl.match(/order\/([A-Z0-9-]+)/) || [])[1] || "";
  await page.goto(BASE + "/track-order", { waitUntil: "networkidle" });
  await wait(1600);
  if (orderNumber) {
    await typeInto(page, 'input[id="orderNumber"]', orderNumber, 30);
    await typeInto(page, "input#email", CUSTOMER.email, 30);
    await page
      .getByRole("button", { name: /^track$/i })
      .first()
      .click()
      .catch(() => {});
    await wait(2600);
    await scrollThrough(page, 420);
  }

  await showCard(
    "7 - The admin console",
    "Signed HttpOnly cookie, HMAC session, PBKDF2 password check. Every admin route is behind the same middleware.",
    2400,
  );
  await page.goto(BASE + "/admin/login", { waitUntil: "networkidle" });
  await wait(1500);
  await typeInto(page, 'input[name="email"]', ADMIN.email, 40);
  await typeInto(page, 'input[name="password"]', ADMIN.password, 40);
  await Promise.all([
    waitForUrl(page, /\/admin\/overview/, "Admin sign-in", 15000),
    page.click('button[type="submit"]'),
  ]);
  await wait(2600);

  await showCard(
    "8 - Six numbers that matter",
    "Sales only count completed orders. Unique customers counts distinct normalised emails.",
    2200,
  );
  await page.goto(BASE + "/admin/overview", { waitUntil: "networkidle" });
  await wait(3000);
  await scrollThrough(page, 460);

  await showCard(
    "9 - Editing stock and price",
    "Changes save to D1 and appear on the storefront immediately; orders already placed keep their snapshots.",
    2400,
  );
  await page.goto(BASE + "/admin/products", { waitUntil: "networkidle" });
  await wait(2000);
  const edit = page
    .locator("tr", { hasText: "Sticky Note Trio" })
    .first()
    .getByRole("button", { name: /^edit$/i })
    .first();
  if (await edit.count()) {
    await edit.click();
    await wait(1300);
    const price = page.locator("#price");
    if (await price.count()) {
      await price.fill("88.00");
      await wait(700);
    }
    await page
      .getByRole("button", { name: /save changes/i })
      .first()
      .click()
      .catch(() => {});
    await wait(2200);
  }

  await showCard(
    "10 - The storefront after the edit",
    "Same product, new price, no redeploy. The order placed earlier still shows the old price.",
    2200,
  );
  await page.goto(BASE + "/products/sticky-note-trio", { waitUntil: "networkidle" });
  await wait(2800);
  await page.goto(BASE + "/admin/products", { waitUntil: "networkidle" });
  await wait(1400);
  const edit2 = page
    .locator("tr", { hasText: "Sticky Note Trio" })
    .first()
    .getByRole("button", { name: /^edit$/i })
    .first();
  if (await edit2.count()) {
    await edit2.click();
    await wait(1100);
    const price2 = page.locator("#price");
    if (await price2.count()) await price2.fill("85.50");
    await page
      .getByRole("button", { name: /save changes/i })
      .first()
      .click()
      .catch(() => {});
    await wait(1500);
  }

  await showCard(
    "11 - Order lifecycle",
    "Only legal transitions are offered. Cancelling restores stock exactly once, inside a database trigger.",
    2400,
  );
  await page.goto(BASE + "/admin/orders", { waitUntil: "networkidle" });
  await wait(2200);
  const row = page.getByRole("link", { name: /ORD-/ }).first();
  if (await row.count()) {
    await row.click();
    await wait(2400);
    const confirm = page.getByRole("button", { name: /confirmed/i }).first();
    if (await confirm.count()) {
      await confirm.click();
      await wait(2400);
    }
    await scrollThrough(page, 620);
  }

  await page.goto(BASE + "/admin/customers", { waitUntil: "networkidle" });
  await wait(2400);
  await scrollThrough(page, 460);

  await showCard(
    "12 - Responsive at phone, tablet and desktop",
    "Desktop tables become stacked cards on phones; nothing overflows or clips.",
    2400,
  );
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await wait(2200);
  await page.setViewportSize({ width: 390, height: 844 });
  await wait(1800);
  await page.setViewportSize({ width: 768, height: 1024 });
  await wait(1800);

  await showCard(
    "MonoDesk - built for the CubeTech assessment",
    "React + Vite + Tailwind on the client, Hono + Drizzle + D1 on the server, one Worker serving both.<br/>API acceptance checks pass; the UI sweep reports zero console errors.",
    4200,
  );

  await context.close();
  return await video.path();
}

async function recordMobile(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    recordVideo: { dir: DIR, size: { width: 390, height: 844 } },
  });
  const page = await context.newPage();
  const video = page.video();

  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await wait(2400);
  await page
    .getByRole("button", { name: /menu/i })
    .first()
    .click()
    .catch(() => {});
  await wait(1600);
  await page.keyboard.press("Escape").catch(() => {});
  await scrollThrough(page, 360);

  await page.goto(BASE + "/products", { waitUntil: "networkidle" });
  await wait(2000);
  await scrollThrough(page, 360);

  await page.goto(BASE + "/products/brass-task-lamp", { waitUntil: "networkidle" });
  await wait(1800);
  await scrollThrough(page, 360);

  await page.goto(BASE + "/login", { waitUntil: "networkidle" });
  await wait(1500);
  await typeInto(page, 'input[name="email"]', CUSTOMER.email, 25);
  await typeInto(page, 'input[name="password"]', CUSTOMER.password, 25);
  await Promise.all([waitForUrl(page, /\/account/, "Customer sign-in", 15000), page.click('button[type="submit"]')]);
  await wait(2200);
  await scrollThrough(page, 400);

  await page.goto(BASE + "/track-order", { waitUntil: "networkidle" });
  await wait(1800);
  await scrollThrough(page, 360);

  await page.goto(BASE + "/admin/login", { waitUntil: "networkidle" });
  await wait(1400);
  await typeInto(page, 'input[name="email"]', ADMIN.email, 25);
  await typeInto(page, 'input[name="password"]', ADMIN.password, 25);
  await Promise.all([
    waitForUrl(page, /\/admin\/overview/, "Admin sign-in", 15000),
    page.click('button[type="submit"]'),
  ]);
  await wait(2200);
  await scrollThrough(page, 420);

  await page.goto(BASE + "/admin/orders", { waitUntil: "networkidle" });
  await wait(2200);
  await scrollThrough(page, 420);

  await page.goto(BASE + "/admin/products", { waitUntil: "networkidle" });
  await wait(2200);
  await scrollThrough(page, 420);

  await context.close();
  return await video.path();
}

const browser = await pw.chromium.launch();
const desktop = await recordDesktop(browser);
console.log("desktop:", desktop);
const mobile = await recordMobile(browser);
console.log("mobile:", mobile);
await browser.close();
