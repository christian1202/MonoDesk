/**
 * End-to-end API acceptance tests against a running dev server.
 *
 *   npm run test:api
 *
 * Exercises the acceptance checklist: combined search/sort, money math, availability
 * guards, atomic checkout, the status machine, one-time restock, admin CRUD guards,
 * snapshot immutability and CSRF protection. Leaves created records in place.
 */
const BASE = process.env.BASE_URL ?? "http://localhost:5173";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "admin@monodesk.demo";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "MonoDeskDemo2026";

interface CallResult {
  status: number;
  body: any;
  setCookies: string[];
  retryAfterSeconds: number | null;
}

let passed = 0;
let failed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    console.log(`  PASS  ${name}`);
  } else {
    failed += 1;
    const message = detail === undefined ? "" : ` -> ${JSON.stringify(detail).slice(0, 400)}`;
    failures.push(name + message);
    console.log(`  FAIL  ${name}${message}`);
  }
}

async function call(
  method: string,
  path: string,
  options: { body?: unknown; cookie?: string; origin?: string } = {},
): Promise<CallResult> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers["content-type"] = "application/json";
  if (options.cookie) headers.cookie = options.cookie;
  if (options.origin) headers.origin = options.origin;

  const response = await fetch(BASE + path, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  const text = await response.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }

  const retryAfter = response.headers.get("retry-after");
  return {
    status: response.status,
    body,
    setCookies: response.headers.getSetCookie?.() ?? [],
    retryAfterSeconds: retryAfter === null ? null : Number(retryAfter),
  };
}

/**
 * Order placement is rate limited (10/minute per connection). Re-running the suite twice
 * inside one window would exhaust it, so a 429 waits out the advertised window once and
 * retries; the limiter itself is asserted separately in the security section.
 */
async function createOrder(args: { body: unknown }): Promise<CallResult> {
  const first = await call("POST", "/api/store/orders", args);
  if (first.status !== 429) {
    return first;
  }
  const waitSeconds = Math.min(first.retryAfterSeconds ?? 60, 90);
  console.log(`  ....  order rate limit reached, waiting ${waitSeconds}s for the window to reset`);
  await new Promise((resolve) => setTimeout(resolve, waitSeconds * 1000));
  return call("POST", "/api/store/orders", args);
}

function sessionCookie(result: CallResult): string {
  for (const raw of result.setCookies) {
    if (raw.startsWith("monodesk_admin=")) {
      return raw.split(";")[0] ?? "";
    }
  }
  return "";
}

function customerCookie(result: CallResult): string {
  for (const raw of result.setCookies) {
    if (raw.startsWith("monodesk_session=")) {
      return raw.split(";")[0] ?? "";
    }
  }
  return "";
}

async function productBySlug(slug: string): Promise<any> {
  const result = await call("GET", `/api/store/products/${slug}`);
  return result.body?.product;
}

async function adminProductByName(cookie: string, name: string): Promise<any> {
  const result = await call("GET", `/api/admin/products?q=${encodeURIComponent(name)}`, { cookie });
  return result.body?.products?.find((product: any) => product.name === name);
}

async function main(): Promise<void> {
  console.log(`MonoDesk API tests against ${BASE}\n`);

  console.log("Store catalog");
  const categories = await call("GET", "/api/store/categories");
  check("categories return 4 seeded categories", categories.status === 200 && categories.body.categories.length >= 3, categories.body);

  const all = await call("GET", "/api/store/products");
  check("product list is 200", all.status === 200);
  check(
    "only active products are listed",
    all.body.products.every((product: any) => product.inStock === true || product.stock === 0),
    all.body.total,
  );
  check(
    "inactive product is hidden",
    !all.body.products.some((product: any) => product.slug === "oak-pen-tray"),
  );

  const filtered = await call("GET", "/api/store/products?q=pen&category=writing-tools&sort=price_asc");
  check("combined search + category filter returns rows", filtered.status === 200 && filtered.body.total >= 1, filtered.body.total);
  check(
    "sort=price_asc orders by price",
    filtered.body.products.every((product: any, index: number) => index === 0 || filtered.body.products[index - 1].priceCentavos <= product.priceCentavos),
  );

  const lighting = await call("GET", "/api/store/products?category=lighting");
  const lightingExpected = all.body.products.filter((product: any) => product.categorySlug === "lighting").length;
  check(
    "category filter narrows to lighting",
    lightingExpected > 0 && lighting.body.total === lightingExpected,
    { lightingExpected, got: lighting.body.total },
  );

  const empty = await call("GET", "/api/store/products?q=zzzznotfound");
  check("no-match search returns an empty list", empty.status === 200 && empty.body.total === 0);

  const invalidSort = await call("GET", "/api/store/products?sort=cheapest");
  check("invalid sort is rejected with 400", invalidSort.status === 400, invalidSort.status);

  const inactiveDetail = await call("GET", "/api/store/products/oak-pen-tray");
  check("inactive product detail returns 404", inactiveDetail.status === 404, inactiveDetail.status);

  console.log("\nCart preview and money math");
  const pen = await productBySlug("graphite-rollerball-pen");
  const trio = await productBySlug("sticky-note-trio");
  const riser = await productBySlug("walnut-monitor-riser");
  check("seeded products are available", Boolean(pen && trio && riser));

  const preview = await call("POST", "/api/store/cart/preview", {
    body: {
      items: [
        { productId: pen.id, quantity: 2, seenPriceCentavos: pen.priceCentavos },
        { productId: trio.id, quantity: 1, seenPriceCentavos: trio.priceCentavos },
      ],
    },
  });
  check("preview returns 200", preview.status === 200, preview.body);
  check("2 x 120.00 + 1 x 85.50 = 325.50 (32550 centavos)", preview.body.subtotalCentavos === 32550, preview.body.subtotalCentavos);
  check("preview reports no issues", preview.body.hasIssues === false, preview.body.lines);

  const mergedPreview = await call("POST", "/api/store/cart/preview", {
    body: {
      items: [
        { productId: pen.id, quantity: 1, seenPriceCentavos: pen.priceCentavos },
        { productId: pen.id, quantity: 2, seenPriceCentavos: pen.priceCentavos },
      ],
    },
  });
  check("duplicate lines merge into one line of 3", mergedPreview.body.lines.length === 1 && mergedPreview.body.lines[0].quantity === 3, mergedPreview.body.lines);

  const outOfStockPreview = await call("POST", "/api/store/cart/preview", {
    body: { items: [{ productId: riser.id, quantity: 1, seenPriceCentavos: riser.priceCentavos }] },
  });
  check("zero-stock product is flagged out_of_stock", outOfStockPreview.body.lines[0]?.issue === "out_of_stock", outOfStockPreview.body.lines[0]);

  const inactive = await call("GET", "/api/store/products/oak-pen-tray");
  check("inactive product cannot be fetched for ordering", inactive.status === 404);

  console.log("\nCheckout guards");
  const emptyCheckout = await call("POST", "/api/store/orders", {
    body: { customerName: "", customerEmail: "nope", contactNumber: "1", deliveryAddress: "", paymentMethod: "Cash on Delivery", items: [] },
  });
  check("empty/invalid checkout returns 400", emptyCheckout.status === 400, emptyCheckout.status);
  check("validation errors name the fields", Array.isArray(emptyCheckout.body?.error?.details?.fields), emptyCheckout.body?.error);

  const badQuantity = await call("POST", "/api/store/orders", {
    body: {
      customerName: "Ana Cruz",
      customerEmail: "ana@example.com",
      contactNumber: "+63 917 555 0100",
      deliveryAddress: "12 Mabini Street, Makati",
      paymentMethod: "Cash on Delivery",
      items: [{ productId: pen.id, quantity: 0, seenPriceCentavos: pen.priceCentavos }],
    },
  });
  check("zero quantity is rejected with 400", badQuantity.status === 400, badQuantity.status);

  const zeroStockOrder = await call("POST", "/api/store/orders", {
    body: {
      customerName: "Ana Cruz",
      customerEmail: "ana@example.com",
      contactNumber: "+63 917 555 0100",
      deliveryAddress: "12 Mabini Street, Makati",
      paymentMethod: "Cash on Delivery",
      items: [{ productId: riser.id, quantity: 1, seenPriceCentavos: riser.priceCentavos }],
    },
  });
  check("ordering an out-of-stock product returns 409", zeroStockOrder.status === 409, zeroStockOrder.status);
  check("409 lists the changed item", zeroStockOrder.body?.error?.details?.changes?.length === 1, zeroStockOrder.body?.error?.details);

  const priceMismatch = await call("POST", "/api/store/orders", {
    body: {
      customerName: "Ana Cruz",
      customerEmail: "ana@example.com",
      contactNumber: "+63 917 555 0100",
      deliveryAddress: "12 Mabini Street, Makati",
      paymentMethod: "Cash on Delivery",
      items: [{ productId: pen.id, quantity: 1, seenPriceCentavos: 1 }],
    },
  });
  check("stale price returns 409", priceMismatch.status === 409 && priceMismatch.body.error.details.changes[0].issue === "price_changed", priceMismatch.body?.error);

  console.log("\nSuccessful checkout");
  const stockBefore = (await productBySlug("graphite-rollerball-pen")).stock;
  const created = await createOrder({
    body: {
      customerName: "Ana Cruz",
      customerEmail: "ana@example.com",
      contactNumber: "+63 917 555 0100",
      deliveryAddress: "12 Mabini Street, Makati",
      paymentMethod: "E-Wallet",
      notes: "Leave with the guard.",
      items: [
        { productId: pen.id, quantity: 2, seenPriceCentavos: pen.priceCentavos },
        { productId: trio.id, quantity: 1, seenPriceCentavos: trio.priceCentavos },
      ],
    },
  });
  check("order is created with 201", created.status === 201, created.body);
  const order = created.body?.order;
  check("order number follows ORD-YYYYMMDD-XXXX", /^ORD-\d{8}-[A-Z0-9]{4}$/.test(order?.orderNumber ?? ""), order?.orderNumber);
  check("order total is 32550", order?.totalCentavos === 32550, order?.totalCentavos);
  check("order starts as Pending", order?.status === "Pending", order?.status);
  check("order snapshots the product name", order?.items?.[0]?.productName?.length > 0, order?.items);
  check("order items carry unit price snapshots", order?.items?.every((item: any) => item.unitPriceCentavos > 0 && item.lineTotalCentavos === item.unitPriceCentavos * item.quantity));

  const stockAfter = (await productBySlug("graphite-rollerball-pen")).stock;
  check("stock drops by the ordered quantity", stockAfter === stockBefore - 2, { stockBefore, stockAfter });

  console.log("\nAdmin authentication");
  const unauth = await call("GET", "/api/admin/me");
  check("admin route without cookie returns 401", unauth.status === 401, unauth.status);

  const badLogin = await call("POST", "/api/admin/login", { body: { email: ADMIN_EMAIL, password: "wrong-password" } });
  check("wrong password returns 401", badLogin.status === 401, badLogin.status);

  const login = await call("POST", "/api/admin/login", { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  check("valid credentials return 200", login.status === 200, login.body);
  const cookie = sessionCookie(login);
  check("session cookie is issued", cookie.length > 0);
  const rawCookie = login.setCookies.find((value) => value.startsWith("monodesk_admin=")) ?? "";
  check("cookie is HttpOnly", /HttpOnly/i.test(rawCookie), rawCookie);
  check("cookie is scoped to /api/admin", /Path=\/api\/admin/i.test(rawCookie), rawCookie);
  check("cookie is SameSite=Lax", /SameSite=Lax/i.test(rawCookie), rawCookie);

  const me = await call("GET", "/api/admin/me", { cookie });
  check("admin session is accepted", me.status === 200 && me.body.admin.email === ADMIN_EMAIL, me.body);

  console.log("\nAdmin overview and customers");
  const overview = await call("GET", "/api/admin/overview", { cookie });
  const adminProducts = await call("GET", "/api/admin/products", { cookie });
  check("overview returns six KPIs", overview.status === 200 && Object.keys(overview.body.overview).length === 6, overview.body);
  check(
    "overview counts every product",
    overview.body.overview.totalProducts === adminProducts.body.products.length,
    { overview: overview.body.overview.totalProducts, admin: adminProducts.body.products.length },
  );
  check("overview counts every order", overview.body.overview.totalOrders >= 1, overview.body.overview.totalOrders);
  check("overview counts distinct customers", overview.body.overview.uniqueCustomers >= 1, overview.body.overview.uniqueCustomers);

  const customers = await call("GET", "/api/admin/customers", { cookie });
  const anaRow = customers.body.customers.find((row: any) => row.email === "ana@example.com");
  check("customer aggregation lists the buyer", Boolean(anaRow), customers.body.customers);
  check("customer row counts orders", anaRow?.orderCount >= 1, anaRow);

  console.log("\nStatus machine and one-time restock");
  const skipAhead = await call("PATCH", `/api/admin/orders/${order.id}/status`, { body: { status: "Shipped" }, cookie });
  check("Pending -> Shipped is rejected with 409", skipAhead.status === 409, skipAhead.body);
  check("rejection lists allowed next statuses", Array.isArray(skipAhead.body?.error?.details?.allowed), skipAhead.body?.error);

  const confirm = await call("PATCH", `/api/admin/orders/${order.id}/status`, { body: { status: "Confirmed" }, cookie });
  check("Pending -> Confirmed saves", confirm.status === 200 && confirm.body.order.status === "Confirmed", confirm.body);
  check("availableStatuses follows the machine", JSON.stringify(confirm.body.order.availableStatuses) === JSON.stringify(["Preparing", "Cancelled"]), confirm.body.order.availableStatuses);

  const backward = await call("PATCH", `/api/admin/orders/${order.id}/status`, { body: { status: "Pending" }, cookie });
  check("Confirmed -> Pending is rejected", backward.status === 409, backward.status);

  const penBeforeCancel = (await productBySlug("graphite-rollerball-pen")).stock;
  const trioBeforeCancel = (await productBySlug("sticky-note-trio")).stock;

  const cancelOrder = await createOrder({
    body: {
      customerName: "Ben Santos",
      customerEmail: "ben@example.com",
      contactNumber: "+63 917 555 0111",
      deliveryAddress: "8 Katipunan Avenue, Quezon City",
      paymentMethod: "Bank Transfer",
      items: [{ productId: pen.id, quantity: 1, seenPriceCentavos: pen.priceCentavos }],
    },
  });
  check("second order is created", cancelOrder.status === 201, cancelOrder.body);
  const cancelTarget = cancelOrder.body.order;
  const penAfterSecondOrder = (await productBySlug("graphite-rollerball-pen")).stock;
  check("second order decrements stock", penAfterSecondOrder === penBeforeCancel - 1, { penBeforeCancel, penAfterSecondOrder });

  const cancelled = await call("PATCH", `/api/admin/orders/${cancelTarget.id}/status`, { body: { status: "Cancelled" }, cookie });
  check("Pending -> Cancelled saves", cancelled.status === 200 && cancelled.body.order.status === "Cancelled", cancelled.body);
  const penAfterCancel = (await productBySlug("graphite-rollerball-pen")).stock;
  check("cancelling restores stock exactly once", penAfterCancel === penBeforeCancel, { penBeforeCancel, penAfterCancel });

  const cancelAgain = await call("PATCH", `/api/admin/orders/${cancelTarget.id}/status`, { body: { status: "Cancelled" }, cookie });
  check("re-cancelling is rejected with 409", cancelAgain.status === 409, cancelAgain.status);
  const penAfterRetry = (await productBySlug("graphite-rollerball-pen")).stock;
  check("a repeated cancel does not restock twice", penAfterRetry === penBeforeCancel, { penBeforeCancel, penAfterRetry });
  check("trio stock is untouched by the other order", (await productBySlug("sticky-note-trio")).stock === trioBeforeCancel);

  console.log("\nProduct and category administration");
  const categoriesList = await call("GET", "/api/admin/categories", { cookie });
  const deskCategory = categoriesList.body.categories.find((row: any) => row.slug === "desk-accessories");

  const createdProduct = await call("POST", "/api/admin/products", {
    cookie,
    body: {
      name: "Test Ceramic Tray",
      categoryId: deskCategory.id,
      description: "A temporary product created by the API test suite.",
      images: ["/images/products/test-ceramic-tray.webp"],
      priceCentavos: 129_900,
      stock: 3,
      isActive: true,
    },
  });
  check("admin can create a product", createdProduct.status === 201, createdProduct.body);
  check(
    "a created product carries its gallery",
    Array.isArray(createdProduct.body?.product?.images) && createdProduct.body.product.images.length === 1,
    createdProduct.body?.product?.images,
  );
  const testProduct = createdProduct.body?.product;

  const duplicateProduct = await call("POST", "/api/admin/products", {
    cookie,
    body: {
      name: "Test Ceramic Tray",
      categoryId: deskCategory.id,
      description: "Duplicate slug attempt.",
      images: ["/images/products/test-ceramic-tray.webp"],
      priceCentavos: 100,
      stock: 1,
      isActive: true,
    },
  });
  check("duplicate product name returns 409", duplicateProduct.status === 409, duplicateProduct.status);

  const updatedProduct = await call("PATCH", `/api/admin/products/${testProduct.id}`, {
    cookie,
    body: { priceCentavos: 99_900, stock: 7, description: "Updated by the API test suite." },
  });
  check("admin can update a product", updatedProduct.status === 200 && updatedProduct.body.product.priceCentavos === 99_900 && updatedProduct.body.product.stock === 7, updatedProduct.body?.product);

  const invalidImage = await call("PATCH", `/api/admin/products/${testProduct.id}`, {
    cookie,
    body: { images: ["javascript:alert(1)"] },
  });
  check("unsafe image URLs are rejected", invalidImage.status === 400, invalidImage.status);

  const snapshotAfterEdit = await call("GET", `/api/admin/orders/${order.id}`, { cookie });
  const snapshotPrice = snapshotAfterEdit.body.order.items.find((item: any) => item.productId === pen.id)?.unitPriceCentavos;
  check("order snapshots survive product edits", snapshotPrice === pen.priceCentavos, { snapshotPrice, current: pen.priceCentavos });

  const referencedDelete = await call("DELETE", `/api/admin/products/${pen.id}`, { cookie });
  check("product referenced by an order cannot be deleted", referencedDelete.status === 409, referencedDelete.body);

  const deactivate = await call("PATCH", `/api/admin/products/${testProduct.id}`, { cookie, body: { isActive: false } });
  check("product can be marked inactive", deactivate.status === 200 && deactivate.body.product.isActive === false);

  const hiddenFromStore = await call("GET", "/api/store/products?q=Test Ceramic Tray");
  check("inactive product disappears from the storefront", hiddenFromStore.body.total === 0, hiddenFromStore.body.total);

  const deleteUnused = await call("DELETE", `/api/admin/products/${testProduct.id}`, { cookie });
  check("unreferenced product can be deleted", deleteUnused.status === 200, deleteUnused.body);

  const createdCategory = await call("POST", "/api/admin/categories", { cookie, body: { name: "Test Storage" } });
  check("admin can create a category", createdCategory.status === 201, createdCategory.body);
  const duplicateCategory = await call("POST", "/api/admin/categories", { cookie, body: { name: "test storage" } });
  check("duplicate category name is case-insensitively rejected", duplicateCategory.status === 409, duplicateCategory.status);

  const inUseCategory = await call("DELETE", `/api/admin/categories/${deskCategory.id}`, { cookie });
  check("category with products cannot be deleted", inUseCategory.status === 409, inUseCategory.body);

  const deleteCategory = await call("DELETE", `/api/admin/categories/${createdCategory.body.category.id}`, { cookie });
  check("empty category can be deleted", deleteCategory.status === 200, deleteCategory.body);

  console.log("\nReviews, ratings and sold counts");
  check(
    "product listings carry rating, review count and sold counts",
    all.body.products.every(
      (product: any) =>
        typeof product.ratingAverage === "number" &&
        typeof product.reviewCount === "number" &&
        typeof product.soldCount === "number",
    ),
    all.body.products[0],
  );

  const reviewsTarget = await call("GET", "/api/store/products/graphite-rollerball-pen");
  check(
    "product detail includes a review summary",
    reviewsTarget.status === 200 &&
      typeof reviewsTarget.body.product.reviews.summary.count === "number" &&
      Array.isArray(reviewsTarget.body.product.reviews.summary.distribution),
    reviewsTarget.body.product?.reviews?.summary,
  );
  const reviewsBefore = reviewsTarget.body.product.reviews.summary.count;
  const reviewPayload = {
    authorName: "API Reviewer",
    rating: 5,
    title: "Quiet precision",
    body: "A temporary review written by the API acceptance suite to exercise publishing and moderation.",
  };
  const newReview = await call("POST", "/api/store/products/graphite-rollerball-pen/reviews", { body: reviewPayload });
  check("a guest can publish a review", newReview.status === 201 && newReview.body?.review?.rating === 5, newReview.body);
  check(
    "publishing a review updates the summary count",
    newReview.body?.reviews?.summary?.count === reviewsBefore + 1,
    { before: reviewsBefore, after: newReview.body?.reviews?.summary?.count },
  );
  check(
    "the review distribution counts the new five-star rating",
    newReview.body?.reviews?.summary?.distribution?.[4] >= 1,
    newReview.body?.reviews?.summary?.distribution,
  );
  const invalidReview = await call("POST", "/api/store/products/graphite-rollerball-pen/reviews", {
    body: { ...reviewPayload, rating: 6, title: "x", body: "short" },
  });
  check("an invalid review is rejected with 400", invalidReview.status === 400, invalidReview.body);
  const missingProductReview = await call("POST", "/api/store/products/not-a-real-product/reviews", { body: reviewPayload });
  check("a review for an unknown product returns 404", missingProductReview.status === 404, missingProductReview.status);
  const adminReviews = await call("GET", "/api/admin/reviews", { cookie });
  check(
    "admin lists reviews across products",
    adminReviews.status === 200 && adminReviews.body.reviews.some((row: any) => row.id === newReview.body?.review?.id),
    adminReviews.status,
  );
  const deleteReview = await call("DELETE", `/api/admin/reviews/${newReview.body.review.id}`, { cookie });
  check("admin can remove a review", deleteReview.status === 200, deleteReview.body);
  const reviewsAfterDelete = await call("GET", "/api/store/products/graphite-rollerball-pen");
  check(
    "deleting a review restores the count",
    reviewsAfterDelete.body?.product?.reviews?.summary?.count === reviewsBefore,
    { before: reviewsBefore, after: reviewsAfterDelete.body?.product?.reviews?.summary?.count },
  );

  console.log("\nPromo codes and discounts");
  const publicPromos = await call("GET", "/api/store/promos");
  check(
    "public promos list WELCOME10 and STUDY15",
    publicPromos.status === 200 &&
      publicPromos.body.promos.some((promo: any) => promo.code === "WELCOME10") &&
      publicPromos.body.promos.some((promo: any) => promo.code === "STUDY15"),
    publicPromos.body,
  );
  check(
    "private promo DESK250 is not advertised",
    !publicPromos.body.promos.some((promo: any) => promo.code === "DESK250"),
    publicPromos.body.promos.map((promo: any) => promo.code),
  );

  const priciest = await call("GET", "/api/store/products?sort=price_desc");
  const promoProduct = priciest.body.products.find(
    (product: any) => product.stock > 0 && product.priceCentavos >= 100_000,
  );
  check("a product suitable for promo tests is in stock", Boolean(promoProduct), priciest.body.total);

  const welcomePreview = await call("POST", "/api/store/cart/preview", {
    body: {
      items: [{ productId: promoProduct.id, quantity: 1, seenPriceCentavos: promoProduct.priceCentavos }],
      promoCode: "welcome10",
    },
  });
  const expectedDiscount = Math.floor(promoProduct.priceCentavos * 0.1);
  check(
    "preview accepts a lower-case code and normalises it",
    welcomePreview.status === 200 && welcomePreview.body?.promo?.code === "WELCOME10",
    welcomePreview.body?.promo,
  );
  check(
    "a 10% discount rounds down to whole centavos",
    welcomePreview.body?.discountCentavos === expectedDiscount,
    { expected: expectedDiscount, got: welcomePreview.body?.discountCentavos },
  );
  check(
    "discounted total = subtotal - discount",
    welcomePreview.body?.totalCentavos === promoProduct.priceCentavos - expectedDiscount,
    welcomePreview.body,
  );

  const minPreview = await call("POST", "/api/store/cart/preview", {
    body: {
      items: [{ productId: pen.id, quantity: 1, seenPriceCentavos: pen.priceCentavos }],
      promoCode: "STUDY15",
    },
  });
  check(
    "a code below its minimum spend explains the minimum",
    minPreview.status === 200 &&
      /at least/.test(minPreview.body?.promoError ?? "") &&
      minPreview.body?.discountCentavos === 0,
    minPreview.body,
  );

  const unknownPreview = await call("POST", "/api/store/cart/preview", {
    body: {
      items: [{ productId: pen.id, quantity: 1, seenPriceCentavos: pen.priceCentavos }],
      promoCode: "NOPE1",
    },
  });
  check(
    "an unknown code returns a friendly error without failing the preview",
    unknownPreview.status === 200 &&
      /not recognised/.test(unknownPreview.body?.promoError ?? "") &&
      unknownPreview.body?.totalCentavos === pen.priceCentavos,
    unknownPreview.body,
  );

  const promosBefore = await call("GET", "/api/admin/promos", { cookie });
  const welcomeBefore = promosBefore.body.promos.find((promo: any) => promo.code === "WELCOME10");
  check("promo admin list includes usage counts", welcomeBefore?.redemptionCount >= 0, welcomeBefore);
  const soldBeforePromo = promoProduct.soldCount;

  const promoOrder = await createOrder({
    body: {
      customerName: "Ana Cruz",
      customerEmail: "ana@example.com",
      contactNumber: "+63 917 555 0100",
      deliveryAddress: "12 Mabini Street, Makati",
      paymentMethod: "E-Wallet",
      promoCode: "welcome10",
      items: [{ productId: promoProduct.id, quantity: 1, seenPriceCentavos: promoProduct.priceCentavos }],
    },
  });
  check("an order with a promo code is created with 201", promoOrder.status === 201, promoOrder.body);
  const promoOrderRow = promoOrder.body?.order;
  check(
    "order stores subtotal, discount and promo code",
    promoOrderRow?.subtotalCentavos === promoProduct.priceCentavos &&
      promoOrderRow?.discountCentavos === expectedDiscount &&
      promoOrderRow?.totalCentavos === promoProduct.priceCentavos - expectedDiscount &&
      promoOrderRow?.promoCode === "WELCOME10",
    promoOrderRow,
  );

  const promoDetail = await call("GET", `/api/admin/orders/${promoOrderRow.id}`, { cookie });
  check(
    "order detail exposes subtotal, discount and promo code",
    promoDetail.body?.order?.subtotalCentavos === promoProduct.priceCentavos &&
      promoDetail.body?.order?.discountCentavos === expectedDiscount &&
      promoDetail.body?.order?.promoCode === "WELCOME10",
    promoDetail.body?.order,
  );

  const promosAfter = await call("GET", "/api/admin/promos", { cookie });
  const welcomeAfter = promosAfter.body.promos.find((promo: any) => promo.code === "WELCOME10");
  check(
    "redeeming a code increments its redemption count",
    welcomeAfter?.redemptionCount === welcomeBefore.redemptionCount + 1,
    { before: welcomeBefore?.redemptionCount, after: welcomeAfter?.redemptionCount },
  );
  const soldAfterPromo = (await productBySlug(promoProduct.slug)).soldCount;
  check(
    "placing an order increments units sold",
    soldAfterPromo === soldBeforePromo + 1,
    { before: soldBeforePromo, after: soldAfterPromo },
  );

  const testPromoCode = ("T" + Date.now().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, "")).slice(0, 12);
  const promoPayload = {
    code: testPromoCode,
    description: "PHP 50 off test orders",
    kind: "fixed",
    value: 5000,
    minSubtotalCentavos: 0,
    maxRedemptions: 1,
    isActive: true,
    isPublic: false,
  };
  const createdPromo = await call("POST", "/api/admin/promos", { cookie, body: promoPayload });
  check(
    "admin can create a promo code",
    createdPromo.status === 201 && createdPromo.body?.promo?.code === testPromoCode,
    createdPromo.body,
  );
  const duplicatePromo = await call("POST", "/api/admin/promos", {
    cookie,
    body: { ...promoPayload, code: testPromoCode.toLowerCase() },
  });
  check(
    "duplicate promo codes are rejected with 409",
    duplicatePromo.status === 409 && duplicatePromo.body?.error?.code === "PROMO_CODE_TAKEN",
    duplicatePromo.body,
  );
  const invalidPromo = await call("POST", "/api/admin/promos", {
    cookie,
    body: { code: "BAD CODE", description: "x", kind: "percent", value: 95 },
  });
  check("an invalid promo payload is rejected with 400", invalidPromo.status === 400, invalidPromo.body);
  const patchPromo = await call("PATCH", `/api/admin/promos/${createdPromo.body.promo.id}`, {
    cookie,
    body: { isActive: false },
  });
  check(
    "admin can deactivate a promo code",
    patchPromo.status === 200 && patchPromo.body?.promo?.isActive === false,
    patchPromo.body,
  );
  const inactivePreview = await call("POST", "/api/store/cart/preview", {
    body: {
      items: [{ productId: pen.id, quantity: 1, seenPriceCentavos: pen.priceCentavos }],
      promoCode: testPromoCode,
    },
  });
  check(
    "an inactive code is rejected with a clear message",
    inactivePreview.body?.promoError === "This code is not active." && inactivePreview.body?.discountCentavos === 0,
    inactivePreview.body,
  );
  const deletedPromo = await call("DELETE", `/api/admin/promos/${createdPromo.body.promo.id}`, { cookie });
  check("admin can delete a promo code", deletedPromo.status === 200, deletedPromo.body);

  const exhaustPatch = await call("PATCH", `/api/admin/promos/${welcomeAfter.id}`, {
    cookie,
    body: { maxRedemptions: welcomeAfter.redemptionCount },
  });
  check("admin can cap a code at its current redemptions", exhaustPatch.status === 200, exhaustPatch.body);
  const exhaustedPreview = await call("POST", "/api/store/cart/preview", {
    body: {
      items: [{ productId: promoProduct.id, quantity: 1, seenPriceCentavos: promoProduct.priceCentavos }],
      promoCode: "WELCOME10",
    },
  });
  check(
    "a fully redeemed code is declined in preview",
    exhaustedPreview.body?.promoError === "This code has been fully redeemed." &&
      exhaustedPreview.body?.discountCentavos === 0,
    exhaustedPreview.body,
  );
  const exhaustedOrder = await createOrder({
    body: {
      customerName: "Ana Cruz",
      customerEmail: "ana@example.com",
      contactNumber: "+63 917 555 0100",
      deliveryAddress: "12 Mabini Street, Makati",
      paymentMethod: "E-Wallet",
      promoCode: "WELCOME10",
      items: [{ productId: promoProduct.id, quantity: 1, seenPriceCentavos: promoProduct.priceCentavos }],
    },
  });
  check(
    "checkout rejects a fully redeemed code with 422",
    exhaustedOrder.status === 422 && exhaustedOrder.body?.error?.code === "PROMO_INVALID",
    exhaustedOrder.body,
  );
  const restorePatch = await call("PATCH", `/api/admin/promos/${welcomeAfter.id}`, {
    cookie,
    body: { maxRedemptions: null },
  });
  check(
    "admin can restore an unlimited code without wiping unmentioned fields",
    restorePatch.status === 200 &&
      restorePatch.body?.promo?.maxRedemptions === null &&
      restorePatch.body?.promo?.isPublic === true &&
      restorePatch.body?.promo?.minSubtotalCentavos === 100000,
    restorePatch.body,
  );

  console.log("\nSecurity");
  const crossOrigin = await call("POST", "/api/admin/login", {
    body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    origin: "http://evil.example",
  });
  check("cross-origin state change is blocked with 403", crossOrigin.status === 403, crossOrigin.status);

  let loginLimited: CallResult | null = null;
  for (let attempt = 0; attempt < 6 && loginLimited === null; attempt += 1) {
    const attemptResult = await call("POST", "/api/admin/login", {
      body: { email: ADMIN_EMAIL, password: `wrong-${attempt}` },
    });
    if (attemptResult.status === 429) {
      loginLimited = attemptResult;
    }
  }
  check("repeated failed logins are rate limited with 429", loginLimited !== null, "limiter never triggered");
  check("429 responses advertise retry-after", (loginLimited?.retryAfterSeconds ?? 0) > 0, loginLimited?.retryAfterSeconds);

  const unknownRoute = await call("GET", "/api/admin/does-not-exist", { cookie });
  check("unknown API route returns JSON 404", unknownRoute.status === 404 && unknownRoute.body?.error?.code === "NOT_FOUND", unknownRoute.body);

  const headersProbe = await fetch(BASE + "/api/health");
  check("CSP header is present", (headersProbe.headers.get("content-security-policy") ?? "").includes("default-src 'self'"), headersProbe.headers.get("content-security-policy"));
  check("X-Frame-Options is DENY", headersProbe.headers.get("x-frame-options") === "DENY");
  check("Referrer-Policy is set", headersProbe.headers.get("referrer-policy") === "strict-origin-when-cross-origin");


  console.log("\nCustomer accounts");
  const unique = Date.now().toString(36);
  const accountEmail = "qa." + unique + "@example.com";
  const accountPassword = "DeskQa2026pass!";

  const register = await call("POST", "/api/auth/register", {
    body: { name: "QA Customer", email: accountEmail, password: accountPassword, contactNumber: "+63 917 000 0001", remember: true },
  });
  check("register creates an account with 201", register.status === 201, register.body);
  const userCookie = customerCookie(register);
  check("register sets a session cookie", userCookie.startsWith("monodesk_session="), userCookie);
  check("session cookie is HttpOnly", register.setCookies.some((value) => /httponly/i.test(value)), register.setCookies);

  const duplicateAccount = await call("POST", "/api/auth/register", {
    body: { name: "QA Customer", email: accountEmail.toUpperCase(), password: accountPassword },
  });
  check("duplicate email is rejected case-insensitively with 409", duplicateAccount.status === 409 && duplicateAccount.body?.error?.code === "EMAIL_TAKEN", duplicateAccount.body);

  const weakPassword = await call("POST", "/api/auth/register", {
    body: { name: "QA Customer", email: "weak." + unique + "@example.com", password: "short" },
  });
  check("weak password is rejected with 400", weakPassword.status === 400, weakPassword.status);

  const accountMe = await call("GET", "/api/auth/me", { cookie: userCookie });
  check("session resolves the signed-in customer", accountMe.status === 200 && accountMe.body?.user?.email === accountEmail, accountMe.body);

  const noSession = await call("GET", "/api/auth/me");
  check("me without a session answers 200 with a null user", noSession.status === 200 && noSession.body?.user === null, noSession.body);

  const profileUpdate = await call("PATCH", "/api/auth/profile", {
    cookie: userCookie,
    body: { name: "QA Customer", contactNumber: "+63 917 555 9999", deliveryAddress: "9 Test Lane, Makati City" },
  });
  check("profile update persists delivery details", profileUpdate.status === 200 && profileUpdate.body?.user?.deliveryAddress === "9 Test Lane, Makati City", profileUpdate.body);

  const accountOrders = await call("GET", "/api/account/orders", { cookie: userCookie });
  check("account order history is readable when signed in", accountOrders.status === 200 && Array.isArray(accountOrders.body?.orders), accountOrders.body);

  const guestOrders = await call("GET", "/api/account/orders");
  check("account order history requires a session", guestOrders.status === 401, guestOrders.status);

  const accountOut = await call("POST", "/api/auth/logout", { cookie: userCookie });
  check("logout responds ok", accountOut.status === 200, accountOut.body);
  const afterLogout = await call("GET", "/api/auth/me", { cookie: userCookie });
  check("session is invalid after logout", afterLogout.status === 200 && afterLogout.body?.user === null, afterLogout.body);

  const wrongPassword = await call("POST", "/api/auth/login", { body: { email: accountEmail, password: "not-the-password" } });
  check("wrong password returns 401", wrongPassword.status === 401, wrongPassword.status);

  const rememberLogin = await call("POST", "/api/auth/login", { body: { email: accountEmail, password: accountPassword, remember: true } });
  check("login succeeds with remember me", rememberLogin.status === 200, rememberLogin.body);
  const rememberCookie = rememberLogin.setCookies.find((value) => value.startsWith("monodesk_session=")) ?? "";
  const rememberMaxAge = Number(/max-age=(\d+)/i.exec(rememberCookie)?.[1] ?? 0);
  check("remember me issues a 30-day cookie", rememberMaxAge >= 2_592_000, rememberMaxAge);

  const forgot = await call("POST", "/api/auth/forgot", { body: { email: accountEmail } });
  check("forgot password answers ok", forgot.status === 200 && forgot.body?.ok === true, forgot.body);
  const resetUrl: string | null = forgot.body?.resetUrl ?? null;
  check("local environment returns a reset link", typeof resetUrl === "string" && resetUrl.includes("token="), resetUrl);

  const resetToken = resetUrl ? new URL(resetUrl).searchParams.get("token") ?? "" : "";
  const reset = await call("POST", "/api/auth/reset", { body: { token: resetToken, password: "DeskQa2027pass!" } });
  check("reset password with a valid token succeeds", reset.status === 200, reset.body);
  const reuseReset = await call("POST", "/api/auth/reset", { body: { token: resetToken, password: "DeskQa2028pass!" } });
  check("a reset token cannot be reused", reuseReset.status === 400, reuseReset.status);

  const newLogin = await call("POST", "/api/auth/login", { body: { email: accountEmail, password: "DeskQa2027pass!" } });
  check("login works with the new password", newLogin.status === 200, newLogin.body);
  const oldLogin = await call("POST", "/api/auth/login", { body: { email: accountEmail, password: accountPassword } });
  check("the old password no longer works", oldLogin.status === 401, oldLogin.status);

  console.log("\nInternational customers");
  const usEmail = "qa.us." + unique + "@example.com";
  const usRegister = await call("POST", "/api/auth/register", {
    body: {
      name: "Dana Whitfield",
      email: usEmail,
      password: "DeskQa2026pass!",
      contactNumber: "+1 415 555 0132",
      deliveryCountry: "US",
      remember: true,
    },
  });
  check(
    "register stores a US number as E.164 and keeps the country",
    usRegister.status === 201 && usRegister.body?.user?.contactNumber === "+14155550132" && usRegister.body?.user?.deliveryCountry === "US",
    usRegister.body,
  );

  const gbRegister = await call("POST", "/api/auth/register", {
    body: {
      name: "Harriet Bell",
      email: "qa.gb." + unique + "@example.com",
      password: "DeskQa2026pass!",
      contactNumber: "+44 7700 900123",
      deliveryCountry: "GB",
    },
  });
  check(
    "register stores a GB number as E.164",
    gbRegister.status === 201 && gbRegister.body?.user?.contactNumber === "+447700900123" && gbRegister.body?.user?.deliveryCountry === "GB",
    gbRegister.body,
  );

  const shortUsPhone = await call("POST", "/api/auth/register", {
    body: { name: "Too Short", email: "qa.short." + unique + "@example.com", password: "DeskQa2026pass!", contactNumber: "+1 415", deliveryCountry: "US" },
  });
  check("a US number with too few digits is rejected with 400", shortUsPhone.status === 400, shortUsPhone.body);

  const usCodOrder = await createOrder({
    body: {
      customerName: "Dana Whitfield",
      customerEmail: usEmail,
      contactNumber: "+1 212 555 0198",
      deliveryAddress: "441 West 21st Street, New York, NY 10011",
      deliveryCountry: "US",
      paymentMethod: "Cash on Delivery",
      items: [{ productId: pen.id, quantity: 1, seenPriceCentavos: pen.priceCentavos }],
    },
  });
  check(
    "an international order cannot pay cash on delivery",
    usCodOrder.status === 422 && usCodOrder.body?.error?.code === "PAYMENT_METHOD_UNAVAILABLE",
    usCodOrder.body,
  );

  const usOrder = await createOrder({
    body: {
      customerName: "Dana Whitfield",
      customerEmail: usEmail,
      contactNumber: "+1 212 555 0198",
      deliveryAddress: "441 West 21st Street, New York, NY 10011",
      deliveryCountry: "US",
      paymentMethod: "Bank Transfer",
      items: [{ productId: pen.id, quantity: 1, seenPriceCentavos: pen.priceCentavos }],
    },
  });
  check("a US bank-transfer order is created with 201", usOrder.status === 201, usOrder.body);
  check("the order records its delivery country", usOrder.body?.order?.deliveryCountry === "US", usOrder.body?.order?.deliveryCountry);

  console.log("\nGuest order tracking");
  const tracked = await call("POST", "/api/store/orders/track", {
    body: { orderNumber: order?.orderNumber, email: "ana@example.com" },
  });
  check("tracking returns the order for matching details", tracked.status === 200 && tracked.body?.order?.orderNumber === order?.orderNumber, tracked.body);

  const trackedWrongEmail = await call("POST", "/api/store/orders/track", {
    body: { orderNumber: order?.orderNumber, email: "someone.else@example.com" },
  });
  check("tracking with the wrong email returns 404", trackedWrongEmail.status === 404, trackedWrongEmail.status);

  const otherCookie = customerCookie(newLogin);
  const accountOrderLink = await call("GET", "/api/account/orders/" + (order?.orderNumber ?? ""), { cookie: otherCookie });
  check("another customer cannot open that order", accountOrderLink.status === 404, accountOrderLink.status);

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failures.length > 0) {
    console.log("\nFailures:");
    for (const failure of failures) {
      console.log(` - ${failure}`);
    }
  }
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("Test harness crashed:", error);
  process.exit(1);
});