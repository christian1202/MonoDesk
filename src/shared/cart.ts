import { CART_MAX_DISTINCT_ITEMS, CART_MAX_QUANTITY_PER_LINE } from "./order-rules";
import type { BundleComponent, StoreProduct, StoreProductVariant } from "./dto";

export { CART_MAX_DISTINCT_ITEMS, CART_MAX_QUANTITY_PER_LINE };

/** The snapshot kept client-side so a cart can be rendered without a round trip. */
export interface CartSnapshot {
  productId: number;
  /** Chosen option for a variant product; null/undefined for simple products and bundles. */
  variantId?: number | null;
  /** Display label of the chosen option, kept alongside the id so the cart renders offline. */
  variantName?: string | null;
  slug: string;
  name: string;
  imageUrl: string;
  priceCentavos: number;
  quantity: number;
  /** Number of components in a bundle line, when known, for the "Includes N items" hint. */
  bundleItemCount?: number;
}

/** A cart line without a quantity yet, as passed to add(). */
export type CartLineInput = Omit<CartSnapshot, "quantity">;

/** The request item shape accepted by POST /api/store/cart/preview and POST /api/store/orders. */
export interface CartRequestItem {
  productId: number;
  variantId?: number;
  quantity: number;
  seenPriceCentavos: number;
}

export type CartAddStatus = "added" | "clamped" | "full" | "unavailable" | "invalid";

export type CartAddReason =
  | "max_quantity"
  | "stock"
  | "max_distinct_items"
  | "out_of_stock"
  | "invalid_item"
  | "invalid_quantity"
  | "invalid_stock";

export interface CartAddOptions {
  /** Current sellable stock for the line; when supplied, the line is capped to it. */
  stock?: number;
}

export interface CartAddResult {
  status: CartAddStatus;
  lineKey: string | null;
  reason: CartAddReason | null;
  requestedQuantity: number;
  previousQuantity: number;
  addedQuantity: number;
  quantity: number;
  maxQuantity: number;
  distinctItemCount: number;
}

export interface CartAddOutcome {
  items: CartSnapshot[];
  result: CartAddResult;
}

export interface CartPriceUpdate {
  productId: number;
  variantId?: number | null;
  priceCentavos: number;
}

/** Two lines are the same product only when both the product and the chosen option match. */
export function cartLineKey(line: { productId: number; variantId?: number | null }): string {
  return line.productId + ":" + (line.variantId ?? "");
}

/** Stable string of the cart fields that pricing and promo validation depend on. */
export function cartSignature(
  lines: readonly Pick<CartSnapshot, "productId" | "variantId" | "quantity" | "priceCentavos">[],
): string {
  return lines.map((line) => cartLineKey(line) + ":" + line.quantity + ":" + line.priceCentavos).join("|");
}

function normalizeVariantId(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.trunc(value) : null;
}

function normalizeStock(stock: number): number {
  return Number.isFinite(stock) && stock > 0 ? Math.floor(stock) : 0;
}

function maxQuantityForStock(stock: number): number {
  return Math.min(CART_MAX_QUANTITY_PER_LINE, Math.max(1, stock));
}

/** Clamps a requested line quantity into [1, maxQuantity], never above the per-line limit. */
export function clampQuantity(quantity: number, maxQuantity: number = CART_MAX_QUANTITY_PER_LINE): number {
  const max = Number.isFinite(maxQuantity)
    ? Math.min(CART_MAX_QUANTITY_PER_LINE, Math.max(1, Math.floor(maxQuantity)))
    : CART_MAX_QUANTITY_PER_LINE;
  if (!Number.isFinite(quantity)) {
    return 1;
  }
  return Math.min(Math.max(1, Math.trunc(quantity)), max);
}

/** Normalises a stored or newly added line, tolerating carts saved before variants existed. */
export function normalizeCartLine(candidate: Partial<CartSnapshot> | null | undefined): CartSnapshot | null {
  if (
    !candidate ||
    typeof candidate.productId !== "number" ||
    !Number.isFinite(candidate.productId) ||
    candidate.productId <= 0 ||
    typeof candidate.slug !== "string" ||
    typeof candidate.name !== "string" ||
    typeof candidate.priceCentavos !== "number" ||
    !Number.isFinite(candidate.priceCentavos) ||
    candidate.priceCentavos < 0 ||
    typeof candidate.quantity !== "number" ||
    !Number.isFinite(candidate.quantity) ||
    candidate.quantity <= 0
  ) {
    return null;
  }
  const variantId = normalizeVariantId(candidate.variantId);
  const variantName =
    typeof candidate.variantName === "string" && candidate.variantName.trim().length > 0 ? candidate.variantName : null;
  const bundleItemCount =
    typeof candidate.bundleItemCount === "number" &&
    Number.isFinite(candidate.bundleItemCount) &&
    candidate.bundleItemCount > 0
      ? Math.trunc(candidate.bundleItemCount)
      : undefined;
  return {
    productId: candidate.productId,
    variantId,
    variantName,
    slug: candidate.slug,
    name: candidate.name,
    imageUrl: typeof candidate.imageUrl === "string" ? candidate.imageUrl : "",
    priceCentavos: candidate.priceCentavos,
    quantity: clampQuantity(candidate.quantity),
    ...(bundleItemCount ? { bundleItemCount } : {}),
  };
}

/** Collapses duplicate product + option lines and enforces both cart limits. */
export function mergeCartLines(lines: readonly (Partial<CartSnapshot> | null | undefined)[]): CartSnapshot[] {
  const merged = new Map<string, CartSnapshot>();
  for (const entry of lines) {
    const line = normalizeCartLine(entry);
    if (!line) {
      continue;
    }
    const key = cartLineKey(line);
    const existing = merged.get(key);
    if (existing) {
      existing.quantity = Math.min(existing.quantity + line.quantity, CART_MAX_QUANTITY_PER_LINE);
    } else if (merged.size < CART_MAX_DISTINCT_ITEMS) {
      merged.set(key, line);
    }
  }
  return [...merged.values()];
}

/** Parses and normalises a cart persisted as JSON text or an already-parsed array. */
export function normalizeCart(value: unknown): CartSnapshot[] {
  let parsed = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) {
    return [];
  }
  return mergeCartLines(parsed as (Partial<CartSnapshot> | null | undefined)[]);
}

function clampReason(stockLimit: number | null): CartAddReason {
  return stockLimit !== null && stockLimit < CART_MAX_QUANTITY_PER_LINE ? "stock" : "max_quantity";
}

/**
 * Pure add: merges into an existing product + option line, caps by per-line max and
 * optional stock, and reports exactly why an add was clamped, refused, or invalid.
 */
export function addCartItem(
  items: readonly CartSnapshot[],
  item: CartLineInput,
  quantity: number = 1,
  options: CartAddOptions = {},
): CartAddOutcome {
  const distinctItemCount = items.length;
  const base = normalizeCartLine({ ...item, quantity: 1 });
  if (!base) {
    return {
      items: items as CartSnapshot[],
      result: {
        status: "invalid",
        lineKey: null,
        reason: "invalid_item",
        requestedQuantity: 0,
        previousQuantity: 0,
        addedQuantity: 0,
        quantity: 0,
        maxQuantity: 0,
        distinctItemCount,
      },
    };
  }

  const lineKey = cartLineKey(base);
  const existing = items.find((entry) => cartLineKey(entry) === lineKey) ?? null;
  const previousQuantity = existing?.quantity ?? 0;

  let maxQuantity = CART_MAX_QUANTITY_PER_LINE;
  let stockLimit: number | null = null;
  let stockUnavailable = false;
  if (options.stock !== undefined) {
    if (typeof options.stock !== "number" || !Number.isFinite(options.stock)) {
      return {
        items: items as CartSnapshot[],
        result: {
          status: "invalid",
          lineKey,
          reason: "invalid_stock",
          requestedQuantity: 0,
          previousQuantity,
          addedQuantity: 0,
          quantity: previousQuantity,
          maxQuantity: 0,
          distinctItemCount,
        },
      };
    }
    stockLimit = Math.floor(options.stock);
    if (stockLimit <= 0) {
      stockUnavailable = true;
    } else {
      maxQuantity = Math.min(CART_MAX_QUANTITY_PER_LINE, stockLimit);
    }
  }

  const quantityValid = typeof quantity === "number" && Number.isFinite(quantity) && Math.trunc(quantity) > 0;
  if (!quantityValid) {
    return {
      items: items as CartSnapshot[],
      result: {
        status: "invalid",
        lineKey,
        reason: "invalid_quantity",
        requestedQuantity: 0,
        previousQuantity,
        addedQuantity: 0,
        quantity: previousQuantity,
        maxQuantity,
        distinctItemCount,
      },
    };
  }
  const requestedQuantity = Math.trunc(quantity);

  if (stockUnavailable) {
    return {
      items: items as CartSnapshot[],
      result: {
        status: "unavailable",
        lineKey,
        reason: "out_of_stock",
        requestedQuantity,
        previousQuantity,
        addedQuantity: 0,
        quantity: previousQuantity,
        maxQuantity: 0,
        distinctItemCount,
      },
    };
  }

  if (!existing && items.length >= CART_MAX_DISTINCT_ITEMS) {
    return {
      items: items as CartSnapshot[],
      result: {
        status: "full",
        lineKey,
        reason: "max_distinct_items",
        requestedQuantity,
        previousQuantity: 0,
        addedQuantity: 0,
        quantity: 0,
        maxQuantity,
        distinctItemCount,
      },
    };
  }

  const nextQuantity = Math.max(previousQuantity, Math.min(previousQuantity + requestedQuantity, maxQuantity));
  const addedQuantity = nextQuantity - previousQuantity;

  if (addedQuantity <= 0) {
    return {
      items: items as CartSnapshot[],
      result: {
        status: "clamped",
        lineKey,
        reason: clampReason(stockLimit),
        requestedQuantity,
        previousQuantity,
        addedQuantity: 0,
        quantity: previousQuantity,
        maxQuantity,
        distinctItemCount,
      },
    };
  }

  const line: CartSnapshot = {
    ...existing,
    ...base,
    quantity: nextQuantity,
  };
  const nextItems = existing ? items.map((entry) => (cartLineKey(entry) === lineKey ? line : entry)) : [...items, line];
  const clamped = addedQuantity < requestedQuantity;
  return {
    items: nextItems,
    result: {
      status: clamped ? "clamped" : "added",
      lineKey,
      reason: clamped ? clampReason(stockLimit) : null,
      requestedQuantity,
      previousQuantity,
      addedQuantity,
      quantity: nextQuantity,
      maxQuantity,
      distinctItemCount: nextItems.length,
    },
  };
}

/** Product data needed to build a cart line or derive purchase state. */
export type CartProductSource = StoreProduct & {
  variants?: readonly StoreProductVariant[];
  bundleItems?: readonly BundleComponent[];
  isActive?: boolean;
};

/** Builds the cart line snapshot from a product listing/detail and its chosen variant, if any. */
export function cartLineFromProduct(product: CartProductSource, variant?: StoreProductVariant | null): CartSnapshot {
  const chosen = variant ?? null;
  const bundleItemCount = product.isBundle ? (product.bundleItems?.length ?? 0) : 0;
  return {
    productId: product.id,
    variantId: chosen?.id ?? null,
    variantName: chosen?.name ?? null,
    slug: product.slug,
    name: product.name,
    imageUrl: chosen?.imageUrl ?? product.imageUrl,
    priceCentavos: chosen ? chosen.priceCentavos : product.priceCentavos,
    quantity: 1,
    ...(bundleItemCount > 0 ? { bundleItemCount } : {}),
  };
}

/** Maps a cart line to the request item shared by cart preview and order checkout. */
export function toCartRequestItem(
  line: Pick<CartSnapshot, "productId" | "variantId" | "quantity" | "priceCentavos">,
): CartRequestItem {
  const variantId = normalizeVariantId(line.variantId);
  return {
    productId: line.productId,
    ...(variantId !== null ? { variantId } : {}),
    quantity: line.quantity,
    seenPriceCentavos: line.priceCentavos,
  };
}

export type ProductPurchaseReason =
  "inactive" | "choose_option" | "out_of_stock" | "bundle_unavailable" | "variant_unavailable";

export interface ProductPurchaseState {
  available: boolean;
  canAdd: boolean;
  reason: ProductPurchaseReason | null;
  priceCentavos: number;
  stock: number;
  maxQuantity: number;
}

/** Single source of truth for ProductPage availability, price, stock and quantity cap. */
export function getProductPurchaseState(
  product: CartProductSource,
  selectedVariant?: StoreProductVariant | null,
): ProductPurchaseState {
  const variants = product.variants ?? [];
  const isVariantProduct = product.hasVariants || variants.length > 0;

  if (isVariantProduct) {
    if (!selectedVariant) {
      const stock = normalizeStock(product.stock);
      return {
        available: false,
        canAdd: false,
        reason: product.isActive === false ? "inactive" : "choose_option",
        priceCentavos: product.priceCentavos,
        stock,
        maxQuantity: maxQuantityForStock(stock),
      };
    }
    const stock = normalizeStock(selectedVariant.stock);
    const active = selectedVariant.isActive !== false;
    const available = product.isActive !== false && active && stock > 0;
    let reason: ProductPurchaseReason | null = null;
    if (!available) {
      if (product.isActive === false) reason = "inactive";
      else if (!active) reason = "variant_unavailable";
      else reason = "out_of_stock";
    }
    return {
      available,
      canAdd: available,
      reason,
      priceCentavos: selectedVariant.priceCentavos,
      stock,
      maxQuantity: maxQuantityForStock(stock),
    };
  }

  if (product.isBundle) {
    const items = product.bundleItems ?? [];
    let stock = normalizeStock(product.stock);
    let componentsAvailable = items.length > 0;
    if (items.length === 0) {
      stock = 0;
    }
    for (const component of items) {
      const componentQuantity =
        Number.isFinite(component.quantity) && component.quantity > 0 ? Math.floor(component.quantity) : 0;
      const componentStock = normalizeStock(component.stock);
      if (!component.inStock || componentQuantity <= 0 || componentStock < componentQuantity) {
        componentsAvailable = false;
        stock = 0;
        continue;
      }
      stock = Math.min(stock, Math.floor(componentStock / componentQuantity));
    }
    const available = product.isActive !== false && product.inStock && componentsAvailable && stock > 0;
    return {
      available,
      canAdd: available,
      reason: available ? null : product.isActive === false ? "inactive" : "bundle_unavailable",
      priceCentavos: product.priceCentavos,
      stock,
      maxQuantity: maxQuantityForStock(stock),
    };
  }

  const stock = normalizeStock(product.stock);
  const available = product.isActive !== false && product.inStock && stock > 0;
  return {
    available,
    canAdd: available,
    reason: available ? null : product.isActive === false ? "inactive" : "out_of_stock",
    priceCentavos: product.priceCentavos,
    stock,
    maxQuantity: maxQuantityForStock(stock),
  };
}
