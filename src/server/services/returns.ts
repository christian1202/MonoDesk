import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { AdminReturn, OrderReturnSummary } from "../../shared/dto";
import { RETURN_TRANSITIONS, canTransitionReturn, isOpenReturn, type ReturnStatus } from "../../shared/order-rules";
import type { ReturnRequestInput, ReturnUpdateInput } from "../../shared/schemas";
import type { Database } from "../db/client";
import { orderReturns, orders } from "../db/schema";
import { HttpError, isUniqueViolation } from "../lib/errors";
import { nowIso } from "../lib/time";
import { guestOrderMatch } from "./order-lookup";

const INITIAL_RETURN_STATUS: ReturnStatus = "Requested";
const COMPLETED_RETURN_STATUS: ReturnStatus = "Received";

function toSummary(row: typeof orderReturns.$inferSelect): OrderReturnSummary {
  return {
    id: row.id,
    orderNumber: row.orderNumber,
    reason: row.reason as OrderReturnSummary["reason"],
    details: row.details,
    status: row.status as ReturnStatus,
    adminNote: row.adminNote,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    resolvedAt: row.resolvedAt,
  };
}

export async function getLatestReturnSummary(db: Database, orderId: number): Promise<OrderReturnSummary | null> {
  const [row] = await db
    .select()
    .from(orderReturns)
    .where(eq(orderReturns.orderId, orderId))
    .orderBy(desc(orderReturns.createdAt), desc(orderReturns.id))
    .limit(1);
  return row ? toSummary(row) : null;
}

/** Latest return per order, for the account order list. */
export async function loadLatestReturns(db: Database, orderIds: number[]): Promise<Map<number, OrderReturnSummary>> {
  const map = new Map<number, OrderReturnSummary>();
  if (orderIds.length === 0) {
    return map;
  }
  const rows = await db
    .select()
    .from(orderReturns)
    .where(inArray(orderReturns.orderId, orderIds))
    .orderBy(desc(orderReturns.createdAt), desc(orderReturns.id));
  for (const row of rows) {
    if (!map.has(row.orderId)) {
      map.set(row.orderId, toSummary(row));
    }
  }
  return map;
}

export async function createReturnRequest(
  db: Database,
  orderId: number,
  input: ReturnRequestInput,
): Promise<OrderReturnSummary> {
  const [order] = await db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      status: orders.status,
      userId: orders.userId,
      customerEmailNormalized: orders.customerEmailNormalized,
    })
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);
  if (!order) {
    throw new HttpError(404, "Order not found.", { code: "ORDER_NOT_FOUND" });
  }
  if (order.status !== "Completed") {
    throw new HttpError(409, "You can request a return once the order is marked completed.", {
      code: "RETURN_NOT_ELIGIBLE",
      details: { status: order.status },
    });
  }

  const existing = await db
    .select({ status: orderReturns.status })
    .from(orderReturns)
    .where(eq(orderReturns.orderId, orderId));
  if (existing.some((row) => isOpenReturn(row.status as ReturnStatus))) {
    throw new HttpError(409, "This order already has a return request in progress.", {
      code: "RETURN_ALREADY_OPEN",
    });
  }
  if (existing.some((row) => row.status === COMPLETED_RETURN_STATUS)) {
    throw new HttpError(409, "This order already has a completed return.", {
      code: "RETURN_ALREADY_COMPLETED",
    });
  }

  const timestamp = nowIso();
  try {
    const [created] = await db
      .insert(orderReturns)
      .values({
        orderId: order.id,
        orderNumber: order.orderNumber,
        userId: order.userId,
        customerEmailNormalized: order.customerEmailNormalized,
        reason: input.reason,
        details: input.details,
        status: INITIAL_RETURN_STATUS,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .returning();
    if (!created) {
      throw new HttpError(500, "The return request could not be saved.", { code: "RETURN_CREATE_FAILED" });
    }
    return toSummary(created);
  } catch (error) {
    // The partial unique index enforces one open return per order even under a race.
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "This order already has a return request in progress.", {
        code: "RETURN_ALREADY_OPEN",
      });
    }
    throw error;
  }
}

/** Guest return request: the order number and email must both match. */
export async function createGuestReturnRequest(
  db: Database,
  orderNumber: string,
  email: string,
  input: ReturnRequestInput,
): Promise<OrderReturnSummary> {
  const [order] = await db.select({ id: orders.id }).from(orders).where(guestOrderMatch(orderNumber, email)).limit(1);
  if (!order) {
    throw new HttpError(404, "No order matches those details.", { code: "ORDER_NOT_FOUND" });
  }
  return createReturnRequest(db, order.id, input);
}

const adminReturnSelection = {
  id: orderReturns.id,
  orderId: orderReturns.orderId,
  orderNumber: orderReturns.orderNumber,
  reason: orderReturns.reason,
  details: orderReturns.details,
  status: orderReturns.status,
  adminNote: orderReturns.adminNote,
  createdAt: orderReturns.createdAt,
  updatedAt: orderReturns.updatedAt,
  resolvedAt: orderReturns.resolvedAt,
  customerName: orders.customerName,
  customerEmail: orders.customerEmail,
  totalCentavos: orders.totalCentavos,
  itemCount: sql<number>`(SELECT COALESCE(SUM(quantity), 0) FROM order_items WHERE order_id = ${orders.id})`,
};

function selectAdminReturnRows(db: Database) {
  return db.select(adminReturnSelection).from(orderReturns).innerJoin(orders, eq(orders.id, orderReturns.orderId));
}

type AdminReturnRow = Awaited<ReturnType<typeof selectAdminReturnRows>>[number];

function toAdminReturn(row: AdminReturnRow): AdminReturn {
  return {
    id: row.id,
    orderId: row.orderId,
    orderNumber: row.orderNumber,
    reason: row.reason as AdminReturn["reason"],
    details: row.details,
    status: row.status as ReturnStatus,
    adminNote: row.adminNote,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    resolvedAt: row.resolvedAt,
    customerName: row.customerName,
    customerEmail: row.customerEmail,
    totalCentavos: Number(row.totalCentavos),
    itemCount: Number(row.itemCount),
  };
}

export async function listAdminReturns(db: Database, query: { status?: ReturnStatus } = {}): Promise<AdminReturn[]> {
  const conditions = query.status ? [eq(orderReturns.status, query.status)] : [];
  const rows = await selectAdminReturnRows(db)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(orderReturns.createdAt), desc(orderReturns.id));
  return rows.map(toAdminReturn);
}

export async function getAdminReturn(db: Database, id: number): Promise<AdminReturn> {
  const [row] = await selectAdminReturnRows(db).where(eq(orderReturns.id, id)).limit(1);
  if (!row) {
    throw new HttpError(404, "Return request not found.", { code: "RETURN_NOT_FOUND" });
  }
  return toAdminReturn(row);
}

export async function updateAdminReturn(db: Database, id: number, input: ReturnUpdateInput): Promise<AdminReturn> {
  const [existing] = await db
    .select({ id: orderReturns.id, status: orderReturns.status, adminNote: orderReturns.adminNote })
    .from(orderReturns)
    .where(eq(orderReturns.id, id))
    .limit(1);
  if (!existing) {
    throw new HttpError(404, "Return request not found.", { code: "RETURN_NOT_FOUND" });
  }

  const current = existing.status as ReturnStatus;
  if (!canTransitionReturn(current, input.status)) {
    throw new HttpError(409, `A return cannot move from ${current} to ${input.status}.`, {
      code: "INVALID_RETURN_TRANSITION",
      details: { from: current, to: input.status, allowed: [...RETURN_TRANSITIONS[current]] },
    });
  }

  const timestamp = nowIso();
  const patch: Partial<typeof orderReturns.$inferInsert> = {
    status: input.status,
    updatedAt: timestamp,
    resolvedAt: isOpenReturn(input.status) ? null : timestamp,
  };
  if (input.adminNote !== undefined) {
    patch.adminNote = input.adminNote.trim() || null;
  }

  const updated = await db
    .update(orderReturns)
    .set(patch)
    .where(and(eq(orderReturns.id, id), eq(orderReturns.status, current)))
    .returning({ id: orderReturns.id });
  if (updated.length !== 1) {
    throw new HttpError(409, "This return request changed while you were updating it. Reload and try again.", {
      code: "RETURN_CONFLICT",
    });
  }
  return getAdminReturn(db, id);
}
