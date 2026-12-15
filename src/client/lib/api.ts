import type { ApiErrorBody } from "../../shared/dto";
import { isCatalogMutatingRequest, isPublicStoreReadPath } from "../../shared/cache-policy";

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

const META_TTL_MS = 30_000;
const CATALOG_TTL_MS = 15_000;
// Expired entries survive briefly so a returning page can paint the last known
// catalogue while its normal mount request revalidates it.
const META_STALE_MS = 120_000;
const CATALOG_STALE_MS = 60_000;
const MAX_STORE_ENTRIES = 60;

interface StoreCacheEntry {
  expiresAt: number;
  staleUntil: number;
  value: unknown;
}

const storeCache = new Map<string, StoreCacheEntry>();
const storeInflight = new Map<string, Promise<unknown>>();
let storeGeneration = 0;
const PREFETCH_DELAY_MS = 200;
const PREFETCH_CONCURRENCY = 3;
const MAX_PREFETCH_QUEUE = 12;
const prefetchQueue: string[] = [];
const prefetchQueued = new Set<string>();
let prefetchActive = 0;
let prefetchTimer: number | null = null;

/**
 * Canonical cache key for the public storefront reads. Query order must not create
 * duplicate copies, and a path with a private suffix (reviews, cart, orders) never
 * matches. Anything outside the allowlist stays uncached.
 */
function storeCacheKey(path: string): string | null {
  const queryIndex = path.indexOf("?");
  const pathname = queryIndex === -1 ? path : path.slice(0, queryIndex);
  if (!isPublicStoreReadPath(pathname)) {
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
  return key.startsWith("/api/store/categories") || key.startsWith("/api/store/promos") ? META_TTL_MS : CATALOG_TTL_MS;
}

function staleTtlForStoreKey(key: string): number {
  return key.startsWith("/api/store/categories") || key.startsWith("/api/store/promos")
    ? META_STALE_MS
    : CATALOG_STALE_MS;
}

function readStoreEntry<T>(key: string): T | undefined {
  const entry = storeCache.get(key);
  if (!entry) {
    return undefined;
  }
  if (entry.expiresAt <= Date.now()) {
    // The API path treats an expired entry as a miss and revalidates it.
    if (entry.staleUntil <= Date.now()) {
      storeCache.delete(key);
    }
    return undefined;
  }
  // Refresh recency so a small set of hot products survives while the list churns.
  storeCache.delete(key);
  storeCache.set(key, entry);
  return entry.value as T;
}

function writeStoreEntry(key: string, value: unknown): void {
  storeCache.delete(key);
  const now = Date.now();
  const ttl = ttlForStoreKey(key);
  storeCache.set(key, {
    value,
    expiresAt: now + ttl,
    staleUntil: now + ttl + staleTtlForStoreKey(key),
  });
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

/**
 * Drop one cached storefront read (for example a product detail after a new review) so the
 * next mount fetches fresh data. Bumping the generation stops an already in-flight response
 * from repopulating the entry after it was invalidated.
 */
export function invalidateStoreCachePath(path: string): void {
  const key = storeCacheKey(path);
  if (!key) {
    return;
  }
  storeCache.delete(key);
  storeInflight.delete(key);
  storeGeneration += 1;
}

/**
 * Synchronous paint-cache read: returns a fresh entry, or a recently expired one
 * while it is still inside its stale window. Components still run their normal
 * mount request, which treats the stale entry as a miss and replaces it.
 */
export function readStoreCache<T>(path: string): T | undefined {
  const key = storeCacheKey(path);
  if (!key) {
    return undefined;
  }
  const fresh = readStoreEntry<T>(key);
  if (fresh !== undefined) {
    return fresh;
  }
  const entry = storeCache.get(key);
  if (!entry) {
    return undefined;
  }
  if (entry.staleUntil <= Date.now()) {
    storeCache.delete(key);
    return undefined;
  }
  return entry.value as T;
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

const INVALID_RESPONSE_BODY: ApiErrorBody = {
  error: {
    code: "INVALID_RESPONSE",
    message: "The server returned an unexpected response. Please try again.",
    details: null,
  },
};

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

  if (!response.ok) {
    let parsed: unknown = null;
    if (text.length > 0) {
      try {
        parsed = JSON.parse(text);
      } catch {
        // A non-JSON error body still becomes an ApiError with the default safe message.
        parsed = null;
      }
    }
    throw new ApiError(response.status, parsed as ApiErrorBody | null);
  }

  if (text.length === 0) {
    return null as T;
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError(response.status, INVALID_RESPONSE_BODY);
  }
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

function connectionAllowsPrefetch(): boolean {
  if (typeof navigator === "undefined") {
    return false;
  }
  const connection = (
    navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }
  ).connection;
  if (connection?.saveData) {
    return false;
  }
  return connection?.effectiveType !== "slow-2g" && connection?.effectiveType !== "2g";
}

function schedulePrefetchDrain(delay = PREFETCH_DELAY_MS): void {
  if (prefetchTimer !== null || prefetchQueue.length === 0) {
    return;
  }
  prefetchTimer = window.setTimeout(() => {
    prefetchTimer = null;
    drainPrefetchQueue();
  }, delay);
}

function drainPrefetchQueue(): void {
  if (!connectionAllowsPrefetch()) {
    for (const path of prefetchQueue) {
      const key = storeCacheKey(path);
      if (key) {
        prefetchQueued.delete(key);
      }
    }
    prefetchQueue.length = 0;
    return;
  }
  while (prefetchActive < PREFETCH_CONCURRENCY && prefetchQueue.length > 0) {
    const path = prefetchQueue.shift();
    if (path === undefined) {
      break;
    }
    const key = storeCacheKey(path);
    if (!key) {
      continue;
    }
    if (readStoreEntry(key) !== undefined || storeInflight.has(key)) {
      prefetchQueued.delete(key);
      continue;
    }
    prefetchActive += 1;
    void cachedStoreGet<unknown>(key, path)
      .catch(() => undefined)
      .finally(() => {
        prefetchActive -= 1;
        prefetchQueued.delete(key);
        schedulePrefetchDrain(0);
      });
  }
}

/**
 * Queue a public storefront read for after the current page has settled. Visible
 * product cards and the home hero use this so a touch tap does not pay the whole
 * detail request; hover/pointer/focus still use the immediate prefetchStorePath.
 */
export function prefetchStorePathSoon(path: string): void {
  if (typeof window === "undefined" || !connectionAllowsPrefetch()) {
    return;
  }
  const key = storeCacheKey(path);
  if (!key || readStoreEntry(key) !== undefined || storeInflight.has(key) || prefetchQueued.has(key)) {
    return;
  }
  if (prefetchQueue.length >= MAX_PREFETCH_QUEUE) {
    return;
  }
  prefetchQueued.add(key);
  prefetchQueue.push(path);
  schedulePrefetchDrain();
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
  }

  const value = await fetchJson<T>(path, options);
  if (isCatalogMutatingRequest(method, path)) {
    // Only a successful catalogue write invalidates the catalogue copy. The generation bump
    // inside clearStoreCache drops any in-flight read that started before the mutation.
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
