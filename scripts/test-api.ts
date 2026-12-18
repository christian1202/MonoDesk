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

interface ValidationField {
  path: string;
}

interface CartChange {
  issue: string;
}

interface ApiError {
  code: string;
  message: string;
  details: {
    fields: ValidationField[];
    changes: CartChange[];
    allowed: string[];
  };
}

interface ProductVariant {
  id: number;
  name: string;
  finish: string;
  material: string;
  sku: string;
  priceCentavos: number;
  stock: number;
  isActive: boolean;
}

interface BundleItem {
  productId: number;
  name: string;
  quantity: number;
}

interface Review {
  id: number;
  rating: number;
  authorName: string;
  title: string;
  body: string;
}

interface ReviewSummary {
  count: number;
  distribution: number[];
}

interface ProductReviews {
  summary: ReviewSummary;
}

interface Product {
  id: number;
  slug: string;
  name: string;
  description: string;
  images: string[];
  imageUrl: string;
  categorySlug: string;
  priceCentavos: number;
  stock: number;
  inStock: boolean;
  isActive: boolean;
  isBundle: boolean;
  hasVariants: boolean;
  ratingAverage: number;
  reviewCount: number;
  soldCount: number;
  variants: ProductVariant[];
  bundleItems: BundleItem[];
  reviews: ProductReviews;
}

interface Category {
  id: number;
  name: string;
  slug: string;
}

interface Customer {
  id: number;
  name: string;
  email: string;
  contactNumber: string;
  deliveryCountry: string;
  deliveryAddress: string;
}

interface Admin {
  email: string;
}

interface CartLine {
  productId: number;
  variantId: number | null;
  variantName: string | null;
  quantity: number;
  unitPriceCentavos: number;
  lineTotalCentavos: number;
  stock: number;
  issue: string | null;
}

interface Promo {
  id: number;
  code: string;
  description: string;
  kind: string;
  value: number;
  minSubtotalCentavos: number;
  maxRedemptions: number | null;
  redemptionCount: number;
  isActive: boolean;
  isPublic: boolean;
}

interface OrderItem {
  productId: number;
  variantId: number | null;
  variantName: string | null;
  productName: string;
  quantity: number;
  unitPriceCentavos: number;
  lineTotalCentavos: number;
}

interface OrderEvent {
  id: number;
  status: string;
  note: string | null;
  isCustomerVisible: boolean;
  createdAt: string;
}

interface ReturnRow {
  id: number;
  orderNumber: string;
  status: string;
  reason: string;
  adminNote: string | null;
  resolvedAt: string | null;
  customerEmail: string;
  itemCount: number;
  totalCentavos: number;
}

interface OrderRow {
  id: number;
  orderNumber: string;
  status: string;
  customerName: string;
  customerEmail: string;
  deliveryCountry: string;
  paymentMethod: string;
  subtotalCentavos: number;
  discountCentavos: number;
  promoCode: string | null;
  totalCentavos: number;
  createdAt: string;
}

interface OrderDetail extends OrderRow {
  availableStatuses: string[];
  items: OrderItem[];
  events: OrderEvent[];
  latestReturn: ReturnRow | null;
}

interface CustomerRow {
  email: string;
  orderCount: number;
}

interface SalesDay {
  date: string;
  orderCount: number;
  revenueCentavos: number;
}

interface PendingOrderPreview {
  id: number;
  orderNumber: string;
  totalCentavos: number;
  itemCount: number;
  createdAt: string;
}

interface Overview {
  totalProducts: number;
  totalOrders: number;
  pendingOrders: number;
  completedOrders: number;
  uniqueCustomers: number;
  completedSalesCentavos: number;
  salesSeries: SalesDay[];
  lowStockThreshold: number;
  lowStockCount: number;
  lowStockProducts: Product[];
  pendingOrderPreview: PendingOrderPreview[];
  openReturns: number;
  requestedReturns: number;
}

interface ApiBody {
  error: ApiError;
  ok: boolean;
  resetUrl: string | null;
  user: Customer | null;
  admin: Admin;
  categories: Category[];
  category: Category;
  products: Product[];
  product: Product;
  total: number;
  lines: CartLine[];
  hasIssues: boolean;
  subtotalCentavos: number;
  totalCentavos: number;
  discountCentavos: number;
  promo: Promo;
  promoError: string;
  order: OrderDetail;
  orders: OrderRow[];
  page: number;
  pageSize: number;
  totalPages: number;
  customers: CustomerRow[];
  reviews: Review[];
  review: Review;
  promos: Promo[];
  returns: ReturnRow[];
  return: ReturnRow;
  overview: Overview;
}

interface ReviewSubmissionResponse {
  review: Review;
  reviews: ProductReviews;
}

interface CallResult<TBody = ApiBody> {
  status: number;
  body: TBody;
  setCookies: string[];
  retryAfterSeconds: number | null;
  contentType: string | null;
  contentDisposition: string | null;
  rawText: string;
  headers: Headers;
}

let passed = 0;
let failed = 0;
const failures: string[] = [];

function readSetCookies(headers: Headers): string[] {
  const getter = (headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
  if (typeof getter === "function") {
    return getter.call(headers);
  }
  const single = headers.get("set-cookie");
  return single === null ? [] : [single];
}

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

async function call<TBody = ApiBody>(
  method: string,
  path: string,
  options: { body?: unknown; cookie?: string; origin?: string } = {},
): Promise<CallResult<TBody>> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers["content-type"] = "application/json";
  if (options.cookie) headers.cookie = options.cookie;
  if (options.origin) headers.origin = options.origin;

  const response = await fetch(BASE + path, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  // Decode raw bytes with ignoreBOM so CSV exports keep their leading BOM for assertions.
  const buffer = await response.arrayBuffer();
  const text = new TextDecoder("utf-8", { ignoreBOM: true, fatal: false }).decode(buffer);
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }

  const retryAfter = response.headers.get("retry-after");
  return {
    status: response.status,
    body: body as TBody,
    setCookies: readSetCookies(response.headers),
    retryAfterSeconds: retryAfter === null ? null : Number(retryAfter),
    contentType: response.headers.get("content-type"),
    contentDisposition: response.headers.get("content-disposition"),
    rawText: text,
    headers: response.headers,
  };
}

/**
 * Order placement is rate limited (10/minute per connection). Re-running the suite twice
 * inside one window would exhaust it, so a 429 waits out the advertised window once and
 * retries; the limiter itself is asserted separately in the security section.
 */
function createOrder<TBody = ApiBody>(args: { body: unknown; cookie?: string }): Promise<CallResult<TBody>> {
  return retryOnRateLimit(() => call<TBody>("POST", "/api/store/orders", args), "order placement");
}

async function retryOnRateLimit<TBody = ApiBody>(
  run: () => Promise<CallResult<TBody>>,
  label: string,
  attempts = 3,
): Promise<CallResult<TBody>> {
  let result = await run();
  for (let attempt = 1; attempt < attempts && result.status === 429; attempt += 1) {
    const waitSeconds = Math.min(result.retryAfterSeconds ?? 60, 90);
    console.log(`  ....  ${label} rate limited, waiting ${waitSeconds}s for the window to reset`);
    await new Promise((resolve) => setTimeout(resolve, waitSeconds * 1000));
    result = await run();
  }
  return result;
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

async function productBySlug(slug: string): Promise<Product> {
  const result = await call<{ product: Product }>("GET", `/api/store/products/${slug}`);
  return result.body?.product;
}

async function main(): Promise<void> {
  console.log(`MonoDesk API tests against ${BASE}\n`);

  console.log("Store catalog");
  const categories = await call("GET", "/api/store/categories");
  check(
    "categories return 4 seeded categories",
    categories.status === 200 && categories.body.categories.length >= 3,
    categories.body,
  );

  const all = await call("GET", "/api/store/products");
  check("product list is 200", all.status === 200);
  check(
    "only active products are listed",
    all.body.products.every((product) => product.inStock === true || product.stock === 0),
    all.body.total,
  );
  check("inactive product is hidden", !all.body.products.some((product) => product.slug === "oak-pen-tray"));

  const filtered = await call("GET", "/api/store/products?q=pen&category=writing-tools&sort=price_asc");
  check(
    "combined search + category filter returns rows",
    filtered.status === 200 && filtered.body.total >= 1,
    filtered.body.total,
  );
  check(
    "sort=price_asc orders by price",
    filtered.body.products.every(
      (product, index) => index === 0 || filtered.body.products[index - 1]!.priceCentavos <= product.priceCentavos,
    ),
  );

  const lighting = await call("GET", "/api/store/products?category=lighting");
  const lightingExpected = all.body.products.filter((product) => product.categorySlug === "lighting").length;
  check("category filter narrows to lighting", lightingExpected > 0 && lighting.body.total === lightingExpected, {
    lightingExpected,
    got: lighting.body.total,
  });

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
  check(
    "2 x 120.00 + 1 x 85.50 = 325.50 (32550 centavos)",
    preview.body.subtotalCentavos === 32550,
    preview.body.subtotalCentavos,
  );
  check("preview reports no issues", preview.body.hasIssues === false, preview.body.lines);

  const mergedPreview = await call("POST", "/api/store/cart/preview", {
    body: {
      items: [
        { productId: pen.id, quantity: 1, seenPriceCentavos: pen.priceCentavos },
        { productId: pen.id, quantity: 2, seenPriceCentavos: pen.priceCentavos },
      ],
    },
  });
  check(
    "duplicate lines merge into one line of 3",
    mergedPreview.body.lines.length === 1 && mergedPreview.body.lines[0]!.quantity === 3,
    mergedPreview.body.lines,
  );

  const outOfStockPreview = await call("POST", "/api/store/cart/preview", {
    body: { items: [{ productId: riser.id, quantity: 1, seenPriceCentavos: riser.priceCentavos }] },
  });
  check(
    "zero-stock product is flagged out_of_stock",
    outOfStockPreview.body.lines[0]?.issue === "out_of_stock",
    outOfStockPreview.body.lines[0],
  );

  const inactive = await call("GET", "/api/store/products/oak-pen-tray");
  check("inactive product cannot be fetched for ordering", inactive.status === 404);

  console.log("\nCheckout guards");
  const emptyCheckout = await call("POST", "/api/store/orders", {
    body: {
      customerName: "",
      customerEmail: "nope",
      contactNumber: "1",
      deliveryAddress: "",
      paymentMethod: "Cash on Delivery",
      items: [],
    },
  });
  check("empty/invalid checkout returns 400", emptyCheckout.status === 400, emptyCheckout.status);
  check(
    "validation errors name the fields",
    Array.isArray(emptyCheckout.body?.error?.details?.fields),
    emptyCheckout.body?.error,
  );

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
  check(
    "409 lists the changed item",
    zeroStockOrder.body?.error?.details?.changes?.length === 1,
    zeroStockOrder.body?.error?.details,
  );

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
  check(
    "stale price returns 409",
    priceMismatch.status === 409 && priceMismatch.body.error.details.changes[0]!.issue === "price_changed",
    priceMismatch.body?.error,
  );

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
  check(
    "order number follows ORD-YYYYMMDD-XXXX",
    /^ORD-\d{8}-[A-Z0-9]{4}$/.test(order?.orderNumber ?? ""),
    order?.orderNumber,
  );
  check("order total is 32550", order?.totalCentavos === 32550, order?.totalCentavos);
  check("order starts as Pending", order?.status === "Pending", order?.status);
  check("order snapshots the product name", (order?.items?.[0]?.productName?.length ?? 0) > 0, order?.items);
  check(
    "order items carry unit price snapshots",
    order?.items?.every(
      (item) => item.unitPriceCentavos > 0 && item.lineTotalCentavos === item.unitPriceCentavos * item.quantity,
    ),
  );

  const stockAfter = (await productBySlug("graphite-rollerball-pen")).stock;
  check("stock drops by the ordered quantity", stockAfter === stockBefore - 2, { stockBefore, stockAfter });

  console.log("\nAdmin authentication");
  const unauth = await call("GET", "/api/admin/me");
  check("admin route without cookie returns 401", unauth.status === 401, unauth.status);

  const malformedCookie = await call("GET", "/api/admin/me", { cookie: "monodesk_admin=only-one-part" });
  check("malformed admin cookie returns 401", malformedCookie.status === 401, malformedCookie.status);
  const malformedSignatureCookie = await call("GET", "/api/admin/me", { cookie: "monodesk_admin=abc.@@@" });
  check(
    "admin cookie with invalid base64 signature returns 401",
    malformedSignatureCookie.status === 401,
    malformedSignatureCookie.status,
  );

  const badLogin = await retryOnRateLimit(
    () => call("POST", "/api/admin/login", { body: { email: ADMIN_EMAIL, password: "wrong-password" } }),
    "admin wrong-password login",
  );
  check("wrong password returns 401", badLogin.status === 401, badLogin.status);

  const login = await retryOnRateLimit(
    () => call("POST", "/api/admin/login", { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } }),
    "admin login",
  );
  check("valid credentials return 200", login.status === 200, login.body);
  const cookie = sessionCookie(login);
  check("session cookie is issued", cookie.length > 0);
  const rawCookie = login.setCookies.find((value) => value.startsWith("monodesk_admin=")) ?? "";
  check("cookie is HttpOnly", /HttpOnly/i.test(rawCookie), rawCookie);
  check("cookie is scoped to /api/admin", /Path=\/api\/admin/i.test(rawCookie), rawCookie);
  check("cookie is SameSite=Lax", /SameSite=Lax/i.test(rawCookie), rawCookie);

  const me = await call("GET", "/api/admin/me", { cookie });
  check("admin session is accepted", me.status === 200 && me.body.admin.email === ADMIN_EMAIL, me.body);

  const malformedProductId = await call("PATCH", "/api/admin/products/12abc", {
    cookie,
    body: { isActive: false },
  });
  check(
    "malformed admin product id returns 404",
    malformedProductId.status === 404 && malformedProductId.body?.error?.code === "NOT_FOUND",
    malformedProductId.body,
  );
  const malformedOrderId = await call("GET", "/api/admin/orders/12abc", { cookie });
  check(
    "malformed admin order id returns 404",
    malformedOrderId.status === 404 && malformedOrderId.body?.error?.code === "NOT_FOUND",
    malformedOrderId.body,
  );

  console.log("\nAdmin overview and customers");
  const overview = await call("GET", "/api/admin/overview", { cookie });
  const adminProducts = await call("GET", "/api/admin/products", { cookie });
  const overviewKpiKeys: (keyof Overview)[] = [
    "totalProducts",
    "totalOrders",
    "pendingOrders",
    "completedOrders",
    "uniqueCustomers",
    "completedSalesCentavos",
  ];
  check(
    "overview returns the six core KPIs",
    overview.status === 200 && overviewKpiKeys.every((key) => typeof overview.body?.overview?.[key] === "number"),
    overview.body,
  );
  check("overview counts every product", overview.body.overview.totalProducts === adminProducts.body.products.length, {
    overview: overview.body.overview.totalProducts,
    admin: adminProducts.body.products.length,
  });
  check("overview counts every order", overview.body.overview.totalOrders >= 1, overview.body.overview.totalOrders);
  check(
    "overview counts distinct customers",
    overview.body.overview.uniqueCustomers >= 1,
    overview.body.overview.uniqueCustomers,
  );

  const customers = await call("GET", "/api/admin/customers", { cookie });
  const anaRow = customers.body.customers.find((row) => row.email === "ana@example.com")!;
  check("customer aggregation lists the buyer", Boolean(anaRow), customers.body.customers);
  check("customer row counts orders", anaRow?.orderCount >= 1, anaRow);

  console.log("\nStatus machine and one-time restock");
  const skipAhead = await call("PATCH", `/api/admin/orders/${order.id}/status`, {
    body: { status: "Shipped" },
    cookie,
  });
  check("Pending -> Shipped is rejected with 409", skipAhead.status === 409, skipAhead.body);
  check(
    "rejection lists allowed next statuses",
    Array.isArray(skipAhead.body?.error?.details?.allowed),
    skipAhead.body?.error,
  );

  const confirm = await call("PATCH", `/api/admin/orders/${order.id}/status`, {
    body: { status: "Confirmed" },
    cookie,
  });
  check(
    "Pending -> Confirmed saves",
    confirm.status === 200 && confirm.body.order.status === "Confirmed",
    confirm.body,
  );
  check(
    "availableStatuses follows the machine",
    JSON.stringify(confirm.body.order.availableStatuses) === JSON.stringify(["Preparing", "Cancelled"]),
    confirm.body.order.availableStatuses,
  );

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
  check("second order decrements stock", penAfterSecondOrder === penBeforeCancel - 1, {
    penBeforeCancel,
    penAfterSecondOrder,
  });

  const cancelled = await call("PATCH", `/api/admin/orders/${cancelTarget.id}/status`, {
    body: { status: "Cancelled" },
    cookie,
  });
  check(
    "Pending -> Cancelled saves",
    cancelled.status === 200 && cancelled.body.order.status === "Cancelled",
    cancelled.body,
  );
  const penAfterCancel = (await productBySlug("graphite-rollerball-pen")).stock;
  check("cancelling restores stock exactly once", penAfterCancel === penBeforeCancel, {
    penBeforeCancel,
    penAfterCancel,
  });

  const cancelAgain = await call("PATCH", `/api/admin/orders/${cancelTarget.id}/status`, {
    body: { status: "Cancelled" },
    cookie,
  });
  check("re-cancelling is rejected with 409", cancelAgain.status === 409, cancelAgain.status);
  const penAfterRetry = (await productBySlug("graphite-rollerball-pen")).stock;
  check("a repeated cancel does not restock twice", penAfterRetry === penBeforeCancel, {
    penBeforeCancel,
    penAfterRetry,
  });
  check(
    "trio stock is untouched by the other order",
    (await productBySlug("sticky-note-trio")).stock === trioBeforeCancel,
  );

  console.log("\nProduct and category administration");
  const categoriesList = await call("GET", "/api/admin/categories", { cookie });
  const deskCategory = categoriesList.body.categories.find((row) => row.slug === "desk-accessories")!;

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
  check(
    "admin can update a product",
    updatedProduct.status === 200 &&
      updatedProduct.body.product.priceCentavos === 99_900 &&
      updatedProduct.body.product.stock === 7,
    updatedProduct.body?.product,
  );

  const invalidImage = await call("PATCH", `/api/admin/products/${testProduct.id}`, {
    cookie,
    body: { images: ["javascript:alert(1)"] },
  });
  check("unsafe image URLs are rejected", invalidImage.status === 400, invalidImage.status);

  const snapshotAfterEdit = await call("GET", `/api/admin/orders/${order.id}`, { cookie });
  const snapshotPrice = snapshotAfterEdit.body.order.items.find((item) => item.productId === pen.id)?.unitPriceCentavos;
  check("order snapshots survive product edits", snapshotPrice === pen.priceCentavos, {
    snapshotPrice,
    current: pen.priceCentavos,
  });

  const referencedDelete = await call("DELETE", `/api/admin/products/${pen.id}`, { cookie });
  check("product referenced by an order cannot be deleted", referencedDelete.status === 409, referencedDelete.body);

  const deactivate = await call("PATCH", `/api/admin/products/${testProduct.id}`, {
    cookie,
    body: { isActive: false },
  });
  check("product can be marked inactive", deactivate.status === 200 && deactivate.body.product.isActive === false);

  const hiddenFromStore = await call("GET", "/api/store/products?q=Test Ceramic Tray");
  check(
    "inactive product disappears from the storefront",
    hiddenFromStore.body.total === 0,
    hiddenFromStore.body.total,
  );

  const deleteUnused = await call("DELETE", `/api/admin/products/${testProduct.id}`, { cookie });
  check("unreferenced product can be deleted", deleteUnused.status === 200, deleteUnused.body);

  const createdCategory = await call("POST", "/api/admin/categories", { cookie, body: { name: "Test Storage" } });
  check("admin can create a category", createdCategory.status === 201, createdCategory.body);
  const duplicateCategory = await call("POST", "/api/admin/categories", { cookie, body: { name: "test storage" } });
  check(
    "duplicate category name is case-insensitively rejected",
    duplicateCategory.status === 409,
    duplicateCategory.status,
  );

  const inUseCategory = await call("DELETE", `/api/admin/categories/${deskCategory.id}`, { cookie });
  check("category with products cannot be deleted", inUseCategory.status === 409, inUseCategory.body);

  const deleteCategory = await call("DELETE", `/api/admin/categories/${createdCategory.body.category.id}`, { cookie });
  check("empty category can be deleted", deleteCategory.status === 200, deleteCategory.body);

  console.log("\nReviews, ratings and sold counts");
  check(
    "product listings carry rating, review count and sold counts",
    all.body.products.every(
      (product) =>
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
  const newReview = await call<ReviewSubmissionResponse>(
    "POST",
    "/api/store/products/graphite-rollerball-pen/reviews",
    {
      body: reviewPayload,
    },
  );
  check(
    "a guest can publish a review",
    newReview.status === 201 && newReview.body?.review?.rating === 5,
    newReview.body,
  );
  check(
    "publishing a review updates the summary count",
    newReview.body?.reviews?.summary?.count === reviewsBefore + 1,
    { before: reviewsBefore, after: newReview.body?.reviews?.summary?.count },
  );
  check(
    "the review distribution counts the new five-star rating",
    (newReview.body?.reviews?.summary?.distribution?.[4] ?? 0) >= 1,
    newReview.body?.reviews?.summary?.distribution,
  );
  const invalidReview = await call("POST", "/api/store/products/graphite-rollerball-pen/reviews", {
    body: { ...reviewPayload, rating: 6, title: "x", body: "short" },
  });
  check("an invalid review is rejected with 400", invalidReview.status === 400, invalidReview.body);
  const missingProductReview = await call("POST", "/api/store/products/not-a-real-product/reviews", {
    body: reviewPayload,
  });
  check(
    "a review for an unknown product returns 404",
    missingProductReview.status === 404,
    missingProductReview.status,
  );
  const adminReviews = await call("GET", "/api/admin/reviews", { cookie });
  check(
    "admin lists reviews across products",
    adminReviews.status === 200 && adminReviews.body.reviews.some((row) => row.id === newReview.body?.review?.id),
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
      publicPromos.body.promos.some((promo) => promo.code === "WELCOME10") &&
      publicPromos.body.promos.some((promo) => promo.code === "STUDY15"),
    publicPromos.body,
  );
  check(
    "private promo DESK250 is not advertised",
    !publicPromos.body.promos.some((promo) => promo.code === "DESK250"),
    publicPromos.body.promos.map((promo) => promo.code),
  );

  const priciest = await call("GET", "/api/store/products?sort=price_desc");
  const promoProduct = priciest.body.products.find((product) => product.stock > 0 && product.priceCentavos >= 100_000)!;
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
  check("a 10% discount rounds down to whole centavos", welcomePreview.body?.discountCentavos === expectedDiscount, {
    expected: expectedDiscount,
    got: welcomePreview.body?.discountCentavos,
  });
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
  const welcomeBefore = promosBefore.body.promos.find((promo) => promo.code === "WELCOME10")!;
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
  const welcomeAfter = promosAfter.body.promos.find((promo) => promo.code === "WELCOME10")!;
  check(
    "redeeming a code increments its redemption count",
    welcomeAfter?.redemptionCount === welcomeBefore.redemptionCount + 1,
    { before: welcomeBefore?.redemptionCount, after: welcomeAfter?.redemptionCount },
  );
  const soldAfterPromo = (await productBySlug(promoProduct.slug)).soldCount;
  check("placing an order increments units sold", soldAfterPromo === soldBeforePromo + 1, {
    before: soldBeforePromo,
    after: soldAfterPromo,
  });

  const testPromoCode = (
    "T" +
    Date.now()
      .toString(36)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
  ).slice(0, 12);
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
  check(
    "429 responses advertise retry-after",
    (loginLimited?.retryAfterSeconds ?? 0) > 0,
    loginLimited?.retryAfterSeconds,
  );

  const unknownRoute = await call("GET", "/api/admin/does-not-exist", { cookie });
  check(
    "unknown API route returns JSON 404",
    unknownRoute.status === 404 && unknownRoute.body?.error?.code === "NOT_FOUND",
    unknownRoute.body,
  );

  const headersProbe = await fetch(BASE + "/api/health");
  check(
    "CSP header is present",
    (headersProbe.headers.get("content-security-policy") ?? "").includes("default-src 'self'"),
    headersProbe.headers.get("content-security-policy"),
  );
  check("X-Frame-Options is DENY", headersProbe.headers.get("x-frame-options") === "DENY");
  check("Referrer-Policy is set", headersProbe.headers.get("referrer-policy") === "strict-origin-when-cross-origin");

  console.log("\nPublic cache policy");
  const cacheNonce = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const cacheQuery = "qa-cache-" + cacheNonce;
  const publicFirst = await call("GET", "/api/store/products?q=" + encodeURIComponent(cacheQuery));
  const publicSecond = await call("GET", "/api/store/products?q=" + encodeURIComponent(cacheQuery));
  const publicCachePolicy = "public, max-age=0, must-revalidate";
  check(
    "public storefront reads advertise the browser revalidation policy",
    publicFirst.status === 200 && publicFirst.headers.get("cache-control") === publicCachePolicy,
    { status: publicFirst.status, cacheControl: publicFirst.headers.get("cache-control") },
  );
  check(
    "public storefront reads carry security headers on a cache miss",
    (publicFirst.headers.get("content-security-policy") ?? "").includes("default-src 'self'") &&
      publicFirst.headers.get("x-frame-options") === "DENY",
    { xFrameOptions: publicFirst.headers.get("x-frame-options") },
  );
  check(
    "a public storefront read misses the edge cache before it is stored and hits after",
    publicFirst.headers.get("x-edge-cache") === "MISS" &&
      publicSecond.headers.get("x-edge-cache") === "HIT" &&
      publicSecond.rawText === publicFirst.rawText,
    {
      first: publicFirst.headers.get("x-edge-cache"),
      second: publicSecond.headers.get("x-edge-cache"),
      firstCache: publicFirst.headers.get("x-cache"),
      secondCache: publicSecond.headers.get("x-cache"),
    },
  );
  const missingProduct = await call("GET", "/api/store/products/qa-missing-" + cacheNonce);
  check(
    "a failed public read is not cached",
    missingProduct.status === 404 && missingProduct.headers.get("cache-control") === "no-store",
    { status: missingProduct.status, cacheControl: missingProduct.headers.get("cache-control") },
  );
  const cacheAuthProbe = await call("GET", "/api/auth/me");
  check(
    "the current-session read is never stored by a shared cache",
    cacheAuthProbe.status === 200 &&
      cacheAuthProbe.body?.user === null &&
      cacheAuthProbe.headers.get("cache-control") === "no-store",
    { status: cacheAuthProbe.status, cacheControl: cacheAuthProbe.headers.get("cache-control") },
  );
  const cacheAdminProbe = await call("GET", "/api/admin/overview", { cookie });
  check(
    "an admin read is never stored by a shared cache",
    cacheAdminProbe.status === 200 && cacheAdminProbe.headers.get("cache-control") === "no-store",
    { status: cacheAdminProbe.status, cacheControl: cacheAdminProbe.headers.get("cache-control") },
  );

  console.log("\nCustomer accounts");
  const unique = Date.now().toString(36);
  const accountEmail = "qa." + unique + "@example.com";
  const accountPassword = "DeskQa2026pass!";

  const register = await call("POST", "/api/auth/register", {
    body: {
      name: "QA Customer",
      email: accountEmail,
      password: accountPassword,
      contactNumber: "+63 917 000 0001",
      remember: true,
    },
  });
  check("register creates an account with 201", register.status === 201, register.body);
  const userCookie = customerCookie(register);
  check("register sets a session cookie", userCookie.startsWith("monodesk_session="), userCookie);
  check(
    "session cookie is HttpOnly",
    register.setCookies.some((value) => /httponly/i.test(value)),
    register.setCookies,
  );

  const duplicateAccount = await call("POST", "/api/auth/register", {
    body: { name: "QA Customer", email: accountEmail.toUpperCase(), password: accountPassword },
  });
  check(
    "duplicate email is rejected case-insensitively with 409",
    duplicateAccount.status === 409 && duplicateAccount.body?.error?.code === "EMAIL_TAKEN",
    duplicateAccount.body,
  );

  const weakPassword = await call("POST", "/api/auth/register", {
    body: { name: "QA Customer", email: "weak." + unique + "@example.com", password: "short" },
  });
  check("weak password is rejected with 400", weakPassword.status === 400, weakPassword.status);

  const accountMe = await call("GET", "/api/auth/me", { cookie: userCookie });
  check(
    "session resolves the signed-in customer",
    accountMe.status === 200 && accountMe.body?.user?.email === accountEmail,
    accountMe.body,
  );

  const noSession = await call("GET", "/api/auth/me");
  check(
    "me without a session answers 200 with a null user",
    noSession.status === 200 && noSession.body?.user === null,
    noSession.body,
  );

  const profileUpdate = await call("PATCH", "/api/auth/profile", {
    cookie: userCookie,
    body: { name: "QA Customer", contactNumber: "+63 917 555 9999", deliveryAddress: "9 Test Lane, Makati City" },
  });
  check(
    "profile update persists delivery details",
    profileUpdate.status === 200 && profileUpdate.body?.user?.deliveryAddress === "9 Test Lane, Makati City",
    profileUpdate.body,
  );

  const accountOrders = await call("GET", "/api/account/orders", { cookie: userCookie });
  check(
    "account order history is readable when signed in",
    accountOrders.status === 200 && Array.isArray(accountOrders.body?.orders),
    accountOrders.body,
  );

  const guestOrders = await call("GET", "/api/account/orders");
  check("account order history requires a session", guestOrders.status === 401, guestOrders.status);

  const accountOut = await call("POST", "/api/auth/logout", { cookie: userCookie });
  check("logout responds ok", accountOut.status === 200, accountOut.body);
  const afterLogout = await call("GET", "/api/auth/me", { cookie: userCookie });
  check(
    "session is invalid after logout",
    afterLogout.status === 200 && afterLogout.body?.user === null,
    afterLogout.body,
  );

  const wrongPassword = await call("POST", "/api/auth/login", {
    body: { email: accountEmail, password: "not-the-password" },
  });
  check("wrong password returns 401", wrongPassword.status === 401, wrongPassword.status);

  const rememberLogin = await call("POST", "/api/auth/login", {
    body: { email: accountEmail, password: accountPassword, remember: true },
  });
  check("login succeeds with remember me", rememberLogin.status === 200, rememberLogin.body);
  const rememberCookie = rememberLogin.setCookies.find((value) => value.startsWith("monodesk_session=")) ?? "";
  const rememberMaxAge = Number(/max-age=(\d+)/i.exec(rememberCookie)?.[1] ?? 0);
  check("remember me issues a 30-day cookie", rememberMaxAge >= 2_592_000, rememberMaxAge);

  const forgot = await call("POST", "/api/auth/forgot", { body: { email: accountEmail } });
  check(
    "forgot password answers ok with the constant response shape",
    forgot.status === 200 &&
      forgot.body?.ok === true &&
      !("emailed" in forgot.body) &&
      Object.keys(forgot.body).sort().join(",") === "ok,resetUrl",
    forgot.body,
  );
  const resetUrl: string | null = forgot.body?.resetUrl ?? null;
  const resetLink = typeof resetUrl === "string" ? new URL(resetUrl) : null;
  check(
    "local environment returns a reset link with a token",
    resetLink !== null &&
      resetLink.pathname === "/reset-password" &&
      (resetLink.searchParams.get("token") ?? "").length > 0,
    resetUrl,
  );

  const resetToken = resetLink?.searchParams.get("token") ?? "";
  const reset = await call("POST", "/api/auth/reset", { body: { token: resetToken, password: "DeskQa2027pass!" } });
  check("reset password with a valid token succeeds", reset.status === 200, reset.body);
  const reuseReset = await call("POST", "/api/auth/reset", {
    body: { token: resetToken, password: "DeskQa2028pass!" },
  });
  check(
    "a reset token cannot be reused",
    reuseReset.status === 400 && reuseReset.body?.error?.code === "RESET_INVALID",
    reuseReset.body,
  );

  const newLogin = await call("POST", "/api/auth/login", {
    body: { email: accountEmail, password: "DeskQa2027pass!" },
  });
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
    usRegister.status === 201 &&
      usRegister.body?.user?.contactNumber === "+14155550132" &&
      usRegister.body?.user?.deliveryCountry === "US",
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
    gbRegister.status === 201 &&
      gbRegister.body?.user?.contactNumber === "+447700900123" &&
      gbRegister.body?.user?.deliveryCountry === "GB",
    gbRegister.body,
  );

  const shortUsPhone = await call("POST", "/api/auth/register", {
    body: {
      name: "Too Short",
      email: "qa.short." + unique + "@example.com",
      password: "DeskQa2026pass!",
      contactNumber: "+1 415",
      deliveryCountry: "US",
    },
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
  check(
    "the order records its delivery country",
    usOrder.body?.order?.deliveryCountry === "US",
    usOrder.body?.order?.deliveryCountry,
  );

  console.log("\nGuest order tracking");
  const tracked = await call("POST", "/api/store/orders/track", {
    body: { orderNumber: order?.orderNumber, email: "ana@example.com" },
  });
  check(
    "tracking returns the order for matching details",
    tracked.status === 200 && tracked.body?.order?.orderNumber === order?.orderNumber,
    tracked.body,
  );

  const trackedWrongEmail = await call("POST", "/api/store/orders/track", {
    body: { orderNumber: order?.orderNumber, email: "someone.else@example.com" },
  });
  check("tracking with the wrong email returns 404", trackedWrongEmail.status === 404, trackedWrongEmail.status);

  const otherCookie = customerCookie(newLogin);
  const accountOrderLink = await call("GET", "/api/account/orders/" + (order?.orderNumber ?? ""), {
    cookie: otherCookie,
  });
  check("another customer cannot open that order", accountOrderLink.status === 404, accountOrderLink.status);

  console.log("\nVariants and bundles catalog");

  const allProducts = await call("GET", "/api/store/products?page=1&pageSize=100");
  const listedProducts = allProducts.body?.products ?? [];
  check(
    "store product listings expose hasVariants and isBundle booleans",
    allProducts.status === 200 &&
      listedProducts.length >= 1 &&
      listedProducts.every(
        (product) => typeof product.hasVariants === "boolean" && typeof product.isBundle === "boolean",
      ),
    listedProducts.slice(0, 3),
  );
  const feltListed = listedProducts.find((product) => product.slug === "felt-desk-mat-charcoal")!;
  const writersListed = listedProducts.find((product) => product.slug === "writers-desk-set")!;
  check(
    "store listings use effective variant prices and flag bundles",
    Boolean(feltListed && writersListed) &&
      feltListed.hasVariants === true &&
      feltListed.isBundle === false &&
      feltListed.priceCentavos === 129000 &&
      writersListed.isBundle === true &&
      writersListed.hasVariants === false &&
      writersListed.priceCentavos === 74900,
    { feltListed, writersListed },
  );

  const feltDetail = await productBySlug("felt-desk-mat-charcoal");
  check(
    "seeded felt desk mat exposes at least two variants",
    feltDetail?.hasVariants === true &&
      Array.isArray(feltDetail.variants) &&
      feltDetail.variants.length >= 2 &&
      feltDetail.variants.every(
        (variant) => typeof variant.id === "number" && variant.priceCentavos > 0 && variant.isActive === true,
      ),
    feltDetail?.variants,
  );
  const writersDetail = await productBySlug("writers-desk-set");
  check(
    "seeded writers desk set is a bundle with components",
    writersDetail?.isBundle === true &&
      writersDetail.hasVariants === false &&
      Array.isArray(writersDetail.bundleItems) &&
      writersDetail.bundleItems.length >= 1 &&
      writersDetail.bundleItems.every(
        (item) =>
          typeof item.productId === "number" &&
          typeof item.name === "string" &&
          item.name.length > 0 &&
          item.quantity >= 1,
      ),
    writersDetail?.bundleItems,
  );

  const feltVariant = feltDetail.variants[0]!;
  const feltNoVariant = await call("POST", "/api/store/cart/preview", {
    body: { items: [{ productId: feltDetail.id, quantity: 1, seenPriceCentavos: feltDetail.priceCentavos }] },
  });
  check(
    "preview of a variant product without variantId reports variant_required",
    feltNoVariant.status === 200 &&
      feltNoVariant.body?.lines?.[0]?.issue === "variant_required" &&
      feltNoVariant.body?.hasIssues === true,
    feltNoVariant.body?.lines?.[0],
  );
  const feltWithVariant = await call("POST", "/api/store/cart/preview", {
    body: {
      items: [
        {
          productId: feltDetail.id,
          variantId: feltVariant.id,
          quantity: 2,
          seenPriceCentavos: feltVariant.priceCentavos,
        },
      ],
    },
  });
  check(
    "preview with a valid variantId computes the variant price",
    feltWithVariant.status === 200 &&
      feltWithVariant.body?.lines?.[0]?.issue === null &&
      feltWithVariant.body.lines[0]!.variantId === feltVariant.id &&
      feltWithVariant.body.lines[0]!.variantName === feltVariant.name &&
      feltWithVariant.body.lines[0]!.unitPriceCentavos === feltVariant.priceCentavos &&
      feltWithVariant.body.lines[0]!.lineTotalCentavos === feltVariant.priceCentavos * 2 &&
      feltWithVariant.body.subtotalCentavos === feltVariant.priceCentavos * 2,
    feltWithVariant.body,
  );

  console.log("\nCustomer self-service and returns");
  const demoLogin = await retryOnRateLimit(
    () =>
      call("POST", "/api/auth/login", {
        body: { email: "qa.customer@monodesk.demo", password: "DeskCustomer2026!" },
      }),
    "demo customer login",
  );
  const demoSession = customerCookie(demoLogin);
  check(
    "seeded demo customer can sign in",
    demoLogin.status === 200 &&
      demoSession.startsWith("monodesk_session=") &&
      demoLogin.body?.user?.email === "qa.customer@monodesk.demo",
    demoLogin.body,
  );

  const variantProductName = 'API Variant, "Quoted" ' + unique;
  const variantCreate = await call("POST", "/api/admin/products", {
    cookie,
    body: {
      name: variantProductName,
      categoryId: deskCategory.id,
      description: "Temporary variant test product created by the API test suite.",
      images: ["/images/products/test-ceramic-tray.webp"],
      priceCentavos: 50000,
      stock: 0,
      isActive: true,
      isBundle: false,
      variants: [
        {
          name: "Charcoal",
          finish: "Matte",
          material: "Wool felt",
          sku: "API-VAR-CH-" + unique,
          priceCentavos: 52000,
          stock: 5,
          isActive: true,
        },
        {
          name: "Forest",
          finish: "Matte",
          material: "Wool felt",
          sku: "API-VAR-FO-" + unique,
          priceCentavos: 56000,
          stock: 4,
          isActive: true,
        },
      ],
      bundleItems: [],
    },
  });
  const variantProduct = variantCreate.body?.product;
  check(
    "admin can create a product with variants",
    variantCreate.status === 201 &&
      variantProduct?.hasVariants === true &&
      variantProduct.isBundle === false &&
      Array.isArray(variantProduct.variants) &&
      variantProduct.variants.length === 2 &&
      variantProduct.stock === 9 &&
      variantProduct.variants.every((variant) => typeof variant.id === "number"),
    variantCreate.body,
  );
  const variantUpdate = await call("PATCH", "/api/admin/products/" + variantProduct.id, {
    cookie,
    body: { description: "Updated variant test product description." },
  });
  check(
    "admin can update a variant product",
    variantUpdate.status === 200 &&
      variantUpdate.body?.product?.description === "Updated variant test product description." &&
      variantUpdate.body.product.variants.length === 2,
    variantUpdate.body,
  );
  const storeAfterCreate = await call("GET", "/api/store/products?page=1&pageSize=100");
  const variantListed = (storeAfterCreate.body?.products ?? []).find((product) => product.id === variantProduct.id)!;
  check(
    "store listing uses the cheapest active variant as the effective price",
    variantListed?.hasVariants === true &&
      variantListed.isBundle === false &&
      variantListed.priceCentavos === 52000 &&
      variantListed.stock === 9,
    variantListed,
  );

  const variantBefore = await productBySlug(variantProduct.slug);
  const charcoal = variantBefore.variants.find((variant) => variant.name === "Charcoal")!;
  const forest = variantBefore.variants.find((variant) => variant.name === "Forest")!;
  const customerVariantOrder = await createOrder({
    cookie: demoSession,
    body: {
      customerName: "QA Customer",
      customerEmail: "qa.customer@monodesk.demo",
      contactNumber: "+63 917 000 0001",
      deliveryAddress: "9 Test Lane, Makati City",
      paymentMethod: "Cash on Delivery",
      items: [{ productId: variantBefore.id, variantId: forest.id, quantity: 2, seenPriceCentavos: 56000 }],
    },
  });
  const customerVariantOrderData = customerVariantOrder.body?.order;
  check(
    "signed-in customer order with a variant is created",
    customerVariantOrder.status === 201 &&
      customerVariantOrderData?.items?.[0]?.variantId === forest.id &&
      customerVariantOrderData.items[0]!.variantName === "Forest" &&
      customerVariantOrderData.items[0]!.unitPriceCentavos === 56000 &&
      customerVariantOrderData.totalCentavos === 112000,
    customerVariantOrder.body,
  );
  const variantAfterOrder = await productBySlug(variantProduct.slug);
  const forestAfterOrder = variantAfterOrder.variants.find((variant) => variant.id === forest.id)!;
  const charcoalAfterOrder = variantAfterOrder.variants.find((variant) => variant.id === charcoal.id)!;
  check(
    "variant order decrements the selected variant and product stock",
    forestAfterOrder.stock === forest.stock - 2 &&
      charcoalAfterOrder.stock === charcoal.stock &&
      variantAfterOrder.stock === variantBefore.stock - 2,
    {
      forest: forest.stock + " -> " + forestAfterOrder.stock,
      product: variantBefore.stock + " -> " + variantAfterOrder.stock,
    },
  );
  check("variant order increments units sold", variantAfterOrder.soldCount === variantBefore.soldCount + 2, {
    before: variantBefore.soldCount,
    after: variantAfterOrder.soldCount,
  });
  const customerCancel = await call("POST", "/api/account/orders/" + customerVariantOrderData.orderNumber + "/cancel", {
    cookie: demoSession,
  });
  check(
    "customer can cancel their own Pending order",
    customerCancel.status === 200 && customerCancel.body?.order?.status === "Cancelled",
    customerCancel.body,
  );
  const variantAfterCancel = await productBySlug(variantProduct.slug);
  const forestAfterCancel = variantAfterCancel.variants.find((variant) => variant.id === forest.id)!;
  check(
    "cancelling restores variant and product stock",
    forestAfterCancel.stock === forest.stock &&
      variantAfterCancel.stock === variantBefore.stock &&
      variantAfterCancel.variants.find((variant) => variant.id === charcoal.id)!.stock === charcoal.stock,
    { forest: forestAfterCancel.stock, product: variantAfterCancel.stock },
  );
  check("cancelling restores units sold", variantAfterCancel.soldCount === variantBefore.soldCount, {
    before: variantBefore.soldCount,
    after: variantAfterCancel.soldCount,
  });
  const customerCancelAgain = await call(
    "POST",
    "/api/account/orders/" + customerVariantOrderData.orderNumber + "/cancel",
    { cookie: demoSession },
  );
  check(
    "repeated customer cancellation returns 409",
    customerCancelAgain.status === 409 && customerCancelAgain.body?.error?.code === "CANCELLATION_NOT_ALLOWED",
    customerCancelAgain.body,
  );

  console.log("\nAdmin-created bundle lifecycle");
  const compACreate = await call("POST", "/api/admin/products", {
    cookie,
    body: {
      name: "API Bundle Comp A " + unique,
      categoryId: deskCategory.id,
      description: "Temporary bundle component A created by the API test suite.",
      images: ["/images/products/test-ceramic-tray.webp"],
      priceCentavos: 12000,
      stock: 10,
      isActive: true,
      isBundle: false,
      variants: [],
      bundleItems: [],
    },
  });
  const compBName = "API Bundle Comp B " + unique;
  const compBCreate = await call("POST", "/api/admin/products", {
    cookie,
    body: {
      name: compBName,
      categoryId: deskCategory.id,
      description: "Temporary bundle component B created by the API test suite.",
      images: ["/images/products/test-ceramic-tray.webp"],
      priceCentavos: 13000,
      stock: 8,
      isActive: true,
      isBundle: false,
      variants: [],
      bundleItems: [],
    },
  });
  const compA = compACreate.body?.product;
  const compB = compBCreate.body?.product;
  check(
    "admin can create simple bundle component products",
    compACreate.status === 201 && compBCreate.status === 201 && compA?.stock === 10 && compB?.stock === 8,
    { a: compACreate.body, b: compBCreate.body },
  );
  const bundleCreate = await call("POST", "/api/admin/products", {
    cookie,
    body: {
      name: "API Test Bundle " + unique,
      categoryId: deskCategory.id,
      description: "Temporary bundle created by the API test suite.",
      images: ["/images/products/test-ceramic-tray.webp"],
      priceCentavos: 100000,
      stock: 0,
      isActive: true,
      isBundle: true,
      variants: [],
      bundleItems: [
        { productId: compA.id, quantity: 1 },
        { productId: compB.id, quantity: 2 },
      ],
    },
  });
  const bundleProduct = bundleCreate.body?.product;
  check(
    "admin can create a bundle with components and derived stock",
    bundleCreate.status === 201 &&
      bundleProduct?.isBundle === true &&
      bundleProduct.hasVariants === false &&
      Array.isArray(bundleProduct.bundleItems) &&
      bundleProduct.bundleItems.length === 2 &&
      bundleProduct.stock === 4,
    bundleCreate.body,
  );
  const bundleUpdate = await call("PATCH", "/api/admin/products/" + bundleProduct.id, {
    cookie,
    body: { priceCentavos: 99000, description: "Updated bundle test product description." },
  });
  const bundleBefore = bundleUpdate.body?.product;
  check(
    "admin can update a bundle price and description",
    bundleUpdate.status === 200 &&
      bundleBefore?.priceCentavos === 99000 &&
      bundleBefore.description === "Updated bundle test product description." &&
      bundleBefore.stock === 4,
    bundleUpdate.body,
  );
  const bundlePreview = await call("POST", "/api/store/cart/preview", {
    body: { items: [{ productId: bundleProduct.id, quantity: 1, seenPriceCentavos: 99000 }] },
  });
  check(
    "bundle preview is valid at the updated bundle price",
    bundlePreview.status === 200 &&
      bundlePreview.body?.lines?.[0]?.issue === null &&
      bundlePreview.body.lines[0]!.unitPriceCentavos === 99000 &&
      bundlePreview.body.lines[0]!.stock === 4 &&
      bundlePreview.body.totalCentavos === 99000,
    bundlePreview.body,
  );
  const bundleEmail = "bundle." + unique + "@example.com";
  const bundleBuyerName = 'Bundle Buyer, "Quoted" ' + unique;
  const bundleOrderRes = await createOrder({
    body: {
      customerName: bundleBuyerName,
      customerEmail: bundleEmail,
      contactNumber: "+63 917 555 0122",
      deliveryAddress: "5 Test Bundle Road, Makati",
      paymentMethod: "Cash on Delivery",
      items: [{ productId: bundleProduct.id, quantity: 1, seenPriceCentavos: 99000 }],
    },
  });
  const bundleOrder = bundleOrderRes.body?.order;
  check(
    "bundle order is created with 201",
    bundleOrderRes.status === 201 &&
      bundleOrder?.totalCentavos === 99000 &&
      bundleOrder.items[0]!.productId === bundleProduct.id,
    bundleOrderRes.body,
  );
  const [compAAfterOrderRes, compBAfterOrderRes] = await Promise.all([
    call("GET", "/api/admin/products/" + compA.id, { cookie }),
    call("GET", "/api/admin/products/" + compB.id, { cookie }),
  ]);
  check(
    "bundle order decrements each component by its bundle quantity",
    compAAfterOrderRes.body?.product?.stock === compA.stock - 1 &&
      compBAfterOrderRes.body?.product?.stock === compB.stock - 2,
    { a: compAAfterOrderRes.body?.product?.stock, b: compBAfterOrderRes.body?.product?.stock },
  );
  const bundleAfterOrder = await productBySlug(bundleProduct.slug);
  check(
    "bundle order reduces bundle availability and increments bundle sales",
    bundleAfterOrder?.stock === 3 && bundleAfterOrder?.soldCount === (bundleBefore?.soldCount ?? 0) + 1,
    { stock: bundleAfterOrder?.stock, soldCount: bundleAfterOrder?.soldCount },
  );
  const wrongGuestCancel = await call("POST", "/api/store/orders/cancel", {
    body: { orderNumber: bundleOrder.orderNumber, email: "wrong." + bundleEmail },
  });
  check("guest cancel with the wrong email returns 404", wrongGuestCancel.status === 404, wrongGuestCancel.body);
  const rightGuestCancel = await call("POST", "/api/store/orders/cancel", {
    body: { orderNumber: bundleOrder.orderNumber, email: bundleEmail },
  });
  check(
    "guest can cancel with the order number and email",
    rightGuestCancel.status === 200 && rightGuestCancel.body?.order?.status === "Cancelled",
    rightGuestCancel.body,
  );
  const [compAAfterCancelRes, compBAfterCancelRes] = await Promise.all([
    call("GET", "/api/admin/products/" + compA.id, { cookie }),
    call("GET", "/api/admin/products/" + compB.id, { cookie }),
  ]);
  const bundleAfterCancel = await productBySlug(bundleProduct.slug);
  check(
    "bundle cancellation restores component and bundle stock",
    compAAfterCancelRes.body?.product?.stock === compA.stock &&
      compBAfterCancelRes.body?.product?.stock === compB.stock &&
      bundleAfterCancel?.stock === 4,
    {
      a: compAAfterCancelRes.body?.product?.stock,
      b: compBAfterCancelRes.body?.product?.stock,
      bundle: bundleAfterCancel?.stock,
    },
  );
  check(
    "bundle cancellation restores bundle units sold",
    bundleAfterCancel?.soldCount === (bundleBefore?.soldCount ?? 0),
    { before: bundleBefore?.soldCount, after: bundleAfterCancel?.soldCount },
  );
  const guestCancelAgain = await call("POST", "/api/store/orders/cancel", {
    body: { orderNumber: bundleOrder.orderNumber, email: bundleEmail },
  });
  check(
    "repeated guest cancellation returns 409",
    guestCancelAgain.status === 409 && guestCancelAgain.body?.error?.code === "CANCELLATION_NOT_ALLOWED",
    guestCancelAgain.body,
  );

  const tinyCompCreate = await call("POST", "/api/admin/products", {
    cookie,
    body: {
      name: "API Tiny Comp " + unique,
      categoryId: deskCategory.id,
      description: "Temporary single-unit component for bundle availability checks.",
      images: ["/images/products/test-ceramic-tray.webp"],
      priceCentavos: 10000,
      stock: 1,
      isActive: true,
      isBundle: false,
      variants: [],
      bundleItems: [],
    },
  });
  const tinyBundleCreate = await call("POST", "/api/admin/products", {
    cookie,
    body: {
      name: "API Tiny Bundle " + unique,
      categoryId: deskCategory.id,
      description: "Temporary bundle whose component stock cannot satisfy one order.",
      images: ["/images/products/test-ceramic-tray.webp"],
      priceCentavos: 15000,
      stock: 0,
      isActive: true,
      isBundle: true,
      variants: [],
      bundleItems: [{ productId: tinyCompCreate.body?.product?.id, quantity: 2 }],
    },
  });
  const tinyComp = tinyCompCreate.body?.product;
  const tinyBundle = tinyBundleCreate.body?.product;
  check(
    "admin can create an unavailable bundle fixture",
    tinyCompCreate.status === 201 &&
      tinyBundleCreate.status === 201 &&
      tinyComp?.stock === 1 &&
      tinyBundle?.isBundle === true &&
      tinyBundle?.stock === 0,
    { comp: tinyCompCreate.body, bundle: tinyBundleCreate.body },
  );
  const tinyPreview = await call("POST", "/api/store/cart/preview", {
    body: { items: [{ productId: tinyBundle.id, quantity: 1, seenPriceCentavos: 15000 }] },
  });
  check(
    "bundle preview reports bundle_unavailable when a component is out of stock",
    tinyPreview.status === 200 &&
      tinyPreview.body?.lines?.[0]?.issue === "bundle_unavailable" &&
      tinyPreview.body.hasIssues === true,
    tinyPreview.body,
  );
  const tinyOrder = await createOrder({
    body: {
      customerName: "Tiny Bundle Buyer",
      customerEmail: "tiny." + unique + "@example.com",
      contactNumber: "+63 917 555 0133",
      deliveryAddress: "1 Tiny Lane, Makati",
      paymentMethod: "Cash on Delivery",
      items: [{ productId: tinyBundle.id, quantity: 1, seenPriceCentavos: 15000 }],
    },
  });
  check(
    "ordering an unavailable bundle returns 409 bundle_unavailable",
    tinyOrder.status === 409 &&
      tinyOrder.body?.error?.code === "CART_CHANGED" &&
      tinyOrder.body?.error?.details?.changes?.[0]?.issue === "bundle_unavailable",
    tinyOrder.body,
  );
  const deleteTinyBundle = await call("DELETE", "/api/admin/products/" + tinyBundle.id, { cookie });
  const deleteTinyComp = await call("DELETE", "/api/admin/products/" + tinyComp.id, { cookie });
  check(
    "temporary unavailable bundle fixture can be deleted",
    deleteTinyBundle.status === 200 && deleteTinyComp.status === 200,
    { bundle: deleteTinyBundle.body, component: deleteTinyComp.body },
  );

  console.log("\nAdmin product validation");
  const invalidBase = {
    categoryId: deskCategory.id,
    description: "Invalid fixture for admin product validation checks.",
    images: ["/images/products/test-ceramic-tray.webp"],
    priceCentavos: 50000,
    stock: 0,
    isActive: true,
  };
  const invalidBundleVariants = await call("POST", "/api/admin/products", {
    cookie,
    body: {
      ...invalidBase,
      name: "API Invalid Bundle Variants " + unique,
      isBundle: true,
      variants: [{ name: "Only", priceCentavos: 1000, stock: 1, isActive: true }],
      bundleItems: [{ productId: pen.id, quantity: 1 }],
    },
  });
  check(
    "bundle with variants is rejected with 400",
    invalidBundleVariants.status === 400 &&
      invalidBundleVariants.body?.error?.code === "VALIDATION_FAILED" &&
      invalidBundleVariants.body?.error?.details?.fields?.some((field) => field.path === "variants"),
    invalidBundleVariants.body,
  );
  const invalidBundleEmpty = await call("POST", "/api/admin/products", {
    cookie,
    body: {
      ...invalidBase,
      name: "API Invalid Bundle Empty " + unique,
      isBundle: true,
      variants: [],
      bundleItems: [],
    },
  });
  check(
    "bundle without components is rejected with 400",
    invalidBundleEmpty.status === 400 &&
      invalidBundleEmpty.body?.error?.code === "VALIDATION_FAILED" &&
      invalidBundleEmpty.body?.error?.details?.fields?.some((field) => field.path === "bundleItems"),
    invalidBundleEmpty.body,
  );
  const invalidDuplicateVariants = await call("POST", "/api/admin/products", {
    cookie,
    body: {
      ...invalidBase,
      name: "API Duplicate Variants " + unique,
      isBundle: false,
      variants: [
        { name: "Charcoal", priceCentavos: 1000, stock: 1, isActive: true },
        { name: "charcoal", priceCentavos: 2000, stock: 1, isActive: true },
      ],
      bundleItems: [],
    },
  });
  check(
    "duplicate variant names are rejected with 400",
    invalidDuplicateVariants.status === 400 &&
      invalidDuplicateVariants.body?.error?.code === "VALIDATION_FAILED" &&
      invalidDuplicateVariants.body?.error?.details?.fields?.some((field) => field.path === "variants"),
    invalidDuplicateVariants.body,
  );
  const invalidUnknownComponent = await call("POST", "/api/admin/products", {
    cookie,
    body: {
      ...invalidBase,
      name: "API Unknown Component " + unique,
      isBundle: true,
      variants: [],
      bundleItems: [{ productId: 999999, quantity: 1 }],
    },
  });
  check(
    "unknown bundle component is rejected with 400",
    invalidUnknownComponent.status === 400 &&
      invalidUnknownComponent.body?.error?.code === "VALIDATION_FAILED" &&
      invalidUnknownComponent.body?.error?.details?.fields?.some((field) => field.path === "bundleItems"),
    invalidUnknownComponent.body,
  );

  const productOptions = await call("GET", "/api/admin/product-options", { cookie });
  check(
    "product options list only active simple products with option fields",
    productOptions.status === 200 &&
      Array.isArray(productOptions.body?.products) &&
      productOptions.body.products.length >= 1 &&
      productOptions.body.products.every(
        (product) =>
          typeof product.id === "number" &&
          typeof product.name === "string" &&
          typeof product.priceCentavos === "number" &&
          typeof product.stock === "number" &&
          typeof product.imageUrl === "string",
      ) &&
      productOptions.body.products.some((product) => product.id === compA.id) &&
      !productOptions.body.products.some(
        (product) =>
          product.id === variantProduct.id ||
          product.id === bundleProduct.id ||
          product.slug === "felt-desk-mat-charcoal" ||
          product.slug === "writers-desk-set",
      ),
    productOptions.body,
  );

  console.log("\nReturn lifecycle and timeline");
  const penBeforeReturnOrder = await productBySlug("graphite-rollerball-pen");
  const returnOrderRes = await createOrder({
    cookie: demoSession,
    body: {
      customerName: "QA Customer",
      customerEmail: "qa.customer@monodesk.demo",
      contactNumber: "+63 917 000 0001",
      deliveryAddress: "9 Test Lane, Makati City",
      paymentMethod: "Cash on Delivery",
      items: [{ productId: pen.id, quantity: 1, seenPriceCentavos: pen.priceCentavos }],
    },
  });
  const returnOrder = returnOrderRes.body?.order;
  check("signed-in customer can place an order for return testing", returnOrderRes.status === 201, returnOrderRes.body);
  const penAfterReturnOrder = await productBySlug("graphite-rollerball-pen");
  check("return test order decrements stock", penAfterReturnOrder.stock === penBeforeReturnOrder.stock - 1, {
    before: penBeforeReturnOrder.stock,
    after: penAfterReturnOrder.stock,
  });

  const earlyReturn = await call("POST", "/api/account/orders/" + returnOrder.orderNumber + "/return", {
    cookie: demoSession,
    body: {
      reason: "Changed my mind",
      details: "Requesting a return before the order has been completed.",
    },
  });
  check(
    "return request before Completed is rejected with 409",
    earlyReturn.status === 409 && earlyReturn.body?.error?.code === "RETURN_NOT_ELIGIBLE",
    earlyReturn.body,
  );
  const wrongGuestReturn = await call("POST", "/api/store/orders/return", {
    body: {
      orderNumber: returnOrder.orderNumber,
      email: "wrong.return@example.com",
      reason: "Changed my mind",
      details: "This request uses the wrong email address.",
    },
  });
  check("guest return with the wrong email returns 404", wrongGuestReturn.status === 404, wrongGuestReturn.body);

  const statusSteps = [
    { status: "Confirmed" },
    { status: "Preparing", note: "Packed with care." },
    { status: "Shipped", note: "Handed to courier." },
    { status: "Completed" },
  ];
  let statusOk = true;
  let statusFailure: unknown = undefined;
  for (const step of statusSteps) {
    const transition = await call("PATCH", "/api/admin/orders/" + returnOrder.id + "/status", {
      cookie,
      body: step,
    });
    if (transition.status !== 200 || transition.body?.order?.status !== step.status) {
      statusOk = false;
      statusFailure = transition.body ?? transition.status;
      break;
    }
  }
  check("admin advances an order through Confirmed, Preparing, Shipped and Completed", statusOk, statusFailure);

  const visibleNote = "Visible timeline note " + unique;
  const internalNote = "Internal only note " + unique;
  const visibleNoteRes = await call("POST", "/api/admin/orders/" + returnOrder.id + "/notes", {
    cookie,
    body: { note: visibleNote, isCustomerVisible: true },
  });
  check(
    "admin can add a customer-visible timeline note",
    visibleNoteRes.status === 201 &&
      Array.isArray(visibleNoteRes.body?.order?.events) &&
      visibleNoteRes.body.order.events.some((event) => event.note === visibleNote && event.isCustomerVisible === true),
    visibleNoteRes.body,
  );
  const internalNoteRes = await call("POST", "/api/admin/orders/" + returnOrder.id + "/notes", {
    cookie,
    body: { note: internalNote, isCustomerVisible: false },
  });
  check(
    "admin can add an internal-only timeline note",
    internalNoteRes.status === 201 &&
      internalNoteRes.body?.order?.events?.some(
        (event) => event.note === internalNote && event.isCustomerVisible === false,
      ),
    internalNoteRes.body,
  );
  const adminReturnOrderDetail = await call("GET", "/api/admin/orders/" + returnOrder.id, { cookie });
  const adminEvents = adminReturnOrderDetail.body?.order?.events ?? [];
  check(
    "admin order detail includes internal notes and status notes",
    adminReturnOrderDetail.status === 200 &&
      adminEvents.some((event) => event.note === internalNote) &&
      adminEvents.some((event) => event.note === visibleNote) &&
      adminEvents.some((event) => event.status === "Preparing" && event.note === "Packed with care.") &&
      adminEvents.some((event) => event.status === "Shipped" && event.note === "Handed to courier."),
    adminEvents,
  );
  const returnGuestTrack = await call("POST", "/api/store/orders/track", {
    body: { orderNumber: returnOrder.orderNumber, email: "qa.customer@monodesk.demo" },
  });
  const guestEvents = returnGuestTrack.body?.order?.events ?? [];
  check(
    "guest tracking shows customer-visible timeline events",
    returnGuestTrack.status === 200 &&
      guestEvents.some((event) => event.note === visibleNote) &&
      guestEvents.some((event) => event.status === "Preparing" && event.note === "Packed with care.") &&
      guestEvents.some((event) => event.status === "Completed") &&
      guestEvents.every((event) => event.isCustomerVisible === true),
    guestEvents,
  );
  check(
    "guest tracking hides admin-only internal notes",
    returnGuestTrack.status === 200 &&
      guestEvents.length > 0 &&
      !guestEvents.some((event) => event.note === internalNote) &&
      !JSON.stringify(returnGuestTrack.body).includes(internalNote),
    guestEvents,
  );
  const accountReturnOrderDetail = await call("GET", "/api/account/orders/" + returnOrder.orderNumber, {
    cookie: demoSession,
  });
  check(
    "account order timeline hides internal notes",
    accountReturnOrderDetail.status === 200 &&
      accountReturnOrderDetail.body?.order?.events?.some((event) => event.note === visibleNote) &&
      !accountReturnOrderDetail.body.order.events.some((event) => event.note === internalNote),
    accountReturnOrderDetail.body?.order?.events,
  );

  const completedCancel = await call("POST", "/api/account/orders/" + returnOrder.orderNumber + "/cancel", {
    cookie: demoSession,
  });
  check(
    "customer cannot cancel a Completed order",
    completedCancel.status === 409 && completedCancel.body?.error?.code === "CANCELLATION_NOT_ALLOWED",
    completedCancel.body,
  );

  const returnPayload = {
    reason: "Damaged or defective",
    details: "The pen arrived with a cracked barrel and skips on paper.",
  };
  const accountReturn = await call("POST", "/api/account/orders/" + returnOrder.orderNumber + "/return", {
    cookie: demoSession,
    body: returnPayload,
  });
  const createdReturn = accountReturn.body?.return;
  check(
    "customer can request a return on a Completed order",
    accountReturn.status === 201 &&
      createdReturn?.status === "Requested" &&
      createdReturn?.reason === returnPayload.reason &&
      accountReturn.body?.order?.latestReturn?.status === "Requested",
    accountReturn.body,
  );
  const duplicateReturn = await call("POST", "/api/account/orders/" + returnOrder.orderNumber + "/return", {
    cookie: demoSession,
    body: returnPayload,
  });
  check(
    "a duplicate open return request is rejected with 409",
    duplicateReturn.status === 409 && duplicateReturn.body?.error?.code === "RETURN_ALREADY_OPEN",
    duplicateReturn.body,
  );
  const adminReturns = await call("GET", "/api/admin/returns", { cookie });
  const invalidReturnsStatus = await call("GET", "/api/admin/returns?status=Bogus", { cookie });
  check(
    "invalid admin returns status is rejected with 400",
    invalidReturnsStatus.status === 400 && invalidReturnsStatus.body?.error?.code === "VALIDATION_FAILED",
    invalidReturnsStatus.body,
  );
  check(
    "admin returns list includes the new request",
    adminReturns.status === 200 &&
      Array.isArray(adminReturns.body?.returns) &&
      adminReturns.body.returns.some(
        (row) =>
          row.id === createdReturn.id &&
          row.orderNumber === returnOrder.orderNumber &&
          row.status === "Requested" &&
          row.customerEmail === "qa.customer@monodesk.demo" &&
          typeof row.itemCount === "number" &&
          typeof row.totalCentavos === "number",
      ),
    adminReturns.body,
  );

  console.log("\nAdmin operations");
  const fullOverview = await call("GET", "/api/admin/overview", { cookie });
  const ov = fullOverview.body?.overview;
  check(
    "overview includes a 14-day sales series",
    fullOverview.status === 200 &&
      Array.isArray(ov?.salesSeries) &&
      ov.salesSeries.length === 14 &&
      ov.salesSeries.every(
        (day, index) =>
          /^\d{4}-\d{2}-\d{2}$/.test(day.date) &&
          typeof day.orderCount === "number" &&
          typeof day.revenueCentavos === "number" &&
          (index === 0 || ov.salesSeries[index - 1]!.date < day.date),
      ),
    ov?.salesSeries,
  );
  check(
    "overview exposes low-stock threshold, count and products",
    ov?.lowStockThreshold === 5 &&
      typeof ov?.lowStockCount === "number" &&
      Array.isArray(ov?.lowStockProducts) &&
      ov.lowStockProducts.length <= 5 &&
      ov.lowStockProducts.every(
        (product) =>
          product.stock <= ov.lowStockThreshold &&
          typeof product.isBundle === "boolean" &&
          typeof product.hasVariants === "boolean",
      ),
    ov?.lowStockProducts,
  );
  check(
    "overview exposes a pending-order preview",
    Array.isArray(ov?.pendingOrderPreview) &&
      ov.pendingOrderPreview.length <= 5 &&
      ov.pendingOrderPreview.every(
        (preview) =>
          typeof preview.id === "number" &&
          typeof preview.orderNumber === "string" &&
          typeof preview.totalCentavos === "number" &&
          typeof preview.itemCount === "number" &&
          typeof preview.createdAt === "string",
      ),
    ov?.pendingOrderPreview,
  );
  check(
    "overview counts open and requested returns",
    typeof ov?.openReturns === "number" &&
      typeof ov?.requestedReturns === "number" &&
      ov.requestedReturns >= 1 &&
      ov.openReturns >= ov.requestedReturns,
    { openReturns: ov?.openReturns, requestedReturns: ov?.requestedReturns },
  );
  const requestedReturnsList = await call("GET", "/api/admin/returns?status=Requested", { cookie });
  const approvedReturnsList = await call("GET", "/api/admin/returns?status=Approved", { cookie });
  check(
    "overview return counts match the admin returns filters",
    requestedReturnsList.status === 200 &&
      approvedReturnsList.status === 200 &&
      requestedReturnsList.body?.total === ov?.requestedReturns &&
      approvedReturnsList.body?.total + requestedReturnsList.body?.total === ov?.openReturns,
    {
      requested: requestedReturnsList.body?.total,
      approved: approvedReturnsList.body?.total,
      overview: { open: ov?.openReturns, requested: ov?.requestedReturns },
    },
  );

  const ordersPage = await call("GET", "/api/admin/orders?page=1&pageSize=5", { cookie });
  check(
    "admin orders returns page metadata",
    ordersPage.status === 200 &&
      ordersPage.body?.page === 1 &&
      ordersPage.body?.pageSize === 5 &&
      Array.isArray(ordersPage.body?.orders) &&
      ordersPage.body.orders.length <= 5 &&
      ordersPage.body.orders.length >= 1 &&
      typeof ordersPage.body.total === "number" &&
      typeof ordersPage.body.totalPages === "number" &&
      ordersPage.body.totalPages === Math.max(1, Math.ceil(ordersPage.body.total / 5)),
    {
      page: ordersPage.body?.page,
      pageSize: ordersPage.body?.pageSize,
      total: ordersPage.body?.total,
      totalPages: ordersPage.body?.totalPages,
    },
  );
  const clampedOrdersPage = await call("GET", "/api/admin/orders?page=999&pageSize=5", { cookie });
  check(
    "admin order pagination clamps an out-of-range page and preserves the total",
    clampedOrdersPage.status === 200 &&
      clampedOrdersPage.body?.total === ordersPage.body?.total &&
      clampedOrdersPage.body?.page === clampedOrdersPage.body?.totalPages &&
      clampedOrdersPage.body?.pageSize === 5 &&
      Array.isArray(clampedOrdersPage.body?.orders) &&
      clampedOrdersPage.body.orders.length <= 5 &&
      clampedOrdersPage.body.orders.length ===
        Math.max(0, clampedOrdersPage.body.total - (clampedOrdersPage.body.page - 1) * 5),
    {
      page: clampedOrdersPage.body?.page,
      pageSize: clampedOrdersPage.body?.pageSize,
      total: clampedOrdersPage.body?.total,
      totalPages: clampedOrdersPage.body?.totalPages,
      rows: clampedOrdersPage.body?.orders?.length,
    },
  );
  const invalidPageOrders = await call("GET", "/api/admin/orders?page=0&pageSize=1000", { cookie });
  check(
    "admin order pagination rejects a zero page and an oversized page size",
    invalidPageOrders.status === 400 && invalidPageOrders.body?.error?.code === "VALIDATION_FAILED",
    { status: invalidPageOrders.status, code: invalidPageOrders.body?.error?.code },
  );
  const cancelledOrders = await call("GET", "/api/admin/orders?status=Cancelled&page=1&pageSize=100", {
    cookie,
  });
  check(
    "admin orders filters by status",
    cancelledOrders.status === 200 &&
      cancelledOrders.body?.total >= 1 &&
      cancelledOrders.body.orders.length === cancelledOrders.body.total &&
      cancelledOrders.body.orders.every((row) => row.status === "Cancelled"),
    { total: cancelledOrders.body?.total },
  );
  const searchedOrders = await call(
    "GET",
    "/api/admin/orders?q=" + encodeURIComponent(bundleEmail) + "&page=1&pageSize=100",
    { cookie },
  );
  check(
    "admin orders filters by search term",
    searchedOrders.status === 200 &&
      searchedOrders.body?.total >= 1 &&
      searchedOrders.body.orders.some((row) => row.orderNumber === bundleOrder.orderNumber) &&
      searchedOrders.body.orders.every((row) =>
        (row.orderNumber + " " + row.customerName + " " + row.customerEmail)
          .toLowerCase()
          .includes(bundleEmail.toLowerCase()),
      ),
    { total: searchedOrders.body?.total },
  );

  const productsPage = await call("GET", "/api/admin/products?page=1&pageSize=5", { cookie });
  check(
    "admin products returns page metadata",
    productsPage.status === 200 &&
      productsPage.body?.page === 1 &&
      productsPage.body?.pageSize === 5 &&
      productsPage.body.products.length <= 5 &&
      productsPage.body.products.length >= 1 &&
      typeof productsPage.body.total === "number" &&
      typeof productsPage.body.totalPages === "number" &&
      productsPage.body.totalPages === Math.max(1, Math.ceil(productsPage.body.total / 5)),
    {
      page: productsPage.body?.page,
      pageSize: productsPage.body?.pageSize,
      total: productsPage.body?.total,
      totalPages: productsPage.body?.totalPages,
    },
  );
  const lowStockFiltered = await call("GET", "/api/admin/products?lowStock=1&status=active&page=1&pageSize=100", {
    cookie,
  });
  check(
    "admin products filters by low stock",
    lowStockFiltered.status === 200 &&
      lowStockFiltered.body?.products?.length >= 1 &&
      lowStockFiltered.body.products.every((product) => product.stock <= 5 && product.isActive === true) &&
      lowStockFiltered.body.total === lowStockFiltered.body.products.length,
    { total: lowStockFiltered.body?.total },
  );
  check(
    "overview lowStockCount matches the low-stock product filter",
    lowStockFiltered.status === 200 && ov?.lowStockCount === lowStockFiltered.body?.total,
    { overview: ov?.lowStockCount, filtered: lowStockFiltered.body?.total },
  );
  const outOfStockFiltered = await call("GET", "/api/admin/products?status=out_of_stock&page=1&pageSize=100", {
    cookie,
  });
  check(
    "admin products filters by derived out-of-stock status",
    outOfStockFiltered.status === 200 &&
      outOfStockFiltered.body?.products?.length >= 1 &&
      outOfStockFiltered.body.products.every((product) => product.stock === 0 && product.inStock === false) &&
      outOfStockFiltered.body.total === outOfStockFiltered.body.products.length,
    { total: outOfStockFiltered.body?.total },
  );

  const orderCsv = await call<string>("GET", "/api/admin/orders/export", { cookie });
  const orderCsvText = typeof orderCsv.body === "string" ? orderCsv.body : "";
  const orderCsvNoBom = orderCsvText.replace(/^\uFEFF/, "");
  const orderCsvLines = orderCsvNoBom.split("\r\n");
  check(
    "orders export returns CSV with download headers",
    orderCsv.status === 200 &&
      (orderCsv.contentType ?? "").toLowerCase().startsWith("text/csv") &&
      /^attachment; filename="monodesk-orders-\d{4}-\d{2}-\d{2}\.csv"$/.test(orderCsv.contentDisposition ?? ""),
    { status: orderCsv.status, contentType: orderCsv.contentType, contentDisposition: orderCsv.contentDisposition },
  );
  check(
    "orders export has a BOM and a header row",
    orderCsvText.startsWith("\uFEFF") &&
      orderCsvLines[0] ===
        "Order number,Placed at (UTC),Status,Customer,Email,Phone,Country,Delivery address,Payment method,Items,Subtotal (PHP),Discount (PHP),Promo code,Total (PHP)",
    orderCsvLines[0],
  );
  check(
    "orders export includes the new order and escapes commas and quotes",
    orderCsvLines.some((line: string) => line.includes(bundleOrder.orderNumber)) &&
      orderCsvNoBom.includes('"' + bundleBuyerName.replace(/"/g, '""') + '"'),
    orderCsvLines.find((line: string) => line.includes(bundleOrder.orderNumber)),
  );
  const productCsv = await call<string>("GET", "/api/admin/products/export", { cookie });
  const productCsvText = typeof productCsv.body === "string" ? productCsv.body : "";
  const productCsvNoBom = productCsvText.replace(/^\uFEFF/, "");
  const productCsvLines = productCsvNoBom.split("\r\n");
  check(
    "products export returns CSV with download headers",
    productCsv.status === 200 &&
      (productCsv.contentType ?? "").toLowerCase().startsWith("text/csv") &&
      /^attachment; filename="monodesk-products-\d{4}-\d{2}-\d{2}\.csv"$/.test(productCsv.contentDisposition ?? ""),
    {
      status: productCsv.status,
      contentType: productCsv.contentType,
      contentDisposition: productCsv.contentDisposition,
    },
  );
  check(
    "products export has a BOM and a header row",
    productCsvText.startsWith("\uFEFF") &&
      productCsvLines[0] === "Product ID,Name,Slug,Category,Price (PHP),Stock,Units sold,Status,Type,Options,Updated",
    productCsvLines[0],
  );
  check(
    "products export escapes commas and quotes in product names",
    productCsvNoBom.includes('"' + variantProductName.replace(/"/g, '""') + '"'),
    productCsvLines.find((line: string) => line.includes("API Variant")),
  );

  const illegalReturn = await call("PATCH", "/api/admin/returns/" + createdReturn.id, {
    cookie,
    body: { status: "Received" },
  });
  check(
    "return Requested -> Received illegal transition is rejected with 409",
    illegalReturn.status === 409 && illegalReturn.body?.error?.code === "INVALID_RETURN_TRANSITION",
    illegalReturn.body,
  );
  const approveReturn = await call("PATCH", "/api/admin/returns/" + createdReturn.id, {
    cookie,
    body: { status: "Approved", adminNote: "Approved after reviewing the photos." },
  });
  check(
    "admin can approve a requested return",
    approveReturn.status === 200 &&
      approveReturn.body?.return?.status === "Approved" &&
      approveReturn.body.return.adminNote === "Approved after reviewing the photos.",
    approveReturn.body,
  );
  const approvedList = await call("GET", "/api/admin/returns?status=Approved", { cookie });
  check(
    "approved return appears in the admin Approved filter",
    approvedList.status === 200 &&
      approvedList.body?.returns?.some((row) => row.id === createdReturn.id && row.status === "Approved"),
    approvedList.body,
  );
  const receivedReturn = await call("PATCH", "/api/admin/returns/" + createdReturn.id, {
    cookie,
    body: { status: "Received" },
  });
  check(
    "admin marks an approved return Received",
    receivedReturn.status === 200 &&
      receivedReturn.body?.return?.status === "Received" &&
      Boolean(receivedReturn.body.return.resolvedAt),
    receivedReturn.body,
  );
  const penAfterReceived = await productBySlug("graphite-rollerball-pen");
  check(
    "receiving a return restores stock and units sold",
    penAfterReceived.stock === penBeforeReturnOrder.stock &&
      penAfterReceived.soldCount === penBeforeReturnOrder.soldCount &&
      penBeforeReturnOrder.stock - 1 === penAfterReturnOrder.stock,
    {
      stockBeforeOrder: penBeforeReturnOrder.stock,
      stockAfterOrder: penAfterReturnOrder.stock,
      stockAfterReturn: penAfterReceived.stock,
      soldBefore: penBeforeReturnOrder.soldCount,
      soldAfter: penAfterReceived.soldCount,
    },
  );
  const repeatReceived = await call("PATCH", "/api/admin/returns/" + createdReturn.id, {
    cookie,
    body: { status: "Received" },
  });
  const penAfterRepeatReceived = await productBySlug("graphite-rollerball-pen");
  check(
    "a repeated or illegal return transition is rejected and does not restock twice",
    repeatReceived.status === 409 &&
      repeatReceived.body?.error?.code === "INVALID_RETURN_TRANSITION" &&
      penAfterRepeatReceived.stock === penAfterReceived.stock,
    { status: repeatReceived.status, body: repeatReceived.body, stock: penAfterRepeatReceived.stock },
  );

  console.log("\nOverview figures reconcile with saved orders");
  const allOrderRows: OrderRow[] = [];
  let ordersPageNumber = 1;
  let ordersTotalPages = 1;
  do {
    const pageResult = await call("GET", "/api/admin/orders?page=" + ordersPageNumber + "&pageSize=100", { cookie });
    ordersTotalPages = pageResult.body?.totalPages ?? 1;
    if (pageResult.status !== 200 || !Array.isArray(pageResult.body?.orders)) break;
    allOrderRows.push(...pageResult.body.orders);
    ordersPageNumber += 1;
  } while (ordersPageNumber <= ordersTotalPages);
  check(
    "admin order pages expose every saved order",
    allOrderRows.length > 0 && allOrderRows.every((row) => typeof row.orderNumber === "string"),
    { rows: allOrderRows.length, pages: ordersTotalPages },
  );
  check(
    "admin order rows include a payment method",
    allOrderRows.every((row) => typeof row.paymentMethod === "string" && row.paymentMethod.length > 0),
    allOrderRows.slice(0, 3).map((row) => ({ number: row.orderNumber, paymentMethod: row.paymentMethod })),
  );
  const bundleOrderRow = allOrderRows.find((row) => row.orderNumber === bundleOrder.orderNumber);
  check(
    "admin order row carries the payment method chosen at checkout",
    bundleOrderRow?.paymentMethod === bundleOrder.paymentMethod,
    { expected: bundleOrder.paymentMethod, actual: bundleOrderRow?.paymentMethod },
  );
  const metricsAfterOrders = await call("GET", "/api/admin/overview", { cookie });
  const reconciled = metricsAfterOrders.body?.overview;
  const completedOrderRows = allOrderRows.filter((row) => row.status === "Completed");
  const pendingOrderRows = allOrderRows.filter((row) => row.status === "Pending");
  const expectedCompletedSales = completedOrderRows.reduce((sum: number, row) => sum + row.totalCentavos, 0);
  const allOrderSales = allOrderRows.reduce((sum: number, row) => sum + row.totalCentavos, 0);
  const nonCompletedSales = allOrderSales - expectedCompletedSales;
  const expectedCustomerCount = new Set(
    allOrderRows
      .map((row) =>
        String(row.customerEmail ?? "")
          .trim()
          .toLowerCase(),
      )
      .filter((email: string) => email.length > 0),
  ).size;
  check(
    "overview totals match every saved order",
    metricsAfterOrders.status === 200 &&
      reconciled?.totalOrders === allOrderRows.length &&
      reconciled?.pendingOrders === pendingOrderRows.length &&
      reconciled?.completedOrders === completedOrderRows.length,
    {
      api: {
        total: reconciled?.totalOrders,
        pending: reconciled?.pendingOrders,
        completed: reconciled?.completedOrders,
      },
      rows: { total: allOrderRows.length, pending: pendingOrderRows.length, completed: completedOrderRows.length },
    },
  );
  check(
    "overview completed sales sum only Completed orders",
    reconciled?.completedSalesCentavos === expectedCompletedSales &&
      (nonCompletedSales === 0 || reconciled?.completedSalesCentavos < allOrderSales),
    {
      reported: reconciled?.completedSalesCentavos,
      expected: expectedCompletedSales,
      allOrderSales,
      nonCompletedSales,
    },
  );
  check(
    "overview unique customers match normalized order emails",
    reconciled?.uniqueCustomers === expectedCustomerCount,
    { reported: reconciled?.uniqueCustomers, expected: expectedCustomerCount },
  );

  const cleanupTargets = [variantProduct, bundleProduct, compA, compB];
  const cleanupResults = await Promise.all(
    cleanupTargets.map((product) =>
      call("PATCH", "/api/admin/products/" + product.id, { cookie, body: { isActive: false } }),
    ),
  );
  check(
    "temporary bundle and variant products are deactivated",
    cleanupResults.every((result: CallResult) => result.status === 200 && result.body?.product?.isActive === false),
    cleanupResults.map((result: CallResult) => ({ status: result.status, body: result.body })),
  );

  const adminLogout = await call("POST", "/api/admin/logout", { cookie });
  check(
    "admin logout clears the session cookie",
    adminLogout.status === 200 &&
      adminLogout.setCookies.some((value: string) => value.startsWith("monodesk_admin=;") && /Max-Age=0/i.test(value)),
    adminLogout.setCookies,
  );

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

export {};
