import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { HttpError } from "./lib/errors";
import { originGuard, securityHeaders } from "./middleware/security";
import { storefrontCache } from "./middleware/storefront-cache";
import { withDb } from "./middleware/db";
import { attachUser } from "./middleware/session";
import { accountRoutes } from "./routes/account";
import { adminRoutes } from "./routes/admin";
import { authRoutes } from "./routes/auth";
import { storeRoutes } from "./routes/store";
import type { AppContext } from "./types";

const app = new Hono<AppContext>();

app.use("*", withDb);
app.use("*", securityHeaders());
app.use("/api/*", storefrontCache());
app.use("/api/*", originGuard);
app.use("/api/*", attachUser);

app.get("/api/health", (c) => c.json({ ok: true, service: "monodesk" }));

app.route("/api/auth", authRoutes);
app.route("/api/account", accountRoutes);
app.route("/api/store", storeRoutes);
app.route("/api/admin", adminRoutes);

app.notFound((c) =>
  c.json({ error: { code: "NOT_FOUND", message: "Resource not found." } }, 404),
);

app.onError((error, c) => {
  if (error instanceof HttpError) {
    if (error.headers) {
      for (const [name, value] of Object.entries(error.headers)) {
        c.header(name, value);
      }
    }
    return c.json(
      {
        error: {
          code: error.code,
          message: error.message,
          details: error.details ?? null,
        },
      },
      error.status as ContentfulStatusCode,
    );
  }

  // Never expose stack traces, SQL or internal identifiers to the client.
  console.error("Unhandled API error:", error instanceof Error ? error.message : error);
  return c.json(
    { error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." } },
    500,
  );
});

export default app;
