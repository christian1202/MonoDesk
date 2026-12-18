import { Hono } from "hono";
import { z } from "zod";
import { centavosToInput } from "../../shared/money";
import { ORDER_STATUSES, RETURN_STATUSES, type OrderStatus } from "../../shared/order-rules";
import type { AdminProduct } from "../../shared/dto";
import {
  adminLoginSchema,
  categoryInputSchema,
  orderNoteSchema,
  orderStatusSchema,
  productInputSchema,
  productUpdateSchema,
  promoInputSchema,
  promoUpdateSchema,
  returnUpdateSchema,
} from "../../shared/schemas";
import { csvDownload, toCsv } from "../lib/csv";
import { utf8, timingSafeEqual } from "../lib/crypto";
import { HttpError } from "../lib/errors";
import { parseBody, parseInput } from "../lib/http";
import { purgeCatalogCache } from "../lib/micro-cache";
import { verifyPassword } from "../lib/password";
import { clientKey, enforceRateLimit } from "../lib/rate-limit";
import { clearAdminCookie, createSessionToken, setAdminCookie } from "../lib/session";
import { adminAuth } from "../middleware/admin-auth";
import * as catalog from "../services/catalog";
import * as metrics from "../services/metrics";
import * as orderService from "../services/orders";
import * as promos from "../services/promos";
import * as returns from "../services/returns";
import * as reviews from "../services/reviews";
import type { AppContext } from "../types";

const protectedRoutes = new Hono<AppContext>();
protectedRoutes.use("*", adminAuth);

const POSITIVE_ID_PATTERN = /^\d+$/;

function positiveId(raw: string | undefined): number {
  const parsed = raw !== undefined && POSITIVE_ID_PATTERN.test(raw) ? Number(raw) : Number.NaN;
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new HttpError(404, "Resource not found.", { code: "NOT_FOUND" });
  }
  return parsed;
}

/** Drops empty query parameters so `?q=` behaves like an absent filter. */
function cleanQuery(c: { req: { query(): Record<string, string> } }): Record<string, string> {
  const cleaned: Record<string, string> = {};
  for (const [key, value] of Object.entries(c.req.query())) {
    if (value !== "") cleaned[key] = value;
  }
  return cleaned;
}

const paginationShape = {
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
};

const adminProductQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  status: z.enum(["all", "active", "inactive", "out_of_stock"]).optional(),
  lowStock: z.enum(["1", "0", "true", "false"]).optional(),
  ...paginationShape,
});

const adminOrderQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  status: z.enum(ORDER_STATUSES).optional(),
  ...paginationShape,
});

const adminReturnQuerySchema = z.object({
  status: z.enum(RETURN_STATUSES).optional(),
});

function todayStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

function productFilters(query: z.infer<typeof adminProductQuerySchema>) {
  return {
    q: query.q,
    categoryId: query.categoryId,
    status: query.status ?? ("all" as const),
    lowStock: query.lowStock === "1" || query.lowStock === "true",
  };
}

export const adminRoutes = new Hono<AppContext>();

adminRoutes.post("/login", async (c) => {
  await enforceRateLimit(
    c.env.LOGIN_RATE_LIMITER,
    clientKey(c, "login"),
    "Too many sign-in attempts. Please wait a few minutes and try again.",
  );

  const input = await parseBody(c, adminLoginSchema);
  const expectedEmail = c.env.ADMIN_EMAIL.trim().toLowerCase();

  // Both checks always run so a wrong email cannot be distinguished by response time.
  const emailMatches = timingSafeEqual(utf8(input.email.toLowerCase()), utf8(expectedEmail));
  const passwordMatches = await verifyPassword(input.password, c.env.ADMIN_PASSWORD_HASH);

  if (!emailMatches || !passwordMatches) {
    throw new HttpError(401, "Email or password is incorrect.", { code: "INVALID_CREDENTIALS" });
  }

  const { token } = await createSessionToken(expectedEmail, c.env.SESSION_SECRET);
  setAdminCookie(c, token);
  return c.json({ admin: { email: expectedEmail } });
});

adminRoutes.post("/logout", (c) => {
  clearAdminCookie(c);
  return c.json({ ok: true });
});

protectedRoutes.get("/me", (c) => c.json({ admin: { email: c.get("adminEmail") } }));

protectedRoutes.get("/overview", async (c) => {
  const overview = await metrics.getAdminOverview(c.get("db"));
  return c.json({ overview });
});

protectedRoutes.get("/customers", async (c) => {
  const customers = await metrics.listAdminCustomers(c.get("db"));
  return c.json({ customers });
});

protectedRoutes.get("/products", async (c) => {
  const query = parseInput(adminProductQuerySchema, cleanQuery(c));
  const db = c.get("db");
  const [page, categories] = await Promise.all([
    catalog.listAdminProducts(db, {
      ...productFilters(query),
      page: query.page,
      pageSize: query.pageSize,
    }),
    catalog.listAdminCategories(db),
  ]);
  return c.json({
    products: page.products,
    categories,
    total: page.total,
    page: page.page,
    pageSize: page.pageSize,
    totalPages: page.totalPages,
  });
});

/** Product choices for the bundle component picker: active single-SKU products only. */
protectedRoutes.get("/product-options", async (c) => {
  const products = await catalog.listBundleComponentOptions(c.get("db"));
  return c.json({ products });
});

protectedRoutes.get("/products/export", async (c) => {
  const query = parseInput(adminProductQuerySchema, cleanQuery(c));
  const db = c.get("db");
  const filters = productFilters(query);
  const all: AdminProduct[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const result = await catalog.listAdminProducts(db, { ...filters, page, pageSize: 100 });
    all.push(...result.products);
    totalPages = result.totalPages;
    page += 1;
  } while (page <= totalPages);

  const csv = toCsv(
    [
      "Product ID",
      "Name",
      "Slug",
      "Category",
      "Price (PHP)",
      "Stock",
      "Units sold",
      "Status",
      "Type",
      "Options",
      "Updated",
    ],
    all.map((product) => [
      product.id,
      product.name,
      product.slug,
      product.categoryName,
      centavosToInput(product.priceCentavos),
      product.stock,
      product.soldCount,
      product.isActive ? "Active" : "Inactive",
      product.isBundle ? "Bundle" : product.hasVariants ? "Variants" : "Single",
      product.variants.length,
      product.updatedAt,
    ]),
  );
  return c.body(csv, 200, {
    "content-type": "text/csv; charset=utf-8",
    "content-disposition": csvDownload(`monodesk-products-${todayStamp()}.csv`),
    "cache-control": "no-store",
  });
});

protectedRoutes.post("/products", async (c) => {
  const input = await parseBody(c, productInputSchema);
  const product = await catalog.createProduct(c.get("db"), input);
  purgeCatalogCache();
  return c.json({ product }, 201);
});

protectedRoutes.get("/products/:id", async (c) => {
  const product = await catalog.getAdminProduct(c.get("db"), positiveId(c.req.param("id")));
  return c.json({ product });
});

protectedRoutes.patch("/products/:id", async (c) => {
  const input = await parseBody(c, productUpdateSchema);
  const product = await catalog.updateProduct(c.get("db"), positiveId(c.req.param("id")), input);
  purgeCatalogCache();
  return c.json({ product });
});

protectedRoutes.delete("/products/:id", async (c) => {
  await catalog.deleteProduct(c.get("db"), positiveId(c.req.param("id")));
  purgeCatalogCache();
  return c.json({ ok: true });
});

protectedRoutes.get("/categories", async (c) => {
  const categories = await catalog.listAdminCategories(c.get("db"));
  return c.json({ categories });
});

protectedRoutes.post("/categories", async (c) => {
  const input = await parseBody(c, categoryInputSchema);
  const category = await catalog.createCategory(c.get("db"), input.name);
  purgeCatalogCache();
  return c.json({ category }, 201);
});

protectedRoutes.patch("/categories/:id", async (c) => {
  const input = await parseBody(c, categoryInputSchema);
  const category = await catalog.updateCategory(c.get("db"), positiveId(c.req.param("id")), input.name);
  purgeCatalogCache();
  return c.json({ category });
});

protectedRoutes.delete("/categories/:id", async (c) => {
  await catalog.deleteCategory(c.get("db"), positiveId(c.req.param("id")));
  purgeCatalogCache();
  return c.json({ ok: true });
});

protectedRoutes.get("/reviews", async (c) => {
  const list = await reviews.listAdminReviews(c.get("db"));
  return c.json({ reviews: list, total: list.length });
});

protectedRoutes.delete("/reviews/:id", async (c) => {
  await reviews.deleteAdminReview(c.get("db"), positiveId(c.req.param("id")));
  purgeCatalogCache();
  return c.json({ ok: true });
});

protectedRoutes.get("/promos", async (c) => {
  const list = await promos.listAdminPromos(c.get("db"));
  return c.json({ promos: list, total: list.length });
});

protectedRoutes.post("/promos", async (c) => {
  const input = await parseBody(c, promoInputSchema);
  const promo = await promos.createPromo(c.get("db"), input);
  purgeCatalogCache();
  return c.json({ promo }, 201);
});

protectedRoutes.patch("/promos/:id", async (c) => {
  const input = await parseBody(c, promoUpdateSchema);
  const promo = await promos.updatePromo(c.get("db"), positiveId(c.req.param("id")), input);
  purgeCatalogCache();
  return c.json({ promo });
});

protectedRoutes.delete("/promos/:id", async (c) => {
  await promos.deletePromo(c.get("db"), positiveId(c.req.param("id")));
  purgeCatalogCache();
  return c.json({ ok: true });
});

protectedRoutes.get("/orders", async (c) => {
  const query = parseInput(adminOrderQuerySchema, cleanQuery(c));
  const page = await orderService.listAdminOrders(c.get("db"), {
    status: query.status as OrderStatus | undefined,
    q: query.q,
    page: query.page,
    pageSize: query.pageSize,
  });
  return c.json({
    orders: page.orders,
    total: page.total,
    page: page.page,
    pageSize: page.pageSize,
    totalPages: page.totalPages,
  });
});

protectedRoutes.get("/orders/export", async (c) => {
  const query = parseInput(adminOrderQuerySchema, cleanQuery(c));
  const rows = await orderService.exportAdminOrders(c.get("db"), {
    status: query.status as OrderStatus | undefined,
    q: query.q,
  });
  const csv = toCsv(
    [
      "Order number",
      "Placed at (UTC)",
      "Status",
      "Customer",
      "Email",
      "Phone",
      "Country",
      "Delivery address",
      "Payment method",
      "Items",
      "Subtotal (PHP)",
      "Discount (PHP)",
      "Promo code",
      "Total (PHP)",
    ],
    rows.map((row) => [
      row.orderNumber,
      row.createdAt,
      row.status,
      row.customerName,
      row.customerEmail,
      row.contactNumber,
      row.deliveryCountry,
      row.deliveryAddress,
      row.paymentMethod,
      row.itemCount,
      centavosToInput(row.subtotalCentavos),
      centavosToInput(row.discountCentavos),
      row.promoCode ?? "",
      centavosToInput(row.totalCentavos),
    ]),
  );
  return c.body(csv, 200, {
    "content-type": "text/csv; charset=utf-8",
    "content-disposition": csvDownload(`monodesk-orders-${todayStamp()}.csv`),
    "cache-control": "no-store",
  });
});

protectedRoutes.get("/orders/:id", async (c) => {
  const order = await orderService.getOrderDetail(c.get("db"), positiveId(c.req.param("id")), {
    includeInternal: true,
  });
  return c.json({ order });
});

protectedRoutes.post("/orders/:id/notes", async (c) => {
  const input = await parseBody(c, orderNoteSchema);
  const order = await orderService.addOrderNote(c.get("db"), positiveId(c.req.param("id")), input);
  return c.json({ order }, 201);
});

protectedRoutes.patch("/orders/:id/status", async (c) => {
  const { status, note } = await parseBody(c, orderStatusSchema);
  const order = await orderService.updateOrderStatus(c.get("db"), positiveId(c.req.param("id")), status, {
    note,
    includeInternal: true,
  });
  // Cancelling restores stock and units_sold, so cached catalogue reads are now stale.
  purgeCatalogCache();
  return c.json({ order });
});

protectedRoutes.get("/returns", async (c) => {
  const query = parseInput(adminReturnQuerySchema, cleanQuery(c));
  const list = await returns.listAdminReturns(c.get("db"), { status: query.status });
  return c.json({ returns: list, total: list.length });
});

protectedRoutes.get("/returns/:id", async (c) => {
  const record = await returns.getAdminReturn(c.get("db"), positiveId(c.req.param("id")));
  return c.json({ return: record });
});

protectedRoutes.patch("/returns/:id", async (c) => {
  const input = await parseBody(c, returnUpdateSchema);
  const record = await returns.updateAdminReturn(c.get("db"), positiveId(c.req.param("id")), input);
  // Moving a return to Received restocks the items, so catalogue reads may be stale.
  purgeCatalogCache();
  return c.json({ return: record });
});

// Mounted last so every protected handler above is registered before Hono copies routes.
adminRoutes.route("/", protectedRoutes);
