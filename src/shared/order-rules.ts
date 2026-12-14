/**
 * Order lifecycle shared by the API (enforcement) and the admin UI (available actions).
 * Completed and Cancelled are terminal.
 */

export const ORDER_STATUSES = [
  "Pending",
  "Confirmed",
  "Preparing",
  "Shipped",
  "Completed",
  "Cancelled",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  Pending: ["Confirmed", "Cancelled"],
  Confirmed: ["Preparing", "Cancelled"],
  Preparing: ["Shipped"],
  Shipped: ["Completed"],
  Completed: [],
  Cancelled: [],
};

export const TERMINAL_ORDER_STATUSES: readonly OrderStatus[] = ["Completed", "Cancelled"];

export const CANCELLABLE_ORDER_STATUSES: readonly OrderStatus[] = ["Pending", "Confirmed"];

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_STATUS_TRANSITIONS[from].includes(to);
}

export function nextStatuses(from: OrderStatus): readonly OrderStatus[] {
  return ORDER_STATUS_TRANSITIONS[from];
}

export function isTerminalStatus(status: OrderStatus): boolean {
  return TERMINAL_ORDER_STATUSES.includes(status);
}

export const PAYMENT_METHODS = ["Cash on Delivery", "E-Wallet", "Bank Transfer"] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Cart is capped to prevent abuse; each line is a distinct product. */
export const CART_MAX_DISTINCT_ITEMS = 50;
export const CART_MAX_QUANTITY_PER_LINE = 99;
