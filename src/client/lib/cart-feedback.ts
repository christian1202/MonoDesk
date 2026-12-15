import { CART_MAX_DISTINCT_ITEMS, type CartAddResult } from "../../shared/cart";

export type CartFeedbackTone = "success" | "warning" | "error";

export interface CartFeedback {
  tone: CartFeedbackTone;
  message: string;
}

/** Turns a cart mutation result into plain customer-facing copy for status regions. */
export function describeCartAddResult(result: CartAddResult): CartFeedback {
  switch (result.status) {
    case "added":
      return { tone: "success", message: "Added to your cart." };
    case "clamped":
      if (result.addedQuantity > 0) {
        return {
          tone: "warning",
          message:
            "We added " +
            result.addedQuantity +
            " of the " +
            result.requestedQuantity +
            " requested. Your cart now has " +
            result.quantity +
            " (limit " +
            result.maxQuantity +
            ").",
        };
      }
      return {
        tone: "warning",
        message: "Your cart already has the most we can supply (" + result.maxQuantity + ").",
      };
    case "full":
      return {
        tone: "warning",
        message:
          "Your cart already holds " +
          CART_MAX_DISTINCT_ITEMS +
          " different items, the most it can take. Remove one to add another.",
      };
    case "unavailable":
      return { tone: "error", message: "This item is out of stock right now." };
    case "invalid":
    default:
      return {
        tone: "error",
        message: "This item could not be added to your cart. Refresh the page and try again.",
      };
  }
}
