import { and, eq, type SQL } from "drizzle-orm";
import { orders } from "../db/schema";

/** Guest lookups match trimmed, case-normalized contact details. */
export function normalizeOrderNumber(orderNumber: string): string {
  return orderNumber.trim().toUpperCase();
}

export function normalizeCustomerEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function guestOrderMatch(orderNumber: string, email: string): SQL | undefined {
  return and(
    eq(orders.orderNumber, normalizeOrderNumber(orderNumber)),
    eq(orders.customerEmailNormalized, normalizeCustomerEmail(email)),
  );
}
