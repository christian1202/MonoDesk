import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { sumCentavos } from "../../shared/money";
import { quotePromo } from "./promos";
import {
  CART_MAX_QUANTITY_PER_LINE,
  canTransition,
  nextStatuses,
  type OrderStatus,
  type PaymentMethod,
} from "../../shared/order-rules";
import type { CartItemInput, CheckoutInput } from "../../shared/schemas";
import type { Database } from "../db/client";
import { orderItems, orders, products, promoCodes } from "../db/schema";
import { errorChainMessages, HttpError, isUniqueViolation } from "../lib/errors";
import { makeOrderNumber } from "../lib/order-number";
import { nowIso } from "../lib/time";

import type {
  AdminOrderSummary,
  CartLineIssue,
  CartPreview,
  CartPreviewLine,
  OrderDetail,
  OrderItemDetail,
} from "../../shared/dto";

export type { AdminOrderSummary, CartLineIssue, CartPreview, CartPreviewLine, OrderDetail, OrderItemDetail };

interface MergedLine {
  productId: number;
  quantity: number;
  seenPriceCentavos: number;
}

const ISSUE_MESSAGES: Record<CartLineIssue, string> = {
  missing: "This product is no longer available.",
  inactive: "This product is no longer for sale.",
  out_of_stock: "This product is out of stock.",
  insufficient_stock: "Only a smaller quantity is available.",
  price_changed: "The price changed since you added this item.",
};

/** Collapses duplicate product lines and enforces the per-line quantity ceiling. */
function mergeLines(items: readonly CartItemInput[]): MergedLine[] {
  const merged = new Map<number, MergedLine>();
  for (const item of items) {
    const existing = merged.get(item.productId);
    if (existing) {
      existing.quantity += item.quantity;
    } else {
      merged.set(item.productId, { ...item });
    }
  }

  for (const line of merged.values()) {
    if (line.quantity > CART_MAX_QUANTITY_PER_LINE) {
      throw new HttpError(400, "That quantity is too large for a single product.", {
        code: "INVALID_QUANTITY",
        details: { productId: line.productId, max: CART_MAX_QUANTITY_PER_LINE },
      });
    }
  }

  return [...merged.values()];
}

export async function buildPreview(
  db: Database,
  merged: readonly MergedLine[],
  promoCode?: string,
): Promise<CartPreview> {
  const ids = merged.map((line) => line.productId);
  const rows = ids.length
    ? await db
        .select({
          id: products.id,
          name: products.name,
          slug: products.slug,
          imageUrl: products.imageUrl,
          priceCentavos: products.priceCentavos,
          stock: products.stock,
          isActive: products.isActive,
        })
        .from(products)
        .where(inArray(products.id, ids))
    : [];

  const byId = new Map(rows.map((row) => [row.id, row]));

  const lines = merged.map((line): CartPreviewLine => {
    const product = byId.get(line.productId);
    if (!product) {
      return {
        productId: line.productId,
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

    const unitPriceCentavos = product.priceCentavos;
    const lineTotalCentavos = unitPriceCentavos * line.quantity;

    let issue: CartLineIssue | null = null;
    if (!product.isActive) issue = "inactive";
    else if (product.stock <= 0) issue = "out_of_stock";
    else if (product.stock < line.quantity) issue = "insufficient_stock";
    else if (product.priceCentavos !== line.seenPriceCentavos) issue = "price_changed";

    return {
      productId: product.id,
      name: product.name,
      slug: product.slug,
      imageUrl: product.imageUrl,
      unitPriceCentavos,
      quantity: line.quantity,
      lineTotalCentavos,
      stock: product.stock,
      issue,
      message: issue ? ISSUE_MESSAGES[issue] : null,
    };
  });

  const subtotalCentavos = sumCentavos(lines.map((line) => line.lineTotalCentavos));
  const quote = promoCode ? await quotePromo(db, promoCode, subtotalCentavos) : { promo: null, promoError: null };

  return {
    lines,
    itemCount: lines.reduce((total, line) => total + line.quantity, 0),
    subtotalCentavos,
    hasIssues: lines.some((line) => line.issue !== null),
    discountCentavos: quote.promo?.discountCentavos ?? 0,
    totalCentavos: subtotalCentavos - (quote.promo?.discountCentavos ?? 0),
    promo: quote.promo,
    promoError: quote.promoError,
  };
}

/** Server-authoritative cart preview: prices, stock and availability come from the database. */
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

  if (/PRODUCT_UNAVAILABLE/.test(message)) {
    return new HttpError(409, "Some items are no longer available. Review your cart and try again.", {
      code: "CART_CHANGED",
    });
  }
  if (/CHECK constraint failed/i.test(message) && /stock/i.test(message)) {
    return new HttpError(409, "Some items no longer have enough stock. Adjust the quantity and try again.", {
      code: "INSUFFICIENT_STOCK",
    });
  }
  if (/FOREIGN KEY constraint failed/i.test(message)) {
    return new HttpError(409, "Some items are no longer available. Review your cart and try again.", {
      code: "CART_CHANGED",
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

/**
 * Single atomic D1 batch: conditional stock decrements, the order insert, then the
 * snapshot line items. Any failure rolls the whole batch back, so stock can never be
 * decremented without an order or an item written without stock being reserved.
 */
async function writeOrder(db: Database, payload: WriteOrderInput): Promise<void> {
  const timestamp = nowIso();
  const { orderNumber, input, lines, subtotalCentavos, discountCentavos, promoCode, totalCentavos, userId } = payload;

  // Stock and the sales counter move together; the WHERE clause keeps an inactive
  // product from being sold, and the CHECK constraints keep stock and units non-negative.
  const stockUpdates = lines.map((line) =>
    db
      .update(products)
      .set({
        stock: sql`${products.stock} - ${line.quantity}`,
        unitsSold: sql`${products.unitsSold} + ${line.quantity}`,
        updatedAt: timestamp,
      })
      .where(and(eq(products.id, line.productId), eq(products.isActive, true))),
  );

  const orderInsert = db.insert(orders).values({
    orderNumber,
    userId,
    customerName: input.customerName,
    customerEmail: input.customerEmail,
    customerEmailNormalized: input.customerEmail.trim().toLowerCase(),
    contactNumber: input.contactNumber,
    deliveryCountry: input.deliveryCountry,
    deliveryAddress: input.deliveryAddress,
    paymentMethod: input.paymentMethod,
    notes: input.notes && input.notes.length > 0 ? input.notes : null,
    status: "Pending",
    subtotalCentavos,
    discountCentavos,
    promoCode,
    totalCentavos,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const itemInsert = db.insert(orderItems).values(
    lines.map((line) => ({
      orderId: sql`(SELECT id FROM orders WHERE order_number = ${orderNumber})`,
      productId: line.productId,
      productNameSnapshot: line.name,
      unitPriceCentavos: line.unitPriceCentavos,
      quantity: line.quantity,
      lineTotalCentavos: line.lineTotalCentavos,
    })),
  );

  // The promo increment runs after the order insert (whose BEFORE INSERT trigger checks
  // the code is still redeemable) and before the line items; the CHECK on promo_codes
  // makes an overrun abort the whole batch, so a code's last use cannot be sold twice.
  const promoUpdate =
    promoCode !== null
      ? db
          .update(promoCodes)
          .set({ redemptionCount: sql`${promoCodes.redemptionCount} + 1`, updatedAt: timestamp })
          .where(and(eq(promoCodes.code, promoCode), eq(promoCodes.isActive, true)))
      : null;

  const statements = promoUpdate
    ? [...stockUpdates, orderInsert, promoUpdate, itemInsert]
    : [...stockUpdates, orderInsert, itemInsert];
  type Statement = (typeof statements)[number];
  const results = (await db.batch(
    statements as unknown as [Statement, ...Statement[]],
  )) as unknown as Array<{ meta?: { changes?: number } }>;

  for (let index = 0; index < lines.length; index += 1) {
    const changed = results[index]?.meta?.changes ?? 0;
    if (changed !== 1) {
      throw new HttpError(409, "Some items are no longer available. Review your cart and try again.", {
        code: "CART_CHANGED",
      });
    }
  }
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
      code: "CART_CHANGED",
      details: {
        changes: changes.map((line) => ({
          productId: line.productId,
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
  const [row] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(eq(orders.orderNumber, orderNumber))
    .limit(1);
  return row?.id ?? null;
}

export async function getOrderDetail(db: Database, id: number): Promise<OrderDetail> {
  const [row] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  if (!row) {
    throw new HttpError(404, "Order not found.", { code: "ORDER_NOT_FOUND" });
  }

  const items = await db
    .select({
      id: orderItems.id,
      productId: orderItems.productId,
      productName: orderItems.productNameSnapshot,
      unitPriceCentavos: orderItems.unitPriceCentavos,
      quantity: orderItems.quantity,
      lineTotalCentavos: orderItems.lineTotalCentavos,
    })
    .from(orderItems)
    .where(eq(orderItems.orderId, id))
    .orderBy(asc(orderItems.id));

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
    items,
    availableStatuses: [...nextStatuses(status)],
  };
}

export async function listAdminOrders(
  db: Database,
  query: { status?: OrderStatus; q?: string } = {},
): Promise<AdminOrderSummary[]> {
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

  const rows = await db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      customerName: orders.customerName,
      customerEmail: orders.customerEmail,
      deliveryCountry: orders.deliveryCountry,
      status: orders.status,
      totalCentavos: orders.totalCentavos,
      createdAt: orders.createdAt,
      updatedAt: orders.updatedAt,
      itemCount: sql<number>`(SELECT COALESCE(SUM(quantity), 0) FROM order_items WHERE order_id = ${orders.id})`,
    })
    .from(orders)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(orders.createdAt), desc(orders.id));

  return rows.map((row) => ({ ...row, status: row.status as OrderStatus }));
}

/**
 * Status changes are guarded twice: the shared state machine rejects impossible moves
 * up front, and the UPDATE's WHERE clause targets the previously-read status so two
 * concurrent admins cannot both advance the same order. Restocking is a trigger, so a
 * cancellation restores stock exactly once even if the request is replayed.
 */
export async function updateOrderStatus(db: Database, id: number, next: OrderStatus): Promise<OrderDetail> {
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

  // RETURNING is the reliable "did my conditional update match" signal: the cancellation
  // trigger restocks products, which inflates meta.changes beyond one row.
  const updated = await db
    .update(orders)
    .set({ status: next, updatedAt: nowIso() })
    .where(and(eq(orders.id, id), eq(orders.status, current)))
    .returning({ id: orders.id });

  if (updated.length !== 1) {
    throw new HttpError(409, "This order changed while you were updating it. Reload and try again.", {
      code: "ORDER_CONFLICT",
    });
  }

  return getOrderDetail(db, id);
}
/** Order detail scoped to its owner: a mismatched or unknown number is a 404, never a 403. */
export async function getAccountOrder(db: Database, userId: number, orderNumber: string): Promise<OrderDetail> {
  const [row] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.orderNumber, orderNumber.trim().toUpperCase()), eq(orders.userId, userId)))
    .limit(1);

  if (!row) {
    throw new HttpError(404, "Order not found.", { code: "ORDER_NOT_FOUND" });
  }
  return getOrderDetail(db, row.id);
}
/** Guest order tracking: the number and the email on the order must both match. */
export async function trackOrder(db: Database, orderNumber: string, email: string): Promise<OrderDetail> {
  const [row] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(
      and(
        eq(orders.orderNumber, orderNumber.trim().toUpperCase()),
        eq(orders.customerEmailNormalized, email.trim().toLowerCase()),
      ),
    )
    .limit(1);

  if (!row) {
    throw new HttpError(404, "No order matches those details.", { code: "ORDER_NOT_FOUND" });
  }
  return getOrderDetail(db, row.id);
}
