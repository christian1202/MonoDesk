import { Hono } from "hono";
import { requireUser } from "../middleware/session";
import * as accounts from "../services/accounts";
import { getAccountOrder } from "../services/orders";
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
