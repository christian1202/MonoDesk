import pw from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:5173";
const OUT = "docs/evidence/screenshots";
mkdirSync(OUT, { recursive: true });

const ADMIN_EMAIL = "admin@monodesk.demo";
const CUSTOMER_EMAIL = "qa.customer@monodesk.demo";
const CUSTOMER_PASSWORD = "DeskCustomer2026";
const ADMIN_PASSWORD = "MonoDeskDemo2026";

const routes = [
  ["home", "/"],
  ["products", "/products"],
  ["products-search", "/products?q=pen&sort=price_asc"],
  ["product-detail", "/products/brass-task-lamp"],
  ["cart", "/cart"],
  ["checkout", "/checkout"],
  ["login", "/login"],
  ["register", "/register"],
  ["forgot-password", "/forgot-password"],
  ["track-order", "/track-order"],
  ["support-shipping", "/support/shipping-returns"],
  ["studio-materials", "/studio/materials"],
  ["admin-login", "/admin/login"],
  ["admin-overview", "/admin/overview"],
  ["admin-products", "/admin/products"],
  ["admin-categories", "/admin/categories"],
  ["admin-orders", "/admin/orders"],
  ["admin-customers", "/admin/customers"],
];

const products = await (await fetch(BASE + "/api/store/products")).json();
const pick = (slug) => products.products.find((p) => p.slug === slug);
const seed = [
  { ...pick("contour-mechanical-pencil"), quantity: 2 },
  { ...pick("sticky-note-trio"), quantity: 1 },
].map((p) => ({
  productId: p.id, slug: p.slug, name: p.name, imageUrl: p.imageUrl,
  priceCentavos: p.priceCentavos, quantity: p.quantity,
}));

// Make sure the demo customer exists before the browser walk.
await fetch(BASE + "/api/auth/register", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ name: "QA Customer", email: CUSTOMER_EMAIL, password: CUSTOMER_PASSWORD, contactNumber: "+63 917 555 0114", deliveryAddress: "Unit 12C The Lerato Tower, Makati" }),
}).catch(() => undefined);

const browser = await pw.chromium.launch();
const report = { viewports: {}, consoleErrors: [], pageErrors: [], failedRequests: [], shots: [], flow: [] };

async function newPage(viewport, withCart) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  if (withCart) {
    await context.addInitScript((cart) => {
      window.localStorage.setItem("monodesk.cart.v1", JSON.stringify(cart));
    }, seed);
  }
  const page = await context.newPage();
  page.on("console", (message) => {
    if (message.type() === "error") report.consoleErrors.push({ viewport: viewport.width, text: message.text().slice(0, 400) });
  });
  page.on("pageerror", (error) => report.pageErrors.push({ viewport: viewport.width, text: String(error).slice(0, 400) }));
  page.on("requestfailed", (request) => {
    const failure = request.failure();
    report.failedRequests.push({ viewport: viewport.width, url: request.url().slice(0, 200), why: failure ? failure.errorText : "unknown" });
  });
  return { context, page };
}

async function login(page) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.goto(BASE + "/admin/login", { waitUntil: "networkidle" });
    await page.fill('input[type="email"], input[name="email"]', ADMIN_EMAIL);
    await page.fill('input[type="password"], input[name="password"]', ADMIN_PASSWORD);
    await Promise.all([
      page.waitForURL(/\/admin\/(overview)?$/, { timeout: 12000 }).catch(() => undefined),
      page.click('button[type="submit"]'),
    ]);
    if (/\/admin\//.test(page.url())) return;
    // The login limiter is deliberately tight; back off and retry once it clears.
    const body = await page.locator("body").innerText();
    if (/too many|wait a minute/i.test(body)) {
      console.log("  ....  admin login rate limited, waiting 62s");
      await page.waitForTimeout(62000);
      continue;
    }
    await page.waitForTimeout(1500);
  }
  throw new Error("admin login never completed: " + (await page.locator("body").innerText()).slice(0, 200));
}

async function audit(page, viewport, route) {
  await page.waitForLoadState("networkidle").catch(() => {});
  // Full-page screenshots do not trigger loading="lazy" images below the fold,
  // so walk the page first and give the decoded images a moment to arrive.
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.8;
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 90));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(400);
  const metrics = await page.evaluate(() => {
    const doc = document.documentElement;
    const clipped = Array.from(document.querySelectorAll("button, a, input, select, textarea"))
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && (rect.right > window.innerWidth + 1 || rect.left < -1);
      })
      .slice(0, 8)
      .map((element) => (element.textContent || element.getAttribute("name") || element.tagName).trim().slice(0, 40));
    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      height: doc.scrollHeight,
      clipped,
      title: document.title,
      h1: document.querySelector("h1") ? document.querySelector("h1").textContent.trim().slice(0, 90) : null,
    };
  });
  const name = route.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home";
  const file = OUT + "/" + viewport.width + "-" + name + ".png";
  await page.screenshot({ path: file, fullPage: true });
  report.shots.push(file);
  return {
    route,
    title: metrics.title,
    h1: metrics.h1,
    overflowX: metrics.scrollWidth - metrics.clientWidth,
    pageHeight: metrics.height,
    clipped: metrics.clipped,
  };
}

for (const viewport of [{ width: 1280, height: 900 }, { width: 375, height: 812 }]) {
  const withCart = true;
  const { context, page } = await newPage(viewport, withCart);
  const rows = [];
  for (const [label, path] of routes) {
    if (label === "admin-login") {
      await page.goto(BASE + path, { waitUntil: "networkidle" });
      rows.push(await audit(page, viewport, "/admin-login"));
      await login(page);
      continue;
    }
    if (label === "admin-overview") {
      await page.goto(BASE + path, { waitUntil: "networkidle" });
      rows.push(await audit(page, viewport, path));
      const orders = await page.evaluate(async () => (await fetch("/api/admin/orders")).json());
      const first = orders.orders && orders.orders[0];
      if (first) {
        await page.goto(BASE + "/admin/orders/" + first.id, { waitUntil: "networkidle" });
        rows.push(await audit(page, viewport, "/admin/orders/" + first.id));
      }
      continue;
    }
    await page.goto(BASE + path, { waitUntil: "networkidle" });
    rows.push(await audit(page, viewport, path));
  }

  if (viewport.width === 1280) {
    // Real purchase flow: product page -> cart -> checkout -> confirmation.
    await page.goto(BASE + "/products/contour-mechanical-pencil", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /add to cart/i }).first().click();
    await page.waitForTimeout(400);
    await page.goto(BASE + "/cart", { waitUntil: "networkidle" });
    report.flow.push(await audit(page, viewport, "/cart-after-add"));
    const checkout = page.getByRole("link", { name: /checkout/i }).first();
    if (await checkout.count()) {
      await checkout.click();
      await page.waitForLoadState("networkidle");
    } else {
      await page.goto(BASE + "/checkout", { waitUntil: "networkidle" });
    }
    await page.fill('input[name="customerName"]', "Marisol Aguilar");
    await page.fill('input[name="customerEmail"]', "marisol.aguilar@example.com");
    await page.fill('input[name="contactNumber"]', "+63 917 555 0114");
    await page.fill('textarea[name="deliveryAddress"]', "Unit 12C The Lerato Tower, 118 Dela Rosa Street, Legazpi Village, Makati City 1229");
    await page.fill('textarea[name="notes"]', "Leave with the front desk if I am not home.");
    await page.getByRole("button", { name: /place order/i }).first().click();
    await page.waitForURL(/\/order\//, { timeout: 20000 }).catch(() => {});
    await page.waitForLoadState("networkidle").catch(() => {});
    report.flow.push({ url: page.url() });
    report.flow.push(await audit(page, viewport, "/order-confirmation"));
  }

  if (viewport.width === 1280) {
    // Signed-in customer: profile, pre-filled checkout and guest-style order tracking.
    const customer = await newPage(viewport, true);
    await customer.page.goto(BASE + "/login", { waitUntil: "networkidle" });
    await customer.page.fill('input[name="email"]', CUSTOMER_EMAIL);
    await customer.page.fill('input[name="password"]', CUSTOMER_PASSWORD);
    await Promise.all([
      customer.page.waitForURL(/\/account$/, { timeout: 20000 }),
      customer.page.click('button[type="submit"]'),
    ]);
    rows.push(await audit(customer.page, viewport, "/account"));

    await customer.page.goto(BASE + "/checkout", { waitUntil: "networkidle" });
    report.checkoutPrefill = await customer.page.evaluate(() => ({
      name: document.querySelector('input[name="customerName"]')?.value ?? "",
      email: document.querySelector('input[name="customerEmail"]')?.value ?? "",
      address: document.querySelector('textarea[name="deliveryAddress"]')?.value ?? "",
    }));
    rows.push(await audit(customer.page, viewport, "/checkout-prefilled"));

    const placed = [...report.flow].reverse().find((entry) => typeof entry.url === "string" && entry.url.includes("/order/"));
    if (placed) {
      const orderNumber = placed.url.split("/order/")[1] ?? "";
      await customer.page.goto(BASE + "/track-order", { waitUntil: "networkidle" });
      await customer.page.fill('input[id="orderNumber"]', orderNumber);
      await customer.page.fill('input[id="email"]', "marisol.aguilar@example.com");
      await customer.page.getByRole("button", { name: /^track$/i }).first().click();
      await customer.page.waitForSelector("text=PAYMENT", { timeout: 8000 }).catch(() => {});
      await customer.page.waitForTimeout(600);
      report.tracked = { orderNumber, url: customer.page.url() };
      rows.push(await audit(customer.page, viewport, "/track-order-result"));
    }
    await customer.context.close();
  }

  report.viewports[viewport.width] = rows;
  await context.close();
}

await browser.close();
report.consoleErrors = report.consoleErrors.slice(0, 20);
report.pageErrors = report.pageErrors.slice(0, 20);
report.failedRequests = report.failedRequests.slice(0, 20);
console.log(JSON.stringify(report, null, 2));