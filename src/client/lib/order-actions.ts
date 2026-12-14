import type { OrderStatus } from "../../shared/order-rules";

/** Friendly verb for the next status in the order lifecycle. */
export function statusActionLabel(next: OrderStatus): string {
  switch (next) {
    case "Confirmed":
      return "Accept order";
    case "Preparing":
      return "Start preparing";
    case "Shipped":
      return "Mark shipped";
    case "Completed":
      return "Mark completed";
    case "Cancelled":
      return "Cancel order";
    default:
      return next;
  }
}
