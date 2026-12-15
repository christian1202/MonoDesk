/**
 * Cache policy and edge-cache invalidation assertions (no network, no D1).
 *
 *   npx tsx scripts/test-cache.ts
 */
import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppContext } from "../src/server/types";
import { catalogInvalidationScope, isCatalogMutatingRequest, isPublicStoreReadPath } from "../src/shared/cache-policy";
import { storefrontCache } from "../src/server/middleware/storefront-cache";

let passed = 0;
let failed = 0;

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    console.log("  PASS  " + name);
  } else {
    failed += 1;
    console.log("  FAIL  " + name + (detail === undefined ? "" : " -> " + JSON.stringify(detail)));
  }
}

/** Minimal in-memory stand-in for the Workers Cache API. */
class FakeCache {
  private readonly entries = new Map<
    string,
    { status: number; statusText: string; headers: [string, string][]; body: ArrayBuffer }
  >();

  private key(request: Request | string): string {
    return typeof request === "string" ? request : request.url;
  }

  async match(request: Request | string): Promise<Response | undefined> {
    const entry = this.entries.get(this.key(request));
    if (!entry) {
      return undefined;
    }
    return new Response(entry.body.slice(0), {
      status: entry.status,
      statusText: entry.statusText,
      headers: new Headers(entry.headers),
    });
  }

  async put(request: Request | string, response: Response): Promise<void> {
    const body = await response.arrayBuffer();
    this.entries.set(this.key(request), {
      status: response.status,
      statusText: response.statusText,
      headers: Array.from(response.headers.entries()),
      body,
    });
  }

  async delete(request: Request | string): Promise<boolean> {
    return this.entries.delete(this.key(request));
  }
}

async function policyChecks(): Promise<void> {
  console.log("\nPublic read allowlist");
  check("categories", isPublicStoreReadPath("/api/store/categories"));
  check("promos with query", isPublicStoreReadPath("/api/store/promos?x=1"));
  check("products list", isPublicStoreReadPath("/api/store/products?category=desk&sort=price"));
  check("product detail", isPublicStoreReadPath("/api/store/products/brass-pen-cup"));
  check("reviews are not cached", !isPublicStoreReadPath("/api/store/products/brass-pen-cup/reviews"));
  check("cart preview is not cached", !isPublicStoreReadPath("/api/store/cart/preview"));
  check("orders are not cached", !isPublicStoreReadPath("/api/store/orders"));
  check("admin is not cached", !isPublicStoreReadPath("/api/admin/products"));
  check("deep product path is not cached", !isPublicStoreReadPath("/api/store/products/a/b"));

  console.log("\nMutation scopes");
  const scope = (method: string, path: string) => catalogInvalidationScope(method, path);
  check("GET never invalidates", scope("GET", "/api/admin/products") === null);
  check("HEAD never invalidates", scope("HEAD", "/api/store/orders") === null);
  check("OPTIONS never invalidates", scope("OPTIONS", "/api/admin/promos") === null);
  check("category write", scope("PATCH", "/api/admin/categories/1") === "catalog");
  check("product write", scope("DELETE", "/api/admin/products/2") === "catalog");
  check("promo write", scope("POST", "/api/admin/promos") === "promos");
  check("review delete", scope("DELETE", "/api/admin/reviews/3") === "products");
  check("admin order status", scope("PATCH", "/api/admin/orders/7/status") === "products");
  check("return update", scope("PATCH", "/api/admin/returns/2") === "products");
  check("review publish", scope("POST", "/api/store/products/a/reviews") === "products");
  check("order create invalidates products and promos", scope("POST", "/api/store/orders") === "products+promos");
  check("guest cancel invalidates stock", scope("POST", "/api/store/orders/cancel") === "products");
  check("customer cancel invalidates stock", scope("POST", "/api/account/orders/ORD-1/cancel") === "products");
  check("cart preview does not invalidate", scope("POST", "/api/store/cart/preview") === null);
  check("login does not invalidate", scope("POST", "/api/auth/login") === null);
  check("order tracking does not invalidate", scope("POST", "/api/store/orders/track") === null);
  check("account profile write does not invalidate", scope("PATCH", "/api/account/profile") === null);
  check("order create is catalog-mutating", isCatalogMutatingRequest("POST", "/api/store/orders"));
  check("cart preview is not catalog-mutating", !isCatalogMutatingRequest("POST", "/api/store/cart/preview"));
}

async function edgeCacheChecks(): Promise<void> {
  console.log("\nEdge cache invalidation");
  const cache = new FakeCache();
  (globalThis as unknown as { caches: unknown }).caches = { default: cache };
  const origin = "http://cache.test";
  let productReads = 0;
  let promoReads = 0;
  let promoMutationStatus: ContentfulStatusCode = 200;
  let orderStatus: ContentfulStatusCode = 201;

  const app = new Hono<AppContext>();
  app.use("*", storefrontCache());
  app.get("/api/store/products", (c) => {
    productReads += 1;
    return c.json([{ id: 1, stock: 5 }]);
  });
  app.get("/api/store/promos", (c) => {
    promoReads += 1;
    return c.json([{ code: "SAVE10" }]);
  });
  app.post("/api/store/orders", (c) => c.json({ ok: orderStatus < 400 }, orderStatus));
  app.post("/api/store/cart/preview", (c) => c.json({ items: [] }));
  app.post("/api/admin/promos", (c) => c.json({ ok: promoMutationStatus < 400 }, promoMutationStatus));
  app.get("/api/auth/me", (c) => c.json({ user: null }));

  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  const get = async (path: string) => {
    const response = await app.request(origin + path);
    await settle();
    return response;
  };
  const post = async (path: string) => {
    const response = await app.request(origin + path, { method: "POST" });
    await settle();
    return response;
  };

  check("first product read is a MISS", (await get("/api/store/products")).headers.get("x-edge-cache") === "MISS");
  const productHit = await get("/api/store/products");
  check("second product read is a HIT", productHit.headers.get("x-edge-cache") === "HIT");
  check("HIT does not rerun the route", productReads === 1, { productReads });
  check("first promo read is a MISS", (await get("/api/store/promos")).headers.get("x-edge-cache") === "MISS");
  check("second promo read is a HIT", (await get("/api/store/promos")).headers.get("x-edge-cache") === "HIT");
  check("promo HIT does not rerun the route", promoReads === 1, { promoReads });

  await post("/api/store/orders");
  check(
    "order creation purges cached products",
    (await get("/api/store/products")).headers.get("x-edge-cache") === "MISS",
  );
  check("order creation purges cached promos", (await get("/api/store/promos")).headers.get("x-edge-cache") === "MISS");
  await get("/api/store/products");
  await get("/api/store/promos");

  await post("/api/store/cart/preview");
  check("cart preview keeps cached products", (await get("/api/store/products")).headers.get("x-edge-cache") === "HIT");
  check("cart preview keeps cached promos", (await get("/api/store/promos")).headers.get("x-edge-cache") === "HIT");

  await post("/api/admin/promos");
  check("promo write keeps cached products", (await get("/api/store/products")).headers.get("x-edge-cache") === "HIT");
  check("promo write purges cached promos", (await get("/api/store/promos")).headers.get("x-edge-cache") === "MISS");
  await get("/api/store/promos");

  promoMutationStatus = 400;
  await post("/api/admin/promos");
  check(
    "failed promo write keeps cached promos",
    (await get("/api/store/promos")).headers.get("x-edge-cache") === "HIT",
  );
  promoMutationStatus = 200;

  orderStatus = 400;
  await post("/api/store/orders");
  check(
    "failed order creation keeps cached products",
    (await get("/api/store/products")).headers.get("x-edge-cache") === "HIT",
  );
  orderStatus = 201;

  const auth = await get("/api/auth/me");
  check(
    "private GET is never cached",
    auth.headers.get("Cache-Control") === "no-store" && auth.headers.get("x-edge-cache") === null,
  );
}

await policyChecks();
await edgeCacheChecks();
console.log("\n" + passed + " passed, " + failed + " failed");
if (failed > 0) {
  process.exit(1);
}
