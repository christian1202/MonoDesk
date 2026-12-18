import pw from "playwright";
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";

const BASE = process.env.BASE_URL ?? "http://localhost:5173";
const DIR = resolve("docs/evidence/video");
mkdirSync(DIR, { recursive: true });
for (const name of readdirSync(DIR)) {
  if (name.endsWith(".webm")) rmSync(join(DIR, name));
}

const ADMIN = {
  email: process.env.ADMIN_EMAIL ?? "admin@monodesk.demo",
  password: process.env.ADMIN_PASSWORD ?? "MonoDeskDemo2026",
};
const CUSTOMER = {
  email: process.env.CUSTOMER_EMAIL ?? "qa.customer@monodesk.demo",
  password: process.env.CUSTOMER_PASSWORD ?? "DeskCustomer2026!",
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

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
    ".wrap{max-width:820px;padding:0 clamp(24px,6vw,56px)}" +
    ".eyebrow{font-family:system-ui,sans-serif;font-size:12px;letter-spacing:.28em;text-transform:uppercase;color:#a4783f;margin-bottom:22px}" +
    "h1{font-size:clamp(30px,5vw,52px);line-height:1.1;margin:0 0 20px;font-weight:400}" +
    "p{font-family:system-ui,sans-serif;font-size:clamp(14px,1.7vw,17px);line-height:1.6;color:#cdc6b6;margin:0}" +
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

async function typeInto(locator, value, delay = 55) {
  await locator.click();
  await locator.fill("");
  await locator.pressSequentially(value, { delay });
}

async function waitForApi(page, match, action, timeout = 20000) {
  const [response] = await Promise.all([page.waitForResponse((res) => res.ok() && match(res), { timeout }), action()]);
  return response;
}

async function signIn(page, email, password, pattern, label) {
  await typeInto(page.locator('input[name="email"]').first(), email, 40);
  await typeInto(page.locator('input[name="password"]').first(), password, 40);
  await Promise.all([waitForUrl(page, pattern, label, 15000), page.locator('form button[type="submit"]').click()]);
}

async function editStickyNote(page, price, stock) {
  await page.goto(BASE + "/admin/products", { waitUntil: "networkidle" });
  await wait(1400);
  const search = page.getByRole("searchbox", { name: "Search products" });
  await waitForApi(
    page,
    (res) => res.url().includes("/api/admin/products") && res.url().includes("q=Sticky"),
    () => typeInto(search, "Sticky Note Trio", 25),
  );
  await wait(1200);
  const row = page.locator("tbody tr", { hasText: "Sticky Note Trio" }).first();
  await row.waitFor();
  await row.getByRole("button", { name: "Edit", exact: true }).click();
  const priceInput = page.locator("#price");
  await priceInput.waitFor();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await wait(500);
  await typeInto(priceInput, price, 35);
  await page.locator("#stock").fill(stock);
  await wait(700);
  await waitForApi(
    page,
    (res) => /\/api\/admin\/products\/\d+$/.test(new URL(res.url()).pathname) && res.request().method() === "PATCH",
    () => page.getByRole("button", { name: "Save changes" }).click(),
  );
  await wait(1600);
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
    "1 - Browsing 90 products",
    "Search, category filter and price sort across the catalogue. Filtering and aggregation run in SQL, not in the browser.",
    2400,
  );
  await page.goto(BASE + "/products", { waitUntil: "networkidle" });
  await wait(1800);
  const search = page.getByRole("searchbox", { name: "Search products" });
  await waitForApi(
    page,
    (res) => res.url().includes("/api/store/products") && res.url().includes("q=pen"),
    () => typeInto(search, "pen", 150),
  );
  await wait(2000);
  await waitForApi(
    page,
    (res) => res.url().includes("/api/store/products") && res.url().includes("category=writing-tools"),
    () =>
      page
        .getByRole("button", { name: /Writing Tools/ })
        .first()
        .click(),
  );
  await wait(1600);
  await waitForApi(
    page,
    (res) => res.url().includes("/api/store/products") && res.url().includes("sort=price_asc"),
    () => page.selectOption("#sort", "price_asc"),
  );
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
    .getByRole("button", { name: /^View 2:/ })
    .first()
    .click();
  await wait(1400);
  await page
    .getByRole("button", { name: /^View 3:/ })
    .first()
    .click();
  await wait(1400);
  await page
    .getByRole("button", { name: /^View 1:/ })
    .first()
    .click();
  await wait(900);
  await scrollThrough(page, 420);
  await page
    .getByRole("button", { name: /^Add to cart$/ })
    .first()
    .click();
  await page
    .getByText(/Added 1 × Contour Mechanical Pencil/)
    .first()
    .waitFor();
  await wait(1500);

  await showCard(
    "3 - Variant options",
    "A product with options asks for a choice first: the button stays disabled and a hint explains why until one is selected.",
    2200,
  );
  await page.goto(BASE + "/products/brass-pen-cup", { waitUntil: "networkidle" });
  await wait(1800);
  const choose = page.getByRole("button", { name: /^Choose an option/ }).first();
  await choose.waitFor();
  assert(await choose.isDisabled(), "Variant product primary action should start disabled");
  const hint = page.locator("#add-to-cart-hint");
  await hint.waitFor();
  assert((await hint.textContent()).includes("Choose an option above"), "Variant hint is missing");
  await page.locator('input[type="radio"][name="variant"]').first().check();
  await wait(900);
  const addVariant = page.getByRole("button", { name: /^Add to cart$/ }).first();
  await addVariant.click();
  await page
    .getByText(/Added 1 × Brass Pen Cup/)
    .first()
    .waitFor();
  await wait(1600);

  await showCard(
    "4 - Bundles and components",
    "A bundle lists what is inside and adds as a single line that still carries its component count.",
    2200,
  );
  await page.goto(BASE + "/products/writers-desk-set", { waitUntil: "networkidle" });
  await wait(1800);
  await page.locator("#bundle-contents-heading").waitFor();
  await page
    .getByRole("button", { name: /^Add to cart$/ })
    .first()
    .click();
  await page
    .getByText(/Added 1 × Writer's Desk Set/)
    .first()
    .waitFor();
  await wait(1200);
  await scrollThrough(page, 420);

  await showCard(
    "5 - The cart recalculates server-side",
    "Every change posts the cart to /api/store/cart/preview: stock, active status and price are re-checked, and money is integer centavos.",
    2400,
  );
  await page.goto(BASE + "/cart", { waitUntil: "networkidle" });
  await wait(2000);
  const plus = page.getByRole("button", { name: "Increase quantity" }).first();
  await plus.waitFor();
  await waitForApi(
    page,
    (res) => res.url().includes("/api/store/cart/preview"),
    () => plus.click(),
  );
  await wait(1500);
  await scrollThrough(page, 400);

  await showCard(
    "6 - Accounts are optional, not required",
    "Sign in to keep delivery details on file and to see order history. Guest checkout still works exactly as before.",
    2600,
  );
  await page.goto(BASE + "/login", { waitUntil: "networkidle" });
  await wait(1600);
  await signIn(page, CUSTOMER.email, CUSTOMER.password, /\/account/, "Customer sign-in");
  await wait(2400);
  await scrollThrough(page, 520);

  await showCard(
    "7 - Checkout, pre-filled from the profile",
    "The form arrives with the saved name, email and address; every field is still editable at checkout. International orders offer bank transfer only.",
    2400,
  );
  await page.goto(BASE + "/checkout", { waitUntil: "networkidle" });
  await wait(2200);
  await page.selectOption("#deliveryCountry", "US");
  await wait(2200);
  const paymentRadios = page.locator('input[name="paymentMethod"]');
  assert((await paymentRadios.count()) === 1, "International checkout should offer only bank transfer");
  await page.selectOption("#deliveryCountry", "PH");
  await wait(1400);
  await page.getByRole("radio", { name: /E-Wallet/ }).check();
  await wait(900);
  await page.getByRole("button", { name: "Place order" }).click();
  await waitForUrl(page, /\/order\//, "Checkout", 20000);
  await wait(2600);
  await scrollThrough(page, 480);
  const orderUrl = page.url();
  const orderNumber = (orderUrl.match(/order\/([A-Z0-9-]+)/) || [])[1] || "";
  assert(orderNumber, "Could not read the order number from " + orderUrl);

  await showCard(
    "8 - Order history and order tracking",
    "A signed-in order lands in the account history. Guests can track with the order number plus the email used at checkout.",
    2600,
  );
  await page.goto(BASE + "/account", { waitUntil: "networkidle" });
  await wait(2400);
  await scrollThrough(page, 520);
  await page.goto(BASE + "/track-order", { waitUntil: "networkidle" });
  await wait(1600);
  await typeInto(page.locator("#orderNumber"), orderNumber, 30);
  await typeInto(page.locator("input#email"), CUSTOMER.email, 30);
  await waitForApi(
    page,
    (res) => res.url().includes("/api/store/orders/track"),
    () => page.getByRole("button", { name: "Track", exact: true }).click(),
  );
  await wait(2600);
  await scrollThrough(page, 420);

  await showCard(
    "9 - The admin console",
    "Signed HttpOnly cookie, HMAC session, PBKDF2 password check. Every admin route is behind the same middleware.",
    2400,
  );
  await page.goto(BASE + "/admin/login", { waitUntil: "networkidle" });
  await wait(1500);
  await signIn(page, ADMIN.email, ADMIN.password, /\/admin\/overview/, "Admin sign-in");
  await wait(2600);

  await showCard(
    "10 - Six numbers that matter",
    "Sales only count completed orders. Unique customers counts distinct normalised emails.",
    2200,
  );
  await page.goto(BASE + "/admin/overview", { waitUntil: "networkidle" });
  await wait(3000);
  await scrollThrough(page, 460);

  await showCard(
    "11 - Editing a product's price and stock",
    "Changes save to D1 and appear on the storefront immediately. Orders already placed keep their snapshots.",
    2400,
  );
  await editStickyNote(page, "88.00", "4");

  await showCard(
    "12 - The storefront after the edit",
    "Same product, new price and a low-stock notice, no redeploy. The order placed earlier still shows the old price.",
    2200,
  );
  await page.goto(BASE + "/products/sticky-note-trio", { waitUntil: "networkidle" });
  await wait(2800);
  await editStickyNote(page, "85.50", "50");

  await showCard(
    "13 - Order lifecycle",
    "Only legal transitions are offered. Cancelling restores stock exactly once, inside a database trigger.",
    2400,
  );
  await page.goto(BASE + "/admin/orders", { waitUntil: "networkidle" });
  await wait(2200);
  const row = page.getByRole("link", { name: /ORD-/ }).first();
  await row.click();
  await wait(2400);
  const accept = page.getByRole("button", { name: "Accept order" }).first();
  await accept.waitFor();
  await waitForApi(
    page,
    (res) =>
      res.request().method() === "PATCH" && /\/api\/admin\/orders\/\d+\/status$/.test(new URL(res.url()).pathname),
    () => accept.click(),
  );
  await wait(2000);
  await page.getByText("Confirmed", { exact: true }).first().waitFor();
  await scrollThrough(page, 620);

  await page.goto(BASE + "/admin/customers", { waitUntil: "networkidle" });
  await wait(2400);
  await scrollThrough(page, 460);

  await showCard(
    "14 - Responsive at phone, tablet and desktop",
    "Desktop tables become stacked cards on phones; the admin bar stays pinned and becomes a hamburger menu. Nothing overflows or clips.",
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
    "React + Vite + Tailwind on the client, Hono + Drizzle + D1 on the server, one Worker serving both.<br/>237 API acceptance checks pass; the UI sweep reports zero console errors.",
    4200,
  );

  await context.close();
  return { path: await video.path(), orderNumber };
}

async function recordMobile(browser, orderNumber) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    recordVideo: { dir: DIR, size: { width: 390, height: 844 } },
  });
  const page = await context.newPage();
  const video = page.video();

  await page.goto(
    cardHtml(
      "The same flows on a phone",
      "Hamburger navigation, touch-friendly controls and responsive cards at 390 px.",
    ),
  );
  await wait(2400);

  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await wait(2200);
  await page.getByRole("button", { name: "Open menu", exact: true }).click();
  await wait(1600);
  await page.keyboard.press("Escape");
  await wait(600);
  await scrollThrough(page, 360);

  await page.goto(BASE + "/products", { waitUntil: "networkidle" });
  await wait(1800);
  await scrollThrough(page, 360);

  await page.goto(BASE + "/products/brass-task-lamp", { waitUntil: "networkidle" });
  await wait(1800);
  await page
    .getByRole("button", { name: /^Add to cart$/ })
    .first()
    .click();
  await page
    .getByText(/Added 1 × Brass Task Lamp/)
    .first()
    .waitFor();
  await wait(900);
  await scrollThrough(page, 360);

  await page.goto(BASE + "/login", { waitUntil: "networkidle" });
  await wait(1500);
  await signIn(page, CUSTOMER.email, CUSTOMER.password, /\/account/, "Customer sign-in");
  await wait(2200);
  await scrollThrough(page, 400);

  await page.goto(BASE + "/track-order", { waitUntil: "networkidle" });
  await wait(1600);
  await typeInto(page.locator("#orderNumber"), orderNumber, 25);
  await typeInto(page.locator("input#email"), CUSTOMER.email, 25);
  await waitForApi(
    page,
    (res) => res.url().includes("/api/store/orders/track"),
    () => page.getByRole("button", { name: "Track", exact: true }).click(),
  );
  await wait(2200);
  await scrollThrough(page, 400);

  await page.goto(BASE + "/admin/login", { waitUntil: "networkidle" });
  await wait(1400);
  await signIn(page, ADMIN.email, ADMIN.password, /\/admin\/overview/, "Admin sign-in");
  await wait(2200);
  await page.getByRole("button", { name: "Open admin menu", exact: true }).click();
  await wait(1500);
  await page.getByRole("button", { name: "Close admin menu", exact: true }).click();
  await wait(700);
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
console.log("desktop:", desktop.path);
const mobile = await recordMobile(browser, desktop.orderNumber);
console.log("mobile:", mobile);
await browser.close();
