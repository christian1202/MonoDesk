import type { Context, MiddlewareHandler } from "hono";
import type { AccountUser } from "../../shared/dto";
import { HttpError } from "../lib/errors";
import { readUserToken } from "../lib/user-session";
import { resolveSession } from "../services/accounts";
import type { AppContext } from "../types";

/**
 * Resolves the customer session once per request and exposes it as `user`.
 * Guests are allowed: most storefront routes work without an account.
 */
export const attachUser: MiddlewareHandler<AppContext> = async (c, next) => {
  const token = readUserToken(c);
  if (token) {
    const user = await resolveSession(c.get("db"), token);
    if (user) {
      c.set("user", user);
      c.set("sessionToken", token);
    }
  }
  await next();
};

export function requireUser(c: Context<AppContext>): AccountUser {
  const user = c.get("user");
  if (!user) {
    throw new HttpError(401, "Sign in to continue.", { code: "UNAUTHENTICATED" });
  }
  return user;
}
