import { and, asc, count, desc, eq, inArray, notInArray, sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { LOW_STOCK_THRESHOLD } from "../../shared/order-rules";
import { productInputSchema } from "../../shared/schemas";
import type { BundleItemInput, ProductInput, ProductUpdateInput, ProductVariantInput } from "../../shared/schemas";
import type { Database } from "../db/client";
import { bundleItems, categories, orderItems, productImages, productVariants, products } from "../db/schema";
import { errorChainMessages, HttpError, isUniqueViolation } from "../lib/errors";
import { slugify } from "../lib/slug";
import { nowIso } from "../lib/time";

export type StoreSort = "price_asc" | "price_desc";

import type {
  AdminCategory,
  AdminProduct,
  BundleComponent,
  StoreCategory,
  StoreProduct,
  StoreProductDetail,
  StoreProductImage,
  StoreProductVariant,
} from "../../shared/dto";
import { listProductReviews } from "./reviews";

export type { AdminCategory, AdminProduct, StoreCategory, StoreProduct, StoreProductImage };

/** Effective price: the cheapest active variant, otherwise the product's own price. */
const effectiveStorePriceSql = sql<number>`CASE WHEN EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = ${products.id} AND v.is_active = 1)
  THEN (SELECT MIN(v.price_centavos) FROM product_variants v WHERE v.product_id = ${products.id} AND v.is_active = 1)
  ELSE ${products.priceCentavos} END`;

/** Effective stock for variant products: the sum of their active options. Bundles are computed in JS. */
const effectiveStoreStockSql = sql<number>`CASE WHEN EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = ${products.id})
  THEN COALESCE((SELECT SUM(v.stock) FROM product_variants v WHERE v.product_id = ${products.id} AND v.is_active = 1), 0)
  ELSE ${products.stock} END`;

const hasVariantsSql = sql<number>`EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = ${products.id})`;
/** Store view: only active options count, matching the active-only variant list the API returns. */
const hasActiveVariantsSql = sql<number>`EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = ${products.id} AND v.is_active = 1)`;

const STORE_PRODUCT_COLUMNS = {
  id: products.id,
  name: products.name,
  slug: products.slug,
  description: products.description,
  imageUrl: products.imageUrl,
  priceCentavos: effectiveStorePriceSql,
  stock: effectiveStoreStockSql,
  categoryId: products.categoryId,
  categoryName: categories.name,
  categorySlug: categories.slug,
  // Denormalised counters: the aggregate columns are indexed lookups per product
  // (idx_reviews_product) and units_sold is a plain column maintained at checkout.
  ratingAverage: sql<number>`(SELECT ROUND(COALESCE(AVG(r.rating), 0), 2) FROM reviews r WHERE r.product_id = ${products.id})`,
  reviewCount: sql<number>`(SELECT COUNT(*) FROM reviews r WHERE r.product_id = ${products.id})`,
  soldCount: products.unitsSold,
  isBundle: products.isBundle,
  hasVariants: hasActiveVariantsSql,
};

const ADMIN_PRODUCT_COLUMNS = {
  id: products.id,
  name: products.name,
  slug: products.slug,
  description: products.description,
  imageUrl: products.imageUrl,
  // The admin editor edits the base price; variants carry their own prices.
  priceCentavos: products.priceCentavos,
  stock: products.stock,
  categoryId: products.categoryId,
  categoryName: categories.name,
  categorySlug: categories.slug,
  ratingAverage: sql<number>`(SELECT ROUND(COALESCE(AVG(r.rating), 0), 2) FROM reviews r WHERE r.product_id = ${products.id})`,
  reviewCount: sql<number>`(SELECT COUNT(*) FROM reviews r WHERE r.product_id = ${products.id})`,
  soldCount: products.unitsSold,
  isActive: products.isActive,
  createdAt: products.createdAt,
  updatedAt: products.updatedAt,
  isBundle: products.isBundle,
  hasVariants: hasVariantsSql,
};

type StockRow = {
  stock: number | string;
  priceCentavos: number | string;
  ratingAverage: number | string;
  reviewCount: number | string;
  soldCount: number | string;
  isBundle: boolean | number;
  hasVariants: boolean | number;
};

function withStockFlag<T extends StockRow>(row: T) {
  const stock = Number(row.stock);
  return {
    ...row,
    stock,
    priceCentavos: Number(row.priceCentavos),
    inStock: stock > 0,
    // SQLite aggregates arrive as numbers, but a driver can hand back a string; normalise
    // so the API contract is always numeric.
    ratingAverage: Number(row.ratingAverage ?? 0),
    reviewCount: Number(row.reviewCount ?? 0),
    soldCount: Number(row.soldCount ?? 0),
    isBundle: Boolean(row.isBundle),
    hasVariants: Boolean(row.hasVariants),
  };
}

function fallbackAlt(name: string, index: number): string {
  return index === 0 ? `${name}, main view` : `${name}, view ${index + 1}`;
}

/** Gallery for one product, cover first, falling back to the denormalised cover. */
async function readGallery(db: Database, productId: number, name: string, cover: string): Promise<StoreProductImage[]> {
  const rows = await db
    .select({ url: productImages.imageUrl, alt: productImages.altText })
    .from(productImages)
    .where(eq(productImages.productId, productId))
    .orderBy(asc(productImages.position));

  const coverAlt = rows.find((row) => row.url === cover)?.alt ?? fallbackAlt(name, 0);
  const gallery: StoreProductImage[] = [{ url: cover, alt: coverAlt }];
  for (const row of rows) {
    if (row.url !== cover) {
      gallery.push({ url: row.url, alt: row.alt });
    }
  }
  return gallery;
}

async function readGalleryUrls(db: Database, ids: number[]): Promise<Map<number, string[]>> {
  const byProduct = new Map<number, string[]>();
  if (ids.length === 0) {
    return byProduct;
  }
  const rows = await db
    .select({ productId: productImages.productId, url: productImages.imageUrl })
    .from(productImages)
    .where(inArray(productImages.productId, ids))
    .orderBy(asc(productImages.productId), asc(productImages.position));

  for (const row of rows) {
    const list = byProduct.get(row.productId) ?? [];
    list.push(row.url);
    byProduct.set(row.productId, list);
  }
  return byProduct;
}

function adminGallery(cover: string, urls: string[] | undefined): string[] {
  return [cover, ...(urls ?? []).filter((url) => url !== cover)];
}

/** Replaces the gallery rows for a product; existing alt text is preserved by URL. */
async function writeGallery(db: Database, productId: number, images: string[], name: string): Promise<void> {
  const previous = await db
    .select({ url: productImages.imageUrl, alt: productImages.altText })
    .from(productImages)
    .where(eq(productImages.productId, productId));
  const keptAlt = new Map(previous.map((row) => [row.url, row.alt]));
  const timestamp = nowIso();

  await db.delete(productImages).where(eq(productImages.productId, productId));
  await db.insert(productImages).values(
    images.map((url, index) => ({
      productId,
      imageUrl: url,
      altText: keptAlt.get(url) ?? fallbackAlt(name, index),
      position: index,
      createdAt: timestamp,
    })),
  );
}

function contains(column: SQLWrapper, term: string): SQL {
  // instr() performs a literal, case-insensitive substring match with no LIKE wildcards.
  return sql`instr(lower(${column}), ${term}) > 0`;
}

function sortClause(sort: StoreSort | undefined): SQL[] {
  if (sort === "price_asc") {
    return [asc(effectiveStorePriceSql), asc(products.name)];
  }
  if (sort === "price_desc") {
    return [desc(effectiveStorePriceSql), asc(products.name)];
  }
  return [asc(products.name)];
}

/** Active options for the store, or every option for the admin editor. */
export async function loadVariants(
  db: Database,
  productIds: number[],
  activeOnly: boolean,
): Promise<Map<number, StoreProductVariant[]>> {
  const map = new Map<number, StoreProductVariant[]>();
  if (productIds.length === 0) {
    return map;
  }
  const conditions: SQL[] = [inArray(productVariants.productId, productIds)];
  if (activeOnly) {
    conditions.push(eq(productVariants.isActive, true));
  }
  const rows = await db
    .select({
      id: productVariants.id,
      productId: productVariants.productId,
      name: productVariants.name,
      finish: productVariants.finish,
      color: productVariants.color,
      material: productVariants.material,
      sku: productVariants.sku,
      priceCentavos: productVariants.priceCentavos,
      stock: productVariants.stock,
      imageUrl: productVariants.imageUrl,
      isActive: productVariants.isActive,
      position: productVariants.position,
    })
    .from(productVariants)
    .where(and(...conditions))
    .orderBy(asc(productVariants.position), asc(productVariants.id));

  for (const row of rows) {
    const stock = Number(row.stock);
    const list = map.get(row.productId) ?? [];
    list.push({
      ...row,
      priceCentavos: Number(row.priceCentavos),
      stock,
      inStock: stock > 0,
      position: Number(row.position),
    });
    map.set(row.productId, list);
  }
  return map;
}

export type BundleComposition = { items: BundleComponent[]; stock: number };

/** Components and sellable stock for bundles. A bundle is unavailable if any component is inactive. */
export async function loadBundleComposition(
  db: Database,
  bundleIds: number[],
): Promise<Map<number, BundleComposition>> {
  const map = new Map<number, BundleComposition>();
  if (bundleIds.length === 0) {
    return map;
  }
  for (const id of bundleIds) {
    map.set(id, { items: [], stock: Number.POSITIVE_INFINITY });
  }
  const rows = await db
    .select({
      bundleProductId: bundleItems.bundleProductId,
      quantity: bundleItems.quantity,
      productId: products.id,
      name: products.name,
      slug: products.slug,
      imageUrl: products.imageUrl,
      priceCentavos: products.priceCentavos,
      stock: products.stock,
      isActive: products.isActive,
    })
    .from(bundleItems)
    .innerJoin(products, eq(products.id, bundleItems.componentProductId))
    .where(inArray(bundleItems.bundleProductId, bundleIds))
    .orderBy(asc(bundleItems.bundleProductId), asc(products.name));

  for (const row of rows) {
    const entry = map.get(row.bundleProductId);
    if (!entry) {
      continue;
    }
    const quantity = Number(row.quantity);
    const stock = Number(row.stock);
    entry.items.push({
      productId: row.productId,
      name: row.name,
      slug: row.slug,
      imageUrl: row.imageUrl,
      priceCentavos: Number(row.priceCentavos),
      quantity,
      stock,
      inStock: Boolean(row.isActive) && stock > 0,
    });
    if (!row.isActive || quantity <= 0) {
      entry.stock = 0;
    } else {
      entry.stock = Math.min(entry.stock, Math.floor(stock / quantity));
    }
  }
  for (const entry of map.values()) {
    if (entry.items.length === 0 || !Number.isFinite(entry.stock)) {
      entry.stock = 0;
    }
  }
  return map;
}

async function applyBundleStocks<T extends { id: number; isBundle: boolean; stock: number; inStock: boolean }>(
  db: Database,
  rows: T[],
): Promise<T[]> {
  const bundleIds = rows.filter((row) => row.isBundle).map((row) => row.id);
  if (bundleIds.length === 0) {
    return rows;
  }
  const bundles = await loadBundleComposition(db, bundleIds);
  return rows.map((row) => {
    if (!row.isBundle) {
      return row;
    }
    const stock = bundles.get(row.id)?.stock ?? 0;
    return { ...row, stock, inStock: stock > 0 };
  });
}

export async function listStoreCategories(db: Database): Promise<StoreCategory[]> {
  return db
    .select({
      id: categories.id,
      name: categories.name,
      slug: categories.slug,
      productCount: count(products.id),
    })
    .from(categories)
    .leftJoin(products, and(eq(products.categoryId, categories.id), eq(products.isActive, true)))
    .groupBy(categories.id, categories.name, categories.slug)
    .orderBy(asc(categories.name));
}

export async function listStoreProducts(
  db: Database,
  query: { q?: string; category?: string; sort?: StoreSort },
): Promise<StoreProduct[]> {
  const conditions: SQL[] = [eq(products.isActive, true)];
  const term = query.q?.trim().toLowerCase();
  if (term) {
    conditions.push(sql`(${contains(products.name, term)} OR ${contains(products.description, term)})`);
  }
  if (query.category) {
    conditions.push(eq(categories.slug, query.category));
  }

  const rows = await db
    .select(STORE_PRODUCT_COLUMNS)
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(and(...conditions))
    .orderBy(...sortClause(query.sort));

  return applyBundleStocks(
    db,
    rows.map((row) => withStockFlag(row)),
  );
}

async function findStoreProduct(db: Database, slug: string): Promise<StoreProduct | null> {
  const [row] = await db
    .select(STORE_PRODUCT_COLUMNS)
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(and(eq(products.slug, slug), eq(products.isActive, true)))
    .limit(1);
  return row ? withStockFlag(row) : null;
}

export async function getStoreProduct(
  db: Database,
  slug: string,
): Promise<{ product: StoreProductDetail; images: StoreProductImage[]; related: StoreProduct[] }> {
  const product = await findStoreProduct(db, slug);
  if (!product) {
    throw new HttpError(404, "This product is no longer available.", { code: "PRODUCT_NOT_FOUND" });
  }

  const relatedPromise = db
    .select(STORE_PRODUCT_COLUMNS)
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(
      and(
        eq(products.categoryId, product.categoryId),
        eq(products.isActive, true),
        sql`${products.id} <> ${product.id}`,
      ),
    )
    .orderBy(asc(products.name))
    .limit(3);

  const [relatedRows, images, reviews, variantsMap, bundles] = await Promise.all([
    relatedPromise,
    readGallery(db, product.id, product.name, product.imageUrl),
    listProductReviews(db, product.id),
    loadVariants(db, [product.id], true),
    loadBundleComposition(db, product.isBundle ? [product.id] : []),
  ]);
  const relatedBase = relatedRows.map((row) => withStockFlag(row));
  const related = await applyBundleStocks(db, relatedBase);

  const bundle = bundles.get(product.id);
  const stock = product.isBundle ? (bundle?.stock ?? 0) : product.stock;
  const detail: StoreProductDetail = {
    ...product,
    stock,
    inStock: stock > 0,
    images,
    reviews,
    variants: variantsMap.get(product.id) ?? [],
    bundleItems: bundle?.items ?? [],
  };
  return { product: detail, images, related };
}

interface AdminRawRow {
  id: number;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  priceCentavos: number | string;
  stock: number | string;
  categoryId: number;
  categoryName: string;
  categorySlug: string;
  ratingAverage: number | string;
  reviewCount: number | string;
  soldCount: number | string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  isBundle: boolean | number;
  hasVariants: boolean | number;
}

async function enrichAdminProducts(db: Database, rows: AdminRawRow[]): Promise<AdminProduct[]> {
  if (rows.length === 0) {
    return [];
  }
  const base = rows.map((row) => withStockFlag(row));
  const ids = base.map((row) => row.id);
  const bundleIds = base.filter((row) => row.isBundle).map((row) => row.id);
  const [gallery, variantsMap, bundles] = await Promise.all([
    readGalleryUrls(db, ids),
    loadVariants(db, ids, false),
    loadBundleComposition(db, bundleIds),
  ]);
  return base.map((row) => {
    const variants = variantsMap.get(row.id) ?? [];
    const bundle = bundles.get(row.id);
    const hasVariants = variants.length > 0;
    const stock = row.isBundle
      ? (bundle?.stock ?? 0)
      : hasVariants
        ? variants.reduce((sum, variant) => sum + (variant.isActive ? variant.stock : 0), 0)
        : row.stock;
    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      description: row.description,
      imageUrl: row.imageUrl,
      priceCentavos: row.priceCentavos,
      stock,
      inStock: stock > 0,
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      categorySlug: row.categorySlug,
      ratingAverage: row.ratingAverage,
      reviewCount: row.reviewCount,
      soldCount: row.soldCount,
      isBundle: row.isBundle,
      hasVariants,
      isActive: row.isActive,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      images: adminGallery(row.imageUrl, gallery.get(row.id)),
      variants,
      bundleItems: bundle?.items ?? [],
    };
  });
}

async function findAdminProduct(db: Database, id: number): Promise<AdminProduct | null> {
  const [row] = await db
    .select(ADMIN_PRODUCT_COLUMNS)
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(eq(products.id, id))
    .limit(1);
  if (!row) {
    return null;
  }
  const [product] = await enrichAdminProducts(db, [row]);
  return product ?? null;
}

export async function getAdminProduct(db: Database, id: number): Promise<AdminProduct> {
  const product = await findAdminProduct(db, id);
  if (!product) {
    throw new HttpError(404, "Product not found.", { code: "PRODUCT_NOT_FOUND" });
  }
  return product;
}

export interface AdminProductQuery {
  q?: string;
  categoryId?: number;
  status?: "all" | "active" | "inactive";
  lowStock?: boolean;
  page?: number;
  pageSize?: number;
}

export interface AdminProductPage {
  products: AdminProduct[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function listAdminProducts(db: Database, query: AdminProductQuery = {}): Promise<AdminProductPage> {
  const conditions: SQL[] = [];
  const term = query.q?.trim().toLowerCase();
  if (term) {
    conditions.push(sql`(${contains(products.name, term)} OR ${contains(categories.name, term)})`);
  }
  if (query.categoryId) {
    conditions.push(eq(products.categoryId, query.categoryId));
  }
  if (query.status === "active") {
    conditions.push(eq(products.isActive, true));
  } else if (query.status === "inactive") {
    conditions.push(eq(products.isActive, false));
  }

  const rows = await db
    .select(ADMIN_PRODUCT_COLUMNS)
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(products.name));

  let items = await enrichAdminProducts(db, rows);
  if (query.lowStock) {
    items = items.filter((product) => product.stock <= LOW_STOCK_THRESHOLD);
  }

  const requestedPage = Math.max(1, Math.trunc(query.page ?? 1) || 1);
  const pageSize = Math.min(100, Math.max(1, Math.trunc(query.pageSize ?? 100) || 100));
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const start = (page - 1) * pageSize;
  return { products: items.slice(start, start + pageSize), total, page, pageSize, totalPages };
}

/** Simple active products that can be picked as bundle components. */
export async function listBundleComponentOptions(
  db: Database,
): Promise<Array<{ id: number; name: string; priceCentavos: number; stock: number; imageUrl: string }>> {
  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      priceCentavos: products.priceCentavos,
      stock: products.stock,
      imageUrl: products.imageUrl,
    })
    .from(products)
    .where(
      and(
        eq(products.isActive, true),
        eq(products.isBundle, false),
        sql`NOT EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = ${products.id})`,
      ),
    )
    .orderBy(asc(products.name));
  return rows.map((row) => ({
    ...row,
    priceCentavos: Number(row.priceCentavos),
    stock: Number(row.stock),
  }));
}

export async function listAdminCategories(db: Database): Promise<AdminCategory[]> {
  return db
    .select({
      id: categories.id,
      name: categories.name,
      slug: categories.slug,
      createdAt: categories.createdAt,
      productCount: count(products.id),
    })
    .from(categories)
    .leftJoin(products, eq(products.categoryId, categories.id))
    .groupBy(categories.id, categories.name, categories.slug, categories.createdAt)
    .orderBy(asc(categories.name));
}

async function requireCategory(db: Database, categoryId: number): Promise<void> {
  const [row] = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, categoryId)).limit(1);
  if (!row) {
    throw new HttpError(400, "Choose an existing category.", {
      code: "INVALID_CATEGORY",
      details: { fields: [{ path: "categoryId", message: "Category does not exist" }] },
    });
  }
}

function validationError(message: string, path: string): HttpError {
  return new HttpError(400, message, {
    code: "VALIDATION_FAILED",
    details: { fields: [{ path, message }] },
  });
}

/** Components must be active, non-bundle, single-SKU products other than the bundle itself. */
async function validateBundleComponents(
  db: Database,
  bundleId: number | null,
  items: BundleItemInput[],
): Promise<void> {
  if (items.length === 0) {
    return;
  }
  if (bundleId !== null && items.some((item) => item.productId === bundleId)) {
    throw validationError("A bundle cannot include itself.", "bundleItems");
  }
  const rows = await db
    .select({
      id: products.id,
      isActive: products.isActive,
      isBundle: products.isBundle,
      variantCount: sql<number>`(SELECT COUNT(*) FROM product_variants v WHERE v.product_id = ${products.id})`,
    })
    .from(products)
    .where(
      inArray(
        products.id,
        items.map((item) => item.productId),
      ),
    );
  const byId = new Map(rows.map((row) => [row.id, row]));
  for (const item of items) {
    const row = byId.get(item.productId);
    if (!row) {
      throw validationError("One of the selected bundle components no longer exists.", "bundleItems");
    }
    if (!row.isActive) {
      throw validationError("Bundle components must be active products.", "bundleItems");
    }
    if (row.isBundle) {
      throw validationError("Bundles cannot contain another bundle.", "bundleItems");
    }
    if (Number(row.variantCount) > 0) {
      throw validationError("Products with variants cannot be used as bundle components.", "bundleItems");
    }
  }
}

async function countBundleUsage(db: Database, productId: number): Promise<number> {
  const [usage] = await db
    .select({ total: count(bundleItems.bundleProductId) })
    .from(bundleItems)
    .where(eq(bundleItems.componentProductId, productId));
  return Number(usage?.total ?? 0);
}

async function writeBundleItems(db: Database, bundleProductId: number, items: BundleItemInput[]): Promise<void> {
  await db.delete(bundleItems).where(eq(bundleItems.bundleProductId, bundleProductId));
  if (items.length > 0) {
    await db.insert(bundleItems).values(
      items.map((item) => ({
        bundleProductId,
        componentProductId: item.productId,
        quantity: item.quantity,
      })),
    );
  }
}

async function writeVariants(
  db: Database,
  productId: number,
  variants: ProductVariantInput[],
  timestamp: string,
): Promise<void> {
  const existing = await db
    .select({ id: productVariants.id })
    .from(productVariants)
    .where(eq(productVariants.productId, productId));
  const existingIds = new Set(existing.map((row) => row.id));
  const keepIds: number[] = [];

  for (const [index, variant] of variants.entries()) {
    if (variant.id !== undefined && !existingIds.has(variant.id)) {
      throw new HttpError(400, "One of the variants no longer exists. Reload the product and try again.", {
        code: "VALIDATION_FAILED",
        details: { fields: [{ path: "variants", message: "Unknown variant id" }] },
      });
    }
    const values = {
      name: variant.name,
      finish: variant.finish ?? null,
      color: variant.color ?? null,
      material: variant.material ?? null,
      sku: variant.sku ?? null,
      priceCentavos: variant.priceCentavos,
      stock: variant.stock,
      imageUrl: variant.imageUrl ?? null,
      isActive: variant.isActive,
      position: index,
      updatedAt: timestamp,
    };
    if (variant.id !== undefined) {
      await db
        .update(productVariants)
        .set(values)
        .where(and(eq(productVariants.id, variant.id), eq(productVariants.productId, productId)));
      keepIds.push(variant.id);
    } else {
      const [created] = await db
        .insert(productVariants)
        .values({ ...values, productId, createdAt: timestamp })
        .returning({ id: productVariants.id });
      if (created) {
        keepIds.push(created.id);
      }
    }
  }

  if (keepIds.length === 0) {
    await db.delete(productVariants).where(eq(productVariants.productId, productId));
  } else {
    await db
      .delete(productVariants)
      .where(and(eq(productVariants.productId, productId), notInArray(productVariants.id, keepIds)));
  }
}

/** The first gallery image is the cover; every product must have one. */
function requireCoverImage(images: string[]): string {
  const [cover] = images;
  if (!cover) {
    throw new HttpError(400, "Add at least one product image.", { code: "VALIDATION_FAILED" });
  }
  return cover;
}

/** Bundles sell through their components and variant products through active options; otherwise use the base stock. */
function resolveProductStock(input: Pick<ProductInput, "stock" | "isBundle" | "variants">): number {
  if (input.isBundle) {
    return 0;
  }
  if (input.variants.length > 0) {
    return input.variants.reduce((sum, variant) => sum + (variant.isActive ? variant.stock : 0), 0);
  }
  return input.stock;
}

export async function createProduct(db: Database, input: ProductInput): Promise<AdminProduct> {
  await requireCategory(db, input.categoryId);
  const slug = slugify(input.name);
  if (!slug) {
    throw new HttpError(400, "Product name must contain letters or numbers.", { code: "INVALID_SLUG" });
  }

  const cover = requireCoverImage(input.images);
  if (input.isBundle) {
    await validateBundleComponents(db, null, input.bundleItems);
  }

  const timestamp = nowIso();
  const stock = resolveProductStock(input);

  try {
    const [created] = await db
      .insert(products)
      .values({
        categoryId: input.categoryId,
        name: input.name,
        slug,
        description: input.description,
        imageUrl: cover,
        priceCentavos: input.priceCentavos,
        stock,
        isActive: input.isActive,
        isBundle: input.isBundle,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .returning({ id: products.id });
    if (!created) {
      throw new HttpError(500, "Could not create the product.", { code: "CREATE_FAILED" });
    }
    await writeGallery(db, created.id, input.images, input.name);
    if (input.variants.length > 0) {
      await writeVariants(db, created.id, input.variants, timestamp);
    }
    if (input.isBundle) {
      await writeBundleItems(db, created.id, input.bundleItems);
    }
    return getAdminProduct(db, created.id);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "A product with that name already exists.", {
        code: "PRODUCT_SLUG_TAKEN",
        details: { fields: [{ path: "name", message: "That product name is already in use" }] },
      });
    }
    throw error;
  }
}

export async function updateProduct(db: Database, id: number, input: ProductUpdateInput): Promise<AdminProduct> {
  const current = await getAdminProduct(db, id);
  if (input.categoryId !== undefined) {
    await requireCategory(db, input.categoryId);
  }

  // Validate the merged state, not just the patch, so switching a product to a bundle or
  // clearing its variants cannot leave inconsistent options behind.
  const candidate = {
    name: input.name ?? current.name,
    categoryId: input.categoryId ?? current.categoryId,
    description: input.description ?? current.description,
    images: input.images ?? current.images,
    priceCentavos: input.priceCentavos ?? current.priceCentavos,
    stock: input.stock ?? current.stock,
    isActive: input.isActive ?? current.isActive,
    isBundle: input.isBundle ?? current.isBundle,
    variants:
      input.variants ??
      current.variants.map((variant) => ({
        id: variant.id,
        name: variant.name,
        finish: variant.finish,
        color: variant.color,
        material: variant.material,
        sku: variant.sku,
        priceCentavos: variant.priceCentavos,
        stock: variant.stock,
        imageUrl: variant.imageUrl,
        isActive: variant.isActive,
      })),
    bundleItems:
      input.bundleItems ?? current.bundleItems.map((item) => ({ productId: item.productId, quantity: item.quantity })),
  };
  const parsed = productInputSchema.safeParse(candidate);
  if (!parsed.success) {
    throw new HttpError(400, "Check the product details and try again.", {
      code: "VALIDATION_FAILED",
      details: {
        fields: parsed.error.issues.map((issue) => ({
          path: issue.path.join(".") || "product",
          message: issue.message,
        })),
      },
    });
  }
  const next = parsed.data;

  if (next.isBundle || next.variants.length > 0) {
    if ((await countBundleUsage(db, id)) > 0) {
      throw new HttpError(
        409,
        "This product is part of a bundle. Remove it from its bundle before adding variants or making it a bundle.",
        { code: "PRODUCT_IN_BUNDLE" },
      );
    }
  }
  if (next.isBundle && (input.isBundle !== undefined || input.bundleItems !== undefined)) {
    await validateBundleComponents(db, id, next.bundleItems);
  }

  const timestamp = nowIso();
  const stock = resolveProductStock(next);

  const patch: Partial<typeof products.$inferInsert> = {
    name: next.name,
    categoryId: next.categoryId,
    description: next.description,
    priceCentavos: next.priceCentavos,
    stock,
    isActive: next.isActive,
    isBundle: next.isBundle,
    updatedAt: timestamp,
  };
  if (input.images !== undefined) {
    patch.imageUrl = requireCoverImage(input.images);
  }

  await db.update(products).set(patch).where(eq(products.id, id));
  if (input.images !== undefined) {
    await writeGallery(db, id, input.images, next.name);
  }
  if (input.variants !== undefined) {
    await writeVariants(db, id, next.variants, timestamp);
  }
  if (input.bundleItems !== undefined) {
    await writeBundleItems(db, id, next.bundleItems);
  }
  return getAdminProduct(db, id);
}

export async function deleteProduct(db: Database, id: number): Promise<void> {
  await getAdminProduct(db, id);

  const [referenced] = await db
    .select({ total: count(orderItems.id) })
    .from(orderItems)
    .where(eq(orderItems.productId, id));

  if ((referenced?.total ?? 0) > 0) {
    throw new HttpError(409, "This product appears on existing orders, so it cannot be deleted.", {
      code: "PRODUCT_REFERENCED",
      details: { orderItemCount: referenced?.total ?? 0, remedy: "Mark the product inactive instead." },
    });
  }
  if ((await countBundleUsage(db, id)) > 0) {
    throw new HttpError(409, "This product is part of a bundle. Remove it from the bundle before deleting it.", {
      code: "PRODUCT_IN_BUNDLE",
    });
  }

  try {
    await db.delete(products).where(eq(products.id, id));
  } catch (error) {
    if (/FOREIGN KEY constraint failed/i.test(errorChainMessages(error))) {
      throw new HttpError(409, "This product appears on existing orders, so it cannot be deleted.", {
        code: "PRODUCT_REFERENCED",
      });
    }
    throw error;
  }
}

export async function createCategory(db: Database, name: string): Promise<AdminCategory> {
  const slug = slugify(name);
  if (!slug) {
    throw new HttpError(400, "Category name must contain letters or numbers.", { code: "INVALID_SLUG" });
  }

  try {
    const [created] = await db
      .insert(categories)
      .values({ name, slug, createdAt: nowIso() })
      .returning({ id: categories.id });
    if (!created) {
      throw new HttpError(500, "Could not create the category.", { code: "CREATE_FAILED" });
    }
    return getAdminCategory(db, created.id);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "That category already exists.", {
        code: "CATEGORY_EXISTS",
        details: { fields: [{ path: "name", message: "Category name is already in use" }] },
      });
    }
    throw error;
  }
}

async function getAdminCategory(db: Database, id: number): Promise<AdminCategory> {
  const [row] = await db
    .select({ id: categories.id, name: categories.name, slug: categories.slug, createdAt: categories.createdAt })
    .from(categories)
    .where(eq(categories.id, id))
    .limit(1);
  if (!row) {
    throw new HttpError(404, "Category not found.", { code: "CATEGORY_NOT_FOUND" });
  }

  const [usage] = await db
    .select({ total: count(products.id) })
    .from(products)
    .where(eq(products.categoryId, id));

  return { ...row, productCount: usage?.total ?? 0 };
}

export async function updateCategory(db: Database, id: number, name: string): Promise<AdminCategory> {
  await getAdminCategory(db, id);
  try {
    await db.update(categories).set({ name }).where(eq(categories.id, id));
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "That category already exists.", { code: "CATEGORY_EXISTS" });
    }
    throw error;
  }
  return getAdminCategory(db, id);
}

export async function deleteCategory(db: Database, id: number): Promise<void> {
  const category = await getAdminCategory(db, id);
  if (category.productCount > 0) {
    throw new HttpError(409, "Move this category's products before deleting it.", {
      code: "CATEGORY_IN_USE",
      details: { productCount: category.productCount },
    });
  }

  try {
    await db.delete(categories).where(eq(categories.id, id));
  } catch (error) {
    if (/FOREIGN KEY constraint failed/i.test(errorChainMessages(error))) {
      throw new HttpError(409, "Move this category's products before deleting it.", {
        code: "CATEGORY_IN_USE",
      });
    }
    throw error;
  }
}
