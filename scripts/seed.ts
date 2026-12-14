/**
 * Idempotent demo seed for MonoDesk.
 *
 * Usage:
 *   npm run db:seed          # local D1 (the dev server's database)
 *   npm run db:seed:remote   # deployed D1
 *
 * Re-running refreshes catalog rows by slug and never touches orders, so it is safe to
 * re-seed a demo. Ordered quantities in existing orders are unaffected.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";

interface SeedCategory {
  name: string;
  slug: string;
}

interface SeedProduct {
  name: string;
  slug: string;
  category: string;
  description: string;
  priceCentavos: number;
  stock: number;
  isActive: boolean;
}

const categories: SeedCategory[] = [
  { name: "Desk Accessories", slug: "desk-accessories" },
  { name: "Writing Tools", slug: "writing-tools" },
  { name: "Paper Goods", slug: "paper-goods" },
  { name: "Lighting", slug: "lighting" },
];

const products: SeedProduct[] = [
  {
    name: "Mono Aluminium Laptop Stand",
    slug: "mono-aluminium-laptop-stand",
    category: "desk-accessories",
    description: "A single sheet of anodised aluminium bent into a fourteen degree riser. Folds flat for travel.",
    priceCentavos: 249_900,
    stock: 14,
    isActive: true,
  },
  {
    name: "Walnut Monitor Riser",
    slug: "walnut-monitor-riser",
    category: "desk-accessories",
    description: "Solid walnut platform with a recessed cable channel. Raises a 27 inch display to eye level.",
    priceCentavos: 385_000,
    stock: 0,
    isActive: true,
  },
  {
    name: "Felt Desk Mat in Charcoal",
    slug: "felt-desk-mat-charcoal",
    category: "desk-accessories",
    description: "Dense merino blend felt with a cork backing. Nineteen millimetres of quiet under the keyboard.",
    priceCentavos: 129_000,
    stock: 22,
    isActive: true,
  },
  {
    name: "Cable Keeper Set",
    slug: "cable-keeper-set",
    category: "desk-accessories",
    description: "Six machined clips with 3M adhesive backing. Keeps charging cables where you left them.",
    priceCentavos: 45_000,
    stock: 40,
    isActive: true,
  },
  {
    name: "Contour Mechanical Pencil",
    slug: "contour-mechanical-pencil",
    category: "writing-tools",
    description: "0.5 millimetre drafting pencil in brushed brass with a knurled grip and a replaceable eraser.",
    priceCentavos: 32_000,
    stock: 35,
    isActive: true,
  },
  {
    name: "Graphite Rollerball Pen",
    slug: "graphite-rollerball-pen",
    category: "writing-tools",
    description: "Matte graphite barrel, 0.5 millimetre liquid ink, refillable. Weighted to sit balanced in the hand.",
    priceCentavos: 12_000,
    stock: 30,
    isActive: true,
  },
  {
    name: "A5 Dot-Grid Notebook",
    slug: "a5-dot-grid-notebook",
    category: "paper-goods",
    description: "Ninety-two dot-grid pages in a thread-bound linen cover. Lays flat at any spread.",
    priceCentavos: 39_500,
    stock: 28,
    isActive: true,
  },
  {
    name: "Weekly Desk Pad",
    slug: "weekly-desk-pad",
    category: "paper-goods",
    description: "Fifty undated weekly sheets with a tear-off edge. Printed on 100 gsm uncoated stock.",
    priceCentavos: 26_000,
    stock: 18,
    isActive: true,
  },
  {
    name: "Sticky Note Trio",
    slug: "sticky-note-trio",
    category: "paper-goods",
    description: "Three pads in charcoal, stone and chalk. Low-tack adhesive that lifts without tearing paper.",
    priceCentavos: 8_550,
    stock: 50,
    isActive: true,
  },
  {
    name: "Brass Task Lamp",
    slug: "brass-task-lamp",
    category: "lighting",
    description: "Articulated brass arm with a warm 2700K dimmable head and a weighted walnut base.",
    priceCentavos: 475_000,
    stock: 4,
    isActive: true,
  },
  {
    name: "Clip-On Reading Light",
    slug: "clip-on-reading-light",
    category: "lighting",
    description: "USB-C rechargeable clip light with three brightness levels and a forty hour run time.",
    priceCentavos: 89_000,
    stock: 9,
    isActive: true,
  },
  {
    name: "Oak Pen Tray",
    slug: "oak-pen-tray",
    category: "writing-tools",
    description: "Solid white oak tray with two channels for pens and one for a notebook. Discontinued in 2025.",
    priceCentavos: 72_000,
    stock: 0,
    isActive: false,
  },
];

function quote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function buildSql(): string {
  const statements: string[] = [];

  for (const category of categories) {
    statements.push(
      `INSERT INTO categories (name, slug) VALUES (${quote(category.name)}, ${quote(category.slug)})
       ON CONFLICT (slug) DO UPDATE SET name = excluded.name;`,
    );
  }

  for (const product of products) {
    const image = `/images/products/${product.slug}.webp`;
    statements.push(
      `INSERT INTO products (category_id, name, slug, description, image_url, price_centavos, stock, is_active)
       VALUES (
         (SELECT id FROM categories WHERE slug = ${quote(product.category)}),
         ${quote(product.name)},
         ${quote(product.slug)},
         ${quote(product.description)},
         ${quote(image)},
         ${product.priceCentavos},
         ${product.stock},
         ${product.isActive ? 1 : 0}
       )
       ON CONFLICT (slug) DO UPDATE SET
         category_id = excluded.category_id,
         name = excluded.name,
         description = excluded.description,
         image_url = excluded.image_url,
         price_centavos = excluded.price_centavos,
         stock = excluded.stock,
         is_active = excluded.is_active,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now');`,
    );
  }

  // A ready-made customer account so a reviewer can sign in without registering first.
  statements.push(
    `INSERT INTO users (name, email, email_normalized, password_hash, contact_number, delivery_address, created_at, updated_at)
     VALUES (
       'QA Customer',
       'qa.customer@monodesk.demo',
       'qa.customer@monodesk.demo',
       'pbkdf2-sha256$150000$Fs0+syGn0dsw8c3jasgCJA==$KZIJ+y3pHIZnMRe6wsN6mPiU5wBHxMISpIdQ74Ht1qk=',
       '+63 917 555 0114',
       'Unit 12C The Lerato Tower, 118 Dela Rosa Street, Legazpi Village, Makati City 1229',
       strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
       strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     )
     ON CONFLICT (email_normalized) DO NOTHING;`,
  );

  return statements.join("\n");
}

const remote = process.argv.includes("--remote");
const root = process.cwd();
const sql = buildSql();

console.log(
  `Seeding ${products.length} products in ${categories.length} categories plus one demo customer (${remote ? "remote" : "local"})...`,
);

const result = spawnSync(
  "npx",
  ["--no-install", "wrangler", "d1", "execute", "monodesk-db", remote ? "--remote" : "--local", "--command", sql, "--yes"],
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
