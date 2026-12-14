import { HttpError } from "./errors";

interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

/**
 * Applies a Cloudflare Rate Limiting binding.
 *
 * The binding's window is fixed at 10 or 60 seconds, so these limits are deliberately
 * burst limits (5 logins/minute, 10 orders/minute) rather than long-window quotas: they
 * stop credential stuffing and order floods without needing per-request storage. See the
 * README for adding a WAF rate-limiting rule when a longer window is required.
 *
 * A missing binding (for example in unit tests) degrades to allow-all, and a binding
 * outage must not take the store offline.
 */
export async function enforceRateLimit(
  limiter: RateLimiter | undefined,
  key: string,
  message: string,
  retryAfterSeconds = 60,
): Promise<void> {
  if (!limiter) {
    return;
  }

  let result: { success: boolean };
  try {
    result = await limiter.limit({ key });
  } catch {
    return;
  }

  if (!result.success) {
    throw new HttpError(429, message, {
      code: "RATE_LIMITED",
      headers: { "retry-after": String(retryAfterSeconds) },
    });
  }
}

/** Prefers Cloudflare's validated client IP, falling back to the generic header chain. */
export function clientKey(c: { req: { header(name: string): string | undefined } }, scope: string): string {
  const ip = c.req.header("cf-connecting-ip") ?? c.req.header("x-real-ip") ?? "unknown";
  return `${scope}:${ip}`;
}
