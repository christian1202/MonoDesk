import { Hono } from "hono";
import { returnRequestSchema } from "../../shared/schemas";
import { parseBody } from "../lib/http";
import { purgeCatalogCache } from "../lib/micro-cache";
import { requireUser } from "../middleware/session";
import * as accounts from "../services/accounts";
import { cancelOrderByCustomer, getAccountOrder } from "../services/orders";
import { createReturnRequest } from "../services/returns";
import type { AppContext } from "../types";

export const accountRoutes = new Hono<AppContext>();

accountRoutes.get("/orders", async (c) => {
  const user = requireUser(c);
  const orders = await accounts.listAccountOrders(c.get("db"), user.id);
  return c.json({ orders });
});

accountRoutes.get("/orders/:orderNumber", async (c) => {
  const user = requireUser(c);
  const order = await getAccountOrder(c.get("db"), user.id, c.req.param("orderNumber"));
  return c.json({ order });
});

/** Signed-in customers can cancel their own Pending or Confirmed order. */
accountRoutes.post("/orders/:orderNumber/cancel", async (c) => {
  const user = requireUser(c);
  const owned = await getAccountOrder(c.get("db"), user.id, c.req.param("orderNumber"));
  const order = await cancelOrderByCustomer(c.get("db"), owned.id);
  purgeCatalogCache();
  return c.json({ order });
});

/** Signed-in customers can request a return once their order is Completed. */
accountRoutes.post("/orders/:orderNumber/return", async (c) => {
  const user = requireUser(c);
  const owned = await getAccountOrder(c.get("db"), user.id, c.req.param("orderNumber"));
  const input = await parseBody(c, returnRequestSchema);
  const request = await createReturnRequest(c.get("db"), owned.id, input);
  const order = await getAccountOrder(c.get("db"), user.id, c.req.param("orderNumber"));
  return c.json({ return: request, order }, 201);
});
