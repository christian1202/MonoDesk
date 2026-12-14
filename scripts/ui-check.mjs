import pw from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:5173";
const OUT = "docs/evidence/screenshots";
mkdirSync(OUT, { recursive: true });

const ADMIN_EMAIL = "admin@monodesk.demo";
const CUSTOMER_EMAIL = "qa.customer@monodesk.demo";
const CUSTOMER_PASSWORD = "DeskCustomer2026!";
const ADMIN_PASSWORD = "MonoDeskDemo2026";

/** Phone, tablet and desktop widths the brief asks us to support. */
const VIEWPORTS = [
  { width: 360, height: 780, label: "small phone" },
  { width: 390, height: 844, label: "phone" },
  { width: 430, height: 932, label: "large phone" },
  { width: 768, height: 1024, label: "tablet portrait" },
  { width: 834, height: 1112, label: "tablet landscape" },
  { width: 1024, height: 768, label: "small laptop" },
  { width: 1280, height: 900, label: "desktop" },
];
/** Only these widths keep a PNG, so the evidence folder stays readable. */
const SHOT_WIDTHS = new Set([390, 768, 1280]);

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
  ["terms", "/terms"],
  ["admin-login", "/admin/login"],
  ["admin-overview", "/admin/overview"],
  ["admin-products", "/admin/products"],
  ["admin-categories", "/admin/categories"],
  ["admin-orders", "/admin/orders"],
  ["admin-customers", "/admin/customers"],
  ["admin-promos", "/admin/promos"],
  ["admin-reviews", "/admin/reviews"],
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
// Set while the sign-in helper backs off from a deliberately tight rate limiter.
let suppressAuthNoise = false;
const report = {
  viewports: {},
  consoleErrors: [],
  authNoise: [],
  pageErrors: [],
  failedRequests: [],
  shots: [],
  flow: [],
  checks: { smallInputs: [], smallTargets: [], password: {}, registration: {}, usCheckout: {}, gbCheckout: {}, promo: {}, review: {}, adminLogin: {}, adminOrders: {}, maps: {}, headerIcons: {} },
  violations: [],
};

async function newPage(viewport, withCart) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  if (withCart) {
    await context.addInitScript((cart) => {
      window.localStorage.setItem("monodesk.cart.v1", JSON.stringify(cart));
    }, seed);
  }
  const page = await context.newPage();
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text().slice(0, 400);
    // While the sign-in helper is backing off from a rate limit, the browser logs the
    // 429 and the 401s that follow it. Record those under authNoise, not as UI errors.
    if (suppressAuthNoise && /Failed to load resource.*(429|401)/.test(text)) {
      report.authNoise.push({ viewport: viewport.width, text });
      return;
    }
    report.consoleErrors.push({ viewport: viewport.width, text });
  });
  page.on("pageerror", (error) => report.pageErrors.push({ viewport: viewport.width, text: String(error).slice(0, 400) }));
  page.on("requestfailed", (request) => {
    const failure = request.failure();
    report.failedRequests.push({ viewport: viewport.width, url: request.url().slice(0, 200), why: failure ? failure.errorText : "unknown" });
  });
  return { context, page };
}

async function login(page) {
  suppressAuthNoise = true;
  try {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.goto(BASE + "/admin/login", { waitUntil: "networkidle" });
    await page.fill('input[type="email"], input[name="email"]', ADMIN_EMAIL);
    await page.fill('input[type="password"], input[name="password"]', ADMIN_PASSWORD);
    await Promise.all([
      page.waitForURL(/\/admin\/(overview)?$/, { timeout: 12000 }).catch(() => undefined),
      page.click('button[type="submit"]'),
    ]);
    const path = new URL(page.url()).pathname;
    if (path.startsWith("/admin/") && path !== "/admin/login") return;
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
  } finally {
    suppressAuthNoise = false;
  }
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
  await page.waitForTimeout(350);
  const metrics = await page.evaluate((width) => {
    const doc = document.documentElement;
    const visible = (element) => {
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };
    const clipped = Array.from(document.querySelectorAll("button, a, input, select, textarea"))
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && (rect.right > window.innerWidth + 1 || rect.left < -1);
      })
      .slice(0, 8)
      .map((element) => (element.textContent || element.getAttribute("name") || element.tagName).trim().slice(0, 40));

    // iOS Safari zooms any focused field under 16px, which is why the design
    // tokens keep text-base on phones and only shrink to text-sm from sm up.
    const smallInputs = width < 768
      ? Array.from(document.querySelectorAll("input:not([type='checkbox']):not([type='radio']):not([type='hidden']), select, textarea"))
          .filter((element) => visible(element) && parseFloat(getComputedStyle(element).fontSize) < 16)
          .slice(0, 6)
          .map((element) => ({
            element: element.tagName.toLowerCase() + (element.id ? "#" + element.id : ""),
            size: getComputedStyle(element).fontSize,
          }))
      : [];

    // 44px is the smallest comfortable touch target; radio and checkbox inputs
    // are excluded because their label is the tap area.
    const smallTargets = width < 768
      ? Array.from(document.querySelectorAll("button, select, [role='button'], input:not([type='radio']):not([type='checkbox']):not([type='hidden'])"))
          .filter((element) => {
            if (!visible(element)) return false;
            const rect = element.getBoundingClientRect();
            return rect.height < 44 || rect.width < 24;
          })
          .slice(0, 6)
          .map((element) => {
            const rect = element.getBoundingClientRect();
            return {
              element: element.tagName.toLowerCase() + (element.id ? "#" + element.id : ""),
              size: Math.round(rect.width) + "x" + Math.round(rect.height),
            };
          })
      : [];

    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      height: doc.scrollHeight,
      clipped,
      smallInputs,
      smallTargets,
      title: document.title,
      h1: document.querySelector("h1") ? document.querySelector("h1").textContent.trim().slice(0, 90) : null,
    };
  }, viewport.width);
  const name = route.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home";
  if (SHOT_WIDTHS.has(viewport.width)) {
    const file = OUT + "/" + viewport.width + "-" + name + ".png";
    await page.screenshot({ path: file, fullPage: true });
    report.shots.push(file);
  }
  if (metrics.smallInputs.length) report.checks.smallInputs.push({ width: viewport.width, route, items: metrics.smallInputs });
  if (metrics.smallTargets.length) report.checks.smallTargets.push({ width: viewport.width, route, items: metrics.smallTargets });
  return {
    route,
    title: metrics.title,
    h1: metrics.h1,
    overflowX: metrics.scrollWidth - metrics.clientWidth,
    pageHeight: metrics.height,
    clipped: metrics.clipped,
    smallInputs: metrics.smallInputs.length,
    smallTargets: metrics.smallTargets.length,
  };
}

for (const viewport of VIEWPORTS) {
  const { context, page } = await newPage(viewport, true);
  const rows = [];
  for (const [label, path] of routes) {
    if (label === "admin-login") {
      await page.goto(BASE + path, { waitUntil: "networkidle" });
      rows.push(await audit(page, viewport, "/admin-login"));
      // The admin sign-in screen must not leak the seeded administrator's credentials.
      report.checks.adminLogin = await page.evaluate(() => {
        const text = document.body.innerText;
        const placeholders = Array.from(document.querySelectorAll("input")).map((input) => input.getAttribute("placeholder") ?? "").join(" ");
        return {
          checked: true,
          demoTextShown: /MonoDeskDemo2026|admin@monodesk\.demo|Demo access/.test(text + " " + placeholders),
        };
      });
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
        if (viewport.width === 1280) {
          report.checks.maps.adminOrder = await page.locator('a[href^="https://www.google.com/maps/search/"]').count();
        }
      }
      continue;
    }
    await page.goto(BASE + path, { waitUntil: "networkidle" });
    rows.push(await audit(page, viewport, path));
    if (label === "home") {
      report.checks.headerIcons[viewport.width] = await page.evaluate(() => {
        const visible = (element) => Boolean(element && element.getBoundingClientRect().width > 0);
        const header = document.querySelector("header");
        const links = header ? Array.from(header.querySelectorAll("a")) : [];
        const cart = links.find((link) => link.getAttribute("href") === "/cart");
        const profile = links.find(
          (link) => ["/account", "/login"].includes(link.getAttribute("href") ?? "") && visible(link),
        );
        return {
          cartIcon: Boolean(cart && cart.querySelector("svg") && visible(cart)),
          profileIcon: Boolean(profile && profile.querySelector("svg")),
          cartLabel: cart?.getAttribute("aria-label") ?? "",
          profileLabel: profile?.getAttribute("aria-label") ?? "",
          profileHref: profile?.getAttribute("href") ?? "",
        };
      });
    }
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
    await page.fill('input[name="contactNumber"]', "917 555 0114");
    await page.fill('textarea[name="deliveryAddress"]', "Unit 12C The Lerato Tower, 118 Dela Rosa Street, Legazpi Village, Makati City 1229");
    report.checks.maps.checkout = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll('a[href^="https://www.google.com/maps/search/"]'));
      const element = links.find((link) => link.getBoundingClientRect().width > 0) ?? links[0];
      return {
        count: links.length,
        href: element?.getAttribute("href") ?? null,
        target: element?.getAttribute("target") ?? null,
        rel: element?.getAttribute("rel") ?? null,
        icon: Boolean(element?.querySelector("svg")),
        label: element?.getAttribute("aria-label") ?? "",
      };
    });
    await page.fill('textarea[name="notes"]', "Leave with the front desk if I am not home.");
    await page.getByRole("button", { name: /place order/i }).first().click();
    await page.waitForURL(/\/order\//, { timeout: 20000 }).catch(() => {});
    await page.waitForLoadState("networkidle").catch(() => {});
    report.flow.push({ url: page.url() });
    report.flow.push(await audit(page, viewport, "/order-confirmation"));
    report.checks.maps.confirmation = await page.locator('a[href^="https://www.google.com/maps/search/"]').count();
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
    report.checks.maps.account = await customer.page.locator('a[href^="https://www.google.com/maps/search/"]').count();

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

  if (viewport.width === 1280) {
    // Admin order processing: the list must accept an order inline, not only on the detail page.
    const placed = [...report.flow].reverse().find((entry) => typeof entry.url === "string" && entry.url.includes("/order/"));
    const orderNumber = placed ? placed.url.split("/order/")[1] ?? "" : "";
    if (orderNumber) {
      report.checks.adminOrders.orderNumber = orderNumber;
      await page.goto(BASE + "/admin/orders", { waitUntil: "networkidle" });
      report.checks.adminOrders.orderCount = await page.evaluate(async () => {
        const data = await (await fetch("/api/admin/orders")).json();
        return (data.orders ?? []).length;
      });
      report.checks.adminOrders.acceptButton = await page.locator(`button[aria-label="Accept order ${orderNumber}"]`).count();
      report.checks.adminOrders.showMore = await page.getByRole("button", { name: /show more/i }).count();

      // Delay the order fetch so the loading skeleton is observable.
      const delayOrders = async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 900));
        await route.continue();
      };
      await page.route("**/api/admin/orders*", delayOrders);
      await page.goto(BASE + "/admin/orders", { waitUntil: "domcontentloaded" });
      report.checks.adminOrders.skeletonShown = await page
        .waitForSelector('[role="status"][aria-busy="true"]', { timeout: 1500 })
        .then(() => true)
        .catch(() => false);
      await page.unroute("**/api/admin/orders*", delayOrders);
      await page.waitForLoadState("networkidle");

      const accept = page.locator(`button[aria-label="Accept order ${orderNumber}"]`);
      if (await accept.count()) {
        await accept.first().click();
        await page.waitForTimeout(900);
      }
      report.checks.adminOrders.statusAfterAccept = await page.evaluate(async (number) => {
        const data = await (await fetch("/api/admin/orders?q=" + encodeURIComponent(number))).json();
        const found = (data.orders ?? []).find((order) => order.orderNumber === number);
        return found?.status ?? null;
      }, orderNumber);
    }
  }

  report.viewports[viewport.width] = rows;
  await context.close();
}

// ---------------------------------------------------------------- account rules
// Registration is checked once: confirm-password, the strength meter, and a US
// number that must survive round-tripping through E.164.
{
  const { context, page } = await newPage({ width: 390, height: 844 }, false);
  const stamp = Date.now();
  const mismatchEmail = "qa.mismatch." + stamp + "@monodesk.demo";
  await page.goto(BASE + "/register", { waitUntil: "networkidle" });
  await page.fill('input[name="name"]', "QA Mismatch");
  await page.fill('input[name="email"]', mismatchEmail);
  await page.fill('input[name="password"]', "DeskIntl2026!");
  await page.fill('input[name="confirmPassword"]', "DeskIntl2027!");
  await page.getByRole("button", { name: /create account/i }).first().click();
  await page.waitForTimeout(500);
  const mismatchText = await page.locator("body").innerText();
  report.checks.password.mismatchShown = /Passwords do not match\./.test(mismatchText);
  report.checks.password.meterLabels = await page.evaluate(() =>
    Array.from(document.querySelectorAll("[aria-live='polite']")).map((element) => element.textContent.trim()).filter(Boolean),
  );

  // Weak password: every rule list must be visible and the meter must not claim strength.
  await page.fill('input[name="password"]', "desk");
  await page.fill('input[name="confirmPassword"]', "desk");
  await page.waitForTimeout(300);
  report.checks.password.weakLabels = await page.evaluate(() =>
    Array.from(document.querySelectorAll("[aria-live='polite']")).map((element) => element.textContent.trim()).filter(Boolean),
  );

  // Fix the password, pick the United States, and register with a US number.
  await page.fill('input[name="password"]', "DeskIntl2026!");
  await page.fill('input[name="confirmPassword"]', "DeskIntl2026!");
  await page.selectOption('select[aria-label="Country calling code"]', "US");
  const usPlaceholder = await page.getAttribute('input[name="contactNumber"]', "placeholder");
  await page.fill('input[name="contactNumber"]', "4155550132");
  await page.waitForTimeout(300);
  report.checks.password.strongLabels = await page.evaluate(() =>
    Array.from(document.querySelectorAll("[aria-live='polite']")).map((element) => element.textContent.trim()).filter(Boolean),
  );
  await page.getByRole("button", { name: /create account/i }).first().click();
  await page.waitForURL(/\/account$/, { timeout: 20000 }).catch(() => undefined);
  const usAccount = await page.evaluate(async () => (await fetch("/api/auth/me")).json()).catch(() => null);
  report.checks.registration.us = {
    url: page.url(),
    placeholder: usPlaceholder,
    contactNumber: usAccount?.user?.contactNumber ?? null,
    country: usAccount?.user?.deliveryCountry ?? null,
    email: mismatchEmail,
  };
  await context.close();
}

// Great Britain: the fused dial-code control must accept a leading zero form.
{
  const { context, page } = await newPage({ width: 390, height: 844 }, false);
  const email = "qa.gb." + Date.now() + "@monodesk.demo";
  await page.goto(BASE + "/register", { waitUntil: "networkidle" });
  await page.fill('input[name="name"]', "QA Britain");
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', "DeskIntl2026!");
  await page.fill('input[name="confirmPassword"]', "DeskIntl2026!");
  await page.selectOption('select[aria-label="Country calling code"]', "GB");
  const gbPlaceholder = await page.getAttribute('input[name="contactNumber"]', "placeholder");
  await page.fill('input[name="contactNumber"]', "07700 900123");
  await page.getByRole("button", { name: /create account/i }).first().click();
  await page.waitForURL(/\/account$/, { timeout: 20000 }).catch(() => undefined);
  const account = await page.evaluate(async () => (await fetch("/api/auth/me")).json()).catch(() => null);
  report.checks.registration.gb = {
    url: page.url(),
    placeholder: gbPlaceholder,
    contactNumber: account?.user?.contactNumber ?? null,
    country: account?.user?.deliveryCountry ?? null,
  };
  await context.close();
}

// International checkout: a US address may only pay by bank transfer.
{
  const { context, page } = await newPage({ width: 1280, height: 900 }, true);
  await page.goto(BASE + "/checkout", { waitUntil: "networkidle" });
  await page.selectOption('select[name="deliveryCountry"]', "US");
  await page.waitForTimeout(300);
  report.checks.usCheckout.payments = await page.evaluate(() =>
    Array.from(document.querySelectorAll('input[name="paymentMethod"]')).map((element) => element.value),
  );
  await page.fill('input[name="customerName"]', "Dana Whitfield");
  await page.fill('input[name="customerEmail"]', "dana.whitfield@example.com");
  await page.selectOption('select[aria-label="Country calling code"]', "US");
  await page.fill('input[name="contactNumber"]', "2125550198");
  await page.fill('textarea[name="deliveryAddress"]', "441 West 21st Street, Apt 5B, New York, NY 10011");
  await page.getByRole("button", { name: /place order/i }).first().click();
  await page.waitForURL(/\/order\//, { timeout: 20000 }).catch(() => undefined);
  await page.waitForLoadState("networkidle").catch(() => {});
  report.checks.usCheckout.url = page.url();
  report.checks.usCheckout.body = await page.locator("body").innerText().then((text) => text.slice(0, 600));
  await audit(page, { width: 1280, height: 900 }, "/order-confirmation-international");
  await context.close();
}


// Promo codes at checkout: an unknown code explains itself; a valid code is quoted by the server.
{
  const { context, page } = await newPage({ width: 1280, height: 900 }, false);
  await page.goto(BASE + "/products/brass-task-lamp", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /add to cart/i }).first().click();
  await page.waitForTimeout(400);
  await page.goto(BASE + "/checkout", { waitUntil: "networkidle" });

  await page.fill("#promoCode", "nope1");
  await page.getByRole("button", { name: /^apply$/i }).click();
  await page.waitForSelector("#promo-error", { timeout: 8000 }).catch(() => undefined);
  const errorText = await page.locator("#promo-error").innerText().catch(() => "");
  report.checks.promo.errorText = errorText;

  await page.fill("#promoCode", "welcome10");
  await page.getByRole("button", { name: /^apply$/i }).click();
  await page.waitForSelector("text=/WELCOME10 applied/", { timeout: 8000 }).catch(() => undefined);
  const bodyText = await page.locator("body").innerText();
  report.checks.promo.errorShown = /not recognised/.test(errorText);
  report.checks.promo.applied = /WELCOME10 applied/.test(bodyText);
  report.checks.promo.discountShown = /− PHP 475\.00/.test(bodyText);
  report.checks.promo.totalShown = /PHP 4,275\.00/.test(bodyText);
  report.checks.promo.errorAfterApply = await page.locator("#promo-error").count();
  await context.close();
}

// Reviews: publish one from the product page and confirm it appears in the list.
{
  const { context, page } = await newPage({ width: 390, height: 844 }, false);
  const stamp = Date.now();
  const reviewTitle = "QA review " + stamp;
  await page.goto(BASE + "/products/brass-task-lamp", { waitUntil: "networkidle" });
  await page.locator('label:has(input[name="reviewRating"][value="5"])').click();
  await page.fill("#reviewAuthor", "QA Reviewer");
  await page.fill("#reviewTitle", reviewTitle);
  await page.fill("#reviewBody", "A temporary review written by the automatic UI sweep to check the publish flow and the layout of the review list.");
  await page.getByRole("button", { name: /publish review/i }).click();
  await page.waitForSelector("text=/Thank you\. Your review is now on the page\./", { timeout: 12000 }).catch(() => undefined);
  const pageText = await page.locator("body").innerText();
  const stored = await page.evaluate(async (slug) => (await (await fetch("/api/store/products/" + slug)).json()).product.reviews, "brass-task-lamp");
  report.checks.review.title = reviewTitle;
  report.checks.review.submitted = /Thank you\. Your review is now on the page\./.test(pageText);
  report.checks.review.titleShown = pageText.includes(reviewTitle);
  report.checks.review.stored = (stored?.items ?? []).some((item) => item.title === reviewTitle);
  // Best-effort cleanup so repeated sweeps do not litter the live catalogue with QA text.
  // The admin login limiter may refuse here; the review is still asserted above.
  report.checks.review.cleanup = await page.evaluate(async (title) => {
    try {
      const login = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "admin@monodesk.demo", password: "MonoDeskDemo2026" }),
      });
      if (!login.ok) return "login " + login.status;
      const list = await (await fetch("/api/admin/reviews")).json();
      const found = (list.reviews ?? []).find((item) => item.title === title);
      if (!found) return "not found";
      const removed = await fetch("/api/admin/reviews/" + found.id, { method: "DELETE" });
      return removed.ok ? "deleted" : "delete " + removed.status;
    } catch (error) {
      return String(error);
    }
  }, reviewTitle);
  await context.close();
}

await browser.close();

// ---------------------------------------------------------------- summary
const flat = (collection) => Object.values(collection).flat();
const rows = flat(report.viewports);
const phoneRows = rows.filter((row) => row.route && Number(row.route.length) >= 0);
report.summary = {
  auditedPages: rows.length,
  viewports: VIEWPORTS.map((viewport) => viewport.width),
  screenshots: report.shots.length,
  consoleErrors: report.consoleErrors.length,
  pageErrors: report.pageErrors.length,
  overflow: rows.filter((row) => row.overflowX > 0).map((row) => row.route),
  mobilePagesWithSmallInputs: report.checks.smallInputs.length,
  mobilePagesWithSmallTargets: report.checks.smallTargets.length,
};

if (report.checks.password.mismatchShown !== true) report.violations.push("confirm password never reported a mismatch");
if (!report.checks.password.meterLabels.some((label) => /weak|fair|strong/i.test(label))) report.violations.push("strength meter never rendered a label");
if (report.checks.registration.us.contactNumber !== "+14155550132") report.violations.push("US registration did not store an E.164 number");
if (report.checks.registration.gb.contactNumber !== "+447700900123") report.violations.push("GB registration did not store an E.164 number");
if (report.checks.usCheckout.payments.join(",") !== "Bank Transfer") report.violations.push("US checkout did not restrict payment to bank transfer");
if (report.checks.promo.applied !== true) report.violations.push("a valid promo code was not applied at checkout");
if (report.checks.promo.errorShown !== true) report.violations.push("an unknown promo code was not explained at checkout");
if (report.checks.promo.discountShown !== true || report.checks.promo.totalShown !== true) report.violations.push("the promo discount was not reflected in the checkout total");
if (report.checks.review.submitted !== true || report.checks.review.stored !== true) report.violations.push("the review form did not publish a stored review");
if (report.checks.smallInputs.length > 0) report.violations.push("fields under 16px on a phone would trigger iOS zoom");
if (report.checks.adminLogin.demoTextShown !== false) report.violations.push("the admin sign-in page shows the seeded admin credentials");

for (const [width, icons] of Object.entries(report.checks.headerIcons)) {
  if (!icons.cartIcon) report.violations.push("the header cart icon is missing at " + width + "px");
  if (!icons.profileIcon) report.violations.push("the header profile icon is missing at " + width + "px");
}
const maps = report.checks.maps;
const expectedQuery = encodeURIComponent(
  "Unit 12C The Lerato Tower, 118 Dela Rosa Street, Legazpi Village, Makati City 1229, Philippines",
);
if (maps.checkout?.count < 1 || !maps.checkout?.href?.startsWith("https://www.google.com/maps/search/")) {
  report.violations.push("the checkout address has no Google Maps link");
} else {
  if (!maps.checkout.href.includes(expectedQuery)) report.violations.push("the Google Maps link does not carry the typed address");
  if (maps.checkout.target !== "_blank" || !/noopener/.test(maps.checkout.rel ?? "")) report.violations.push("the Google Maps link is not safely opened in a new tab");
  if (!maps.checkout.icon) report.violations.push("the Google Maps link has no map icon");
}
if (!(maps.confirmation >= 1)) report.violations.push("the confirmation page address has no Google Maps link");
if (!(maps.adminOrder >= 1)) report.violations.push("the admin order address has no Google Maps link");
const adminOrders = report.checks.adminOrders;
if (!(adminOrders.acceptButton >= 1)) report.violations.push("the admin order list has no inline accept action");
if (!adminOrders.skeletonShown) report.violations.push("an admin page never showed its loading skeleton");
if (adminOrders.statusAfterAccept !== "Confirmed") report.violations.push("the inline accept action did not confirm the order");
if (adminOrders.orderCount > 12 && !adminOrders.showMore) report.violations.push("long admin lists have no lazy-load control");

report.consoleErrors = report.consoleErrors.slice(0, 20);
report.pageErrors = report.pageErrors.slice(0, 20);
report.failedRequests = report.failedRequests.slice(0, 20);

console.log(JSON.stringify(report.summary, null, 2));
console.log("password checks:", JSON.stringify(report.checks.password));
console.log("registration:", JSON.stringify(report.checks.registration));
console.log("us checkout:", JSON.stringify({ payments: report.checks.usCheckout.payments, url: report.checks.usCheckout.url }));
console.log("promo:", JSON.stringify(report.checks.promo));
console.log("review:", JSON.stringify({ submitted: report.checks.review.submitted, stored: report.checks.review.stored, titleShown: report.checks.review.titleShown }));
console.log("header icons:", JSON.stringify(report.checks.headerIcons));
console.log("maps:", JSON.stringify(report.checks.maps));
console.log("admin orders:", JSON.stringify(report.checks.adminOrders));
console.log("small inputs:", report.checks.smallInputs.length, "pages; small targets:", report.checks.smallTargets.length, "pages");
console.log("auth noise (expected 429/401 during login retries):", report.authNoise.length);
console.log("violations:", report.violations.length ? report.violations : "none");

const fs = await import("node:fs/promises");
await fs.writeFile(".cache/run/ui-report.json", JSON.stringify(report, null, 2));
process.exit(report.violations.length || report.pageErrors.length ? 1 : 0);
