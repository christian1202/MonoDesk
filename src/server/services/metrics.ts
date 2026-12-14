import { sql } from "drizzle-orm";
import type { Database } from "../db/client";

import type { AdminCustomer, AdminOverview } from "../../shared/dto";

export type { AdminCustomer, AdminOverview };

function asNumber(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** The six dashboard KPIs, all aggregated in SQL. */
export async function getAdminOverview(db: Database): Promise<AdminOverview> {
  const row = await db.get<Record<string, unknown>>(sql`
    SELECT
      (SELECT COUNT(*) FROM products) AS total_products,
      (SELECT COUNT(*) FROM orders) AS total_orders,
      (SELECT COUNT(*) FROM orders WHERE status = 'Pending') AS pending_orders,
      (SELECT COUNT(*) FROM orders WHERE status = 'Completed') AS completed_orders,
      (SELECT COUNT(DISTINCT customer_email_normalized) FROM orders) AS unique_customers,
      (SELECT COALESCE(SUM(total_centavos), 0) FROM orders WHERE status = 'Completed') AS completed_sales
  `);

  return {
    totalProducts: asNumber(row?.total_products),
    totalOrders: asNumber(row?.total_orders),
    pendingOrders: asNumber(row?.pending_orders),
    completedOrders: asNumber(row?.completed_orders),
    uniqueCustomers: asNumber(row?.unique_customers),
    completedSalesCentavos: asNumber(row?.completed_sales),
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
