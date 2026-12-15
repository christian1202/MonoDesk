import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  addCartItem,
  cartLineKey,
  CART_MAX_QUANTITY_PER_LINE,
  normalizeCart,
  type CartAddOptions,
  type CartAddResult,
  type CartLineInput,
  type CartPriceUpdate,
  type CartSnapshot,
} from "../../shared/cart";

export const CART_STORAGE_KEY = "monodesk.cart.v1";
const STORAGE_KEY = CART_STORAGE_KEY;

export {
  CART_MAX_DISTINCT_ITEMS,
  CART_MAX_QUANTITY_PER_LINE,
  cartLineFromProduct,
  cartLineKey,
  clampQuantity,
  getProductPurchaseState,
  mergeCartLines,
  normalizeCart,
  normalizeCartLine,
  toCartRequestItem,
} from "../../shared/cart";
export type {
  CartAddOptions,
  CartAddOutcome,
  CartAddReason,
  CartAddResult,
  CartAddStatus,
  CartLineInput,
  CartPriceUpdate,
  CartProductSource,
  CartRequestItem,
  CartSnapshot,
  ProductPurchaseReason,
  ProductPurchaseState,
} from "../../shared/cart";

export interface CartContextValue {
  items: CartSnapshot[];
  totalQuantity: number;
  subtotalCentavos: number;
  add: (item: CartLineInput, quantity?: number, options?: CartAddOptions) => CartAddResult;
  setQuantity: (productId: number, variantId: number | null | undefined, quantity: number) => void;
  remove: (productId: number, variantId?: number | null) => void;
  clear: () => void;
  refreshPrices: (updates: CartPriceUpdate[]) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

function readStoredCart(): CartSnapshot[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeCart(raw) : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartSnapshot[]>(() => readStoredCart());
  const itemsRef = useRef<CartSnapshot[]>(items);
  const lastSerializedRef = useRef<string | null>(null);

  useEffect(() => {
    const serialized = JSON.stringify(items);
    if (serialized === lastSerializedRef.current) {
      return;
    }
    lastSerializedRef.current = serialized;
    try {
      window.localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
      // Private-mode or full storage must not break the cart in memory.
    }
  }, [items]);

  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key !== null && event.key !== STORAGE_KEY) {
        return;
      }
      if (event.storageArea && event.storageArea !== window.localStorage) {
        return;
      }
      const next = event.key === STORAGE_KEY ? normalizeCart(event.newValue) : readStoredCart();
      const serialized = JSON.stringify(next);
      if (serialized === JSON.stringify(itemsRef.current)) {
        lastSerializedRef.current = serialized;
        return;
      }
      // Mark this payload as already persisted so the write effect does not echo it back.
      lastSerializedRef.current = serialized;
      itemsRef.current = next;
      setItems(next);
    }
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const add = useCallback((item: CartLineInput, quantity = 1, options?: CartAddOptions): CartAddResult => {
    const outcome = addCartItem(itemsRef.current, item, quantity, options);
    if (outcome.items !== itemsRef.current) {
      itemsRef.current = outcome.items;
      setItems(outcome.items);
    }
    return outcome.result;
  }, []);

  const setQuantity = useCallback((productId: number, variantId: number | null | undefined, quantity: number) => {
    const targetKey = cartLineKey({ productId, variantId: variantId ?? null });
    const current = itemsRef.current;
    const next: CartSnapshot[] = [];
    let changed = false;
    for (const line of current) {
      if (cartLineKey(line) !== targetKey) {
        next.push(line);
        continue;
      }
      if (!Number.isFinite(quantity)) {
        next.push(line);
        continue;
      }
      const clamped = Math.min(Math.max(0, Math.trunc(quantity)), CART_MAX_QUANTITY_PER_LINE);
      if (clamped === 0) {
        changed = true;
        continue;
      }
      if (clamped === line.quantity) {
        next.push(line);
        continue;
      }
      changed = true;
      next.push({ ...line, quantity: clamped });
    }
    if (!changed) {
      return;
    }
    itemsRef.current = next;
    setItems(next);
  }, []);

  const remove = useCallback((productId: number, variantId: number | null = null) => {
    const targetKey = cartLineKey({ productId, variantId });
    const current = itemsRef.current;
    const next = current.filter((line) => cartLineKey(line) !== targetKey);
    if (next.length === current.length) {
      return;
    }
    itemsRef.current = next;
    setItems(next);
  }, []);

  const clear = useCallback(() => {
    if (itemsRef.current.length === 0) {
      return;
    }
    itemsRef.current = [];
    setItems([]);
  }, []);

  const refreshPrices = useCallback((updates: CartPriceUpdate[]) => {
    // A product-level update (no variantId field) refreshes every line of that product;
    // an update that names an option only touches the matching product + option line.
    const byKey = new Map<string, number>();
    const byProduct = new Map<number, number>();
    for (const update of updates) {
      if (update.variantId === undefined) {
        byProduct.set(update.productId, update.priceCentavos);
      } else {
        byKey.set(cartLineKey({ productId: update.productId, variantId: update.variantId }), update.priceCentavos);
      }
    }
    const current = itemsRef.current;
    let changed = false;
    const next = current.map((line) => {
      const exact = byKey.get(cartLineKey(line));
      const price = exact !== undefined ? exact : byProduct.get(line.productId);
      if (price === undefined || price === line.priceCentavos) {
        return line;
      }
      changed = true;
      return { ...line, priceCentavos: price };
    });
    if (!changed) {
      return;
    }
    itemsRef.current = next;
    setItems(next);
  }, []);

  const value = useMemo<CartContextValue>(() => {
    const totalQuantity = items.reduce((total, line) => total + line.quantity, 0);
    const subtotalCentavos = items.reduce((total, line) => total + line.priceCentavos * line.quantity, 0);
    return { items, totalQuantity, subtotalCentavos, add, setQuantity, remove, clear, refreshPrices };
  }, [items, add, setQuantity, remove, clear, refreshPrices]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used inside CartProvider");
  }
  return context;
}
