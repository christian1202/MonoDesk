/**
 * A tiny per-isolate cache for the public catalogue reads (products, categories, products/:slug).
 *
 * Why this shape: Workers are stateless and scale horizontally, so 1,000 concurrent
 * visitors are spread over many isolates. Within each isolate the browse pages collapse
 * to one D1 read per URL every few seconds, and concurrent misses for the same key are
 * coalesced into a single query so a cold cache cannot stampede D1. The TTL is short
 * (5 s) and admin mutations purge the cache in the isolate that served the write, so an
 * edit is visible on the very next refresh from that isolate and within 5 s everywhere.
 * Nothing here is shared state across requests that must be correct for checkout:
 * orders never read from this cache.
 */
interface Entry {
  expiresAt: number;
  value: unknown;
}

const TTL_MS = 5_000;
const MAX_ENTRIES = 200;

const entries = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();

function evictIfNeeded(): void {
  if (entries.size < MAX_ENTRIES) {
    return;
  }
  const now = Date.now();
  for (const [key, entry] of entries) {
    if (entry.expiresAt <= now) {
      entries.delete(key);
    }
  }
  while (entries.size >= MAX_ENTRIES) {
    const oldest = entries.keys().next().value;
    if (oldest === undefined) {
      break;
    }
    entries.delete(oldest);
  }
}

/** Returns the cached value, or runs the producer once even if many callers ask together. */
export async function cachedValue<T>(
  key: string,
  producer: () => Promise<T>,
  ttlMs: number = TTL_MS,
): Promise<{ value: T; hit: boolean }> {
  const entry = entries.get(key);
  if (entry && entry.expiresAt > Date.now()) {
    return { value: entry.value as T, hit: true };
  }
  if (entry) {
    entries.delete(key);
  }

  const existing = inflight.get(key);
  if (existing) {
    return { value: (await existing) as T, hit: true };
  }

  const promise = producer()
    .then((value) => {
      evictIfNeeded();
      entries.set(key, { expiresAt: Date.now() + ttlMs, value });
      return value;
    })
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, promise);
  return { value: await promise, hit: false };
}

/** Called after any admin catalogue/promo/review write. */
export function purgeCatalogCache(): void {
  entries.clear();
  inflight.clear();
}

/** Exposed for the load test so a run can measure cold and warm paths separately. */
export function catalogCacheSize(): number {
  return entries.size;
}
