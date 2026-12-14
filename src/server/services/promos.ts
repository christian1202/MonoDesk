import { and, asc, desc, eq, isNull, or, sql } from "drizzle-orm";
import { evaluatePromo, normalizePromoCode, type PromoKind, type PromoQuote } from "../../shared/promo";
import { promoInputSchema, type PromoInput, type PromoUpdateInput } from "../../shared/schemas";
import type { AdminPromo, PublicPromo } from "../../shared/dto";
import type { Database } from "../db/client";
import { promoCodes } from "../db/schema";
import { HttpError, isUniqueViolation } from "../lib/errors";
import { nowIso } from "../lib/time";

interface PromoRow {
  id: number;
  code: string;
  description: string;
  kind: string;
  value: number;
  minSubtotalCentavos: number;
  maxRedemptions: number | null;
  redemptionCount: number;
  isActive: boolean;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
}

function toAdminPromo(row: PromoRow): AdminPromo {
  return { ...row, kind: row.kind as PromoKind };
}

function promoConflict(error: unknown): never {
  if (isUniqueViolation(error)) {
    throw new HttpError(409, "A promo code with that code already exists.", {
      code: "PROMO_CODE_TAKEN",
      details: { fields: [{ path: "code", message: "That promo code is already in use" }] },
    });
  }
  throw error;
}

export async function listAdminPromos(db: Database): Promise<AdminPromo[]> {
  const rows = await db
    .select({
      id: promoCodes.id,
      code: promoCodes.code,
      description: promoCodes.description,
      kind: promoCodes.kind,
      value: promoCodes.value,
      minSubtotalCentavos: promoCodes.minSubtotalCentavos,
      maxRedemptions: promoCodes.maxRedemptions,
      redemptionCount: promoCodes.redemptionCount,
      isActive: promoCodes.isActive,
      isPublic: promoCodes.isPublic,
      createdAt: promoCodes.createdAt,
      updatedAt: promoCodes.updatedAt,
    })
    .from(promoCodes)
    .orderBy(desc(promoCodes.isActive), asc(promoCodes.code));
  return rows.map(toAdminPromo);
}

/** Offers the storefront is allowed to advertise: active, public and not exhausted. */
export async function listPublicPromos(db: Database): Promise<PublicPromo[]> {
  const rows = await db
    .select({
      code: promoCodes.code,
      description: promoCodes.description,
      kind: promoCodes.kind,
      value: promoCodes.value,
      minSubtotalCentavos: promoCodes.minSubtotalCentavos,
    })
    .from(promoCodes)
    .where(
      and(
        eq(promoCodes.isActive, true),
        eq(promoCodes.isPublic, true),
        or(isNull(promoCodes.maxRedemptions), sql`${promoCodes.redemptionCount} < ${promoCodes.maxRedemptions}`),
      ),
    )
    .orderBy(asc(promoCodes.code));
  return rows.map((row) => ({ ...row, kind: row.kind as PromoKind }));
}

export async function findPromoByCode(db: Database, rawCode: string) {
  const code = normalizePromoCode(rawCode);
  if (!code) {
    return null;
  }
  const [row] = await db.select().from(promoCodes).where(eq(promoCodes.code, code)).limit(1);
  return row ?? null;
}

/**
 * Evaluates a typed code against the current subtotal. A missing code is reported as
 * a problem the visitor can act on, never as a silent zero discount.
 */
export async function quotePromo(
  db: Database,
  rawCode: string,
  subtotalCentavos: number,
): Promise<{ promo: PromoQuote | null; promoError: string | null }> {
  const row = await findPromoByCode(db, rawCode);
  if (!row) {
    return { promo: null, promoError: "That code is not recognised. Check the spelling and try again." };
  }
  const result = evaluatePromo(
    {
      code: row.code,
      description: row.description,
      kind: row.kind as PromoKind,
      value: row.value,
      minSubtotalCentavos: row.minSubtotalCentavos,
      maxRedemptions: row.maxRedemptions,
      redemptionCount: row.redemptionCount,
      isActive: row.isActive,
    },
    subtotalCentavos,
  );
  return result.ok ? { promo: result.quote, promoError: null } : { promo: null, promoError: result.message };
}

export async function createPromo(db: Database, input: PromoInput): Promise<AdminPromo> {
  const timestamp = nowIso();
  try {
    const [created] = await db
      .insert(promoCodes)
      .values({
        code: input.code,
        description: input.description,
        kind: input.kind,
        value: input.value,
        minSubtotalCentavos: input.minSubtotalCentavos,
        maxRedemptions: input.maxRedemptions ?? null,
        redemptionCount: 0,
        isActive: input.isActive,
        isPublic: input.isPublic,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .returning();
    if (!created) {
      throw new HttpError(500, "Could not create the promo code.", { code: "PROMO_CREATE_FAILED" });
    }
    return toAdminPromo(created);
  } catch (error) {
    promoConflict(error);
  }
}

export async function updatePromo(db: Database, id: number, input: PromoUpdateInput): Promise<AdminPromo> {
  const [existing] = await db.select().from(promoCodes).where(eq(promoCodes.id, id)).limit(1);
  if (!existing) {
    throw new HttpError(404, "Promo code not found.", { code: "PROMO_NOT_FOUND" });
  }

  // Validate the merged record so e.g. switching to percent still enforces the ceiling.
  const merged = promoInputSchema.safeParse({
    code: input.code ?? existing.code,
    description: input.description ?? existing.description,
    kind: input.kind ?? existing.kind,
    value: input.value ?? existing.value,
    minSubtotalCentavos: input.minSubtotalCentavos ?? existing.minSubtotalCentavos,
    maxRedemptions: input.maxRedemptions === undefined ? existing.maxRedemptions : input.maxRedemptions,
    isActive: input.isActive ?? existing.isActive,
    isPublic: input.isPublic ?? existing.isPublic,
  });
  if (!merged.success) {
    const issue = merged.error.issues[0];
    throw new HttpError(400, issue?.message ?? "That promo code is not valid.", {
      code: "VALIDATION_FAILED",
      details: { fields: [{ path: issue?.path.join(".") ?? "code", message: issue?.message ?? "Invalid value" }] },
    });
  }

  try {
    const [updated] = await db
      .update(promoCodes)
      .set({ ...merged.data, updatedAt: nowIso() })
      .where(eq(promoCodes.id, id))
      .returning();
    if (!updated) {
      throw new HttpError(404, "Promo code not found.", { code: "PROMO_NOT_FOUND" });
    }
    return toAdminPromo(updated);
  } catch (error) {
    promoConflict(error);
  }
}

export async function deletePromo(db: Database, id: number): Promise<void> {
  const removed = await db.delete(promoCodes).where(eq(promoCodes.id, id)).returning({ id: promoCodes.id });
  if (removed.length === 0) {
    throw new HttpError(404, "Promo code not found.", { code: "PROMO_NOT_FOUND" });
  }
}
