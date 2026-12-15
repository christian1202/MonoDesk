import { Hono } from "hono";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from "../../shared/schemas";
import { parseBody } from "../lib/http";
import { clientKey, enforceRateLimit } from "../lib/rate-limit";
import { clearUserCookie, readUserToken, setUserCookie } from "../lib/user-session";
import { requireUser } from "../middleware/session";
import * as accounts from "../services/accounts";
import { sendPasswordResetEmail } from "../services/mail";
import type { AppContext } from "../types";

export const authRoutes = new Hono<AppContext>();

const TOO_MANY = "Too many attempts from this connection. Please wait a minute and try again.";

authRoutes.post("/register", async (c) => {
  await enforceRateLimit(c.env.AUTH_RATE_LIMITER, clientKey(c, "auth"), TOO_MANY);
  const input = await parseBody(c, registerSchema);
  const user = await accounts.registerUser(c.get("db"), input);
  const session = await accounts.createSession(c.get("db"), user.id, input.remember ?? false);
  setUserCookie(c, session.token, session.maxAgeSeconds);
  return c.json({ user }, 201);
});

authRoutes.post("/login", async (c) => {
  await enforceRateLimit(c.env.AUTH_RATE_LIMITER, clientKey(c, "auth"), TOO_MANY);
  const input = await parseBody(c, loginSchema);
  const user = await accounts.authenticate(c.get("db"), input.email, input.password);
  const session = await accounts.createSession(c.get("db"), user.id, input.remember ?? false);
  setUserCookie(c, session.token, session.maxAgeSeconds);
  return c.json({ user });
});

authRoutes.post("/logout", async (c) => {
  await accounts.destroySession(c.get("db"), readUserToken(c));
  clearUserCookie(c);
  return c.json({ ok: true });
});

authRoutes.get("/me", (c) => {
  // A signed-out visitor is a normal state, not an error: answering 200 with a null
  // user keeps the browser console clean on every storefront page load.
  const user = c.get("user");
  return c.json({ user: user ?? null });
});

authRoutes.patch("/profile", async (c) => {
  const user = requireUser(c);
  const input = await parseBody(c, updateProfileSchema);
  const updated = await accounts.updateProfile(c.get("db"), user.id, input);
  return c.json({ user: updated });
});

authRoutes.post("/password", async (c) => {
  const user = requireUser(c);
  const token = c.get("sessionToken");
  if (!token) {
    return c.json({ error: { code: "UNAUTHENTICATED", message: "Not signed in.", details: null } }, 401);
  }
  const input = await parseBody(c, changePasswordSchema);
  await accounts.changePassword(c.get("db"), user.id, token, input.currentPassword, input.newPassword);
  return c.json({ ok: true });
});

authRoutes.post("/forgot", async (c) => {
  await enforceRateLimit(c.env.AUTH_RATE_LIMITER, clientKey(c, "auth"), TOO_MANY);
  const { email } = await parseBody(c, forgotPasswordSchema);
  const started = await accounts.startPasswordReset(c.get("db"), email);

  const origin = c.env.APP_ORIGIN ?? new URL(c.req.url).origin;
  const resetUrl = started ? origin + "/reset-password?token=" + encodeURIComponent(started.token) : null;
  const emailed = started && resetUrl ? await sendPasswordResetEmail(c.env, email, started.name, resetUrl) : false;

  // The link is echoed only when development explicitly opts in and no email was sent,
  // so local testing still works without ever exposing tokens in production.
  const devLink = resetUrl && !emailed && c.env.APP_ENV === "development" ? resetUrl : null;

  // Constant response shape: known and unknown addresses answer identically in production.
  return c.json({ ok: true, resetUrl: devLink });
});

authRoutes.post("/reset", async (c) => {
  await enforceRateLimit(c.env.AUTH_RATE_LIMITER, clientKey(c, "auth"), TOO_MANY);
  const input = await parseBody(c, resetPasswordSchema);
  await accounts.completePasswordReset(c.get("db"), input.token, input.password);
  return c.json({ ok: true });
});
