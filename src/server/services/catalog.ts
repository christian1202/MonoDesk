import { and, asc, count, desc, eq, inArray, sql, type SQL, type SQLWrapper } from "drizzle-orm";
import type { ProductInput, ProductUpdateInput } from "../../shared/schemas";
import type { Database } from "../db/client";
import { categories, orderItems, productImages, products } from "../db/schema";
import { errorChainMessages, HttpError, isUniqueViolation } from "../lib/errors";
import { slugify } from "../lib/slug";
import { nowIso } from "../lib/time";

export type StoreSort = "price_asc" | "price_desc";

import type {
  AdminCategory,
  AdminProduct,
  StoreCategory,
  StoreProduct,
  StoreProductDetail,
  StoreProductImage,
} from "../../shared/dto";
import { listProductReviews } from "./reviews";

export type { AdminCategory, AdminProduct, StoreCategory, StoreProduct, StoreProductImage };

const STORE_PRODUCT_COLUMNS = {
  id: products.id,
  name: products.name,
  slug: products.slug,
  description: products.description,
  imageUrl: products.imageUrl,
  priceCentavos: products.priceCentavos,
  stock: products.stock,
  categoryId: products.categoryId,
  categoryName: categories.name,
  categorySlug: categories.slug,
  // Denormalised counters: the aggregate columns are indexed lookups per product
  // (idx_reviews_product) and units_sold is a plain column maintained at checkout.
  ratingAverage: sql<number>`(SELECT ROUND(COALESCE(AVG(r.rating), 0), 2) FROM reviews r WHERE r.product_id = ${products.id})`,
  reviewCount: sql<number>`(SELECT COUNT(*) FROM reviews r WHERE r.product_id = ${products.id})`,
  soldCount: products.unitsSold,
};

const ADMIN_PRODUCT_COLUMNS = {
  ...STORE_PRODUCT_COLUMNS,
  isActive: products.isActive,
  createdAt: products.createdAt,
  updatedAt: products.updatedAt,
};

function withStockFlag<T extends { stock: number; ratingAverage: number; reviewCount: number; soldCount: number }>(
  row: T,
): T & { inStock: boolean } {
  return {
    ...row,
    inStock: row.stock > 0,
    // SQLite aggregates arrive as numbers, but a driver can hand back a string; normalise
    // so the API contract is always numeric.
    ratingAverage: Number(row.ratingAverage ?? 0),
    reviewCount: Number(row.reviewCount ?? 0),
    soldCount: Number(row.soldCount ?? 0),
  };
}

function fallbackAlt(name: string, index: number): string {
  return index === 0 ? `${name}, main view` : `${name}, view ${index + 1}`;
}

/** Gallery for one product, cover first, falling back to the denormalised cover. */
async function readGallery(
  db: Database,
  productId: number,
  name: string,
  cover: string,
): Promise<StoreProductImage[]> {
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
async function writeGallery(
  db: Database,
  productId: number,
  images: string[],
  name: string,
): Promise<void> {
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
    return [asc(products.priceCentavos), asc(products.name)];
  }
  if (sort === "price_desc") {
    return [desc(products.priceCentavos), asc(products.name)];
  }
  return [asc(products.name)];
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
    conditions.push(
      sql`(${contains(products.name, term)} OR ${contains(products.description, term)})`,
    );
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

  return rows.map(withStockFlag);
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

  const related = await db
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

  const [images, reviews] = await Promise.all([
    readGallery(db, product.id, product.name, product.imageUrl),
    listProductReviews(db, product.id),
  ]);

  return { product: { ...product, images, reviews }, images, related: related.map(withStockFlag) };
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
  const gallery = await readGalleryUrls(db, [row.id]);
  return withStockFlag({ ...row, images: adminGallery(row.imageUrl, gallery.get(row.id)) });
}

export async function getAdminProduct(db: Database, id: number): Promise<AdminProduct> {
  const product = await findAdminProduct(db, id);
  if (!product) {
    throw new HttpError(404, "Product not found.", { code: "PRODUCT_NOT_FOUND" });
  }
  return product;
}

export async function listAdminProducts(
  db: Database,
  query: { q?: string; categoryId?: number; status?: "all" | "active" | "inactive" } = {},
): Promise<AdminProduct[]> {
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

  const gallery = await readGalleryUrls(db, rows.map((row) => row.id));
  return rows.map((row) =>
    withStockFlag({ ...row, images: adminGallery(row.imageUrl, gallery.get(row.id)) }),
  );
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
  const [row] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.id, categoryId))
    .limit(1);
  if (!row) {
    throw new HttpError(400, "Choose an existing category.", {
      code: "INVALID_CATEGORY",
      details: { fields: [{ path: "categoryId", message: "Category does not exist" }] },
    });
  }
}

export async function createProduct(db: Database, input: ProductInput): Promise<AdminProduct> {
  await requireCategory(db, input.categoryId);
  const slug = slugify(input.name);
  if (!slug) {
    throw new HttpError(400, "Product name must contain letters or numbers.", { code: "INVALID_SLUG" });
  }

  const cover = input.images[0];
  if (!cover) {
    throw new HttpError(400, "Add at least one product image.", { code: "VALIDATION_FAILED" });
  }

  const timestamp = nowIso();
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
        stock: input.stock,
        isActive: input.isActive,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .returning({ id: products.id });
    if (!created) {
      throw new HttpError(500, "Could not create the product.", { code: "CREATE_FAILED" });
    }
    await writeGallery(db, created.id, input.images, input.name);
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

export async function updateProduct(
  db: Database,
  id: number,
  input: ProductUpdateInput,
): Promise<AdminProduct> {
  const current = await getAdminProduct(db, id);
  if (input.categoryId !== undefined) {
    await requireCategory(db, input.categoryId);
  }

  const patch: Partial<typeof products.$inferInsert> = { updatedAt: nowIso() };
  if (input.name !== undefined) patch.name = input.name;
  if (input.categoryId !== undefined) patch.categoryId = input.categoryId;
  if (input.description !== undefined) patch.description = input.description;
  let gallery: string[] | undefined;
  if (input.images !== undefined) {
    const cover = input.images[0];
    if (!cover) {
      throw new HttpError(400, "Add at least one product image.", { code: "VALIDATION_FAILED" });
    }
    patch.imageUrl = cover;
    gallery = input.images;
  }
  if (input.priceCentavos !== undefined) patch.priceCentavos = input.priceCentavos;
  if (input.stock !== undefined) patch.stock = input.stock;
  if (input.isActive !== undefined) patch.isActive = input.isActive;

  await db.update(products).set(patch).where(eq(products.id, id));
  if (gallery) {
    await writeGallery(db, id, gallery, input.name ?? current.name);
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
