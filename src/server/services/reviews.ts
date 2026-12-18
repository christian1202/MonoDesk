import { and, desc, eq, sql } from "drizzle-orm";
import type { AdminReview, ProductReview, ProductReviews, ReviewSummary } from "../../shared/dto";
import type { ReviewInput } from "../../shared/schemas";
import type { Database } from "../db/client";
import { products, reviews } from "../db/schema";
import { HttpError } from "../lib/errors";
import { nowIso } from "../lib/time";

interface ReviewRow {
  id: number;
  authorName: string;
  rating: number;
  title: string;
  body: string;
  createdAt: string;
}

function toReview(row: ReviewRow): ProductReview {
  return {
    id: row.id,
    authorName: row.authorName,
    rating: row.rating,
    title: row.title,
    body: row.body,
    createdAt: row.createdAt,
  };
}

/** Full rating summary (all reviews) plus the most recent ones for the product page. */
export async function listProductReviews(db: Database, productId: number, limit = 12): Promise<ProductReviews> {
  const [[stats], items] = await Promise.all([
    db
      .select({
        count: sql<number>`COUNT(*)`,
        average: sql<number>`ROUND(COALESCE(AVG(${reviews.rating}), 0), 2)`,
        s1: sql<number>`COALESCE(SUM(CASE WHEN ${reviews.rating} = 1 THEN 1 ELSE 0 END), 0)`,
        s2: sql<number>`COALESCE(SUM(CASE WHEN ${reviews.rating} = 2 THEN 1 ELSE 0 END), 0)`,
        s3: sql<number>`COALESCE(SUM(CASE WHEN ${reviews.rating} = 3 THEN 1 ELSE 0 END), 0)`,
        s4: sql<number>`COALESCE(SUM(CASE WHEN ${reviews.rating} = 4 THEN 1 ELSE 0 END), 0)`,
        s5: sql<number>`COALESCE(SUM(CASE WHEN ${reviews.rating} = 5 THEN 1 ELSE 0 END), 0)`,
      })
      .from(reviews)
      .where(eq(reviews.productId, productId)),
    db
      .select({
        id: reviews.id,
        authorName: reviews.authorName,
        rating: reviews.rating,
        title: reviews.title,
        body: reviews.body,
        createdAt: reviews.createdAt,
      })
      .from(reviews)
      .where(eq(reviews.productId, productId))
      .orderBy(desc(reviews.createdAt), desc(reviews.id))
      .limit(limit),
  ]);

  const summary: ReviewSummary = {
    count: Number(stats?.count ?? 0),
    average: Number(stats?.average ?? 0),
    distribution: [1, 2, 3, 4, 5].map((star) =>
      Number((stats as Record<string, unknown> | undefined)?.[`s${star}`] ?? 0),
    ),
  };

  return { summary, items: items.map(toReview) };
}

/** Stores a review for an active product and returns it with the refreshed summary. */
export async function addReview(
  db: Database,
  slug: string,
  input: ReviewInput,
  userId: number | null,
): Promise<{ review: ProductReview; reviews: ProductReviews }> {
  const [product] = await db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.slug, slug), eq(products.isActive, true)))
    .limit(1);

  if (!product) {
    throw new HttpError(404, "This product is no longer available.", { code: "PRODUCT_NOT_FOUND" });
  }

  const [row] = await db
    .insert(reviews)
    .values({
      productId: product.id,
      userId,
      authorName: input.authorName,
      rating: input.rating,
      title: input.title,
      body: input.body,
      createdAt: nowIso(),
    })
    .returning({
      id: reviews.id,
      authorName: reviews.authorName,
      rating: reviews.rating,
      title: reviews.title,
      body: reviews.body,
      createdAt: reviews.createdAt,
    });

  if (!row) {
    throw new HttpError(500, "Could not save the review.", { code: "REVIEW_CREATE_FAILED" });
  }

  return { review: toReview(row), reviews: await listProductReviews(db, product.id) };
}

/** Admin moderation list: newest first, with the product it belongs to. */
export async function listAdminReviews(db: Database, limit = 200): Promise<AdminReview[]> {
  const rows = await db
    .select({
      id: reviews.id,
      authorName: reviews.authorName,
      rating: reviews.rating,
      title: reviews.title,
      body: reviews.body,
      createdAt: reviews.createdAt,
      productId: reviews.productId,
      productName: products.name,
      productSlug: products.slug,
    })
    .from(reviews)
    .innerJoin(products, eq(reviews.productId, products.id))
    .orderBy(desc(reviews.createdAt), desc(reviews.id))
    .limit(limit);

  return rows;
}

export async function deleteAdminReview(db: Database, id: number): Promise<void> {
  const removed = await db.delete(reviews).where(eq(reviews.id, id)).returning({ id: reviews.id });
  if (removed.length === 0) {
    throw new HttpError(404, "Review not found.", { code: "REVIEW_NOT_FOUND" });
  }
}
