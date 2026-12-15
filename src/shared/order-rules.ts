/**
 * Order lifecycle shared by the API (enforcement) and the admin UI (available actions).
 * Completed and Cancelled are terminal.
 */

export const ORDER_STATUSES = ["Pending", "Confirmed", "Preparing", "Shipped", "Completed", "Cancelled"] as const;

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

/** Only completed orders can be sent back; the customer picks one of these reasons. */
export const RETURN_REASONS = [
  "Damaged or defective",
  "Wrong item received",
  "Item not as described",
  "Changed my mind",
  "Other",
] as const;

export type ReturnReason = (typeof RETURN_REASONS)[number];

export const RETURN_STATUSES = ["Requested", "Approved", "Declined", "Received"] as const;

export type ReturnStatus = (typeof RETURN_STATUSES)[number];

/** Requested -> Approved or Declined; Approved -> Received (which restores stock once). */
export const RETURN_TRANSITIONS: Readonly<Record<ReturnStatus, readonly ReturnStatus[]>> = {
  Requested: ["Approved", "Declined"],
  Approved: ["Received"],
  Declined: [],
  Received: [],
};

export const OPEN_RETURN_STATUSES: readonly ReturnStatus[] = ["Requested", "Approved"];

export function isOpenReturn(status: ReturnStatus): boolean {
  return OPEN_RETURN_STATUSES.includes(status);
}

export function canTransitionReturn(from: ReturnStatus, to: ReturnStatus): boolean {
  return RETURN_TRANSITIONS[from].includes(to);
}

/** Completed orders may request a return unless one is still open or already received. */
export function canRequestReturn(orderStatus: OrderStatus, latestReturnStatus: ReturnStatus | null): boolean {
  return orderStatus === "Completed" && (latestReturnStatus === null || latestReturnStatus === "Declined");
}

/** Products at or below this effective stock are surfaced on the admin overview. */
export const LOW_STOCK_THRESHOLD = 5;

export const PAYMENT_METHODS = ["Cash on Delivery", "E-Wallet", "Bank Transfer"] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Cart is capped to prevent abuse; each line is a distinct product. */
export const CART_MAX_DISTINCT_ITEMS = 50;
export const CART_MAX_QUANTITY_PER_LINE = 99;
