import type { Context, MiddlewareHandler } from "hono";
import type { AppContext } from "../types";
import {
  catalogInvalidationScope,
  isPublicStoreReadPath,
  type CatalogInvalidationScope,
} from "../../shared/cache-policy";

const EDGE_TTL_SECONDS = 5;
const BROWSER_CACHE_CONTROL = "public, max-age=0, must-revalidate";
const NO_STORE = "no-store";
const MAX_TRACKED_KEYS = 500;

const BASE_KEYS = {
  categories: "/api/store/categories",
  promos: "/api/store/promos",
  products: "/api/store/products",
} as const;
type KeyGroup = keyof typeof BASE_KEYS;

/**
 * Keys this isolate actually wrote. The Cache API has no enumeration, so deletion is
 * best-effort per colo; the five-second TTL is the cross-colo freshness guarantee.
 */
const trackedKeys = new Set<string>();
let edgeGeneration = 0;
/** Cache writes that have been started but not settled, so a purge can wait them out. */
const pendingPuts = new Set<Promise<unknown>>();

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

function trackPut(c: Context<AppContext>, cacheRequest: Request, task: Promise<unknown>, generation: number): void {
  const holder: { put?: Promise<unknown> } = {};
  const guarded = task
    .catch(() => undefined)
    .then(async () => {
      if (generation === edgeGeneration) {
        return;
      }
      // A purge bumped the generation while this write was in flight, so its entry may
      // have landed after the key was deleted. Remove it rather than leave stale data.
      const cache = defaultCache();
      if (cache) {
        await cache.delete(cacheRequest).catch(() => false);
      }
    })
    .finally(() => {
      if (holder.put) {
        pendingPuts.delete(holder.put);
      }
    });
  holder.put = guarded;
  pendingPuts.add(guarded);
  keepAlive(c, guarded);
}

function keyGroup(key: string): KeyGroup {
  let pathname = key;
  try {
    pathname = new URL(key).pathname;
  } catch {
    // Fall back to prefix matching the raw key.
  }
  if (pathname.startsWith("/api/store/promos")) {
    return "promos";
  }
  if (pathname.startsWith("/api/store/categories")) {
    return "categories";
  }
  return "products";
}

function groupsForScope(scope: CatalogInvalidationScope): Set<KeyGroup> {
  if (scope === "promos") {
    return new Set<KeyGroup>(["promos"]);
  }
  if (scope === "products") {
    return new Set<KeyGroup>(["products"]);
  }
  if (scope === "products+promos") {
    return new Set<KeyGroup>(["products", "promos"]);
  }
  return new Set<KeyGroup>(["categories", "products"]);
}

async function drainPendingPuts(): Promise<void> {
  await Promise.allSettled(Array.from(pendingPuts));
}

/** Waits for cache writes registered so far, then deletes the affected keys. */
async function purgeAfterDrain(origin: string, scope: CatalogInvalidationScope): Promise<void> {
  await drainPendingPuts();
  try {
    await purgeEdgeCatalog(origin, scope);
  } catch (error) {
    // A cache purge failure must never fail the write that already succeeded, but it
    // should still be visible in the Worker logs instead of silently leaving stale data.
    console.error("Storefront cache purge failed:", scope, error instanceof Error ? error.message : error);
  }
}

async function purgeEdgeCatalog(origin: string, scope: CatalogInvalidationScope): Promise<void> {
  const groups = groupsForScope(scope);
  const keys = new Set<string>();
  for (const group of groups) {
    keys.add(origin + BASE_KEYS[group]);
  }
  for (const key of trackedKeys) {
    if (groups.has(keyGroup(key))) {
      keys.add(key);
    }
  }
  for (const key of keys) {
    trackedKeys.delete(key);
  }
  const cache = defaultCache();
  if (!cache) {
    return;
  }
  await Promise.all(Array.from(keys, (key) => cache.delete(new Request(key, { method: "GET" })).catch(() => false)));
}

/**
 * One layer for the public catalogue:
 *  - exact public GETs are looked up in the colo Cache API before auth/session work;
 *  - a miss runs the route and stores only a clean 200 JSON response for five seconds;
 *  - only successful catalogue-affecting writes purge the affected key group, awaited so the
 *    next read is a guaranteed MISS; in-flight cache writes are drained before deletion;
 *  - reads, HEAD, auth, cart preview and private APIs are explicitly no-store.
 *
 * The same middleware owns the browser Cache-Control policy, so a full reload always
 * revalidates with the Worker while fingerprinted assets are cached by public/_headers.
 */
export function storefrontCache(): MiddlewareHandler<AppContext> {
  return async (c, next) => {
    const method = c.req.method.toUpperCase();
    const url = new URL(c.req.url);
    const pathname = url.pathname;
    const mutationScope = catalogInvalidationScope(method, pathname);

    if (method !== "GET" && method !== "HEAD") {
      await next();
      const response = c.res;
      if (mutationScope && response.ok) {
        // Bump first so reads that began before the write cannot cache their result, then
        // wait for cache writes that already started and delete only the affected keys.
        edgeGeneration += 1;
        await purgeAfterDrain(url.origin, mutationScope);
        // A read that began after the first bump can still register a cache.put while the
        // purge is running. Bump again so any in-flight put removes itself when it settles,
        // then drain and delete once more to catch puts that landed during the purge.
        edgeGeneration += 1;
        await purgeAfterDrain(url.origin, mutationScope);
      }
      c.header("Cache-Control", NO_STORE);
      return;
    }

    if (method === "HEAD") {
      await next();
      const response = c.res;
      const publicRead = isPublicStoreReadPath(pathname);
      c.header(
        "Cache-Control",
        publicRead && response.ok && !response.headers.has("set-cookie") ? BROWSER_CACHE_CONTROL : NO_STORE,
      );
      return;
    }

    if (!isPublicStoreReadPath(pathname)) {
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
    const hasSetCookie = response.headers.has("set-cookie");
    const cacheable =
      Boolean(cache) &&
      response.status === 200 &&
      (response.headers.get("content-type") ?? "").includes("application/json") &&
      !hasSetCookie;

    const browserCacheControl = response.ok && !hasSetCookie ? BROWSER_CACHE_CONTROL : NO_STORE;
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
    if (generation !== edgeGeneration) {
      // A catalogue mutation purged the cache while this response was being buffered.
      return;
    }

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
    trackPut(c, cacheRequest, cache.put(cacheRequest, stored), generation);
  };
}
