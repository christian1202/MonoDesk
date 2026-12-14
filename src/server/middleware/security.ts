import type { MiddlewareHandler } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { HttpError } from "../lib/errors";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Security headers required by the architecture rules, applied to every response. */
export function securityHeaders(): MiddlewareHandler {
  return secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", "https:"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
    },
    xContentTypeOptions: "nosniff",
    xFrameOptions: "DENY",
    referrerPolicy: "strict-origin-when-cross-origin",
    strictTransportSecurity: "max-age=31536000; includeSubDomains",
  });
}

/**
 * CSRF / cross-origin guard for state-changing requests. Browsers always attach Origin
 * to cross-origin writes, so a mismatched (or cross-site) Origin is rejected before routes run.
 */
export const originGuard: MiddlewareHandler = async (c, next) => {
  if (SAFE_METHODS.has(c.req.method)) {
    await next();
    return;
  }

  const fetchSite = c.req.header("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    throw new HttpError(403, "Cross-origin request blocked.", { code: "CROSS_ORIGIN_BLOCKED" });
  }

  const origin = c.req.header("origin");
  if (origin) {
    const requestUrl = new URL(c.req.url);
    let originUrl: URL;
    try {
      originUrl = new URL(origin);
    } catch {
      throw new HttpError(403, "Invalid request origin.", { code: "CROSS_ORIGIN_BLOCKED" });
    }
    if (originUrl.protocol !== requestUrl.protocol || originUrl.host !== requestUrl.host) {
      throw new HttpError(403, "Cross-origin request blocked.", { code: "CROSS_ORIGIN_BLOCKED" });
    }
  }

  await next();
};
