/**
 * Shared cache policy for the public storefront (client memory cache + edge cache)
 * and the catalogue mutation invalidation contract.
 *
 * Keep this module dependency-free so both the browser bundle and the Worker import it.
 */

/** Public storefront GET paths allowed to share a public cache entry (query string ignored). */
const PUBLIC_STORE_READ = /^\/api\/store\/(?:categories|promos|products(?:\/[^/]+)?)$/;

function pathnameOf(path: string): string {
  const queryIndex = path.indexOf("?");
  const hashIndex = path.indexOf("#");
  let end = path.length;
  if (queryIndex !== -1 && queryIndex < end) end = queryIndex;
  if (hashIndex !== -1 && hashIndex < end) end = hashIndex;
  return path.slice(0, end);
}

export type CatalogInvalidationScope = "catalog" | "products" | "promos" | "products+promos";

interface CatalogMutationRoute {
  pattern: RegExp;
  scope: CatalogInvalidationScope;
}

/**
 * Successful writes that can change a public storefront read:
 *  - "catalog":  categories and products (category names/slugs/counts and product responses)
 *  - "products": product list + product detail (stock, units sold, reviews)
 *  - "promos":   promos only
 *  - "products+promos": order creation (stock and promo redemption counters)
 *
 * Deliberately excluded: auth/login/register/logout, cart preview, account profile writes,
 * order tracking, admin order notes, admin/account reads, and every GET/HEAD/OPTIONS.
 * Admin order status and return updates are included because cancelling/restocking changes
 * product stock; guest order cancel restocks via a DB trigger; order create decrements stock.
 */
const CATALOG_MUTATION_ROUTES: readonly CatalogMutationRoute[] = [
  { pattern: /^\/api\/admin\/categories(?:\/[^/]+)?$/, scope: "catalog" },
  { pattern: /^\/api\/admin\/products(?:\/[^/]+)?$/, scope: "catalog" },
  { pattern: /^\/api\/admin\/promos(?:\/[^/]+)?$/, scope: "promos" },
  { pattern: /^\/api\/admin\/reviews\/[^/]+$/, scope: "products" },
  { pattern: /^\/api\/admin\/orders\/[^/]+\/status$/, scope: "products" },
  { pattern: /^\/api\/admin\/returns\/[^/]+$/, scope: "products" },
  { pattern: /^\/api\/store\/products\/[^/]+\/reviews$/, scope: "products" },
  { pattern: /^\/api\/store\/orders$/, scope: "products+promos" },
  { pattern: /^\/api\/store\/orders\/cancel$/, scope: "products" },
  { pattern: /^\/api\/account\/orders\/[^/]+\/cancel$/, scope: "products" },
];

function isSafeReadMethod(method: string): boolean {
  const upper = method.toUpperCase();
  return upper === "GET" || upper === "HEAD" || upper === "OPTIONS";
}

/** True when the path is a cacheable public storefront read. Query string/hash are ignored. */
export function isPublicStoreReadPath(path: string): boolean {
  return PUBLIC_STORE_READ.test(pathnameOf(path));
}

/**
 * Invalidation scope for a catalogue-affecting write, or null when the request must not
 * invalidate public catalogue caches. Callers still check the response succeeded (2xx)
 * before purging.
 */
export function catalogInvalidationScope(method: string, path: string): CatalogInvalidationScope | null {
  if (isSafeReadMethod(method)) {
    return null;
  }
  const pathname = pathnameOf(path);
  for (const route of CATALOG_MUTATION_ROUTES) {
    if (route.pattern.test(pathname)) {
      return route.scope;
    }
  }
  return null;
}

/** True only for catalogue-affecting writes; reads and unrelated writes return false. */
export function isCatalogMutatingRequest(method: string, path: string): boolean {
  return catalogInvalidationScope(method, path) !== null;
}
