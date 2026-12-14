import { sql } from "drizzle-orm";
import type { Database } from "../db/client";
import { LOW_STOCK_THRESHOLD } from "../../shared/order-rules";
import { listAdminProducts } from "./catalog";

import type {
  AdminCustomer,
  AdminOverview,
  LowStockProduct,
  PendingOrderPreview,
  SalesDay,
} from "../../shared/dto";

export type { AdminCustomer, AdminOverview };

function asNumber(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

const SALES_SERIES_DAYS = 14;
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

/** Local Manila date (YYYY-MM-DD) for an instant, without relying on the host timezone. */
function manilaDate(now: number): string {
  return new Date(now + MANILA_OFFSET_MS).toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const parsed = new Date(date + "T00:00:00Z");
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

/**
 * Dashboard KPIs plus the operational surfaces: a 14-day sales chart, low-stock and
 * pending-order alerts, and the open-returns count. Everything is derived from SQLite
 * at read time, so there is no cache to invalidate when an order or return changes.
 */
export async function getAdminOverview(db: Database): Promise<AdminOverview> {
  const [row, salesRows, pendingRows, lowStockPage, returnRows] = await Promise.all([
    db.get<Record<string, unknown>>(sql`
      SELECT
        (SELECT COUNT(*) FROM products) AS total_products,
        (SELECT COUNT(*) FROM orders) AS total_orders,
        (SELECT COUNT(*) FROM orders WHERE status = 'Pending') AS pending_orders,
        (SELECT COUNT(*) FROM orders WHERE status = 'Completed') AS completed_orders,
        (SELECT COUNT(DISTINCT customer_email_normalized) FROM orders) AS unique_customers,
        (SELECT COALESCE(SUM(total_centavos), 0) FROM orders WHERE status = 'Completed') AS completed_sales
    `),
    // Booked (non-cancelled) orders per Manila day; the route fills missing days.
    db.all<Record<string, unknown>>(sql`
      SELECT date(created_at, '+8 hours') AS day,
             COUNT(*) AS order_count,
             COALESCE(SUM(total_centavos), 0) AS revenue_centavos
      FROM orders
      WHERE status <> 'Cancelled'
        AND date(created_at, '+8 hours') >= date('now', '+8 hours', '-13 days')
      GROUP BY date(created_at, '+8 hours')
    `),
    db.all<Record<string, unknown>>(sql`
      SELECT o.id, o.order_number, o.customer_name, o.total_centavos, o.created_at,
             (SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi WHERE oi.order_id = o.id) AS item_count
      FROM orders o
      WHERE o.status = 'Pending'
      ORDER BY o.created_at DESC, o.id DESC
      LIMIT 5
    `),
    listAdminProducts(db, { status: "active", lowStock: true, pageSize: 100 }),
    db.get<Record<string, unknown>>(sql`
      SELECT
        (SELECT COUNT(*) FROM order_returns WHERE status IN ('Requested', 'Approved')) AS open_returns,
        (SELECT COUNT(*) FROM order_returns WHERE status = 'Requested') AS requested_returns
    `),
  ]);

  const byDay = new Map<string, { orderCount: number; revenueCentavos: number }>();
  for (const sale of salesRows) {
    byDay.set(asString(sale.day), {
      orderCount: asNumber(sale.order_count),
      revenueCentavos: asNumber(sale.revenue_centavos),
    });
  }
  const today = manilaDate(Date.now());
  const salesSeries: SalesDay[] = [];
  for (let offset = SALES_SERIES_DAYS - 1; offset >= 0; offset -= 1) {
    const date = addDays(today, -offset);
    const entry = byDay.get(date);
    salesSeries.push({
      date,
      orderCount: entry?.orderCount ?? 0,
      revenueCentavos: entry?.revenueCentavos ?? 0,
    });
  }

  const lowStockProducts: LowStockProduct[] = lowStockPage.products.slice(0, 5).map((product) => ({
    id: product.id,
    name: product.name,
    slug: product.slug,
    imageUrl: product.imageUrl,
    stock: product.stock,
    isBundle: product.isBundle,
    hasVariants: product.hasVariants,
  }));

  const pendingOrderPreview: PendingOrderPreview[] = pendingRows.map((order) => ({
    id: asNumber(order.id),
    orderNumber: asString(order.order_number),
    customerName: asString(order.customer_name),
    totalCentavos: asNumber(order.total_centavos),
    itemCount: asNumber(order.item_count),
    createdAt: asString(order.created_at),
  }));

  return {
    totalProducts: asNumber(row?.total_products),
    totalOrders: asNumber(row?.total_orders),
    pendingOrders: asNumber(row?.pending_orders),
    completedOrders: asNumber(row?.completed_orders),
    uniqueCustomers: asNumber(row?.unique_customers),
    completedSalesCentavos: asNumber(row?.completed_sales),
    salesSeries,
    lowStockThreshold: LOW_STOCK_THRESHOLD,
    lowStockCount: lowStockPage.total,
    lowStockProducts,
    pendingOrderPreview,
    openReturns: asNumber(returnRows?.open_returns),
    requestedReturns: asNumber(returnRows?.requested_returns),
  };
}

/**
 * One row per normalized customer email. Names and contact details come from that
 * customer's most recent order, while counts cover every order they placed.
 */
export async function listAdminCustomers(db: Database): Promise<AdminCustomer[]> {
  const rows = await db.all<Record<string, unknown>>(sql`
    SELECT
      o.customer_email_normalized AS email,
      (SELECT x.customer_name FROM orders x
        WHERE x.customer_email_normalized = o.customer_email_normalized
        ORDER BY x.created_at DESC, x.id DESC LIMIT 1) AS name,
      (SELECT x.contact_number FROM orders x
        WHERE x.customer_email_normalized = o.customer_email_normalized
        ORDER BY x.created_at DESC, x.id DESC LIMIT 1) AS contact_number,
      (SELECT x.delivery_address FROM orders x
        WHERE x.customer_email_normalized = o.customer_email_normalized
        ORDER BY x.created_at DESC, x.id DESC LIMIT 1) AS delivery_address,
      (SELECT x.delivery_country FROM orders x
        WHERE x.customer_email_normalized = o.customer_email_normalized
        ORDER BY x.created_at DESC, x.id DESC LIMIT 1) AS delivery_country,
      COUNT(*) AS order_count,
      SUM(CASE WHEN o.status = 'Completed' THEN 1 ELSE 0 END) AS completed_orders,
      SUM(CASE WHEN o.status = 'Completed' THEN o.total_centavos ELSE 0 END) AS completed_centavos,
      MAX(o.created_at) AS last_order_at
    FROM orders o
    GROUP BY o.customer_email_normalized
    ORDER BY last_order_at DESC
  `);

  return rows.map((row) => ({
    email: asString(row.email),
    name: asString(row.name),
    contactNumber: asString(row.contact_number),
    deliveryCountry: asString(row.delivery_country) || "PH",
    deliveryAddress: asString(row.delivery_address),
    orderCount: asNumber(row.order_count),
    completedOrders: asNumber(row.completed_orders),
    completedCentavos: asNumber(row.completed_centavos),
    lastOrderAt: asString(row.last_order_at),
  }));
}
