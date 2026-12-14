import type { MiddlewareHandler } from "hono";
import { HttpError } from "../lib/errors";
import { readAdminToken, verifySessionToken } from "../lib/session";
import type { AppContext } from "../types";

/** Verifies the signed admin session cookie on every protected /api/admin/* route. */
export const adminAuth: MiddlewareHandler<AppContext> = async (c, next) => {
  const token = readAdminToken(c);
  if (!token) {
    throw new HttpError(401, "Sign in to continue.", { code: "UNAUTHENTICATED" });
  }

  const session = await verifySessionToken(token, c.env.SESSION_SECRET);
  if (!session || session.email.toLowerCase() !== c.env.ADMIN_EMAIL.trim().toLowerCase()) {
    throw new HttpError(401, "Your session has expired. Sign in again.", { code: "UNAUTHENTICATED" });
  }

  c.set("adminEmail", session.email);
  await next();
};
