import { and, asc, count, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { cartLineKey } from "../../shared/cart";
import { sumCentavos } from "../../shared/money";
import { quotePromo } from "./promos";
import {
  CANCELLABLE_ORDER_STATUSES,
  CART_MAX_QUANTITY_PER_LINE,
  canRequestReturn,
  canTransition,
  nextStatuses,
  type OrderStatus,
  type PaymentMethod,
} from "../../shared/order-rules";
import type { CartItemInput, CheckoutInput, OrderNoteInput } from "../../shared/schemas";
import type { Database } from "../db/client";
import { orderEvents, orderItems, orders, productVariants, products, promoCodes } from "../db/schema";
import { errorChainMessages, HttpError, isUniqueViolation } from "../lib/errors";
import { makeOrderNumber } from "../lib/order-number";
import { nowIso } from "../lib/time";
import { loadBundleComposition, loadVariants, type BundleComposition } from "./catalog";
import { guestOrderMatch, normalizeCustomerEmail, normalizeOrderNumber } from "./order-lookup";
import { getLatestReturnSummary } from "./returns";

import type {
  AdminOrderSummary,
  CartLineIssue,
  CartPreview,
  CartPreviewLine,
  OrderDetail,
  OrderEvent,
  OrderItemDetail,
  StoreProductVariant,
} from "../../shared/dto";

export type { AdminOrderSummary, CartLineIssue, CartPreview, CartPreviewLine, OrderDetail, OrderItemDetail };

interface MergedLine {
  productId: number;
  variantId: number | null;
  quantity: number;
  seenPriceCentavos: number;
}

const ISSUE_MESSAGES: Record<CartLineIssue, string> = {
  missing: "This product is no longer available.",
  inactive: "This product is no longer for sale.",
  out_of_stock: "This product is out of stock.",
  insufficient_stock: "Only a smaller quantity is available.",
  price_changed: "The price changed since you added this item.",
  variant_required: "Choose an option before adding this product to your cart.",
  variant_unavailable: "That option is no longer available. Choose another option.",
  bundle_unavailable: "This bundle is currently unavailable.",
};

const CART_CHANGED_CODE = "CART_CHANGED";
const CART_CHANGED_MESSAGE = "Some items are no longer available. Review your cart and try again.";
const PENDING_ORDER_STATUS: OrderStatus = "Pending";

/** Collapses duplicate product + option lines and enforces the per-line quantity ceiling. */
function mergeLines(items: readonly CartItemInput[]): MergedLine[] {
  const merged = new Map<string, MergedLine>();
  for (const item of items) {
    const variantId = item.variantId ?? null;
    const key = cartLineKey({ productId: item.productId, variantId });
    const existing = merged.get(key);
    if (existing) {
      existing.quantity += item.quantity;
    } else {
      merged.set(key, {
        productId: item.productId,
        variantId,
        quantity: item.quantity,
        seenPriceCentavos: item.seenPriceCentavos,
      });
    }
  }

  for (const line of merged.values()) {
    if (line.quantity > CART_MAX_QUANTITY_PER_LINE) {
      throw new HttpError(400, "That quantity is too large for a single option.", {
        code: "INVALID_QUANTITY",
        details: { productId: line.productId, variantId: line.variantId, max: CART_MAX_QUANTITY_PER_LINE },
      });
    }
  }

  return [...merged.values()];
}

interface PreviewProduct {
  id: number;
  name: string;
  slug: string;
  imageUrl: string;
  priceCentavos: number;
  stock: number;
  isActive: boolean;
  isBundle: boolean;
  hasVariants: number;
}

interface PreviewCatalog {
  productsById: Map<number, PreviewProduct>;
  variantsByProduct: Map<number, StoreProductVariant[]>;
  bundles: Map<number, BundleComposition>;
}

interface LineSelection {
  unitPriceCentavos: number;
  stock: number;
  variantName: string | null;
  issue: CartLineIssue | null;
}

async function loadPreviewProducts(db: Database, ids: number[]): Promise<PreviewProduct[]> {
  if (ids.length === 0) {
    return [];
  }
  return db
    .select({
      id: products.id,
      name: products.name,
      slug: products.slug,
      imageUrl: products.imageUrl,
      priceCentavos: products.priceCentavos,
      stock: products.stock,
      isActive: products.isActive,
      isBundle: products.isBundle,
      hasVariants: sql<number>`EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = ${products.id})`,
    })
    .from(products)
    .where(inArray(products.id, ids));
}

async function loadPreviewCatalog(db: Database, ids: number[]): Promise<PreviewCatalog> {
  const rows = await loadPreviewProducts(db, ids);
  const productsById = new Map(rows.map((row) => [row.id, row]));

  const [variantsByProduct, bundles] = await Promise.all([
    loadVariants(db, ids, true),
    loadBundleComposition(
      db,
      rows.filter((row) => row.isBundle).map((row) => row.id),
    ),
  ]);

  return { productsById, variantsByProduct, bundles };
}

function buildMissingPreviewLine(line: MergedLine): CartPreviewLine {
  return {
    productId: line.productId,
    variantId: line.variantId,
    variantName: null,
    name: "Unavailable product",
    slug: "",
    imageUrl: "",
    unitPriceCentavos: 0,
    quantity: line.quantity,
    lineTotalCentavos: 0,
    stock: 0,
    issue: "missing",
    message: ISSUE_MESSAGES.missing,
  };
}

function resolveBundleLineSelection(
  line: MergedLine,
  product: PreviewProduct,
  bundle: BundleComposition | undefined,
): LineSelection {
  if (line.variantId !== null) {
    return {
      unitPriceCentavos: product.priceCentavos,
      stock: product.stock,
      variantName: null,
      issue: "variant_unavailable",
    };
  }
  return {
    unitPriceCentavos: product.priceCentavos,
    stock: bundle?.stock ?? 0,
    variantName: null,
    issue: null,
  };
}

function resolveOptionRequiredSelection(
  product: PreviewProduct,
  allVariants: readonly StoreProductVariant[],
): LineSelection {
  const active = allVariants.filter((variant) => variant.isActive);
  const unitPriceCentavos = active.length
    ? Math.min(...active.map((variant) => variant.priceCentavos))
    : product.priceCentavos;
  const stock = active.reduce((sum, variant) => sum + variant.stock, 0);
  return { unitPriceCentavos, stock, variantName: null, issue: "variant_required" };
}

function resolveSelectedVariantSelection(
  line: MergedLine,
  product: PreviewProduct,
  allVariants: readonly StoreProductVariant[],
): LineSelection {
  const selected = allVariants.find((variant) => variant.id === line.variantId);
  if (!selected) {
    return {
      unitPriceCentavos: product.priceCentavos,
      stock: 0,
      variantName: null,
      issue: "variant_unavailable",
    };
  }
  const selectable = selected.isActive && selected.productId === product.id;
  return {
    unitPriceCentavos: selected.priceCentavos,
    stock: selected.stock,
    variantName: selected.name,
    issue: selectable ? null : "variant_unavailable",
  };
}

function resolveVariantLineSelection(
  line: MergedLine,
  product: PreviewProduct,
  allVariants: readonly StoreProductVariant[],
): LineSelection {
  if (line.variantId === null) {
    return resolveOptionRequiredSelection(product, allVariants);
  }
  return resolveSelectedVariantSelection(line, product, allVariants);
}

function resolveSimpleLineSelection(line: MergedLine, product: PreviewProduct): LineSelection {
  if (product.hasVariants) {
    // The product defines variants, but none are active: keep the line blocked just as
    // an inactive-only product is out of stock in the storefront.
    return {
      unitPriceCentavos: product.priceCentavos,
      stock: 0,
      variantName: null,
      issue: line.variantId === null ? "variant_required" : "variant_unavailable",
    };
  }
  if (line.variantId !== null) {
    return {
      unitPriceCentavos: product.priceCentavos,
      stock: product.stock,
      variantName: null,
      issue: "variant_unavailable",
    };
  }
  return {
    unitPriceCentavos: product.priceCentavos,
    stock: product.stock,
    variantName: null,
    issue: null,
  };
}

function resolveLineSelection(
  line: MergedLine,
  product: PreviewProduct,
  allVariants: readonly StoreProductVariant[],
  bundle: BundleComposition | undefined,
): LineSelection {
  if (product.isBundle) {
    return resolveBundleLineSelection(line, product, bundle);
  }
  if (allVariants.length > 0) {
    return resolveVariantLineSelection(line, product, allVariants);
  }
  return resolveSimpleLineSelection(line, product);
}

function resolveLineIssue(line: MergedLine, product: PreviewProduct, selection: LineSelection): CartLineIssue | null {
  if (!product.isActive) {
    return "inactive";
  }
  if (selection.issue !== null) {
    return selection.issue;
  }
  if (product.isBundle) {
    if (selection.stock <= 0) return "bundle_unavailable";
    if (selection.stock < line.quantity) return "insufficient_stock";
    if (selection.unitPriceCentavos !== line.seenPriceCentavos) return "price_changed";
    return null;
  }
  if (selection.stock <= 0) return "out_of_stock";
  if (selection.stock < line.quantity) return "insufficient_stock";
  if (selection.unitPriceCentavos !== line.seenPriceCentavos) return "price_changed";
  return null;
}

function buildPreviewLine(
  line: MergedLine,
  product: PreviewProduct,
  allVariants: readonly StoreProductVariant[],
  bundle: BundleComposition | undefined,
): CartPreviewLine {
  const selection = resolveLineSelection(line, product, allVariants, bundle);
  const issue = resolveLineIssue(line, product, selection);
  return {
    productId: product.id,
    variantId: line.variantId,
    variantName: selection.variantName,
    name: product.name,
    slug: product.slug,
    imageUrl: product.imageUrl,
    unitPriceCentavos: selection.unitPriceCentavos,
    quantity: line.quantity,
    lineTotalCentavos: selection.unitPriceCentavos * line.quantity,
    stock: selection.stock,
    issue,
    message: issue ? ISSUE_MESSAGES[issue] : null,
  };
}

function buildPreviewLineFromCatalog(line: MergedLine, catalog: PreviewCatalog): CartPreviewLine {
  const product = catalog.productsById.get(line.productId);
  if (!product) {
    return buildMissingPreviewLine(line);
  }
  return buildPreviewLine(
    line,
    product,
    catalog.variantsByProduct.get(product.id) ?? [],
    catalog.bundles.get(product.id),
  );
}

export async function buildPreview(
  db: Database,
  merged: readonly MergedLine[],
  promoCode?: string,
): Promise<CartPreview> {
  const ids = [...new Set(merged.map((line) => line.productId))];
  const catalog = await loadPreviewCatalog(db, ids);
  const lines = merged.map((line) => buildPreviewLineFromCatalog(line, catalog));

  const subtotalCentavos = sumCentavos(lines.map((line) => line.lineTotalCentavos));
  const quote = promoCode ? await quotePromo(db, promoCode, subtotalCentavos) : { promo: null, promoError: null };
  const discountCentavos = quote.promo?.discountCentavos ?? 0;

  return {
    lines,
    itemCount: lines.reduce((total, line) => total + line.quantity, 0),
    subtotalCentavos,
    hasIssues: lines.some((line) => line.issue !== null),
    discountCentavos,
    totalCentavos: subtotalCentavos - discountCentavos,
    promo: quote.promo,
    promoError: quote.promoError,
  };
}

/** Server-authoritative cart preview: prices, options, bundles and stock come from the database. */
export async function previewCart(
  db: Database,
  items: readonly CartItemInput[],
  promoCode?: string,
): Promise<CartPreview> {
  return buildPreview(db, mergeLines(items), promoCode);
}

function translateCheckoutError(error: unknown): unknown {
  if (error instanceof HttpError) {
    return error;
  }
  const message = errorChainMessages(error);

  if (/PRODUCT_UNAVAILABLE|VARIANT_UNAVAILABLE/.test(message)) {
    return new HttpError(409, CART_CHANGED_MESSAGE, {
      code: CART_CHANGED_CODE,
    });
  }
  if (/CHECK constraint failed/i.test(message) && /stock/i.test(message)) {
    return new HttpError(409, "Some items no longer have enough stock. Adjust the quantity and try again.", {
      code: "INSUFFICIENT_STOCK",
    });
  }
  if (/FOREIGN KEY constraint failed/i.test(message)) {
    return new HttpError(409, CART_CHANGED_MESSAGE, {
      code: CART_CHANGED_CODE,
    });
  }
  if (/PROMO_UNAVAILABLE/.test(message)) {
    return new HttpError(409, "That promo code is no longer available. Remove it or try another code.", {
      code: "PROMO_UNAVAILABLE",
    });
  }
  if (/CHECK constraint failed/i.test(message) && /promo/i.test(message)) {
    return new HttpError(409, "That promo code has just been fully redeemed.", { code: "PROMO_EXHAUSTED" });
  }
  return error;
}

interface WriteOrderInput {
  orderNumber: string;
  input: CheckoutInput;
  lines: readonly CartPreviewLine[];
  subtotalCentavos: number;
  discountCentavos: number;
  promoCode: string | null;
  totalCentavos: number;
  userId: number | null;
}

interface OrderProductContext {
  bundleFlags: Map<number, boolean>;
  bundles: Map<number, BundleComposition>;
}

interface BatchStatementResult {
  meta?: { changes?: number };
}

async function loadOrderProductContext(db: Database, productIds: number[]): Promise<OrderProductContext> {
  const flags = await db
    .select({ id: products.id, isBundle: products.isBundle })
    .from(products)
    .where(inArray(products.id, productIds));
  const bundleFlags = new Map(flags.map((row) => [row.id, row.isBundle]));
  const bundles = await loadBundleComposition(
    db,
    productIds.filter((id) => bundleFlags.get(id)),
  );
  return { bundleFlags, bundles };
}

function activeProductWhere(productId: number): SQL | undefined {
  return and(eq(products.id, productId), eq(products.isActive, true));
}

function buildVariantStockUpdate(
  db: Database,
  variantId: number,
  productId: number,
  quantity: number,
  timestamp: string,
) {
  return db
    .update(productVariants)
    .set({
      stock: sql`${productVariants.stock} - ${quantity}`,
      updatedAt: timestamp,
    })
    .where(
      and(
        eq(productVariants.id, variantId),
        eq(productVariants.productId, productId),
        eq(productVariants.isActive, true),
      ),
    );
}

function buildProductStockUpdate(db: Database, productId: number, quantity: number, timestamp: string) {
  return db
    .update(products)
    .set({
      stock: sql`${products.stock} - ${quantity}`,
      updatedAt: timestamp,
    })
    .where(activeProductWhere(productId));
}

function buildProductSaleUpdate(db: Database, productId: number, quantity: number, timestamp: string) {
  return db
    .update(products)
    .set({
      stock: sql`${products.stock} - ${quantity}`,
      unitsSold: sql`${products.unitsSold} + ${quantity}`,
      updatedAt: timestamp,
    })
    .where(activeProductWhere(productId));
}

function buildProductUnitsSoldUpdate(db: Database, productId: number, quantity: number, timestamp: string) {
  return db
    .update(products)
    .set({
      unitsSold: sql`${products.unitsSold} + ${quantity}`,
      updatedAt: timestamp,
    })
    .where(activeProductWhere(productId));
}

function buildLineStockStatements(
  db: Database,
  line: CartPreviewLine,
  productContext: OrderProductContext,
  timestamp: string,
): unknown[] {
  if (line.variantId !== null) {
    return [
      buildVariantStockUpdate(db, line.variantId, line.productId, line.quantity, timestamp),
      buildProductSaleUpdate(db, line.productId, line.quantity, timestamp),
    ];
  }

  if (productContext.bundleFlags.get(line.productId)) {
    const composition = productContext.bundles.get(line.productId);
    if (!composition || composition.items.length === 0) {
      throw new HttpError(409, CART_CHANGED_MESSAGE, { code: CART_CHANGED_CODE });
    }
    return [
      ...composition.items.map((component) =>
        buildProductStockUpdate(db, component.productId, component.quantity * line.quantity, timestamp),
      ),
      buildProductUnitsSoldUpdate(db, line.productId, line.quantity, timestamp),
    ];
  }

  return [buildProductSaleUpdate(db, line.productId, line.quantity, timestamp)];
}

function buildStockStatements(
  db: Database,
  lines: readonly CartPreviewLine[],
  productContext: OrderProductContext,
  timestamp: string,
): unknown[] {
  return lines.flatMap((line) => buildLineStockStatements(db, line, productContext, timestamp));
}

function buildOrderInsert(db: Database, payload: WriteOrderInput, timestamp: string) {
  const { orderNumber, input, subtotalCentavos, discountCentavos, promoCode, totalCentavos, userId } = payload;
  return db.insert(orders).values({
    orderNumber,
    userId,
    customerName: input.customerName,
    customerEmail: input.customerEmail,
    customerEmailNormalized: normalizeCustomerEmail(input.customerEmail),
    contactNumber: input.contactNumber,
    deliveryCountry: input.deliveryCountry,
    deliveryAddress: input.deliveryAddress,
    paymentMethod: input.paymentMethod,
    notes: input.notes && input.notes.length > 0 ? input.notes : null,
    status: PENDING_ORDER_STATUS,
    subtotalCentavos,
    discountCentavos,
    promoCode,
    totalCentavos,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
}

function buildOrderItemInsert(db: Database, orderNumber: string, lines: readonly CartPreviewLine[]) {
  return db.insert(orderItems).values(
    lines.map((line) => ({
      orderId: sql`(SELECT id FROM orders WHERE order_number = ${orderNumber})`,
      productId: line.productId,
      variantId: line.variantId,
      variantName: line.variantName,
      productNameSnapshot: line.name,
      unitPriceCentavos: line.unitPriceCentavos,
      quantity: line.quantity,
      lineTotalCentavos: line.lineTotalCentavos,
    })),
  );
}

function buildPromoRedemptionUpdate(db: Database, promoCode: string | null, timestamp: string) {
  if (promoCode === null) {
    return null;
  }
  return db
    .update(promoCodes)
    .set({ redemptionCount: sql`${promoCodes.redemptionCount} + 1`, updatedAt: timestamp })
    .where(and(eq(promoCodes.code, promoCode), eq(promoCodes.isActive, true)));
}

function buildOrderPlacedEventInsert(db: Database, orderNumber: string, timestamp: string) {
  return db.insert(orderEvents).values({
    orderId: sql`(SELECT id FROM orders WHERE order_number = ${orderNumber})`,
    status: PENDING_ORDER_STATUS,
    note: "Order placed.",
    isCustomerVisible: true,
    createdBy: "system",
    createdAt: timestamp,
  });
}

// Each statement targets one product row, so a 0-change result means the option or
// product disappeared between the preview and the batch. CHECK constraints guard stock.
function assertStockChanges(results: readonly BatchStatementResult[], stockStatementCount: number): void {
  for (let index = 0; index < stockStatementCount; index += 1) {
    const changed = results[index]?.meta?.changes ?? 0;
    if (changed !== 1) {
      throw new HttpError(409, CART_CHANGED_MESSAGE, { code: CART_CHANGED_CODE });
    }
  }
}

/**
 * Single atomic D1 batch: conditional stock decrements, the order insert, the snapshot
 * line items, promo redemption and the first timeline event. Any failure rolls the whole
 * batch back, so stock can never be decremented without an order.
 */
async function writeOrder(db: Database, payload: WriteOrderInput): Promise<void> {
  const timestamp = nowIso();
  const { orderNumber, lines, promoCode } = payload;
  const productIds = [...new Set(lines.map((line) => line.productId))];
  const productContext = await loadOrderProductContext(db, productIds);
  const stockStatements = buildStockStatements(db, lines, productContext, timestamp);

  const orderInsert = buildOrderInsert(db, payload, timestamp);
  const itemInsert = buildOrderItemInsert(db, orderNumber, lines);
  const promoUpdate = buildPromoRedemptionUpdate(db, promoCode, timestamp);
  const eventInsert = buildOrderPlacedEventInsert(db, orderNumber, timestamp);

  // The promo increment runs after the order insert (whose BEFORE INSERT trigger checks
  // the code is still redeemable) and before the line items; the CHECK on promo_codes
  // makes an overrun abort the whole batch, so a code's last use cannot be sold twice.
  const statements: unknown[] = [
    ...stockStatements,
    orderInsert,
    ...(promoUpdate ? [promoUpdate] : []),
    itemInsert,
    eventInsert,
  ];
  const results = (await db.batch(statements as never)) as unknown as BatchStatementResult[];
  assertStockChanges(results, stockStatements.length);
}

export async function createOrder(
  db: Database,
  input: CheckoutInput,
  userId: number | null = null,
): Promise<OrderDetail> {
  const merged = mergeLines(input.items);
  const preview = await buildPreview(db, merged);

  const changes = preview.lines.filter((line) => line.issue !== null);
  if (changes.length > 0) {
    throw new HttpError(409, "Some items in your cart changed. Review them and try again.", {
      code: CART_CHANGED_CODE,
      details: {
        changes: changes.map((line) => ({
          productId: line.productId,
          variantId: line.variantId,
          name: line.name,
          issue: line.issue,
          message: line.message,
          stock: line.stock,
          unitPriceCentavos: line.unitPriceCentavos,
        })),
      },
    });
  }

  if (input.deliveryCountry !== "PH" && input.paymentMethod !== "Bank Transfer") {
    throw new HttpError(422, "Cash on delivery and e-wallets are only available inside the Philippines.", {
      code: "PAYMENT_METHOD_UNAVAILABLE",
      details: { fields: [{ path: "paymentMethod", message: "Choose bank transfer for an international delivery." }] },
    });
  }

  const subtotalCentavos = preview.subtotalCentavos;
  let discountCentavos = 0;
  let promoCode: string | null = null;
  if (input.promoCode) {
    const quote = await quotePromo(db, input.promoCode, subtotalCentavos);
    if (!quote.promo) {
      const message = quote.promoError ?? "That promo code cannot be applied to this order.";
      throw new HttpError(422, message, {
        code: "PROMO_INVALID",
        details: { fields: [{ path: "promoCode", message }] },
      });
    }
    discountCentavos = quote.promo.discountCentavos;
    promoCode = quote.promo.code;
  }

  const totalCentavos = subtotalCentavos - discountCentavos;
  if (totalCentavos <= 0) {
    throw new HttpError(400, "Your order total is invalid.", { code: "INVALID_TOTAL" });
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const orderNumber = makeOrderNumber();
    try {
      await writeOrder(db, {
        orderNumber,
        input,
        lines: preview.lines,
        subtotalCentavos,
        discountCentavos,
        promoCode,
        totalCentavos,
        userId,
      });
      const created = await findOrderIdByNumber(db, orderNumber);
      if (!created) {
        throw new HttpError(500, "Your order was saved but could not be loaded.", { code: "ORDER_LOAD_FAILED" });
      }
      return getOrderDetail(db, created);
    } catch (error) {
      if (isUniqueViolation(error)) {
        continue;
      }
      throw translateCheckoutError(error);
    }
  }

  throw new HttpError(409, "Could not reserve an order number. Please try again.", {
    code: "ORDER_NUMBER_CONFLICT",
  });
}

async function findOrderIdByNumber(db: Database, orderNumber: string): Promise<number | null> {
  const [row] = await db.select({ id: orders.id }).from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1);
  return row?.id ?? null;
}

/** Admin endpoints include internal notes; customer endpoints only see visible events. */
export async function getOrderDetail(
  db: Database,
  id: number,
  options: { includeInternal?: boolean } = {},
): Promise<OrderDetail> {
  const [row] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  if (!row) {
    throw new HttpError(404, "Order not found.", { code: "ORDER_NOT_FOUND" });
  }

  const eventConditions: SQL[] = [eq(orderEvents.orderId, id)];
  if (!options.includeInternal) {
    eventConditions.push(eq(orderEvents.isCustomerVisible, true));
  }
  const [items, eventRows, latestReturn] = await Promise.all([
    db
      .select({
        id: orderItems.id,
        productId: orderItems.productId,
        productName: orderItems.productNameSnapshot,
        variantId: orderItems.variantId,
        variantName: orderItems.variantName,
        unitPriceCentavos: orderItems.unitPriceCentavos,
        quantity: orderItems.quantity,
        lineTotalCentavos: orderItems.lineTotalCentavos,
      })
      .from(orderItems)
      .where(eq(orderItems.orderId, id))
      .orderBy(asc(orderItems.id)),
    db
      .select({
        id: orderEvents.id,
        status: orderEvents.status,
        note: orderEvents.note,
        isCustomerVisible: orderEvents.isCustomerVisible,
        createdBy: orderEvents.createdBy,
        createdAt: orderEvents.createdAt,
      })
      .from(orderEvents)
      .where(and(...eventConditions))
      .orderBy(asc(orderEvents.createdAt), asc(orderEvents.id)),
    getLatestReturnSummary(db, id),
  ]);

  const events: OrderEvent[] = eventRows.map((event) => ({
    ...event,
    status: event.status as OrderStatus,
    createdBy: event.createdBy as OrderEvent["createdBy"],
  }));

  const status = row.status as OrderStatus;

  return {
    id: row.id,
    orderNumber: row.orderNumber,
    customerName: row.customerName,
    customerEmail: row.customerEmail,
    contactNumber: row.contactNumber,
    deliveryCountry: row.deliveryCountry,
    deliveryAddress: row.deliveryAddress,
    paymentMethod: row.paymentMethod as PaymentMethod,
    notes: row.notes,
    status,
    subtotalCentavos: row.subtotalCentavos ?? row.totalCentavos + row.discountCentavos,
    discountCentavos: row.discountCentavos,
    promoCode: row.promoCode,
    totalCentavos: row.totalCentavos,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    items: items.map((item) => ({
      ...item,
      variantId: item.variantId ?? null,
      variantName: item.variantName ?? null,
    })),
    availableStatuses: [...nextStatuses(status)],
    events,
    latestReturn,
    canCancel: CANCELLABLE_ORDER_STATUSES.includes(status),
    canReturnRequest: canRequestReturn(status, latestReturn?.status ?? null),
  };
}

/** Admin order list filters shared by the paginated UI and CSV export. */
function adminOrderConditions(query: { status?: OrderStatus; q?: string }): SQL[] {
  const conditions: SQL[] = [];
  if (query.status) {
    conditions.push(eq(orders.status, query.status));
  }
  const term = query.q?.trim().toLowerCase();
  if (term) {
    conditions.push(
      sql`(${sql`instr(lower(${orders.orderNumber}), ${term}) > 0`}
        OR ${sql`instr(lower(${orders.customerName}), ${term}) > 0`}
        OR ${sql`instr(lower(${orders.customerEmail}), ${term}) > 0`})`,
    );
  }
  return conditions;
}

const ADMIN_ORDER_DEFAULT_PAGE_SIZE = 100;
const ADMIN_ORDER_MAX_PAGE_SIZE = 100;
const ADMIN_ORDER_MIN_PAGE = 1;

function adminOrderWhere(query: { status?: OrderStatus; q?: string }): SQL | undefined {
  const conditions = adminOrderConditions(query);
  return conditions.length > 0 ? and(...conditions) : undefined;
}

function adminOrderRowsQuery(db: Database, query: { status?: OrderStatus; q?: string }) {
  return db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      customerName: orders.customerName,
      customerEmail: orders.customerEmail,
      contactNumber: orders.contactNumber,
      deliveryCountry: orders.deliveryCountry,
      deliveryAddress: orders.deliveryAddress,
      paymentMethod: orders.paymentMethod,
      status: orders.status,
      subtotalCentavos: orders.subtotalCentavos,
      discountCentavos: orders.discountCentavos,
      promoCode: orders.promoCode,
      totalCentavos: orders.totalCentavos,
      createdAt: orders.createdAt,
      updatedAt: orders.updatedAt,
      itemCount: sql`(SELECT COALESCE(SUM(quantity), 0) FROM order_items WHERE order_id = ${orders.id})`,
    })
    .from(orders)
    .where(adminOrderWhere(query))
    .orderBy(desc(orders.createdAt), desc(orders.id));
}

async function countAdminOrders(db: Database, query: { status?: OrderStatus; q?: string }): Promise<number> {
  const [row] = await db
    .select({ total: count(orders.id) })
    .from(orders)
    .where(adminOrderWhere(query));
  return Number(row?.total ?? 0);
}

function normalizeAdminOrderPage(rawPage: number | undefined): number {
  return Math.max(ADMIN_ORDER_MIN_PAGE, Math.trunc(rawPage ?? ADMIN_ORDER_MIN_PAGE) || ADMIN_ORDER_MIN_PAGE);
}

function normalizeAdminOrderPageSize(rawPageSize: number | undefined): number {
  return Math.min(
    ADMIN_ORDER_MAX_PAGE_SIZE,
    Math.max(1, Math.trunc(rawPageSize ?? ADMIN_ORDER_DEFAULT_PAGE_SIZE) || ADMIN_ORDER_DEFAULT_PAGE_SIZE),
  );
}

export interface AdminOrderQuery {
  status?: OrderStatus;
  q?: string;
  page?: number;
  pageSize?: number;
}

export interface AdminOrderPage {
  orders: AdminOrderSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function listAdminOrders(db: Database, query: AdminOrderQuery = {}): Promise<AdminOrderPage> {
  const total = await countAdminOrders(db, query);
  const requestedPage = normalizeAdminOrderPage(query.page);
  const pageSize = normalizeAdminOrderPageSize(query.pageSize);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const rows = await adminOrderRowsQuery(db, query)
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  const orders = rows.map((row): AdminOrderSummary => ({
    id: row.id,
    orderNumber: row.orderNumber,
    customerName: row.customerName,
    customerEmail: row.customerEmail,
    deliveryCountry: row.deliveryCountry,
    paymentMethod: row.paymentMethod as AdminOrderSummary["paymentMethod"],
    status: row.status as OrderStatus,
    totalCentavos: row.totalCentavos,
    itemCount: Number(row.itemCount),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));
  return { orders, total, page, pageSize, totalPages };
}

export interface AdminOrderExportRow {
  orderNumber: string;
  createdAt: string;
  status: OrderStatus;
  customerName: string;
  customerEmail: string;
  contactNumber: string;
  deliveryCountry: string;
  deliveryAddress: string;
  paymentMethod: string;
  itemCount: number;
  subtotalCentavos: number;
  discountCentavos: number;
  promoCode: string | null;
  totalCentavos: number;
}

export async function exportAdminOrders(
  db: Database,
  query: { status?: OrderStatus; q?: string } = {},
): Promise<AdminOrderExportRow[]> {
  const rows = await adminOrderRowsQuery(db, query);
  return rows.map((row) => ({
    orderNumber: row.orderNumber,
    createdAt: row.createdAt,
    status: row.status as OrderStatus,
    customerName: row.customerName,
    customerEmail: row.customerEmail,
    contactNumber: row.contactNumber,
    deliveryCountry: row.deliveryCountry,
    deliveryAddress: row.deliveryAddress,
    paymentMethod: row.paymentMethod,
    itemCount: Number(row.itemCount),
    subtotalCentavos: row.subtotalCentavos ?? row.totalCentavos + row.discountCentavos,
    discountCentavos: row.discountCentavos,
    promoCode: row.promoCode,
    totalCentavos: row.totalCentavos,
  }));
}

function defaultStatusNote(status: OrderStatus): string {
  switch (status) {
    case "Confirmed":
      return "Order confirmed.";
    case "Preparing":
      return "Your order is being prepared.";
    case "Shipped":
      return "Your order has been shipped.";
    case "Completed":
      return "Order completed.";
    case "Cancelled":
      return "Order cancelled.";
    default:
      return "Order status updated to " + status + ".";
  }
}

export interface UpdateOrderStatusOptions {
  note?: string;
  createdBy?: "admin" | "system" | "customer";
  includeInternal?: boolean;
}

/**
 * Status changes are guarded twice: the shared state machine rejects impossible moves
 * up front, and the UPDATE's WHERE clause targets the previously-read status so two
 * concurrent admins cannot both advance the same order. Restocking is a trigger, so a
 * cancellation restores stock exactly once even if the request is replayed.
 */
export async function updateOrderStatus(
  db: Database,
  id: number,
  next: OrderStatus,
  options: UpdateOrderStatusOptions = {},
): Promise<OrderDetail> {
  const [existing] = await db
    .select({ id: orders.id, status: orders.status })
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1);

  if (!existing) {
    throw new HttpError(404, "Order not found.", { code: "ORDER_NOT_FOUND" });
  }

  const current = existing.status as OrderStatus;
  if (current === next) {
    throw new HttpError(409, `This order is already ${current}.`, {
      code: "INVALID_TRANSITION",
      details: { from: current, to: next, allowed: [...nextStatuses(current)] },
    });
  }
  if (!canTransition(current, next)) {
    throw new HttpError(409, `An order cannot move from ${current} to ${next}.`, {
      code: "INVALID_TRANSITION",
      details: { from: current, to: next, allowed: [...nextStatuses(current)] },
    });
  }

  const timestamp = nowIso();
  const note = options.note?.trim() || defaultStatusNote(next);
  const createdBy = options.createdBy ?? "admin";

  // The status guard and the timeline event share one batch, so a losing concurrent
  // update can neither write an event nor leave a committed change behind. The event
  // SELECT only matches while the order still carries this transition's status and
  // timestamp, and changes() ties it to this batch's own UPDATE: two requests that
  // compute the same millisecond still cannot both insert an event. The cancellation
  // trigger may restock products and inflate meta.changes beyond one row, so any
  // non-zero change count means the guarded update applied.
  const statusUpdate = db
    .update(orders)
    .set({ status: next, updatedAt: timestamp })
    .where(and(eq(orders.id, id), eq(orders.status, current)));
  const eventInsert = db.insert(orderEvents).select(sql`
    SELECT NULL, ${id}, ${next}, ${note}, 1, ${createdBy}, ${timestamp}
    WHERE EXISTS (
      SELECT 1 FROM ${orders}
      WHERE ${orders.id} = ${id}
        AND ${orders.status} = ${next}
        AND ${orders.updatedAt} = ${timestamp}
    )
    AND changes() > 0
  `);
  const statements: unknown[] = [statusUpdate, eventInsert];
  const results = (await db.batch(statements as never)) as unknown as BatchStatementResult[];
  if ((results[0]?.meta?.changes ?? 0) < 1) {
    throw new HttpError(409, "This order changed while you were updating it. Reload and try again.", {
      code: "ORDER_CONFLICT",
    });
  }

  return getOrderDetail(db, id, { includeInternal: options.includeInternal ?? false });
}

/** Adds an admin note to the timeline; private notes are hidden from customer views. */
export async function addOrderNote(db: Database, id: number, input: OrderNoteInput): Promise<OrderDetail> {
  const [existing] = await db
    .select({ id: orders.id, status: orders.status })
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1);
  if (!existing) {
    throw new HttpError(404, "Order not found.", { code: "ORDER_NOT_FOUND" });
  }
  await db.insert(orderEvents).values({
    orderId: id,
    status: existing.status,
    note: input.note,
    isCustomerVisible: input.isCustomerVisible,
    createdBy: "admin",
    createdAt: nowIso(),
  });
  return getOrderDetail(db, id, { includeInternal: true });
}

/** Customer cancellation: allowed only while the order is still Pending or Confirmed. */
export async function cancelOrderByCustomer(db: Database, orderId: number): Promise<OrderDetail> {
  const [existing] = await db
    .select({ id: orders.id, status: orders.status })
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);
  if (!existing) {
    throw new HttpError(404, "Order not found.", { code: "ORDER_NOT_FOUND" });
  }
  const current = existing.status as OrderStatus;
  if (!CANCELLABLE_ORDER_STATUSES.includes(current)) {
    throw new HttpError(
      409,
      current === "Cancelled"
        ? "This order is already cancelled."
        : "This order can no longer be cancelled. Contact support if you need help.",
      { code: "CANCELLATION_NOT_ALLOWED", details: { status: current } },
    );
  }
  return updateOrderStatus(db, orderId, "Cancelled", {
    note: "Cancelled by customer.",
    createdBy: "customer",
    includeInternal: false,
  });
}

/** Guest cancellation: the order number and the email on the order must both match. */
export async function cancelGuestOrder(db: Database, orderNumber: string, email: string): Promise<OrderDetail> {
  const [row] = await db.select({ id: orders.id }).from(orders).where(guestOrderMatch(orderNumber, email)).limit(1);
  if (!row) {
    throw new HttpError(404, "No order matches those details.", { code: "ORDER_NOT_FOUND" });
  }
  return cancelOrderByCustomer(db, row.id);
}

/** Order detail scoped to its owner: a mismatched or unknown number is a 404, never a 403. */
export async function getAccountOrder(db: Database, userId: number, orderNumber: string): Promise<OrderDetail> {
  const [row] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.orderNumber, normalizeOrderNumber(orderNumber)), eq(orders.userId, userId)))
    .limit(1);

  if (!row) {
    throw new HttpError(404, "Order not found.", { code: "ORDER_NOT_FOUND" });
  }
  return getOrderDetail(db, row.id);
}
/** Guest order tracking: the number and the email on the order must both match. */
export async function trackOrder(db: Database, orderNumber: string, email: string): Promise<OrderDetail> {
  const [row] = await db.select({ id: orders.id }).from(orders).where(guestOrderMatch(orderNumber, email)).limit(1);

  if (!row) {
    throw new HttpError(404, "No order matches those details.", { code: "ORDER_NOT_FOUND" });
  }
  return getOrderDetail(db, row.id);
}
