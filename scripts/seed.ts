/**
 * Idempotent seed for the MonoDesk demo catalogue.
 *
 * Writes the statements to .cache/seed.sql and runs them through wrangler so the
 * local D1 database matches scripts/catalog-data.ts exactly: products, their
 * galleries, and one demo customer account for reviewers.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CATEGORIES, PRODUCTS } from "./catalog-data";

function quote(value: string): string {
  return "'" + value.replace(/'/g, "''") + "'";
}

/** Demo promo codes. WELCOME10 and STUDY15 are shown publicly; DESK250 is emailed only. */
const PROMOS = [
  {
    code: "WELCOME10",
    description: "10% off your first desk order",
    kind: "percent",
    value: 10,
    minSubtotalCentavos: 100_000,
    maxRedemptions: null as number | null,
    isPublic: true,
  },
  {
    code: "DESK250",
    description: "PHP 250 off an order over PHP 1,500",
    kind: "fixed",
    value: 25_000,
    minSubtotalCentavos: 150_000,
    maxRedemptions: 200 as number | null,
    isPublic: false,
  },
  {
    code: "STUDY15",
    description: "15% off paper and writing orders over PHP 3,000",
    kind: "percent",
    value: 15,
    minSubtotalCentavos: 300_000,
    maxRedemptions: 100 as number | null,
    isPublic: true,
  },
];

/**
 * Demo reviews are fictional sample content, disclosed as such in the README. Each
 * product in the review sample gets three, inserted only when that reviewer has not
 * already reviewed it, so re-seeding never duplicates them and never removes a real
 * customer review.
 */
const DEMO_REVIEWERS = ["Mara S.", "Jonas R.", "Liza T.", "Paolo M.", "Ana K."];

const REVIEW_LINES: Record<string, string[]> = {
  "desk-accessories": [
    "Sits flat, holds its shape and matches the photographs. It has earned a permanent spot on my desk.",
    "Heavier than I expected in the best way, and the finish is even all the way round.",
    "A small thing that makes the desk feel finished. Delivery was quick and the packaging was tidy.",
  ],
  "writing-tools": [
    "Balanced in the hand and clearly made to be used every day, not just admired.",
    "The materials feel honest and it writes exactly as the description promised.",
    "Replaced a flimsier version I had for years. Worth the slightly higher price.",
  ],
  "paper-goods": [
    "The stock is thicker than the usual and takes ink without feathering.",
    "Better materials than I expected at this price, and it looks good on the shelf.",
    "Exactly the size described. It has made my notes much easier to keep in order.",
  ],
  lighting: [
    "Looks good even switched off, and the light is warm without being harsh.",
    "The glow is soft enough for evening work and the build feels solid.",
    "Changed the mood of the whole corner. Arrived well packed with no marks.",
  ],
};
const REVIEW_TITLES = ["Exactly as described", "Quietly excellent", "A small upgrade I would repeat"];

interface SeedVariant {
  name: string;
  finish?: string;
  color?: string;
  material?: string;
  sku: string;
  priceCentavos: number;
  stock: number;
}

/** Fictional demo options on five products. The stock split equals the product's total stock. */
const VARIANTS: Record<string, SeedVariant[]> = {
  "graphite-pencil-set": [
    {
      name: "Graphite",
      finish: "Matte",
      material: "Graphite",
      sku: "MD-PENCIL-GRAPHITE",
      priceCentavos: 34_000,
      stock: 18,
    },
    { name: "Walnut", finish: "Satin", material: "Walnut", sku: "MD-PENCIL-WALNUT", priceCentavos: 36_000, stock: 18 },
  ],
  "kraft-pocket-notebook": [
    {
      name: "Kraft",
      finish: "Natural",
      material: "Kraft paper",
      sku: "MD-POCKET-KRAFT",
      priceCentavos: 24_000,
      stock: 24,
    },
    {
      name: "Charcoal",
      finish: "Matte",
      material: "Kraft paper",
      sku: "MD-POCKET-CHARCOAL",
      priceCentavos: 24_000,
      stock: 24,
    },
  ],
  "felt-desk-mat-charcoal": [
    {
      name: "Charcoal",
      color: "Charcoal",
      material: "Wool felt",
      sku: "MD-MAT-CHARCOAL",
      priceCentavos: 129_000,
      stock: 11,
    },
    {
      name: "Forest",
      color: "Forest green",
      material: "Wool felt",
      sku: "MD-MAT-FOREST",
      priceCentavos: 129_000,
      stock: 11,
    },
  ],
  "brass-pen-cup": [
    { name: "Brass", finish: "Brushed", material: "Brass", sku: "MD-CUP-BRASS", priceCentavos: 72_000, stock: 14 },
    {
      name: "Blackened brass",
      finish: "Blackened",
      material: "Brass",
      sku: "MD-CUP-BLACK",
      priceCentavos: 78_000,
      stock: 14,
    },
  ],
  "cork-tealight-set": [
    {
      name: "Natural cork",
      color: "Natural",
      material: "Cork",
      sku: "MD-TEALIGHT-NATURAL",
      priceCentavos: 58_000,
      stock: 14,
    },
    {
      name: "Charcoal",
      color: "Charcoal",
      material: "Cork",
      sku: "MD-TEALIGHT-CHARCOAL",
      priceCentavos: 58_000,
      stock: 14,
    },
  ],
};

interface SeedBundle {
  slug: string;
  name: string;
  description: string;
  category: string;
  image: string;
  priceCentavos: number;
  components: { slug: string; quantity: number }[];
}

/** Two fictional demo bundles, priced below the priciest single product. */
const BUNDLES: SeedBundle[] = [
  {
    slug: "writers-desk-set",
    name: "Writer's Desk Set",
    description:
      "A rollerball pen, an A5 dot-grid notebook and a brass bookmark set, bundled for the desk you actually write at.",
    category: "writing-tools",
    image: "/images/products/a5-dot-grid-notebook-1.webp",
    priceCentavos: 74_900,
    components: [
      { slug: "graphite-rollerball-pen", quantity: 1 },
      { slug: "a5-dot-grid-notebook", quantity: 1 },
      { slug: "brass-bookmark-set", quantity: 1 },
    ],
  },
  {
    slug: "starter-desk-kit",
    name: "Starter Desk Kit",
    description:
      "Cork coasters, a cable keeper set and a felt keyboard rest: the small pieces that make a first desk feel finished.",
    category: "desk-accessories",
    image: "/images/products/cork-coaster-set-1.webp",
    priceCentavos: 159_000,
    components: [
      { slug: "cork-coaster-set", quantity: 1 },
      { slug: "cable-keeper-set", quantity: 1 },
      { slug: "felt-keyboard-rest", quantity: 1 },
    ],
  },
];

/** Deterministic baseline sales figure so the demo storefront has plausible numbers. */
function soldBase(slug: string): number {
  let hash = 7;
  for (let i = 0; i < slug.length; i += 1) {
    hash = (hash * 31 + slug.charCodeAt(i)) % 1009;
  }
  return 3 + (hash % 27);
}

function buildSql(): string {
  const statements: string[] = [];

  for (const category of CATEGORIES) {
    statements.push(
      `INSERT INTO categories (name, slug) VALUES (${quote(category.name)}, ${quote(category.slug)})
       ON CONFLICT (slug) DO UPDATE SET name = excluded.name;`,
    );
  }

  for (const product of PRODUCTS) {
    const views = product.views;
    const cover = views[0]?.url ?? `/images/products/${product.slug}-1.webp`;
    const productId = `(SELECT id FROM products WHERE slug = ${quote(product.slug)})`;

    statements.push(
      `INSERT INTO products (category_id, name, slug, description, image_url, price_centavos, stock, is_active, units_sold, is_bundle)
       VALUES (
         (SELECT id FROM categories WHERE slug = ${quote(product.category)}),
         ${quote(product.name)},
         ${quote(product.slug)},
         ${quote(product.description)},
         ${quote(cover)},
         ${product.priceCentavos},
         ${product.stock},
         ${product.isActive ? 1 : 0},
         ${soldBase(product.slug)},
         0
       )
       ON CONFLICT (slug) DO UPDATE SET
         category_id = excluded.category_id,
         name = excluded.name,
         description = excluded.description,
         image_url = excluded.image_url,
         price_centavos = excluded.price_centavos,
         is_active = excluded.is_active,
         is_bundle = excluded.is_bundle,
         -- Keep real sales; only a product that has never sold takes the demo baseline.
         units_sold = CASE WHEN products.units_sold = 0 THEN excluded.units_sold ELSE products.units_sold END,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now');`,
    );

    // Galleries are replaced wholesale so re-seeding never leaves stale views behind.
    statements.push(`DELETE FROM product_images WHERE product_id = ${productId};`);
    for (const [index, view] of views.entries()) {
      statements.push(
        `INSERT INTO product_images (product_id, image_url, alt_text, position)
         VALUES (${productId}, ${quote(view.url)}, ${quote(view.alt)}, ${index});`,
      );
    }
  }

  // Fictional demo variants. Inserted once per product+name; stock is never reset by
  // a re-seed, so live inventory is preserved on deploy.
  for (const [slug, variants] of Object.entries(VARIANTS)) {
    const productId = `(SELECT id FROM products WHERE slug = ${quote(slug)})`;
    variants.forEach((variant, index) => {
      statements.push(
        `INSERT INTO product_variants (product_id, name, finish, color, material, sku, price_centavos, stock, image_url, is_active, position, created_at, updated_at)
         VALUES (
           ${productId},
           ${quote(variant.name)},
           ${variant.finish ? quote(variant.finish) : "NULL"},
           ${variant.color ? quote(variant.color) : "NULL"},
           ${variant.material ? quote(variant.material) : "NULL"},
           ${quote(variant.sku)},
           ${variant.priceCentavos},
           ${variant.stock},
           NULL,
           1,
           ${index},
           strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
           strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         )
         ON CONFLICT (product_id, name) DO UPDATE SET
           finish = excluded.finish,
           color = excluded.color,
           material = excluded.material,
           sku = excluded.sku,
           price_centavos = excluded.price_centavos,
           is_active = excluded.is_active,
           position = excluded.position,
           updated_at = excluded.updated_at;`,
      );
    });
  }

  // Fictional demo bundles. Their product row carries stock 0; availability is always
  // derived from component stock. Bundle contents are replaced on every seed.
  for (const bundle of BUNDLES) {
    const bundleId = `(SELECT id FROM products WHERE slug = ${quote(bundle.slug)})`;
    statements.push(
      `INSERT INTO products (category_id, name, slug, description, image_url, price_centavos, stock, is_active, units_sold, is_bundle)
       VALUES (
         (SELECT id FROM categories WHERE slug = ${quote(bundle.category)}),
         ${quote(bundle.name)},
         ${quote(bundle.slug)},
         ${quote(bundle.description)},
         ${quote(bundle.image)},
         ${bundle.priceCentavos},
         0,
         1,
         ${soldBase(bundle.slug)},
         1
       )
       ON CONFLICT (slug) DO UPDATE SET
         category_id = excluded.category_id,
         name = excluded.name,
         description = excluded.description,
         image_url = excluded.image_url,
         price_centavos = excluded.price_centavos,
         is_active = excluded.is_active,
         is_bundle = 1,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now');`,
    );
    statements.push(`DELETE FROM product_images WHERE product_id = ${bundleId};`);
    statements.push(
      `INSERT INTO product_images (product_id, image_url, alt_text, position)
       VALUES (${bundleId}, ${quote(bundle.image)}, ${quote(bundle.name)}, 0);`,
    );
    statements.push(`DELETE FROM bundle_items WHERE bundle_product_id = ${bundleId};`);
    for (const component of bundle.components) {
      statements.push(
        `INSERT INTO bundle_items (bundle_product_id, component_product_id, quantity)
         VALUES (
           ${bundleId},
           (SELECT id FROM products WHERE slug = ${quote(component.slug)}),
           ${component.quantity}
         );`,
      );
    }
  }

  // Fictional sample reviews, spread across products so every category shows averages
  // and a rating distribution. Insert-only per reviewer+product pair; admin deletions
  // are not undone by a re-seed unless the reviewer row is missing again.
  PRODUCTS.forEach((product, productIndex) => {
    if (productIndex % 2 !== 0) {
      return;
    }
    const lines = REVIEW_LINES[product.category] ?? ["Arrived well packed and looks even better in person."];
    const productId = `(SELECT id FROM products WHERE slug = ${quote(product.slug)})`;
    const plan = productIndex % 4 === 0 ? [5, 4, 5] : productIndex % 4 === 2 ? [5, 5, 4] : [4, 5, 4];
    plan.forEach((rating, reviewIndex) => {
      const reviewer = DEMO_REVIEWERS[(productIndex + reviewIndex) % DEMO_REVIEWERS.length]!;
      const title = REVIEW_TITLES[(productIndex + reviewIndex) % REVIEW_TITLES.length]!;
      const body = lines[(productIndex + reviewIndex) % lines.length]!;
      const daysAgo = 2 + ((productIndex * 3 + reviewIndex * 7) % 60);
      statements.push(
        `INSERT INTO reviews (product_id, user_id, author_name, rating, title, body, created_at)
         SELECT ${productId}, NULL, ${quote(reviewer)}, ${rating}, ${quote(title)}, ${quote(body)},
                strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-${daysAgo} days')
         WHERE NOT EXISTS (
           SELECT 1 FROM reviews WHERE product_id = ${productId} AND author_name = ${quote(reviewer)}
         );`,
      );
    });
  });

  // Promo codes: active from the moment the seed runs. Redemption counts are kept on
  // conflict so re-seeding a used code never refunds its redemptions.
  for (const promo of PROMOS) {
    statements.push(
      `INSERT INTO promo_codes (code, description, kind, value, min_subtotal_centavos, max_redemptions, redemption_count, is_active, is_public, created_at, updated_at)
       VALUES (
         ${quote(promo.code)},
         ${quote(promo.description)},
         ${quote(promo.kind)},
         ${promo.value},
         ${promo.minSubtotalCentavos},
         ${promo.maxRedemptions === null ? "NULL" : promo.maxRedemptions},
         0,
         1,
         ${promo.isPublic ? 1 : 0},
         strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
         strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       )
       ON CONFLICT (code) DO UPDATE SET
         description = excluded.description,
         kind = excluded.kind,
         value = excluded.value,
         min_subtotal_centavos = excluded.min_subtotal_centavos,
         max_redemptions = excluded.max_redemptions,
         is_active = excluded.is_active,
         is_public = excluded.is_public,
         updated_at = excluded.updated_at;`,
    );
  }

  // A ready-made customer account so a reviewer can sign in without registering first.
  // Upserted rather than inserted once: re-seeding after a password-policy change has to
  // refresh the stored hash, or the advertised demo credentials stop matching.
  statements.push(
    `INSERT INTO users (name, email, email_normalized, password_hash, contact_number, delivery_address, created_at, updated_at)
     VALUES (
       'QA Customer',
       'qa.customer@monodesk.demo',
       'qa.customer@monodesk.demo',
       'pbkdf2-sha256$100000$xYJFRWYMzpRnGhvopWqhPw==$7Azyq/qJJLeWORej3qqfjOfwn8ZUk6LcsP6avVWPuPY=',
       '+63 917 555 0114',
       'Unit 12C The Lerato Tower, 118 Dela Rosa Street, Legazpi Village, Makati City 1229',
       strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
       strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     )
     ON CONFLICT (email_normalized) DO UPDATE SET
       name = excluded.name,
       password_hash = excluded.password_hash,
       contact_number = excluded.contact_number,
       delivery_address = excluded.delivery_address,
       updated_at = excluded.updated_at;`,
  );

  return statements.join("\n");
}

const remote = process.argv.includes("--remote");
const root = process.cwd();
const cacheDir = path.join(root, ".cache");
mkdirSync(cacheDir, { recursive: true });
const sqlPath = path.join(cacheDir, "seed.sql");
writeFileSync(sqlPath, buildSql(), "utf8");

const viewCount = PRODUCTS.reduce((total, product) => total + product.views.length, 0);
const reviewProducts = PRODUCTS.filter((_, index) => index % 2 === 0).length;
const variantCount = Object.values(VARIANTS).reduce((total, list) => total + list.length, 0);
console.log(
  `Seeding ${PRODUCTS.length + BUNDLES.length} products (${viewCount} photographs, ${variantCount} variants on ${Object.keys(VARIANTS).length} products, ${BUNDLES.length} bundles) in ${CATEGORIES.length} categories, ${PROMOS.length} promo codes, ${reviewProducts * 3} demo reviews and one demo customer (${remote ? "remote" : "local"})...`,
);

const result = spawnSync(
  "npx",
  [
    "--no-install",
    "wrangler",
    "d1",
    "execute",
    "monodesk-db",
    remote ? "--remote" : "--local",
    "--file",
    sqlPath,
    "--yes",
  ],
  {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      XDG_CONFIG_HOME: path.join(root, ".cache", "xdg"),
      WRANGLER_LOG_PATH: path.join(root, ".cache", "wrangler-logs"),
      npm_config_cache: path.join(root, ".npm-cache"),
    },
  },
);

if (result.status !== 0) {
  console.error("Seed failed.");
  process.exit(result.status ?? 1);
}

console.log("Seed complete.");
