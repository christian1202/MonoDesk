import type { MiddlewareHandler } from "hono";
import { createDb } from "../db/client";
import type { AppContext } from "../types";

/** One Drizzle client per request, shared by routes and services. */
export const withDb: MiddlewareHandler<AppContext> = async (c, next) => {
  c.set("db", createDb(c.env.DB));
  await next();
};
