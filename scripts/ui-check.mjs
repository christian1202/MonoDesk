import pw from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:5173";
const OUT = "docs/evidence/screenshots";
mkdirSync(OUT, { recursive: true });

const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "admin@monodesk.demo";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "MonoDeskDemo2026";
const CUSTOMER_EMAIL = process.env.CUSTOMER_EMAIL ?? "qa.customer@monodesk.demo";
const CUSTOMER_PASSWORD = process.env.CUSTOMER_PASSWORD ?? "DeskCustomer2026!";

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
  ["product-variant", "/products/brass-pen-cup"],
  ["product-bundle", "/products/writers-desk-set"],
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
  ["admin-returns", "/admin/returns"],
];

const products = await (await fetch(BASE + "/api/store/products")).json();
const pick = (slug) => products.products.find((p) => p.slug === slug);
const seed = [
  { ...pick("contour-mechanical-pencil"), quantity: 2 },
  { ...pick("sticky-note-trio"), quantity: 1 },
].map((p) => ({
  productId: p.id,
  slug: p.slug,
  name: p.name,
  imageUrl: p.imageUrl,
  priceCentavos: p.priceCentavos,
  quantity: p.quantity,
}));

// Make sure the demo customer exists before the browser walk.
await fetch(BASE + "/api/auth/register", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    name: "QA Customer",
    email: CUSTOMER_EMAIL,
    password: CUSTOMER_PASSWORD,
    contactNumber: "+63 917 555 0114",
    deliveryAddress: "Unit 12C The Lerato Tower, Makati",
  }),
}).catch(() => undefined);

const browser = await pw.chromium.launch();
// Set while the sign-in helper backs off from a deliberately tight rate limiter.
let suppressAuthNoise = false;
// The delete-guard test deliberately asks to delete an order-referenced product, which the API refuses with 409.
let suppressExpectedConflict = false;
const report = {
  viewports: {},
  consoleErrors: [],
  authNoise: [],
  expectedNoise: [],
  pageErrors: [],
  failedRequests: [],
  shots: [],
  flow: [],
  checks: {
    smallInputs: [],
    smallTargets: [],
    password: {},
    registration: {},
    usCheckout: {},
    gbCheckout: {},
    promo: {},
    review: {},
    adminLogin: {},
    adminOrders: {},
    adminOverview: {},
    adminProducts: {},
    adminReturns: {},
    productOptions: {},
    listingAdd: {},
    customerActions: {},
    productCards: {},
    confirmation: {},
    trackPage: {},
    deleteOffer: {},
    maps: {},
    headerIcons: {},
    responsive: {},
    productFilters: {},
    productReviews: {},
    paymentGrid: {},
    adminNav: {},
    adminMenu: {},
    adminSticky: {},
  },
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
    if (suppressExpectedConflict && /Failed to load resource.*409/.test(text)) {
      report.expectedNoise.push({ viewport: viewport.width, text });
      return;
    }
    report.consoleErrors.push({ viewport: viewport.width, text });
  });
  page.on("pageerror", (error) =>
    report.pageErrors.push({ viewport: viewport.width, text: String(error).slice(0, 400) }),
  );
  page.on("requestfailed", (request) => {
    const failure = request.failure();
    report.failedRequests.push({
      viewport: viewport.width,
      url: request.url().slice(0, 200),
      why: failure ? failure.errorText : "unknown",
    });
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
    const smallInputs =
      width < 768
        ? Array.from(
            document.querySelectorAll(
              "input:not([type='checkbox']):not([type='radio']):not([type='hidden']), select, textarea",
            ),
          )
            .filter((element) => visible(element) && parseFloat(getComputedStyle(element).fontSize) < 16)
            .slice(0, 6)
            .map((element) => ({
              element: element.tagName.toLowerCase() + (element.id ? "#" + element.id : ""),
              size: getComputedStyle(element).fontSize,
            }))
        : [];

    // 44px is the smallest comfortable touch target; radio and checkbox inputs
    // are excluded because their label is the tap area.
    const smallTargets =
      width < 768
        ? Array.from(
            document.querySelectorAll(
              "button, select, [role='button'], input:not([type='radio']):not([type='checkbox']):not([type='hidden'])",
            ),
          )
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
  if (metrics.smallInputs.length)
    report.checks.smallInputs.push({ width: viewport.width, route, items: metrics.smallInputs });
  if (metrics.smallTargets.length)
    report.checks.smallTargets.push({ width: viewport.width, route, items: metrics.smallTargets });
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
        const placeholders = Array.from(document.querySelectorAll("input"))
          .map((input) => input.getAttribute("placeholder") ?? "")
          .join(" ");
        return {
          checked: true,
          demoTextShown: /MonoDeskDemo2026|admin@monodesk\.demo|Demo access/.test(text + " " + placeholders),
          simulatedNotice: /simulated admin login for the assessment/i.test(text),
          notSuitableNotice: /not suitable for production/i.test(text),
        };
      });
      await login(page);
      continue;
    }
    if (label === "admin-overview") {
      await page.goto(BASE + path, { waitUntil: "networkidle" });
      rows.push(await audit(page, viewport, path));
      const menuButton = page.locator('button[aria-controls="admin-mobile-nav"]').first();
      const menuButtonVisible = (await menuButton.count()) > 0 && (await menuButton.isVisible());
      const measureAdminNav = () =>
        page.evaluate(() => {
          const visible = (element) => {
            const rect = element.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          };
          const nav = Array.from(document.querySelectorAll('nav[aria-label="Admin"]')).find(visible) ?? null;
          const links = nav ? Array.from(nav.querySelectorAll("a")).filter(visible) : [];
          return {
            navVisible: Boolean(nav),
            links: links.length,
            rows: new Set(links.map((link) => Math.round(link.getBoundingClientRect().top))).size,
            allInsideViewport: nav
              ? Array.from(nav.querySelectorAll("a")).every((link) => {
                  const rect = link.getBoundingClientRect();
                  return rect.left >= -1 && rect.right <= window.innerWidth + 1;
                })
              : false,
            navOverflow: nav ? nav.scrollWidth - nav.clientWidth : 0,
          };
        });
      if (viewport.width < 768) {
        const before = {
          visible: menuButtonVisible,
          expanded: await menuButton.getAttribute("aria-expanded"),
          label: await menuButton.getAttribute("aria-label"),
        };
        if (menuButtonVisible) {
          await menuButton.click();
          await page.waitForSelector("#admin-mobile-nav", { state: "visible", timeout: 4000 }).catch(() => undefined);
        }
        report.checks.adminMenu[viewport.width] = {
          before,
          open: {
            visible: await page
              .locator("#admin-mobile-nav")
              .isVisible()
              .catch(() => false),
            expanded: await menuButton.getAttribute("aria-expanded"),
            label: await menuButton.getAttribute("aria-label"),
          },
        };
        report.checks.adminNav[viewport.width] = await measureAdminNav();
        if (menuButtonVisible) {
          await menuButton.click();
          await page.waitForSelector("#admin-mobile-nav", { state: "hidden", timeout: 4000 }).catch(() => undefined);
        }
        report.checks.adminMenu[viewport.width].afterClose = {
          visible: await page
            .locator("#admin-mobile-nav")
            .isVisible()
            .catch(() => false),
          expanded: await menuButton.getAttribute("aria-expanded"),
          label: await menuButton.getAttribute("aria-label"),
        };
      } else {
        report.checks.adminMenu[viewport.width] = { buttonVisible: menuButtonVisible };
        report.checks.adminNav[viewport.width] = await measureAdminNav();
      }
      await page.evaluate(() => window.scrollTo(0, 600));
      await page.waitForTimeout(150);
      report.checks.adminSticky[viewport.width] = await page.evaluate(() => {
        const aside = document.querySelector("aside");
        const button = document.querySelector('button[aria-controls="admin-mobile-nav"]');
        const rect = aside?.getBoundingClientRect();
        const buttonRect = button?.getBoundingClientRect();
        return {
          scrollY: Math.round(window.scrollY),
          asideTop: rect ? Math.round(rect.top) : null,
          asideVisible: Boolean(rect && rect.height > 0 && rect.bottom > 0),
          buttonVisible: Boolean(buttonRect && buttonRect.width > 0 && buttonRect.height > 0),
          maxScroll: Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
        };
      });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(100);
      if (viewport.width === 1280) {
        report.checks.adminOverview = await page.evaluate(() => {
          const alertsSection = document.getElementById("alerts-heading")?.closest("section") ?? null;
          const salesSection = document.getElementById("sales-heading")?.closest("section") ?? null;
          const chart = salesSection?.querySelector('[role="img"]') ?? null;
          const links = alertsSection
            ? Array.from(alertsSection.querySelectorAll("a")).map((link) => link.getAttribute("href") ?? "")
            : [];
          return {
            alertCards: alertsSection ? alertsSection.querySelectorAll("section[aria-label]").length : 0,
            alertPending: links.includes("/admin/orders?status=Pending"),
            alertLowStock: links.includes("/admin/products?lowStock=1"),
            alertReturns: links.includes("/admin/returns"),
            salesHeading: salesSection?.querySelector("h2")?.textContent?.trim() ?? "",
            chart: Boolean(chart),
            chartLabel: chart?.getAttribute("aria-label") ?? "",
            chartBars: chart ? chart.querySelectorAll("rect").length : 0,
            statLabels: Object.fromEntries(
              [
                "Total sales",
                "Total orders",
                "Pending orders",
                "Completed orders",
                "Total products",
                "Total customers",
              ].map((label) => [label, (document.body.textContent ?? "").toLowerCase().includes(label.toLowerCase())]),
            ),
          };
        });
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
      report.checks.responsive[viewport.width] = await page.evaluate(() => {
        const visible = (element) => {
          const rect = element.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        };
        const header = document.querySelector("header");
        const desktopNav = header
          ? Array.from(header.querySelectorAll('nav[aria-label="Store"]')).find(
              (nav) => nav.id !== "mobile-menu" && visible(nav),
            )
          : null;
        const menuButton = document.querySelector('button[aria-controls="mobile-menu"]');
        const footerGrid = document.querySelector("footer > div");
        const footerColumns = footerGrid ? Array.from(footerGrid.children).filter(visible) : [];
        let headerNavWrapped = false;
        let headerNavOverflow = 0;
        if (desktopNav) {
          headerNavOverflow = desktopNav.scrollWidth - desktopNav.clientWidth;
          headerNavWrapped = Array.from(desktopNav.querySelectorAll("a")).some((link) => {
            const range = document.createRange();
            range.selectNodeContents(link);
            return range.getClientRects().length > 1;
          });
        }
        return {
          desktopNavVisible: Boolean(desktopNav),
          menuButtonVisible: Boolean(menuButton && visible(menuButton)),
          headerNavWrapped,
          headerNavOverflow,
          footerGroupColumns: new Set(footerColumns.map((group) => Math.round(group.getBoundingClientRect().left)))
            .size,
        };
      });
      if (viewport.width < 1024) {
        const toggle = page.locator('button[aria-controls="mobile-menu"]').first();
        if ((await toggle.count()) && (await toggle.isVisible())) {
          await toggle.click();
          await page.waitForSelector("#mobile-menu", { state: "visible", timeout: 4000 }).catch(() => undefined);
          report.checks.responsive[viewport.width].menu = await page.evaluate(() => {
            const nav = document.getElementById("mobile-menu");
            if (!nav) return { open: false, links: 0, insideViewport: false, overflowX: 0 };
            const rect = nav.getBoundingClientRect();
            const links = Array.from(nav.querySelectorAll("a")).filter((link) => {
              const box = link.getBoundingClientRect();
              return box.width > 0 && box.height > 0;
            });
            return {
              open: true,
              links: links.length,
              insideViewport: rect.left >= -1 && rect.right <= window.innerWidth + 1,
              overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
              overflowY: getComputedStyle(nav).overflowY,
            };
          });
          await toggle.click();
          await page.waitForSelector("#mobile-menu", { state: "detached", timeout: 4000 }).catch(() => undefined);
        }
      }
    }
    if (viewport.width === 1280 && label === "products") {
      report.checks.productCards = await page.evaluate(() => {
        const cards = Array.from(document.querySelectorAll("article"));
        const details = cards.filter((card) => card.querySelector('a[aria-label^="View details for "]'));
        const add = cards.filter((card) =>
          Array.from(card.querySelectorAll("button")).some((button) => /add to cart/i.test(button.textContent ?? "")),
        );
        return {
          cards: cards.length,
          details: details.length,
          detailsText: details.filter((card) => /View details/i.test(card.innerText)).length,
          addButtons: add.length,
          images: cards.filter((card) => card.querySelector("img")).length,
        };
      });
    }
    if (label === "products-search") {
      report.checks.productFilters[viewport.width] = await page.evaluate(() => {
        const visible = (element) => {
          const rect = element.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        };
        const cards = Array.from(document.querySelectorAll("article")).filter(visible).slice(0, 12);
        const rows = new Map();
        let measuredCards = 0;
        let stackedCards = 0;
        for (const card of cards) {
          const controls = Array.from(card.querySelectorAll("a,button")).filter(visible);
          const last = controls[controls.length - 1];
          const previous = controls[controls.length - 2];
          if (!last) continue;
          if (previous) {
            measuredCards += 1;
            const a = previous.getBoundingClientRect();
            const b = last.getBoundingClientRect();
            if (Math.abs(a.top - b.top) > 10) stackedCards += 1;
          }
          const top = Math.round(card.getBoundingClientRect().top);
          const bottom = Math.round(last.getBoundingClientRect().bottom);
          if (!rows.has(top)) rows.set(top, []);
          rows.get(top).push(bottom);
        }
        let alignedRows = 0;
        for (const bottoms of rows.values()) {
          if (Math.max(...bottoms) - Math.min(...bottoms) <= 1) alignedRows += 1;
        }
        return {
          cards: cards.length,
          rows: rows.size,
          alignedRows,
          stackedActions: measuredCards > 0 && stackedCards === measuredCards,
          visibleSortControls: Array.from(document.querySelectorAll("select")).filter(visible).length,
        };
      });
    }
    if ((viewport.width === 390 || viewport.width === 768) && label === "product-detail") {
      report.checks.productReviews[viewport.width] = await page.evaluate(() => {
        const visible = (element) => {
          const rect = element.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        };
        const section = document.getElementById("reviews");
        if (!section) return -1;
        return Array.from(section.querySelectorAll("*")).filter(
          (element) =>
            element.children.length === 0 &&
            (element.textContent ?? "").trim().toLowerCase() === "no reviews yet" &&
            visible(element),
        ).length;
      });
    }
    if (label === "checkout") {
      report.checks.paymentGrid[viewport.width] = await page.evaluate(() => {
        const visible = (element) => {
          const rect = element.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        };
        const legend = Array.from(document.querySelectorAll("legend")).find((node) =>
          /payment/i.test(node.textContent ?? ""),
        );
        const labels = legend
          ? Array.from(legend.parentElement.querySelectorAll("label")).filter(
              (label) => label.querySelector('input[name="paymentMethod"]') && visible(label),
            )
          : [];
        const boxes = labels.map((label) => label.getBoundingClientRect());
        return {
          methods: labels.length,
          rows: new Set(boxes.map((box) => Math.round(box.top))).size,
          narrowest: boxes.length ? Math.round(Math.min(...boxes.map((box) => box.width))) : 0,
        };
      });
    }
    if (viewport.width === 1280 && label === "admin-products") {
      report.checks.adminProducts = await page.evaluate(() => {
        const nav = document.querySelector('nav[aria-label="Products pagination"]');
        const next = nav ? nav.querySelector('button[aria-label="Next page"]') : null;
        const exportLink = document.querySelector('a[href^="/api/admin/products/export"]');
        const lowStock = Array.from(document.querySelectorAll("label")).find((node) =>
          /Low stock only/i.test(node.textContent ?? ""),
        );
        return {
          pagination: Boolean(nav),
          nextEnabled: Boolean(next && !next.disabled),
          exportHref: exportLink?.getAttribute("href") ?? "",
          lowStockFilter: Boolean(lowStock),
          outOfStockFilter: Boolean(
            document.querySelector('select[aria-label="Filter by product status"] option[value="out_of_stock"]'),
          ),
          outOfStockLabel: false,
          rows: document.querySelectorAll("table tbody tr").length,
          typeBadges: Array.from(document.querySelectorAll("table tbody tr")).some((row) =>
            /Bundle|Variant/i.test(row.textContent ?? ""),
          ),
        };
      });
      if (report.checks.adminProducts.outOfStockFilter) {
        const statusSelect = page.locator('select[aria-label="Filter by product status"]').first();
        await Promise.all([
          page
            .waitForResponse(
              (response) =>
                response.url().includes("/api/admin/products") && response.url().includes("status=out_of_stock"),
              { timeout: 10000 },
            )
            .catch(() => undefined),
          statusSelect.selectOption("out_of_stock"),
        ]);
        await page
          .waitForFunction(
            () => {
              const rows = Array.from(document.querySelectorAll("table tbody tr"));
              return rows.length > 0 && rows.every((row) => /Out of Stock/.test(row.textContent ?? ""));
            },
            null,
            { timeout: 8000 },
          )
          .catch(() => undefined);
        report.checks.adminProducts.outOfStockLabel = await page.evaluate(() => {
          const rows = Array.from(document.querySelectorAll("table tbody tr"));
          return rows.length > 0 && rows.every((row) => /Out of Stock/.test(row.textContent ?? ""));
        });
        await Promise.all([
          page
            .waitForResponse(
              (response) =>
                response.url().includes("/api/admin/products") &&
                !response.url().includes("status=out_of_stock") &&
                response.url().includes("page=1"),
              { timeout: 10000 },
            )
            .catch(() => undefined),
          statusSelect.selectOption("all"),
        ]);
        await page
          .waitForFunction(() => document.querySelectorAll("table tbody tr").length === 12, null, {
            timeout: 8000,
          })
          .catch(() => undefined);
      }
      const nextPage = page.locator('nav[aria-label="Products pagination"] button[aria-label="Next page"]').first();
      if ((await nextPage.count()) && (await nextPage.isEnabled())) {
        await nextPage.click();
        await page
          .waitForFunction(() => /Page 2 of/.test(document.body.innerText), null, { timeout: 6000 })
          .catch(() => undefined);
        report.checks.adminProducts.page2 = await page.evaluate(() => /Page 2 of/.test(document.body.innerText));
      }
    }
    if (viewport.width === 1280 && label === "admin-orders") {
      report.checks.adminOrders.pagination = await page.locator('nav[aria-label="Orders pagination"]').count();
      report.checks.adminOrders.exportHref = await page.evaluate(
        () => document.querySelector('a[href^="/api/admin/orders/export"]')?.getAttribute("href") ?? "",
      );
      report.checks.adminOrders.filterSelect = await page.locator('select[aria-label="Filter by status"]').count();
    }
    if (viewport.width === 1280 && label === "admin-returns") {
      report.checks.adminReturns = await page.evaluate(() => {
        const tabs = document.querySelector('[aria-label="Filter returns by status"]');
        return {
          heading: document.querySelector("h1")?.textContent?.trim() ?? "",
          filterTabs: tabs ? tabs.querySelectorAll("button").length : 0,
          summary: Boolean(document.querySelector("#returns-summary-heading")),
          emptyState: /No returns yet/.test(document.body.innerText),
        };
      });
    }
  }

  if (viewport.width === 1280) {
    // Real purchase flow: product page -> cart -> checkout -> confirmation.
    await page.goto(BASE + "/products/contour-mechanical-pencil", { waitUntil: "networkidle" });
    await page
      .getByRole("button", { name: /add to cart/i })
      .first()
      .click();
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
    await page.fill(
      'textarea[name="deliveryAddress"]',
      "Unit 12C The Lerato Tower, 118 Dela Rosa Street, Legazpi Village, Makati City 1229",
    );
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
    await page
      .getByRole("button", { name: /place order/i })
      .first()
      .click();
    await page.waitForURL(/\/order\//, { timeout: 20000 }).catch(() => {});
    await page.waitForLoadState("networkidle").catch(() => {});
    report.flow.push({ url: page.url() });
    report.flow.push(await audit(page, viewport, "/order-confirmation"));
    report.checks.maps.confirmation = await page.locator('a[href^="https://www.google.com/maps/search/"]').count();
    report.checks.confirmation = await page.evaluate(() => {
      const text = document.body.innerText;
      const headings = ["Order summary", "Delivery details", "What happens next"];
      return {
        h1: document.querySelector("h1")?.textContent?.trim() ?? "",
        emailClaim: /confirmation is on its way/i.test(text),
        orderNumberVisible: /ORD-\d{8}-[A-Z0-9]+/.test(text),
        headingsFound: headings.filter((heading) => text.includes(heading)),
        paymentShown: /Cash on Delivery/.test(text),
        timelineShown: /Order timeline/.test(text),
      };
    });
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

    const placed = [...report.flow]
      .reverse()
      .find((entry) => typeof entry.url === "string" && entry.url.includes("/order/"));
    if (placed) {
      const orderNumber = placed.url.split("/order/")[1] ?? "";
      await customer.page.goto(BASE + "/track-order", { waitUntil: "networkidle" });
      report.checks.trackPage = await customer.page.evaluate(() => {
        const text = document.body.innerText;
        return {
          hasForm: Boolean(
            document.querySelector('input[id="orderNumber"]') && document.querySelector('input[id="email"]'),
          ),
          findHeading: Array.from(document.querySelectorAll("h2")).some(
            (node) => node.textContent?.trim() === "Find your order",
          ),
          guidance: /Cancel while Pending or Confirmed/.test(text),
          whereToFind: /Where is my order number\?/.test(text),
        };
      });
      await customer.page.fill('input[id="orderNumber"]', orderNumber);
      await customer.page.fill('input[id="email"]', "marisol.aguilar@example.com");
      await customer.page
        .getByRole("button", { name: /^track$/i })
        .first()
        .click();
      await customer.page.waitForSelector("text=PAYMENT", { timeout: 8000 }).catch(() => {});
      await customer.page.waitForTimeout(600);
      report.tracked = { orderNumber, url: customer.page.url() };
      rows.push(await audit(customer.page, viewport, "/track-order-result"));
      report.checks.trackPage.result = await customer.page.evaluate(() => ({
        progress: Boolean(document.querySelector('ol[aria-label="Order progress"]')),
        timeline: /Order timeline/.test(document.body.innerText),
        manage: /Manage this order/.test(document.body.innerText),
      }));
    }
    await customer.context.close();
  }

  if (viewport.width === 1280) {
    // Admin order processing: the list must accept an order inline, not only on the detail page.
    const placed = [...report.flow]
      .reverse()
      .find((entry) => typeof entry.url === "string" && entry.url.includes("/order/"));
    const orderNumber = placed ? (placed.url.split("/order/")[1] ?? "") : "";
    if (orderNumber) {
      report.checks.adminOrders.orderNumber = orderNumber;
      await page.goto(BASE + "/admin/orders", { waitUntil: "networkidle" });
      report.checks.adminOrders.orderCount = await page.evaluate(async () => {
        const data = await (await fetch("/api/admin/orders")).json();
        return data.total ?? (data.orders ?? []).length;
      });
      report.checks.adminOrders.acceptButton = await page
        .locator(`button[aria-label="Accept order ${orderNumber}"]`)
        .count();
      report.checks.adminOrders.paymentColumn = await page.evaluate(() => ({
        header: Array.from(document.querySelectorAll("table thead th")).some((cell) =>
          /^Payment$/i.test(cell.textContent ?? ""),
        ),
        paymentCells: Array.from(document.querySelectorAll("table tbody tr td")).filter((cell) =>
          /Cash on Delivery|Bank Transfer|E-Wallet/.test(cell.textContent ?? ""),
        ).length,
        viewDetails: Array.from(document.querySelectorAll("table a")).filter((link) =>
          /View details/i.test(link.textContent ?? ""),
        ).length,
      }));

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
      report.checks.adminOrders.pagination = await page.locator('nav[aria-label="Orders pagination"]').count();
      report.checks.adminOrders.exportHref = await page.evaluate(
        () => document.querySelector('a[href^="/api/admin/orders/export"]')?.getAttribute("href") ?? "",
      );
      report.checks.adminOrders.filterSelect = await page.locator('select[aria-label="Filter by status"]').count();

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

      if (report.checks.adminOrders.statusAfterAccept === "Confirmed") {
        // Fulfil the order server-side, then exercise the customer return flow and the admin returns desk.
        await page.evaluate(async (number) => {
          const list = await (await fetch("/api/admin/orders?q=" + encodeURIComponent(number))).json();
          const order = (list.orders ?? []).find((entry) => entry.orderNumber === number);
          if (!order) return;
          for (const status of ["Preparing", "Shipped", "Completed"]) {
            await fetch("/api/admin/orders/" + order.id + "/status", {
              method: "PATCH",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ status, note: status === "Shipped" ? "Handed to our courier." : undefined }),
            });
          }
        }, orderNumber);

        await page.goto(BASE + "/track-order", { waitUntil: "networkidle" });
        await page.fill('input[id="orderNumber"]', orderNumber);
        await page.fill('input[id="email"]', "marisol.aguilar@example.com");
        await page
          .getByRole("button", { name: /^track$/i })
          .first()
          .click();
        await page.waitForSelector("text=Manage this order", { timeout: 10000 }).catch(() => undefined);
        await page.waitForTimeout(500);
        report.checks.customerActions.timeline = await page.evaluate(() => {
          const heading = Array.from(document.querySelectorAll("h2")).find(
            (node) => node.textContent?.trim() === "Order timeline",
          );
          const section = heading?.closest("section") ?? null;
          return {
            entries: section ? section.querySelectorAll("li").length : 0,
            visibleNote: section ? /Handed to our courier\./.test(section.innerText) : false,
            manage: /Manage this order/.test(document.body.innerText),
          };
        });

        const returnButton = page.getByRole("button", { name: /^request return$/i }).first();
        if (await returnButton.count()) {
          await returnButton.click();
          const returnForm = page.locator("form", {
            has: page.getByRole("button", { name: /submit return request/i }),
          });
          await returnForm.locator("select").selectOption("Damaged or defective");
          await returnForm.locator("textarea").fill("The brass lamp arrived with a dented shade and a loose switch.");
          await returnForm.getByRole("button", { name: /submit return request/i }).click();
          await page.waitForSelector("text=/Return request submitted/", { timeout: 10000 }).catch(() => undefined);
          const returnText = await page.locator("body").innerText();
          report.checks.customerActions.returnSubmitted = /Return request submitted/.test(returnText);
          report.checks.customerActions.returnStatusShown = /Requested/.test(returnText);
        }

        await page.goto(BASE + "/admin/returns", { waitUntil: "networkidle" });
        report.checks.customerActions.returnAdminSeen = await page.evaluate(
          (number) =>
            Array.from(document.querySelectorAll("article")).some((article) => article.innerText.includes(number)),
          orderNumber,
        );
        const approveReturn = page.locator(`button[aria-label="Approve return for ${orderNumber}"]`).first();
        if (await approveReturn.count()) {
          await approveReturn.click();
          await page.waitForTimeout(900);
        }
        const receivedReturn = page.locator(`button[aria-label="Mark received return for ${orderNumber}"]`).first();
        if (await receivedReturn.count()) {
          await receivedReturn.click();
          await page.waitForTimeout(900);
        }
        report.checks.customerActions.returnResolved = await page.evaluate(async (number) => {
          const data = await (await fetch("/api/admin/returns")).json();
          const found = (data.returns ?? []).find((item) => item.orderNumber === number);
          return found?.status ?? null;
        }, orderNumber);
      }

      // A product referenced by the placed order must not hard-delete; the list offers mark-inactive.
      await page.goto(BASE + "/admin/products?q=" + encodeURIComponent("Contour Mechanical Pencil"), {
        waitUntil: "networkidle",
      });
      const referencedRow = page.locator("table tbody tr", { hasText: "Contour Mechanical Pencil" }).first();
      if (await referencedRow.count()) {
        await referencedRow.getByRole("button", { name: /^Delete$/i }).click();
        suppressExpectedConflict = true;
        await referencedRow.getByRole("button", { name: /^Confirm$/i }).click();
        await page.waitForSelector("text=This product is on existing orders", { timeout: 8000 }).catch(() => undefined);
        suppressExpectedConflict = false;
        report.checks.deleteOffer = await page.evaluate(() => {
          const text = document.body.innerText;
          return {
            shown: /This product is on existing orders/.test(text),
            markInactive: Array.from(document.querySelectorAll("button")).some((button) =>
              /^Mark inactive instead$/i.test(button.textContent ?? ""),
            ),
            dismiss: Array.from(document.querySelectorAll("button")).some((button) =>
              /^Dismiss$/i.test(button.textContent ?? ""),
            ),
          };
        });
        const dismiss = page.getByRole("button", { name: /^Dismiss$/i }).first();
        if (await dismiss.count()) await dismiss.click();
      }

      // The completed order's detail page: timeline, return history and its Google Maps address link.
      const detailId = await page.evaluate(async (number) => {
        const data = await (await fetch("/api/admin/orders?q=" + encodeURIComponent(number))).json();
        return (data.orders ?? []).find((item) => item.orderNumber === number)?.id ?? null;
      }, orderNumber);
      if (detailId) {
        await page.goto(BASE + "/admin/orders/" + detailId, { waitUntil: "networkidle" });
        rows.push(await audit(page, viewport, "/admin/orders/" + detailId));
        report.checks.maps.adminOrder = await page.locator('a[href^="https://www.google.com/maps/search/"]').count();
        report.checks.maps.adminOrderTimeline = await page.evaluate(() => {
          const timeline = document.querySelector('[aria-label="Order timeline"]');
          return {
            timelineEntries: timeline ? timeline.querySelectorAll("li").length : 0,
            privateNotes: /Private note/.test(document.body.innerText),
            returnHistory: /Damaged or defective/.test(document.body.innerText),
          };
        });
      }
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
  await page
    .getByRole("button", { name: /create account/i })
    .first()
    .click();
  await page.waitForTimeout(500);
  const mismatchText = await page.locator("body").innerText();
  report.checks.password.mismatchShown = /Passwords do not match\./.test(mismatchText);
  report.checks.password.meterLabels = await page.evaluate(() =>
    Array.from(document.querySelectorAll("[aria-live='polite']"))
      .map((element) => element.textContent.trim())
      .filter(Boolean),
  );

  // Weak password: every rule list must be visible and the meter must not claim strength.
  await page.fill('input[name="password"]', "desk");
  await page.fill('input[name="confirmPassword"]', "desk");
  await page.waitForTimeout(300);
  report.checks.password.weakLabels = await page.evaluate(() =>
    Array.from(document.querySelectorAll("[aria-live='polite']"))
      .map((element) => element.textContent.trim())
      .filter(Boolean),
  );

  // Fix the password, pick the United States, and register with a US number.
  await page.fill('input[name="password"]', "DeskIntl2026!");
  await page.fill('input[name="confirmPassword"]', "DeskIntl2026!");
  await page.selectOption('select[aria-label="Country calling code"]', "US");
  const usPlaceholder = await page.getAttribute('input[name="contactNumber"]', "placeholder");
  await page.fill('input[name="contactNumber"]', "4155550132");
  await page.waitForTimeout(300);
  report.checks.password.strongLabels = await page.evaluate(() =>
    Array.from(document.querySelectorAll("[aria-live='polite']"))
      .map((element) => element.textContent.trim())
      .filter(Boolean),
  );
  await page
    .getByRole("button", { name: /create account/i })
    .first()
    .click();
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
  await page
    .getByRole("button", { name: /create account/i })
    .first()
    .click();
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
  await page
    .getByRole("button", { name: /place order/i })
    .first()
    .click();
  await page.waitForURL(/\/order\//, { timeout: 20000 }).catch(() => undefined);
  await page.waitForLoadState("networkidle").catch(() => {});
  report.checks.usCheckout.url = page.url();
  report.checks.usCheckout.body = await page
    .locator("body")
    .innerText()
    .then((text) => text.slice(0, 600));
  await audit(page, { width: 1280, height: 900 }, "/order-confirmation-international");

  const usOrderNumber = (report.checks.usCheckout.url ?? "").split("/order/")[1] ?? "";
  if (usOrderNumber) {
    await page.goto(BASE + "/track-order", { waitUntil: "networkidle" });
    await page.fill('input[id="orderNumber"]', usOrderNumber);
    await page.fill('input[id="email"]', "dana.whitfield@example.com");
    await page
      .getByRole("button", { name: /^track$/i })
      .first()
      .click();
    await page.waitForSelector("text=Manage this order", { timeout: 10000 }).catch(() => undefined);
    await page.waitForTimeout(400);
    const cancelButton = page.getByRole("button", { name: /^cancel order$/i }).first();
    report.checks.customerActions.guestCancelButton = await cancelButton.count();
    if (await cancelButton.count()) {
      await cancelButton.click();
      await page
        .waitForSelector('[role="group"][aria-label="Confirm cancellation"]', { timeout: 5000 })
        .catch(() => undefined);
      report.checks.customerActions.cancelConfirm = await page
        .locator('[role="group"][aria-label="Confirm cancellation"]')
        .count();
      const yesCancel = page.getByRole("button", { name: /^yes, cancel order$/i }).first();
      if (await yesCancel.count()) {
        await yesCancel.click();
        await page
          .getByText(/Order cancelled\./)
          .first()
          .waitFor({ timeout: 10000 })
          .catch(() => undefined);
        report.checks.customerActions.cancelMessage = (await page.getByText(/Order cancelled\./).count()) > 0;
      }
    }
    report.checks.customerActions.cancelledStatus = await page.evaluate(
      async ({ orderNumber, email }) => {
        const res = await fetch("/api/store/orders/track", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ orderNumber, email }),
        });
        const data = await res.json();
        return data?.order?.status ?? null;
      },
      { orderNumber: usOrderNumber, email: "dana.whitfield@example.com" },
    );
  }
  await context.close();
}

// Product options: variant selection before add, and a bundle's contents in the cart.
{
  const { context, page } = await newPage({ width: 1280, height: 900 }, false);
  await page.goto(BASE + "/products/brass-pen-cup", { waitUntil: "networkidle" });
  report.checks.productOptions.variantInitial = await page.evaluate(() => {
    const radios = Array.from(document.querySelectorAll('input[name="variant"]'));
    const add = Array.from(document.querySelectorAll("button")).find((button) =>
      /add to cart|choose an option/i.test(button.textContent ?? ""),
    );
    const hint = document.getElementById("add-to-cart-hint");
    return {
      radios: radios.length,
      addLabel: add?.textContent?.trim() ?? "",
      addDisabled: add ? add.disabled : null,
      describedBy: add?.getAttribute("aria-describedby") ?? "",
      hint: hint?.textContent?.trim() ?? "",
    };
  });
  const enabledVariant = page.locator('input[name="variant"]:not([disabled])').first();
  if (await enabledVariant.count()) {
    await enabledVariant.check();
    await page.waitForTimeout(400);
    report.checks.productOptions.variantChecked = await enabledVariant.isChecked();
    report.checks.productOptions.addEnabledAfterChoice = await page
      .getByRole("button", { name: /add to cart/i })
      .first()
      .isEnabled();
    report.checks.productOptions.addLabelAfterChoice = (
      await page
        .getByRole("button", { name: /add to cart/i })
        .first()
        .innerText()
    ).trim();
    await page
      .getByRole("button", { name: /add to cart/i })
      .first()
      .click();
    await page.waitForSelector("text=/Added 1 ×/", { timeout: 8000 }).catch(() => undefined);
    report.checks.productOptions.variantAdded = await page.evaluate(() => /Added 1 ×/.test(document.body.innerText));
  }
  await page.goto(BASE + "/cart", { waitUntil: "networkidle" });
  report.checks.productOptions.cartVariant = await page.evaluate(
    () => /Option:/.test(document.body.innerText) && /Brass Pen Cup/.test(document.body.innerText),
  );

  await page.goto(BASE + "/products/writers-desk-set", { waitUntil: "networkidle" });
  report.checks.productOptions.bundle = await page.evaluate(() => {
    const heading = document.getElementById("bundle-contents-heading");
    const section = heading?.closest("section") ?? null;
    const add = Array.from(document.querySelectorAll("button")).find((button) =>
      /add to cart/i.test(button.textContent ?? ""),
    );
    return {
      heading: heading?.textContent?.trim() ?? "",
      components: section ? section.querySelectorAll('a[href^="/products/"]').length : 0,
      addDisabled: add ? add.disabled : null,
    };
  });
  if (report.checks.productOptions.bundle.addDisabled === false) {
    await page
      .getByRole("button", { name: /add to cart/i })
      .first()
      .click();
    await page.waitForSelector("text=/Added 1 ×/", { timeout: 8000 }).catch(() => undefined);
    report.checks.productOptions.bundleAdded = await page.evaluate(() => /Added 1 ×/.test(document.body.innerText));
  }
  await page.goto(BASE + "/cart", { waitUntil: "networkidle" });
  report.checks.productOptions.cartBundle = await page.evaluate(() => /Includes 3 items/.test(document.body.innerText));
  await context.close();
}

// Listing card add: inline success feedback and a persisted cart line.
{
  const { context, page } = await newPage({ width: 1280, height: 900 }, false);
  await page.goto(BASE + "/products", { waitUntil: "networkidle" });
  const card = page.locator("article").filter({ hasText: "Brass Task Lamp" }).first();
  await card.waitFor({ timeout: 10000 });
  await card.getByRole("button", { name: "Add to cart", exact: true }).click();
  await page.waitForTimeout(350);
  report.checks.listingAdd = await page.evaluate(() => {
    const card = Array.from(document.querySelectorAll("article")).find((node) =>
      /Brass Task Lamp/.test(node.textContent ?? ""),
    );
    const feedback = card?.querySelector('[role="status"]')?.textContent?.trim() ?? "";
    let cart = [];
    try {
      cart = JSON.parse(localStorage.getItem("monodesk.cart.v1") || "[]");
    } catch {
      cart = [];
    }
    return {
      feedback,
      lineName: cart[0]?.name ?? "",
      quantity: cart[0]?.quantity ?? 0,
      headerLabel: document.querySelector('a[href="/cart"]')?.getAttribute("aria-label") ?? "",
    };
  });
  await context.close();
}

// Promo codes at checkout: an unknown code explains itself; a valid code is quoted by the server.
{
  const { context, page } = await newPage({ width: 1280, height: 900 }, false);
  await page.goto(BASE + "/products/brass-task-lamp", { waitUntil: "networkidle" });
  await page
    .getByRole("button", { name: /add to cart/i })
    .first()
    .click();
  await page.waitForTimeout(400);
  await page.goto(BASE + "/checkout", { waitUntil: "networkidle" });

  await page.fill("#promoCode", "nope1");
  await page.getByRole("button", { name: /^apply$/i }).click();
  await page.waitForSelector("#promo-error", { timeout: 8000 }).catch(() => undefined);
  const errorText = await page
    .locator("#promo-error")
    .innerText()
    .catch(() => "");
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
  await page.fill(
    "#reviewBody",
    "A temporary review written by the automatic UI sweep to check the publish flow and the layout of the review list.",
  );
  await page.getByRole("button", { name: /publish review/i }).click();
  await page
    .getByText("Thank you. Your review is now on the page.")
    .waitFor({ timeout: 12000 })
    .catch(() => undefined);
  const pageText = await page.locator("body").innerText();
  const stored = await page.evaluate(
    async (slug) => (await (await fetch("/api/store/products/" + slug)).json()).product.reviews,
    "brass-task-lamp",
  );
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
report.summary = {
  auditedPages: rows.length,
  viewports: VIEWPORTS.map((viewport) => viewport.width),
  screenshots: report.shots.length,
  consoleErrors: report.consoleErrors.length,
  pageErrors: report.pageErrors.length,
  failedRequests: report.failedRequests.length,
  nonNavigationFailedRequests: report.failedRequests.filter((entry) => entry.why !== "net::ERR_ABORTED").length,
  overflow: rows.filter((row) => row.overflowX > 0).map((row) => row.route),
  mobilePagesWithSmallInputs: report.checks.smallInputs.length,
  mobilePagesWithSmallTargets: report.checks.smallTargets.length,
};

for (const row of rows) {
  if (row.clipped?.length) {
    report.violations.push("controls are clipped at " + row.route + ": " + row.clipped.join(", "));
  }
}
if (report.checks.password.mismatchShown !== true) report.violations.push("confirm password never reported a mismatch");
if (!report.checks.password.meterLabels.some((label) => /weak|fair|strong/i.test(label)))
  report.violations.push("strength meter never rendered a label");
if (report.checks.registration.us.contactNumber !== "+14155550132")
  report.violations.push("US registration did not store an E.164 number");
if (report.checks.registration.gb.contactNumber !== "+447700900123")
  report.violations.push("GB registration did not store an E.164 number");
if (report.checks.usCheckout.payments.join(",") !== "Bank Transfer")
  report.violations.push("US checkout did not restrict payment to bank transfer");
if (report.checks.promo.applied !== true) report.violations.push("a valid promo code was not applied at checkout");
if (report.checks.promo.errorShown !== true)
  report.violations.push("an unknown promo code was not explained at checkout");
if (report.checks.promo.discountShown !== true || report.checks.promo.totalShown !== true)
  report.violations.push("the promo discount was not reflected in the checkout total");
if (report.checks.review.submitted !== true || report.checks.review.stored !== true)
  report.violations.push("the review form did not publish a stored review");
if (report.checks.smallInputs.length > 0) report.violations.push("fields under 16px on a phone would trigger iOS zoom");
if (report.checks.smallTargets.length > 0)
  report.violations.push("touch targets under 44px on a phone would be hard to tap");
if (report.checks.adminLogin.demoTextShown !== false)
  report.violations.push("the admin sign-in page shows the seeded admin credentials");
if (!report.checks.adminLogin.simulatedNotice || !report.checks.adminLogin.notSuitableNotice) {
  report.violations.push("the admin sign-in page does not label the login as simulated and unsuitable for production");
}
const productCards = report.checks.productCards;
if (
  !(productCards.cards >= 1) ||
  !(productCards.details >= 1) ||
  !(productCards.detailsText >= 1) ||
  !(productCards.addButtons >= 1) ||
  !(productCards.images >= 1)
) {
  report.violations.push(
    "the product listing does not show an image, details link and add-to-cart action for each card",
  );
}
const confirmation = report.checks.confirmation;
if (
  !(confirmation.h1 ?? "").startsWith("Thank you,") ||
  confirmation.emailClaim !== false ||
  !confirmation.orderNumberVisible ||
  confirmation.headingsFound?.length !== 3 ||
  !confirmation.paymentShown ||
  !confirmation.timelineShown
) {
  report.violations.push("the order confirmation is missing key order details or still promises an email");
}
const trackPage = report.checks.trackPage;
if (!trackPage.hasForm || !trackPage.findHeading || !trackPage.guidance || !trackPage.whereToFind) {
  report.violations.push("the tracking page is missing its form or guidance");
}
if (!trackPage.result?.progress || !trackPage.result?.timeline || !trackPage.result?.manage) {
  report.violations.push("a tracked order is missing its progress, timeline or actions");
}
if (
  !report.checks.adminOrders.paymentColumn?.header ||
  !(report.checks.adminOrders.paymentColumn?.paymentCells >= 1) ||
  !(report.checks.adminOrders.paymentColumn?.viewDetails >= 1)
) {
  report.violations.push("the admin order list does not show payment method and view-details actions");
}
if (!report.checks.deleteOffer.shown || !report.checks.deleteOffer.markInactive || !report.checks.deleteOffer.dismiss) {
  report.violations.push("deleting a referenced product does not offer to mark it inactive");
}

const widths = [360, 390, 430, 768, 834, 1024, 1280];
for (const width of widths) {
  const shell = report.checks.responsive[width];
  if (!shell) {
    report.violations.push("the storefront shell was not measured at " + width + "px");
    continue;
  }
  const desktop = width >= 1024;
  if (shell.desktopNavVisible !== desktop) {
    report.violations.push("the storefront desktop navigation does not match the breakpoint at " + width + "px");
  }
  if (shell.menuButtonVisible === desktop) {
    report.violations.push("the storefront menu button does not match the breakpoint at " + width + "px");
  }
  const expectedFooterColumns = width < 640 ? 2 : width < 1024 ? 3 : 4;
  if (shell.footerGroupColumns !== expectedFooterColumns) {
    report.violations.push(
      "the storefront footer grid is not " + expectedFooterColumns + " columns at " + width + "px",
    );
  }
  if (desktop && (shell.headerNavWrapped || shell.headerNavOverflow > 0)) {
    report.violations.push("the storefront header navigation wraps or overflows at " + width + "px");
  }
  if (!desktop) {
    if (
      !shell.menu?.open ||
      shell.menu.links < 7 ||
      !shell.menu.insideViewport ||
      shell.menu.overflowX > 0 ||
      shell.menu.overflowY !== "auto"
    ) {
      report.violations.push("the storefront menu is missing, clipped or not scrollable at " + width + "px");
    }
  }
}
for (const width of widths) {
  const filters = report.checks.productFilters[width];
  if (!filters || filters.visibleSortControls !== 1) {
    report.violations.push("the product filters show a duplicate or missing sort control at " + width + "px");
  } else if (filters.rows < 2 || filters.alignedRows !== filters.rows) {
    report.violations.push("product card action rows are misaligned at " + width + "px");
  } else if (width < 1280 && !filters.stackedActions) {
    report.violations.push("product card actions do not stack below xl at " + width + "px");
  } else if (width >= 1280 && filters.stackedActions) {
    report.violations.push("product card actions do not sit side by side at " + width + "px");
  }
}
for (const width of [390, 768]) {
  if (report.checks.productReviews[width] !== 0) {
    report.violations.push("the product page repeats its no-reviews empty state at " + width + "px");
  }
}
for (const width of widths) {
  const payment = report.checks.paymentGrid[width];
  const expectedRows = width < 640 ? 3 : width < 1280 ? 2 : 1;
  if (!payment || payment.methods !== 3) {
    report.violations.push("the checkout payment methods are missing at " + width + "px");
  } else if (payment.rows !== expectedRows || payment.narrowest < 160) {
    report.violations.push("the checkout payment cards are cramped at " + width + "px");
  }
}
for (const width of widths) {
  const nav = report.checks.adminNav[width];
  if (!nav || !nav.navVisible || nav.links !== 8 || !nav.allInsideViewport || nav.navOverflow > 1) {
    report.violations.push("the admin navigation is clipped or missing sections at " + width + "px");
  } else if (width < 768 && nav.rows !== 2) {
    report.violations.push("the admin mobile menu is not a two-row grid at " + width + "px");
  }
  const menu = report.checks.adminMenu[width];
  const sticky = report.checks.adminSticky[width];
  if (width < 768) {
    if (!menu?.before?.visible || menu.before.expanded !== "false" || menu.before.label !== "Open admin menu") {
      report.violations.push("the admin mobile menu button is missing or mislabelled at " + width + "px");
    }
    if (!menu?.open?.visible || menu.open.expanded !== "true" || menu.open.label !== "Close admin menu") {
      report.violations.push("the admin hamburger did not open a labelled menu at " + width + "px");
    }
    if (
      !menu?.afterClose ||
      menu.afterClose.visible ||
      menu.afterClose.expanded !== "false" ||
      menu.afterClose.label !== "Open admin menu"
    ) {
      report.violations.push("the admin mobile menu did not close cleanly at " + width + "px");
    }
    if (!sticky || sticky.scrollY < 100 || sticky.asideTop !== 0 || !sticky.asideVisible || !sticky.buttonVisible) {
      report.violations.push("the admin mobile bar did not stay pinned while scrolling at " + width + "px");
    }
  } else {
    if (menu?.buttonVisible) {
      report.violations.push("the admin mobile menu button is shown on desktop at " + width + "px");
    }
    if (!sticky || sticky.asideTop !== 0 || !sticky.asideVisible) {
      report.violations.push("the admin sidebar did not stay pinned while scrolling at " + width + "px");
    }
  }
}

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
  if (!maps.checkout.href.includes(expectedQuery))
    report.violations.push("the Google Maps link does not carry the typed address");
  if (maps.checkout.target !== "_blank" || !/noopener/.test(maps.checkout.rel ?? ""))
    report.violations.push("the Google Maps link is not safely opened in a new tab");
  if (!maps.checkout.icon) report.violations.push("the Google Maps link has no map icon");
}
if (!(maps.confirmation >= 1)) report.violations.push("the confirmation page address has no Google Maps link");
if (!(maps.adminOrder >= 1)) report.violations.push("the admin order address has no Google Maps link");
const adminOrders = report.checks.adminOrders;
if (!(adminOrders.acceptButton >= 1)) report.violations.push("the admin order list has no inline accept action");
if (!adminOrders.skeletonShown) report.violations.push("an admin page never showed its loading skeleton");
if (adminOrders.statusAfterAccept !== "Confirmed")
  report.violations.push("the inline accept action did not confirm the order");
if (!(adminOrders.pagination >= 1)) report.violations.push("the admin order list has no pagination controls");
if (!(adminOrders.exportHref ?? "").startsWith("/api/admin/orders/export")) {
  report.violations.push("the admin order list has no CSV export");
}
if (!(adminOrders.filterSelect >= 1)) report.violations.push("the admin order list has no status filter");

const overview = report.checks.adminOverview;
if (!(overview.alertCards >= 3) || !overview.alertPending || !overview.alertLowStock || !overview.alertReturns) {
  report.violations.push("the admin overview is missing operational alert cards or their links");
}
if (!overview.chart || !overview.chartLabel || overview.salesHeading !== "Sales, last 14 days") {
  report.violations.push("the admin overview has no accessible sales chart");
}
if (!overview.statLabels || !Object.values(overview.statLabels).every(Boolean)) {
  report.violations.push("the admin overview stat cards do not use the assessment labels");
}

const adminProductsCheck = report.checks.adminProducts;
if (!adminProductsCheck.pagination) report.violations.push("the admin product list has no pagination controls");
if (!(adminProductsCheck.exportHref ?? "").startsWith("/api/admin/products/export")) {
  report.violations.push("the admin product list has no CSV export");
}
if (!adminProductsCheck.lowStockFilter) report.violations.push("the admin product list has no low-stock filter");
if (!adminProductsCheck.outOfStockFilter) {
  report.violations.push("the admin product list cannot filter by out-of-stock status");
}
if (!adminProductsCheck.outOfStockLabel) {
  report.violations.push("the admin product list does not label a zero-stock product as Out of Stock");
}
if (adminProductsCheck.page2 !== true) report.violations.push("the admin product list did not move to page 2");

const returnsCheck = report.checks.adminReturns;
if (returnsCheck.heading !== "Returns" || returnsCheck.filterTabs !== 5 || !returnsCheck.summary) {
  report.violations.push("the admin returns desk is missing its summary or status filters");
}

const options = report.checks.productOptions;
if (
  !(options.variantInitial?.radios >= 2) ||
  options.variantInitial?.addDisabled !== true ||
  options.variantInitial?.addLabel !== "Choose an option"
) {
  report.violations.push("the variant selector did not gate add-to-cart with a clear Choose an option label");
}
if (
  options.variantInitial?.describedBy !== "add-to-cart-hint" ||
  !/Choose an option above/.test(options.variantInitial?.hint ?? "")
) {
  report.violations.push("the unselected variant button is not associated with its hint");
}
if (!options.variantChecked || !options.addEnabledAfterChoice || !options.variantAdded) {
  report.violations.push("choosing a variant did not add it to the cart");
}
if (options.addLabelAfterChoice !== "Add to cart") {
  report.violations.push("choosing a variant did not switch the primary action to Add to cart");
}
const listingAdd = report.checks.listingAdd;
if (
  !/Added to your cart/.test(listingAdd?.feedback ?? "") ||
  listingAdd?.lineName !== "Brass Task Lamp" ||
  listingAdd?.quantity !== 1 ||
  !/Cart, 1 item/.test(listingAdd?.headerLabel ?? "")
) {
  report.violations.push("adding from a listing card did not show feedback and update the cart");
}
if (!options.cartVariant) report.violations.push("the cart did not show the chosen variant");
if (
  options.bundle?.heading !== "What's inside" ||
  !(options.bundle?.components >= 3) ||
  options.bundle?.addDisabled !== false
) {
  report.violations.push("the bundle page did not list its contents");
}
if (!options.bundleAdded || !options.cartBundle)
  report.violations.push("the bundle was not added with its contents in the cart");

const actions = report.checks.customerActions;
if (!(actions.guestCancelButton >= 1) || actions.cancelConfirm !== 1) {
  report.violations.push("guest order tracking did not offer a cancel action");
}
if (!actions.cancelMessage || actions.cancelledStatus !== "Cancelled") {
  report.violations.push("guest cancellation did not cancel the order");
}
if (!(actions.timeline?.entries >= 2) || !actions.timeline?.visibleNote) {
  report.violations.push("the customer order timeline did not show status events and the customer-visible note");
}
if (!actions.returnSubmitted || !actions.returnStatusShown) {
  report.violations.push("a completed order could not request a return");
}
if (!actions.returnAdminSeen) report.violations.push("the return request did not appear in the admin returns desk");
if (actions.returnResolved !== "Received")
  report.violations.push("the admin returns desk did not mark the return received");

const nonNavigationFailedRequests = report.failedRequests.filter((entry) => entry.why !== "net::ERR_ABORTED");
report.consoleErrors = report.consoleErrors.slice(0, 20);
report.pageErrors = report.pageErrors.slice(0, 20);
report.failedRequests = report.failedRequests.slice(0, 20);

console.log(JSON.stringify(report.summary, null, 2));
console.log("password checks:", JSON.stringify(report.checks.password));
console.log("registration:", JSON.stringify(report.checks.registration));
console.log(
  "us checkout:",
  JSON.stringify({ payments: report.checks.usCheckout.payments, url: report.checks.usCheckout.url }),
);
console.log("promo:", JSON.stringify(report.checks.promo));
console.log(
  "review:",
  JSON.stringify({
    submitted: report.checks.review.submitted,
    stored: report.checks.review.stored,
    titleShown: report.checks.review.titleShown,
  }),
);
console.log("header icons:", JSON.stringify(report.checks.headerIcons));
console.log("maps:", JSON.stringify(report.checks.maps));
console.log("admin menu:", JSON.stringify(report.checks.adminMenu));
console.log("admin sticky:", JSON.stringify(report.checks.adminSticky));
console.log("admin orders:", JSON.stringify(report.checks.adminOrders));
console.log("admin overview:", JSON.stringify(report.checks.adminOverview));
console.log("admin products:", JSON.stringify(report.checks.adminProducts));
console.log("admin returns:", JSON.stringify(report.checks.adminReturns));
console.log("product cards:", JSON.stringify(report.checks.productCards));
console.log("confirmation:", JSON.stringify(report.checks.confirmation));
console.log("track page:", JSON.stringify(report.checks.trackPage));
console.log("delete offer:", JSON.stringify(report.checks.deleteOffer));
console.log("product options:", JSON.stringify(report.checks.productOptions));
console.log("customer actions:", JSON.stringify(report.checks.customerActions));
console.log(
  "small inputs:",
  report.checks.smallInputs.length,
  "pages; small targets:",
  report.checks.smallTargets.length,
  "pages",
);
console.log("auth noise (expected 429/401 during login retries):", report.authNoise.length);
console.log("expected noise (delete-guard 409):", report.expectedNoise.length);
console.log("violations:", report.violations.length ? report.violations : "none");

const fs = await import("node:fs/promises");
await fs.writeFile(".cache/run/ui-report.json", JSON.stringify(report, null, 2));

const failures = [];
if (report.summary.consoleErrors > 0) failures.push(report.summary.consoleErrors + " console error(s)");
if (report.summary.pageErrors > 0) failures.push(report.summary.pageErrors + " page error(s)");
if (nonNavigationFailedRequests.length > 0)
  failures.push(nonNavigationFailedRequests.length + " failed request(s) other than navigation aborts");
if (report.violations.length > 0) failures.push(report.violations.length + " violation(s)");
if (failures.length > 0) {
  console.log("\nFAILED: " + failures.join(", "));
  for (const violation of report.violations) console.log("  - violation: " + violation);
  for (const error of report.consoleErrors.slice(0, 5)) console.log("  - console: " + error.text);
  for (const error of report.pageErrors.slice(0, 5)) console.log("  - page error: " + error.text);
  for (const request of nonNavigationFailedRequests.slice(0, 5))
    console.log("  - failed request: " + request.why + " " + request.url);
  process.exit(1);
}
console.log("\nPASSED: no violations, console errors, page errors or failed requests");
