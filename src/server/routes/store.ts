import { Hono } from "hono";
import { z } from "zod";
import { cartPreviewSchema, checkoutSchema, trackOrderSchema } from "../../shared/schemas";
import { parseBody, parseInput } from "../lib/http";
import { clientKey, enforceRateLimit } from "../lib/rate-limit";
import * as catalog from "../services/catalog";
import * as orderService from "../services/orders";
import type { AppContext } from "../types";

const productQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().max(80).optional(),
  sort: z.enum(["price_asc", "price_desc"]).optional(),
});

export const storeRoutes = new Hono<AppContext>();

storeRoutes.get("/categories", async (c) => {
  const categories = await catalog.listStoreCategories(c.get("db"));
  return c.json({ categories });
});

storeRoutes.get("/products", async (c) => {
  const query = parseInput(productQuerySchema, c.req.query());
  const products = await catalog.listStoreProducts(c.get("db"), query);
  return c.json({
    products,
    total: products.length,
    filters: { q: query.q ?? "", category: query.category ?? "", sort: query.sort ?? "" },
  });
});

storeRoutes.get("/products/:slug", async (c) => {
  const { product, images, related } = await catalog.getStoreProduct(c.get("db"), c.req.param("slug"));
  return c.json({ product, images, related });
});

storeRoutes.post("/cart/preview", async (c) => {
  const { items } = await parseBody(c, cartPreviewSchema);
  const preview = await orderService.previewCart(c.get("db"), items);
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

storeRoutes.post("/orders", async (c) => {
  await enforceRateLimit(
    c.env.ORDER_RATE_LIMITER,
    clientKey(c, "order"),
    "Too many orders from this connection. Please wait a few minutes and try again.",
  );
  const input = await parseBody(c, checkoutSchema);
  const order = await orderService.createOrder(c.get("db"), input, c.get("user")?.id ?? null);
  return c.json({ order }, 201);
});
