import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { CART_MAX_DISTINCT_ITEMS, CART_MAX_QUANTITY_PER_LINE } from "../../shared/order-rules";

const STORAGE_KEY = "monodesk.cart.v1";

/** The snapshot kept client-side so a cart can be rendered without a round trip. */
export interface CartSnapshot {
  productId: number;
  /** Chosen option for a variant product; null/undefined for simple products and bundles. */
  variantId?: number | null;
  /** Display label of the chosen option, kept alongside the id so the cart renders offline. */
  variantName?: string | null;
  slug: string;
  name: string;
  imageUrl: string;
  priceCentavos: number;
  quantity: number;
  /** Number of components in a bundle line, when known, for the "Includes N items" hint. */
  bundleItemCount?: number;
}

/** Two lines are the same product only when both the product and the chosen option match. */
export function cartLineKey(line: { productId: number; variantId?: number | null }): string {
  return line.productId + ":" + (line.variantId ?? "");
}

interface CartContextValue {
  items: CartSnapshot[];
  totalQuantity: number;
  subtotalCentavos: number;
  add: (item: Omit<CartSnapshot, "quantity">, quantity?: number) => void;
  setQuantity: (productId: number, variantId: number | null | undefined, quantity: number) => void;
  remove: (productId: number, variantId?: number | null) => void;
  clear: () => void;
  refreshPrices: (updates: { productId: number; variantId?: number | null; priceCentavos: number }[]) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

function clampQuantity(quantity: number): number {
  if (!Number.isFinite(quantity)) {
    return 1;
  }
  return Math.min(Math.max(1, Math.trunc(quantity)), CART_MAX_QUANTITY_PER_LINE);
}

/** Normalises a stored or newly added line, tolerating carts saved before variants existed. */
function normalizeLine(candidate: Partial<CartSnapshot> | null): CartSnapshot | null {
  if (
    !candidate ||
    typeof candidate.productId !== "number" ||
    !Number.isFinite(candidate.productId) ||
    typeof candidate.slug !== "string" ||
    typeof candidate.name !== "string" ||
    typeof candidate.priceCentavos !== "number" ||
    !Number.isFinite(candidate.priceCentavos) ||
    typeof candidate.quantity !== "number" ||
    !Number.isFinite(candidate.quantity) ||
    candidate.quantity <= 0
  ) {
    return null;
  }
  const variantId =
    typeof candidate.variantId === "number" && Number.isFinite(candidate.variantId) && candidate.variantId > 0
      ? Math.trunc(candidate.variantId)
      : null;
  const variantName =
    typeof candidate.variantName === "string" && candidate.variantName.trim().length > 0
      ? candidate.variantName
      : null;
  const bundleItemCount =
    typeof candidate.bundleItemCount === "number" && candidate.bundleItemCount > 0
      ? Math.trunc(candidate.bundleItemCount)
      : undefined;
  return {
    productId: candidate.productId,
    variantId,
    variantName,
    slug: candidate.slug,
    name: candidate.name,
    imageUrl: typeof candidate.imageUrl === "string" ? candidate.imageUrl : "",
    priceCentavos: candidate.priceCentavos,
    quantity: clampQuantity(candidate.quantity),
    ...(bundleItemCount ? { bundleItemCount } : {}),
  };
}

function readStoredCart(): CartSnapshot[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    // Older carts stored no variantId: those lines become plain (variant: null) lines and
    // duplicate product+variant entries collapse into one merged quantity.
    const merged = new Map<string, CartSnapshot>();
    for (const entry of parsed) {
      const line = normalizeLine(entry as Partial<CartSnapshot> | null);
      if (!line) {
        continue;
      }
      const key = cartLineKey(line);
      const existing = merged.get(key);
      if (existing) {
        existing.quantity = Math.min(existing.quantity + line.quantity, CART_MAX_QUANTITY_PER_LINE);
      } else if (merged.size < CART_MAX_DISTINCT_ITEMS) {
        merged.set(key, line);
      }
    }
    return [...merged.values()];
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartSnapshot[]>(() => readStoredCart());

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Private-mode or full storage must not break the cart in memory.
    }
  }, [items]);

  const add = useCallback((item: Omit<CartSnapshot, "quantity">, quantity = 1) => {
    setItems((current) => {
      const variantId = item.variantId ?? null;
      const line: CartSnapshot = {
        ...item,
        variantId,
        variantName: item.variantName ?? null,
        quantity: clampQuantity(quantity),
      };
      const key = cartLineKey(line);
      const existing = current.find((entry) => cartLineKey(entry) === key);
      if (existing) {
        // Duplicate adds for the same product + option merge into one line.
        return current.map((entry) =>
          entry === existing
            ? {
                ...existing,
                ...line,
                quantity: Math.min(existing.quantity + line.quantity, CART_MAX_QUANTITY_PER_LINE),
              }
            : entry,
        );
      }
      if (current.length >= CART_MAX_DISTINCT_ITEMS) {
        return current;
      }
      return [...current, line];
    });
  }, []);

  const setQuantity = useCallback((productId: number, variantId: number | null | undefined, quantity: number) => {
    const targetKey = cartLineKey({ productId, variantId: variantId ?? null });
    setItems((current) =>
      current.flatMap((line) => {
        if (cartLineKey(line) !== targetKey) {
          return [line];
        }
        const next = Math.min(Math.max(0, Math.trunc(quantity)), CART_MAX_QUANTITY_PER_LINE);
        return next === 0 ? [] : [{ ...line, quantity: next }];
      }),
    );
  }, []);

  const remove = useCallback((productId: number, variantId: number | null = null) => {
    const targetKey = cartLineKey({ productId, variantId });
    setItems((current) => current.filter((line) => cartLineKey(line) !== targetKey));
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const refreshPrices = useCallback(
    (updates: { productId: number; variantId?: number | null; priceCentavos: number }[]) => {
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
      setItems((current) =>
        current.map((line) => {
          const exact = byKey.get(cartLineKey(line));
          if (exact !== undefined) {
            return { ...line, priceCentavos: exact };
          }
          const product = byProduct.get(line.productId);
          return product === undefined ? line : { ...line, priceCentavos: product };
        }),
      );
    },
    [],
  );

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
