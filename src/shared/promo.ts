/**
 * Promo / discount rules, shared by the checkout preview, the order service and the
 * admin form so a code is always evaluated by exactly one implementation.
 * Amounts are integer centavos; the discount can never make an order total zero.
 */
import { formatAmount } from "./money";

export const PROMO_KINDS = ["percent", "fixed"] as const;
export type PromoKind = (typeof PROMO_KINDS)[number];

/** 3-24 characters: letters, digits, dash, underscore. Stored upper-case. */
export const PROMO_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,23}$/;
export const PROMO_MAX_PERCENT = 90;
export const PROMO_MAX_FIXED_CENTAVOS = 10_000_000;
export const PROMO_MIN_SUBTOTAL_MAX_CENTAVOS = 100_000_000;
export const PROMO_MAX_REDEMPTIONS_LIMIT = 1_000_000;

export function normalizePromoCode(input: string): string {
  return input.trim().toUpperCase();
}

/** The fields the rules need. Matches the promo_codes table and the AdminPromo DTO. */
export interface PromoLike {
  code: string;
  description: string;
  kind: PromoKind;
  value: number;
  minSubtotalCentavos: number;
  maxRedemptions: number | null;
  redemptionCount: number;
  isActive: boolean;
}

export interface PromoQuote {
  code: string;
  description: string;
  kind: PromoKind;
  value: number;
  discountCentavos: number;
  totalCentavos: number;
}

export type PromoEvaluation = { ok: true; quote: PromoQuote } | { ok: false; message: string };

export function evaluatePromo(promo: PromoLike, subtotalCentavos: number): PromoEvaluation {
  if (!promo.isActive) {
    return { ok: false, message: "This code is not active." };
  }
  if (promo.maxRedemptions !== null && promo.redemptionCount >= promo.maxRedemptions) {
    return { ok: false, message: "This code has been fully redeemed." };
  }
  if (subtotalCentavos < promo.minSubtotalCentavos) {
    return {
      ok: false,
      message: `This code needs a subtotal of at least ${formatAmount(promo.minSubtotalCentavos)}.`,
    };
  }
  const raw = promo.kind === "percent" ? Math.floor((subtotalCentavos * promo.value) / 100) : promo.value;
  // Fixed codes are capped so the order total always stays at least PHP 0.01.
  const discountCentavos = Math.min(raw, Math.max(subtotalCentavos - 1, 0));
  if (discountCentavos <= 0) {
    return { ok: false, message: "This code cannot be applied to this order." };
  }
  return {
    ok: true,
    quote: {
      code: promo.code,
      description: promo.description,
      kind: promo.kind,
      value: promo.value,
      discountCentavos,
      totalCentavos: subtotalCentavos - discountCentavos,
    },
  };
}

/** Human wording for the admin list, e.g. "10% off" or "PHP 250.00 off". */
export function promoValueLabel(kind: PromoKind, value: number): string {
  return kind === "percent" ? `${value}% off` : `${formatAmount(value)} off`;
}
