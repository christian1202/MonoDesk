import type { ApiErrorBody } from "../../shared/dto";

/** A non-2xx API response, carrying the envelope the Worker always returns. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ApiErrorBody["error"]["details"];

  constructor(status: number, body: ApiErrorBody | null) {
    super(body?.error.message ?? "Something went wrong. Please try again.");
    this.name = "ApiError";
    this.status = status;
    this.code = body?.error.code ?? "UNKNOWN";
    this.details = body?.error.details ?? null;
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
}

/** Public catalogue endpoints where a short-lived client copy is both safe and useful. */
const CACHEABLE_STORE_PATH = /^\/api\/store\/(categories|promos|products(?:\/[^/?#]+)?)$/;
const META_TTL_MS = 30_000;
const CATALOG_TTL_MS = 15_000;
const MAX_STORE_ENTRIES = 60;

interface StoreCacheEntry {
  expiresAt: number;
  value: unknown;
}

const storeCache = new Map<string, StoreCacheEntry>();
const storeInflight = new Map<string, Promise<unknown>>();
let storeGeneration = 0;

/**
 * Canonical cache key for the public storefront reads. Query order must not create
 * duplicate copies, and a path with a private suffix (reviews, cart, orders) never
 * matches. Anything outside the allowlist stays uncached.
 */
function storeCacheKey(path: string): string | null {
  const queryIndex = path.indexOf("?");
  const pathname = queryIndex === -1 ? path : path.slice(0, queryIndex);
  if (!CACHEABLE_STORE_PATH.test(pathname)) {
    return null;
  }
  if (queryIndex === -1) {
    return pathname;
  }
  const query = path.slice(queryIndex + 1);
  if (!query) {
    return pathname;
  }
  const pairs = Array.from(new URLSearchParams(query).entries()).sort(([leftKey, leftValue], [rightKey, rightValue]) =>
    leftKey === rightKey ? leftValue.localeCompare(rightValue) : leftKey.localeCompare(rightKey),
  );
  const canonical = new URLSearchParams(pairs).toString();
  return canonical ? pathname + "?" + canonical : pathname;
}

function ttlForStoreKey(key: string): number {
  return key.startsWith("/api/store/categories") || key.startsWith("/api/store/promos")
    ? META_TTL_MS
    : CATALOG_TTL_MS;
}

function readStoreEntry<T>(key: string): T | undefined {
  const entry = storeCache.get(key);
  if (!entry) {
    return undefined;
  }
  if (entry.expiresAt <= Date.now()) {
    storeCache.delete(key);
    return undefined;
  }
  // Refresh recency so a small set of hot products survives while the list churns.
  storeCache.delete(key);
  storeCache.set(key, entry);
  return entry.value as T;
}

function writeStoreEntry(key: string, value: unknown): void {
  storeCache.delete(key);
  storeCache.set(key, { value, expiresAt: Date.now() + ttlForStoreKey(key) });
  while (storeCache.size > MAX_STORE_ENTRIES) {
    const oldest = storeCache.keys().next().value as string | undefined;
    if (oldest === undefined) {
      break;
    }
    storeCache.delete(oldest);
  }
}

/**
 * Drop every cached storefront read. Called when any write starts and when it finishes:
 * the generation check below makes sure a GET that raced a mutation cannot repopulate
 * the cache with the pre-mutation response.
 */
function dropStoreCache(): void {
  storeGeneration += 1;
  storeCache.clear();
  storeInflight.clear();
}

/**
 * Other tabs keep their own module cache, so a write in one tab also drops the
 * catalogue copy held by its siblings. Without this, an admin edit could leave a
 * second open storefront tab serving the previous price until its TTL ran out.
 */
const storeCacheChannel: BroadcastChannel | null =
  typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("monodesk-store-cache");

if (storeCacheChannel) {
  storeCacheChannel.onmessage = () => dropStoreCache();
}

export function clearStoreCache(): void {
  dropStoreCache();
  storeCacheChannel?.postMessage("invalidate");
}

/** Synchronous fresh-cache read used to paint an already-seen page without a skeleton. */
export function readStoreCache<T>(path: string): T | undefined {
  const key = storeCacheKey(path);
  return key ? readStoreEntry<T>(key) : undefined;
}

function abortError(): DOMException {
  return new DOMException("The operation was aborted.", "AbortError");
}

function waitForAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) {
    return promise;
  }
  if (signal.aborted) {
    return Promise.reject(abortError());
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(abortError());
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (reason: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(reason);
      },
    );
  });
}

async function fetchJson<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await fetch(path, {
    method: options.method ?? "GET",
    credentials: "same-origin",
    headers: options.body === undefined ? undefined : { "content-type": "application/json" },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text.length > 0) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    throw new ApiError(response.status, parsed as ApiErrorBody | null);
  }

  return parsed as T;
}

function cachedStoreGet<T>(key: string, path: string, signal?: AbortSignal): Promise<T> {
  const cached = readStoreEntry<T>(key);
  if (cached !== undefined) {
    return Promise.resolve(cached);
  }

  let pending = storeInflight.get(key) as Promise<T> | undefined;
  if (!pending) {
    const generation = storeGeneration;
    pending = fetchJson<T>(path, { method: "GET" }).then(
      (value) => {
        storeInflight.delete(key);
        if (generation === storeGeneration) {
          writeStoreEntry(key, value);
        }
        return value;
      },
      (reason: unknown) => {
        storeInflight.delete(key);
        throw reason;
      },
    );
    storeInflight.set(key, pending);
  }

  // A caller that navigates away stops waiting, but the shared request keeps warming
  // the cache for the page the shopper is actually heading towards.
  return waitForAbort(pending, signal);
}

/** Warm a product detail (or another allowlisted storefront GET) before the click lands. */
export function prefetchStorePath(path: string): void {
  const key = storeCacheKey(path);
  if (!key || readStoreEntry(key) !== undefined || storeInflight.has(key)) {
    return;
  }
  void cachedStoreGet<unknown>(key, path).catch(() => undefined);
}

/**
 * Single fetch entry point: same-origin cookies, JSON in and out, and every failure
 * surfaced as an ApiError so screens can render one consistent message shape.
 * Public storefront GETs are served from a short-lived memory cache with request
 * coalescing; admin, auth, account, cart and order calls always hit the network.
 */
export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? "GET";
  if (method === "GET") {
    const key = storeCacheKey(path);
    if (key) {
      return cachedStoreGet<T>(key, path, options.signal);
    }
  } else {
    clearStoreCache();
  }

  const value = await fetchJson<T>(path, options);
  if (method !== "GET") {
    clearStoreCache();
  }
  return value;
}

/** Field-level validation messages keyed by form field name. */
export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) {
    return {};
  }
  const fields = error.details?.fields ?? [];
  const result: Record<string, string> = {};
  for (const field of fields) {
    if (!result[field.path]) {
      result[field.path] = field.message;
    }
  }
  return result;
}
