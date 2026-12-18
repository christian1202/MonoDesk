/**
 * Load and concurrency probe for MonoDesk.
 *
 * Two scenarios:
 *   1. Read burst - N concurrent shoppers hit the catalogue endpoints at once. The
 *      storefront routes are cached per isolate for 5 seconds (src/server/lib/micro-cache.ts),
 *      so this measures how the Worker handles a crowd on the same few URLs.
 *   2. Oversell race - a product with stock 3 receives 10 simultaneous checkouts.
 *      Exactly three must succeed; the D1 batch keeps stock and units sold consistent.
 *
 * Usage:
 *   npm run test:load                              # local dev server, 1000 reads
 *   npm run test:load -- --base=https://monodesk.flowcheck.workers.dev
 *   npm run test:load -- --concurrency=1000 --requests=1000 --race=10
 *
 * The race runs its checkouts with distinct cf-connecting-ip values so the local
 * order rate limiter (10 orders per minute per IP) does not mask the stock race; on
 * Cloudflare the edge sets that header itself, so the race is a local proof.
 */
type BurstRow = { path: string; status: number; ms: number; cache: string | null; error?: string };
type LoadApiCategory = { id: number; slug: string };
type LoadApiProduct = { id: number; name: string; slug: string; stock: number; soldCount: number };
type LoadApiBody = {
  categories?: LoadApiCategory[];
  products?: LoadApiProduct[];
  product?: LoadApiProduct;
  order?: { id?: number };
  error?: { code?: string };
  raw?: string;
};
type LoadApiResponse = { status: number; body: LoadApiBody; headers: Headers };

function requireProduct(body: LoadApiBody, context: string): LoadApiProduct {
  if (!body.product) throw new Error(`${context}: response did not include a product`);
  return body.product;
}
type HeadersWithSetCookie = Headers & { getSetCookie?: () => string[] };

function parseApiBody(text: string): LoadApiBody {
  if (!text) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as LoadApiBody)
      : { raw: text };
  } catch {
    return { raw: text };
  }
}

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...rest] = arg.replace(/^--/, "").split("=");
    return [key, rest.length ? rest.join("=") : "1"];
  }),
);

const USAGE =
  "Usage: npm run test:load -- [--base=URL] [--concurrency=N] [--requests=N] [--race=N] (N must be a positive integer)";

function parsePositiveIntegerArg(raw: string | undefined, fallback: number, flag: string): number {
  if (raw === undefined) return fallback;
  if (!/^\d+$/.test(raw)) {
    console.error(`Invalid ${flag}: "${raw}". Expected a positive integer.`);
    console.error(USAGE);
    process.exit(1);
  }
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    console.error(`Invalid ${flag}: "${raw}". Expected a positive integer.`);
    console.error(USAGE);
    process.exit(1);
  }
  return parsed;
}

const BASE = (args.base ?? process.env.BASE_URL ?? "http://localhost:5173").replace(/\/$/, "");
const CONCURRENCY = parsePositiveIntegerArg(args.concurrency, 1000, "--concurrency");
const REQUESTS = parsePositiveIntegerArg(args.requests, 1000, "--requests");
const RACE_REQUESTS = parsePositiveIntegerArg(args.race, 10, "--race");
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "admin@monodesk.demo";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "MonoDeskDemo2026";

const ENDPOINTS = [
  "/api/store/products",
  "/api/store/products?q=pen&sort=price_asc",
  "/api/store/products/brass-task-lamp",
  "/api/store/products/contour-mechanical-pencil",
  "/api/store/categories",
  "/api/store/promos",
];

const failures: string[] = [];

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index] ?? 0;
}

async function call(
  method: string,
  path: string,
  options: { body?: unknown; cookie?: string; headers?: Record<string, string>; timeoutMs?: number } = {},
): Promise<LoadApiResponse> {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      accept: "application/json",
      ...(options.body !== undefined ? { "content-type": "application/json" } : {}),
      ...(options.cookie ? { cookie: options.cookie } : {}),
      ...options.headers,
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(options.timeoutMs ?? 30_000),
  });
  const body = parseApiBody(await res.text());
  return { status: res.status, body, headers: res.headers };
}

function sessionCookie(headers: Headers): string {
  const values = (headers as HeadersWithSetCookie).getSetCookie?.() ?? [];
  const raw = values.find((value: string) => value.startsWith("monodesk_admin=")) ?? headers.get("set-cookie") ?? "";
  return raw.split(";")[0] ?? "";
}

async function adminLogin(): Promise<string> {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const res = await call("POST", "/api/admin/login", { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
    if (res.status === 200) return sessionCookie(res.headers);
    if (res.status === 429 && attempt < 3) {
      console.log("admin login is rate limited; waiting 61 s for the window to roll over...");
      await new Promise((resolve) => setTimeout(resolve, 61_000));
      continue;
    }
    throw new Error(`admin login failed: HTTP ${res.status} ${JSON.stringify(res.body)}`);
  }
  throw new Error("admin login failed after retries");
}

async function readBurst(): Promise<void> {
  console.log(`\nRead burst: ${REQUESTS} requests, concurrency ${CONCURRENCY}, base ${BASE}`);
  const rows: BurstRow[] = [];
  let next = 0;
  const started = performance.now();
  const worker = async (): Promise<void> => {
    while (true) {
      const index = next;
      next += 1;
      if (index >= REQUESTS) return;
      const path = ENDPOINTS[index % ENDPOINTS.length] ?? ENDPOINTS[0]!;
      const begin = performance.now();
      try {
        const res = await fetch(BASE + path, {
          headers: { accept: "application/json" },
          signal: AbortSignal.timeout(30_000),
        });
        const text = await res.text();
        rows.push({
          path,
          status: res.status,
          ms: performance.now() - begin,
          cache: res.headers.get("x-cache"),
          error: res.ok && text.length > 2 ? undefined : `empty or error body (${text.slice(0, 80)})`,
        });
      } catch (error) {
        rows.push({ path, status: 0, ms: performance.now() - begin, cache: null, error: String(error) });
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  const elapsedMs = performance.now() - started;
  const latencies = rows.map((row) => row.ms).sort((a, b) => a - b);
  const ok = rows.filter((row) => row.error === undefined && row.status >= 200 && row.status < 300);
  const errors = rows.length - ok.length;
  const statuses: Record<string, number> = {};
  for (const row of rows) statuses[String(row.status)] = (statuses[String(row.status)] ?? 0) + 1;
  const cacheHits = rows.filter((row) => row.cache === "HIT").length;
  const cacheMisses = rows.filter((row) => row.cache === "MISS").length;
  const mean = latencies.reduce((sum, value) => sum + value, 0) / Math.max(1, latencies.length);
  const rps = (rows.length / Math.max(1, elapsedMs)) * 1000;
  console.log(`  completed ${rows.length} in ${Math.round(elapsedMs)} ms  =  ${rps.toFixed(0)} req/s`);
  console.log(
    `  latency ms  p50 ${percentile(latencies, 50).toFixed(0)}  p95 ${percentile(latencies, 95).toFixed(0)}  p99 ${percentile(latencies, 99).toFixed(0)}  max ${(latencies.at(-1) ?? 0).toFixed(0)}  mean ${mean.toFixed(0)}`,
  );
  console.log(`  statuses ${JSON.stringify(statuses)}  cache HIT ${cacheHits} / MISS ${cacheMisses}  errors ${errors}`);
  if (errors > 0) {
    const sample = rows.filter((row) => row.error !== undefined).slice(0, 3);
    console.log("  sample errors:", JSON.stringify(sample));
    failures.push(`${errors} of ${rows.length} concurrent reads failed`);
  }
}

async function oversellRace(): Promise<void> {
  console.log(`\nOversell race: stock 3, ${RACE_REQUESTS} simultaneous checkouts`);
  const cookie = await adminLogin();
  const categories = await call("GET", "/api/admin/categories", { cookie });
  const category =
    (categories.body?.categories ?? []).find((row) => row.slug === "desk-accessories") ??
    categories.body?.categories?.[0];
  if (!category) throw new Error("no category available for the race product");

  const stamp = Date.now().toString(36);
  // One fixed, hidden test product is reused across runs: order history references a
  // product with ON DELETE RESTRICT, so the probe hides it instead of deleting it.
  const name = "Load Test Tray";
  const priceCentavos = 45_000;
  const stock = 3;
  const existing = await call("GET", `/api/admin/products?q=${encodeURIComponent(name)}`, { cookie });
  const existingRow = (existing.body?.products ?? []).find((row) => row.name === name);
  let product: LoadApiProduct;
  if (existingRow) {
    const reset = await call("PATCH", `/api/admin/products/${existingRow.id}`, {
      cookie,
      body: { stock, priceCentavos, isActive: true },
    });
    if (reset.status !== 200)
      throw new Error(`could not reset race product: HTTP ${reset.status} ${JSON.stringify(reset.body)}`);
    product = requireProduct(reset.body, "could not reset race product");
  } else {
    const created = await call("POST", "/api/admin/products", {
      cookie,
      body: {
        name,
        categoryId: category.id,
        description:
          "Temporary product used by scripts/load-test.ts to prove that concurrent checkouts cannot oversell.",
        images: ["/images/products/brass-valet-tray-1.webp"],
        priceCentavos,
        stock,
        isActive: true,
      },
    });
    if (created.status !== 201)
      throw new Error(`could not create race product: HTTP ${created.status} ${JSON.stringify(created.body)}`);
    product = requireProduct(created.body, "could not create race product");
  }
  console.log(`  race product #${product.id} ${product.slug} stock ${product.stock} price ${priceCentavos}`);

  const results = await Promise.all(
    Array.from({ length: RACE_REQUESTS }, async (_, index) => {
      const started = performance.now();
      try {
        const res = await call("POST", "/api/store/orders", {
          headers: { "cf-connecting-ip": `203.0.113.${(index % 250) + 1}` },
          body: {
            customerName: `Load Racer ${index + 1}`,
            customerEmail: `load-${stamp}-${index + 1}@example.com`,
            contactNumber: "+63 917 555 0100",
            deliveryAddress: "12 Mabini Street, Makati",
            paymentMethod: "Cash on Delivery",
            items: [{ productId: product.id, quantity: 1, seenPriceCentavos: priceCentavos }],
          },
        });
        return {
          status: res.status,
          code: res.body?.error?.code ?? null,
          orderId: res.body?.order?.id ?? null,
          ms: performance.now() - started,
        };
      } catch (error) {
        return { status: 0, code: String(error), orderId: null, ms: performance.now() - started };
      }
    }),
  );

  const createdRows = results.filter((row) => row.status === 201);
  const rejectedRows = results.filter((row) => row.status === 409);
  const rateLimited = results.filter((row) => row.status === 429);
  const otherRows = results.filter((row) => row.status !== 201 && row.status !== 409 && row.status !== 429);
  const codes: Record<string, number> = {};
  for (const row of results)
    codes[`${row.status}:${row.code ?? "ok"}`] = (codes[`${row.status}:${row.code ?? "ok"}`] ?? 0) + 1;
  console.log(
    `  outcomes ${JSON.stringify(codes)}  created ${createdRows.length}  rejected ${rejectedRows.length}  rate-limited ${rateLimited.length}  other ${otherRows.length}`,
  );

  if (createdRows.length !== stock) failures.push(`expected ${stock} successful checkouts, got ${createdRows.length}`);
  if (otherRows.length > 0) failures.push(`${otherRows.length} checkouts failed unexpectedly`);
  if (rateLimited.length > 0)
    failures.push(`${rateLimited.length} checkouts were rate limited, so the stock race was not fully exercised`);

  const listing = await call("GET", `/api/admin/products?q=${encodeURIComponent(name)}`, { cookie });
  const after = (listing.body?.products ?? []).find((row) => row.id === product.id);
  console.log(
    `  after race: stock ${after?.stock} unitsSold ${after?.soldCount} (expected stock 0, unitsSold ${createdRows.length})`,
  );
  if (after?.stock !== 0) failures.push(`stock after race should be 0, got ${after?.stock}`);
  if (after?.soldCount !== createdRows.length)
    failures.push(`unitsSold after race should be ${createdRows.length}, got ${after?.soldCount}`);

  // Clean up: cancel every winner (the trigger restocks stock and decrements units sold), then delete the product.
  for (const row of createdRows) {
    if (!row.orderId) continue;
    const cancelled = await call("PATCH", `/api/admin/orders/${row.orderId}/status`, {
      cookie,
      body: { status: "Cancelled" },
    });
    if (cancelled.status !== 200) failures.push(`could not cancel order ${row.orderId}: HTTP ${cancelled.status}`);
  }
  const restored = await call("GET", `/api/admin/products?q=${encodeURIComponent(name)}`, { cookie });
  const finalRow = (restored.body?.products ?? []).find((row) => row.id === product.id);
  console.log(
    `  after cancelling ${createdRows.length} order(s): stock ${finalRow?.stock} unitsSold ${finalRow?.soldCount} (expected ${stock} / 0)`,
  );
  if (finalRow?.stock !== stock || finalRow?.soldCount !== 0)
    failures.push("cancelling the race orders did not restore stock and units sold");
  const hidden = await call("PATCH", `/api/admin/products/${product.id}`, { cookie, body: { isActive: false } });
  console.log(`  race product hidden from the storefront: HTTP ${hidden.status}`);
  if (hidden.status !== 200) failures.push(`could not hide the race product: HTTP ${hidden.status}`);
}

async function main(): Promise<void> {
  console.log(`MonoDesk load probe  base=${BASE}  Node ${process.version}  ${new Date().toISOString()}`);
  const health = await call("GET", "/api/health");
  console.log(`health: HTTP ${health.status} ${JSON.stringify(health.body)}`);
  if (health.status !== 200) {
    failures.push(`health check failed: HTTP ${health.status}`);
  } else {
    await readBurst();
    await oversellRace();
  }
  if (failures.length > 0) {
    console.log("\nRESULT: FAILED");
    for (const failure of failures) console.log("  - " + failure);
    process.exitCode = 1;
  } else {
    console.log("\nRESULT: PASSED - concurrent reads healthy, no oversell");
  }
}

main().catch((error) => {
  console.error("load probe crashed:", error);
  process.exitCode = 1;
});

export {};
