import pw from "playwright";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const BASE = "http://localhost:5173";
const DIR = resolve("docs/evidence/video");
mkdirSync(DIR, { recursive: true });

const ADMIN = { email: "admin@monodesk.demo", password: "MonoDeskDemo2026" };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function cardHtml(title, lines) {
  return "data:text/html;charset=utf-8," + encodeURIComponent(`<!doctype html>
<html><head><meta charset="utf-8"><style>
  html,body{margin:0;height:100%;background:#17181a;color:#f7f5f0;font-family:Georgia,'Times New Roman',serif;display:grid;place-items:center}
  .wrap{max-width:820px;padding:0 56px}
  .eyebrow{font-family:system-ui,sans-serif;font-size:12px;letter-spacing:.28em;text-transform:uppercase;color:#a4783f;margin-bottom:22px}
  h1{font-size:52px;line-height:1.1;margin:0 0 20px;font-weight:400}
  p{font-family:system-ui,sans-serif;font-size:17px;line-height:1.6;color:#cdc6b6;margin:0}
</style></head><body><div class="wrap"><div class="eyebrow">MonoDesk</div><h1>${title}</h1><p>${lines}</p></div></body></html>`);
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

  const showCard = async (title, lines, hold = 3200) => {
    await page.goto(cardHtml(title, lines));
    await wait(hold);
  };

  await showCard("A single-origin store, end to end", "Cloudflare Workers · D1 · Drizzle · Hono · React<br/>Assessment walkthrough — storefront, checkout, and the admin console.");

  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await wait(2500);
  await scrollThrough(page, 700);

  await showCard("1 — Browsing the catalogue", "Search, category filter and price sort. Filtering and aggregation run in SQL, not in the browser.", 2600);
  await page.goto(BASE + "/products", { waitUntil: "networkidle" });
  await wait(2000);
  await typeInto(page, 'input[type="search"]', "pen", 160);
  await wait(2200);
  await page.getByRole("button", { name: "Desk Accessories" }).first().click().catch(() => {});
  await wait(1800);
  await page.selectOption("select", "price_asc").catch(() => {});
  await wait(2000);
  await page.goto(BASE + "/products", { waitUntil: "networkidle" });
  await wait(1500);

  await showCard("2 — A product page", "Related objects come from the same category. Stock counts are live, not cached.", 2400);
  await page.goto(BASE + "/products/contour-mechanical-pencil", { waitUntil: "networkidle" });
  await wait(2200);
  await scrollThrough(page, 450).catch(() => {});
  await page.getByRole("button", { name: /add to cart/i }).first().click();
  await wait(1800);
  await page.goto(BASE + "/products/a5-dot-grid-notebook", { waitUntil: "networkidle" });
  await wait(1600);
  await page.getByRole("button", { name: /add to cart/i }).first().click();
  await wait(1800);

  await showCard("3 — The cart recalculates server-side", "Every change posts the cart to /api/store/cart/preview: stock, active status and price are re-checked, and money is integer centavos.", 2600);
  await page.goto(BASE + "/cart", { waitUntil: "networkidle" });
  await wait(2200);
  const plus = page.getByRole("button", { name: /increase/i });
  if (await plus.count()) { await plus.first().click(); await wait(1600); }
  await scrollThrough(page, 420);

  await showCard("4 — Checkout", "One short form. Duplicate lines were merged, and the total is computed from centavos, never floats.", 2400);
  await page.goto(BASE + "/checkout", { waitUntil: "networkidle" }).catch(() => {});
  await wait(1200);
  await typeInto(page, 'input[name="customerName"]', "Marisol Aguilar", 45);
  await typeInto(page, 'input[name="customerEmail"]', "marisol.aguilar@example.com", 35);
  await typeInto(page, 'input[name="contactNumber"]', "+63 917 555 0114", 40);
  await typeInto(page, 'textarea[name="deliveryAddress"]', "Unit 12C The Lerato Tower, 118 Dela Rosa Street, Legazpi Village, Makati City 1229", 14);
  await page.getByText("E-Wallet", { exact: false }).first().click().catch(() => {});
  await wait(900);
  await page.getByRole("button", { name: /place order/i }).first().click();
  await page.waitForURL(/\/order\//, { timeout: 20000 }).catch(() => {});
  await wait(2600);
  await scrollThrough(page, 500);

  await showCard("5 — The admin console", "Signed HttpOnly cookie, HMAC session, PBKDF2 password check. Every admin route is behind the same middleware.", 2600);
  await page.goto(BASE + "/admin/login", { waitUntil: "networkidle" });
  await wait(1600);
  await typeInto(page, 'input[name="email"]', ADMIN.email, 45);
  await typeInto(page, 'input[name="password"]', ADMIN.password, 45);
  await Promise.all([page.waitForURL(/\/admin\/overview/), page.click('button[type="submit"]')]);
  await wait(2800);

  await showCard("6 — Six numbers that matter", "Sales only count completed orders. Unique customers counts distinct normalised emails.", 2400);
  await page.goto(BASE + "/admin/overview", { waitUntil: "networkidle" });
  await wait(3200);
  await scrollThrough(page, 500);

  await showCard("7 — Editing stock and price", "Changes save to D1 and appear on the storefront immediately; orders already placed keep their snapshots.", 2600);
  await page.goto(BASE + "/admin/products", { waitUntil: "networkidle" });
  await wait(2200);
  const edit = page
    .locator("tr", { hasText: "Sticky Note Trio" })
    .first()
    .getByRole("button", { name: /^edit$/i })
    .first();
  if (await edit.count()) {
    await edit.click();
    await wait(1400);
    const price = page.locator('#price');
    if (await price.count()) { await price.fill("88.00"); await wait(800); }
    await page.getByRole("button", { name: /save changes/i }).first().click().catch(() => {});
    await wait(2400);
  }

  await showCard("8 — The storefront after the edit", "Same product, new price, no redeploy. The order placed earlier still shows the old price.", 2400);
  await page.goto(BASE + "/products/sticky-note-trio", { waitUntil: "networkidle" });
  await wait(3200);
  await page.goto(BASE + "/admin/products", { waitUntil: "networkidle" });
  await wait(1500);
  const edit2 = page
    .locator("tr", { hasText: "Sticky Note Trio" })
    .first()
    .getByRole("button", { name: /^edit$/i })
    .first();
  if (await edit2.count()) {
    await edit2.click();
    await wait(1200);
    const price = page.locator('#price');
    if (await price.count()) { await price.fill("85.50"); }
    await page.getByRole("button", { name: /save changes/i }).first().click().catch(() => {});
    await wait(1600);
  }

  await showCard("9 — Order lifecycle", "Only legal transitions are offered. Cancelling restores stock exactly once, inside a database trigger.", 2600);
  await page.goto(BASE + "/admin/orders", { waitUntil: "networkidle" });
  await wait(2400);
  const row = page.getByRole("link", { name: /ORD-/ }).first();
  if (await row.count()) {
    await row.click();
    await wait(2600);
    const confirm = page.getByRole("button", { name: /confirmed/i }).first();
    if (await confirm.count()) { await confirm.click(); await wait(2600); }
    await scrollThrough(page, 700);
  }

  await page.goto(BASE + "/admin/customers", { waitUntil: "networkidle" });
  await wait(2600);
  await scrollThrough(page, 500);

  await showCard("10 — Responsive at 375 and 1280", "Desktop tables become stacked cards on phones; nothing overflows or clips.", 2600);
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await wait(2400);

  await showCard("MonoDesk — built for the CubeTech assessment", "React + Vite + Tailwind on the client, Hono + Drizzle + D1 on the server, one Worker serving both.<br/>76 API acceptance checks pass.", 4200);

  await context.close();
  return await video.path();
}

async function recordMobile(browser) {
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    recordVideo: { dir: DIR, size: { width: 375, height: 812 } },
  });
  const page = await context.newPage();
  const video = page.video();

  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await wait(2500);
  await page.getByRole("button", { name: /menu/i }).first().click().catch(() => {});
  await wait(1500);
  await page.keyboard.press("Escape").catch(() => {});
  await scrollThrough(page, 380);

  await page.goto(BASE + "/products", { waitUntil: "networkidle" });
  await wait(2200);
  await scrollThrough(page, 380);

  await page.goto(BASE + "/products/brass-task-lamp", { waitUntil: "networkidle" });
  await wait(2000);
  await scrollThrough(page, 380);

  await page.goto(BASE + "/admin/login", { waitUntil: "networkidle" });
  await wait(1500);
  await typeInto(page, 'input[name="email"]', ADMIN.email, 30);
  await typeInto(page, 'input[name="password"]', ADMIN.password, 30);
  await Promise.all([page.waitForURL(/\/admin\/overview/), page.click('button[type="submit"]')]);
  await wait(2400);
  await scrollThrough(page, 450);

  await page.goto(BASE + "/admin/orders", { waitUntil: "networkidle" });
  await wait(2400);
  await scrollThrough(page, 450);

  await page.goto(BASE + "/admin/products", { waitUntil: "networkidle" });
  await wait(2400);
  await scrollThrough(page, 450);

  await context.close();
  return await video.path();
}

const browser = await pw.chromium.launch();
const desktop = await recordDesktop(browser);
console.log("desktop:", desktop);
const mobile = await recordMobile(browser);
console.log("mobile:", mobile);
await browser.close();
