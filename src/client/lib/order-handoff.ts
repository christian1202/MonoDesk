import type { OrderDetail } from "../../shared/dto";

const LAST_ORDER_STORAGE_KEY = "monodesk.lastOrder";

/**
 * Best-effort handoff of the freshly placed order to the confirmation page.
 * Storage can be unavailable (private mode, quota), but that must never turn a
 * successful checkout into a failed one.
 */
export function saveLastOrder(order: OrderDetail): void {
  try {
    window.sessionStorage.setItem(LAST_ORDER_STORAGE_KEY, JSON.stringify(order));
  } catch {
    // The confirmation route still receives the order through navigation state.
  }
}

/** Read the stored handoff only when it belongs to the requested order. */
export function readLastOrder(orderNumber: string): OrderDetail | null {
  try {
    const stored = window.sessionStorage.getItem(LAST_ORDER_STORAGE_KEY);
    if (!stored) {
      return null;
    }
    const parsed: unknown = JSON.parse(stored);
    if (
      parsed !== null &&
      typeof parsed === "object" &&
      "orderNumber" in parsed &&
      parsed.orderNumber === orderNumber
    ) {
      return parsed as OrderDetail;
    }
  } catch {
    // Ignore a corrupt or unavailable session entry and fall through to the server lookup.
  }
  return null;
}
