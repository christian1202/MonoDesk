import { Hono } from "hono";
import { z } from "zod";
import {
  cartPreviewSchema,
  checkoutSchema,
  guestOrderActionSchema,
  guestReturnRequestSchema,
  reviewInputSchema,
  trackOrderSchema,
} from "../../shared/schemas";
import { parseBody, parseInput } from "../lib/http";
import { cachedValue, purgeCatalogCache } from "../lib/micro-cache";
import { clientKey, enforceRateLimit } from "../lib/rate-limit";
import * as catalog from "../services/catalog";
import * as orderService from "../services/orders";
import * as promos from "../services/promos";
import * as returns from "../services/returns";
import * as reviews from "../services/reviews";
import type { AppContext } from "../types";

const productQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().max(80).optional(),
  sort: z.enum(["price_asc", "price_desc"]).optional(),
});

export const storeRoutes = new Hono<AppContext>();

storeRoutes.get("/categories", async (c) => {
  const { value: categories, hit } = await cachedValue("store:categories", () =>
    catalog.listStoreCategories(c.get("db")),
  );
  c.header("x-cache", hit ? "HIT" : "MISS");
  return c.json({ categories });
});

storeRoutes.get("/products", async (c) => {
  const query = parseInput(productQuerySchema, c.req.query());
  const key = `store:products:${JSON.stringify([query.q ?? "", query.category ?? "", query.sort ?? ""])}`;
  const { value: products, hit } = await cachedValue(key, () => catalog.listStoreProducts(c.get("db"), query));
  c.header("x-cache", hit ? "HIT" : "MISS");
  return c.json({
    products,
    total: products.length,
    filters: { q: query.q ?? "", category: query.category ?? "", sort: query.sort ?? "" },
  });
});

storeRoutes.get("/products/:slug", async (c) => {
  const slug = c.req.param("slug");
  const { value, hit } = await cachedValue(`store:product:${slug}`, () => catalog.getStoreProduct(c.get("db"), slug));
  c.header("x-cache", hit ? "HIT" : "MISS");
  return c.json(value);
});

storeRoutes.get("/promos", async (c) => {
  const { value: list, hit } = await cachedValue("store:promos", () => promos.listPublicPromos(c.get("db")));
  c.header("x-cache", hit ? "HIT" : "MISS");
  return c.json({ promos: list });
});

/** Public review submission. Works for guests (name is typed) and signed-in customers. */
storeRoutes.post("/products/:slug/reviews", async (c) => {
  await enforceRateLimit(
    c.env.ORDER_RATE_LIMITER,
    clientKey(c, "review"),
    "Too many reviews from this connection. Please wait a minute and try again.",
  );
  const input = await parseBody(c, reviewInputSchema);
  const result = await reviews.addReview(c.get("db"), c.req.param("slug"), input, c.get("user")?.id ?? null);
  purgeCatalogCache();
  return c.json(result, 201);
});

storeRoutes.post("/cart/preview", async (c) => {
  const { items, promoCode } = await parseBody(c, cartPreviewSchema);
  const preview = await orderService.previewCart(c.get("db"), items, promoCode);
  return c.json(preview);
});

storeRoutes.post("/orders/track", async (c) => {
  await enforceRateLimit(
    c.env.ORDER_RATE_LIMITER,
    clientKey(c, "track"),
    "Too many lookups from this connection. Please wait a minute and try again.",
  );
  const input = await parseBody(c, trackOrderSchema);
  const order = await orderService.trackOrder(c.get("db"), input.orderNumber, input.email);
  return c.json({ order });
});

/** Guest self-service cancellation: order number plus the email on the order. */
storeRoutes.post("/orders/cancel", async (c) => {
  await enforceRateLimit(
    c.env.ORDER_RATE_LIMITER,
    clientKey(c, "order-cancel"),
    "Too many order changes from this connection. Please wait a minute and try again.",
  );
  const input = await parseBody(c, guestOrderActionSchema);
  const order = await orderService.cancelGuestOrder(c.get("db"), input.orderNumber, input.email);
  // Restocking happens in a trigger, so cached catalogue reads are stale.
  purgeCatalogCache();
  return c.json({ order });
});

/** Guest return request. Track the order first to verify ownership by number + email. */
storeRoutes.post("/orders/return", async (c) => {
  await enforceRateLimit(
    c.env.ORDER_RATE_LIMITER,
    clientKey(c, "order-return"),
    "Too many order changes from this connection. Please wait a minute and try again.",
  );
  const input = await parseBody(c, guestReturnRequestSchema);
  const request = await returns.createGuestReturnRequest(c.get("db"), input.orderNumber, input.email, {
    reason: input.reason,
    details: input.details,
  });
  const order = await orderService.trackOrder(c.get("db"), input.orderNumber, input.email);
  return c.json({ return: request, order }, 201);
});

storeRoutes.post("/orders", async (c) => {
  await enforceRateLimit(
    c.env.ORDER_RATE_LIMITER,
    clientKey(c, "order"),
    "Too many orders from this connection. Please wait a few minutes and try again.",
  );
  const input = await parseBody(c, checkoutSchema);
  const order = await orderService.createOrder(c.get("db"), input, c.get("user")?.id ?? null);
  // Stock and units_sold change with every order, so cached catalogue reads are now stale.
  purgeCatalogCache();
  return c.json({ order }, 201);
});
