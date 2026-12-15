import type { Context, MiddlewareHandler } from "hono";
import type { AppContext } from "../types";

/** The only GET routes allowed to share a public edge cache entry. */
const PUBLIC_STORE_READ = /^\/api\/store\/(?:categories|promos|products(?:\/[^/]+)?)$/;
const EDGE_TTL_SECONDS = 5;
const BROWSER_CACHE_CONTROL = "public, max-age=0, must-revalidate";
const NO_STORE = "no-store";
const MAX_TRACKED_KEYS = 500;

/**
 * Keys this isolate actually wrote. The Cache API has no enumeration, so deletion is
 * best-effort per colo; the five-second TTL is the cross-colo freshness guarantee.
 */
const trackedKeys = new Set<string>();
let edgeGeneration = 0;

function defaultCache(): Cache | null {
  try {
    return (caches as unknown as { default?: Cache }).default ?? null;
  } catch {
    return null;
  }
}

function canonicalCacheUrl(raw: string): string {
  const url = new URL(raw);
  const pairs = Array.from(url.searchParams.entries()).sort(([leftKey, leftValue], [rightKey, rightValue]) =>
    leftKey === rightKey ? leftValue.localeCompare(rightValue) : leftKey.localeCompare(rightKey),
  );
  const search = new URLSearchParams(pairs).toString();
  return url.origin + url.pathname + (search ? "?" + search : "");
}

function trackKey(key: string): void {
  trackedKeys.delete(key);
  trackedKeys.add(key);
  while (trackedKeys.size > MAX_TRACKED_KEYS) {
    const oldest = trackedKeys.values().next().value as string | undefined;
    if (oldest === undefined) {
      break;
    }
    trackedKeys.delete(oldest);
  }
}

function keepAlive(c: Context<AppContext>, task: Promise<unknown>): void {
  const guarded = task.catch(() => undefined);
  try {
    c.executionCtx.waitUntil(guarded);
  } catch {
    // No execution context (some local tooling): the task still runs; the TTL covers it.
    void guarded;
  }
}

async function purgeEdgeCatalog(origin: string): Promise<void> {
  const cache = defaultCache();
  if (!cache) {
    trackedKeys.clear();
    return;
  }
  const keys = new Set<string>([
    origin + "/api/store/categories",
    origin + "/api/store/promos",
    origin + "/api/store/products",
    ...trackedKeys,
  ]);
  trackedKeys.clear();
  await Promise.all(
    Array.from(keys, (key) =>
      cache.delete(new Request(key, { method: "GET" })).catch(() => false),
    ),
  );
}

/**
 * One layer for the public catalogue:
 *  - exact public GETs are looked up in the colo Cache API before auth/session work;
 *  - a miss runs the route and stores only a clean 200 JSON response for five seconds;
 *  - every write clears the keys this isolate knows plus the base list/meta keys;
 *  - private APIs are explicitly no-store.
 *
 * The same middleware owns the browser Cache-Control policy, so a full reload always
 * revalidates with the Worker while fingerprinted assets are cached by public/_headers.
 */
export function storefrontCache(): MiddlewareHandler<AppContext> {
  return async (c, next) => {
    const method = c.req.method;
    const url = new URL(c.req.url);
    const pathname = url.pathname;

    if (method !== "GET") {
      edgeGeneration += 1;
      await next();
      edgeGeneration += 1;
      try {
        await purgeEdgeCatalog(url.origin);
      } catch {
        // A cache purge failure must never fail the write that already succeeded.
      }
      c.header("Cache-Control", NO_STORE);
      return;
    }

    if (!PUBLIC_STORE_READ.test(pathname)) {
      await next();
      c.header("Cache-Control", NO_STORE);
      return;
    }

    const cache = defaultCache();
    const cacheUrl = canonicalCacheUrl(c.req.url);
    const cacheRequest = new Request(cacheUrl, { method: "GET" });

    if (cache) {
      try {
        const cached = await cache.match(cacheRequest);
        if (cached) {
          const headers = new Headers(cached.headers);
          headers.set("Cache-Control", BROWSER_CACHE_CONTROL);
          headers.set("x-edge-cache", "HIT");
          headers.set("x-cache", "HIT");
          return new Response(cached.body, {
            status: cached.status,
            statusText: cached.statusText,
            headers,
          });
        }
      } catch {
        // Cache API can be unavailable in some local runtimes; serve the route normally.
      }
    }

    const generation = edgeGeneration;
    await next();
    const response = c.res;
    const cacheable =
      Boolean(cache) &&
      response.status === 200 &&
      (response.headers.get("content-type") ?? "").includes("application/json") &&
      !response.headers.has("set-cookie");

    const browserCacheControl = response.ok ? BROWSER_CACHE_CONTROL : NO_STORE;
    if (!cache || !cacheable || generation !== edgeGeneration) {
      c.header("Cache-Control", browserCacheControl);
      if (cache) {
        c.header("x-edge-cache", "MISS");
      }
      return;
    }

    // Buffer the JSON once, then build two independent responses. Calling c.header on
    // the route response and cloning it afterwards would leave two responses sharing a
    // stream and the runtime would reject the second read.
    const body = await response.arrayBuffer();
    // Drop the now-consumed route response and give Hono a fresh one. Returning a new
    // Response from middleware that ran after next() would be ignored because the
    // context is already finalized, leaving the consumed stream in place.
    c.res = new Response(body, {
      status: response.status,
      statusText: response.statusText,
      headers: new Headers(response.headers),
    });
    c.header("Cache-Control", browserCacheControl);
    c.header("x-edge-cache", "MISS");

    const storedHeaders = new Headers(response.headers);
    storedHeaders.set("Cache-Control", "public, max-age=" + EDGE_TTL_SECONDS + ", s-maxage=" + EDGE_TTL_SECONDS);
    storedHeaders.set("x-edge-cache", "MISS");
    storedHeaders.delete("Set-Cookie");
    const stored = new Response(body, {
      status: response.status,
      statusText: response.statusText,
      headers: storedHeaders,
    });
    trackKey(cacheUrl);
    keepAlive(c, cache.put(cacheRequest, stored));
  };
}
