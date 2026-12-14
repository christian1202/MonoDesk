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
  slug: string;
  name: string;
  imageUrl: string;
  priceCentavos: number;
  quantity: number;
}

interface CartContextValue {
  items: CartSnapshot[];
  totalQuantity: number;
  subtotalCentavos: number;
  add: (item: Omit<CartSnapshot, "quantity">, quantity?: number) => void;
  setQuantity: (productId: number, quantity: number) => void;
  remove: (productId: number) => void;
  clear: () => void;
  refreshPrices: (updates: { productId: number; priceCentavos: number }[]) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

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
    return parsed
      .filter((line): line is CartSnapshot => {
        const candidate = line as Partial<CartSnapshot> | null;
        return (
          typeof candidate?.productId === "number" &&
          typeof candidate.slug === "string" &&
          typeof candidate.name === "string" &&
          typeof candidate.priceCentavos === "number" &&
          typeof candidate.quantity === "number" &&
          candidate.quantity > 0
        );
      })
      .slice(0, CART_MAX_DISTINCT_ITEMS);
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartSnapshot[]>(() => readStoredCart());

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  const add = useCallback((item: Omit<CartSnapshot, "quantity">, quantity = 1) => {
    setItems((current) => {
      const existing = current.find((line) => line.productId === item.productId);
      if (existing) {
        // Duplicate adds merge into one line, never two lines for the same product.
        return current.map((line) =>
          line.productId === item.productId
            ? { ...line, quantity: Math.min(line.quantity + quantity, CART_MAX_QUANTITY_PER_LINE) }
            : line,
        );
      }
      if (current.length >= CART_MAX_DISTINCT_ITEMS) {
        return current;
      }
      return [...current, { ...item, quantity: Math.min(quantity, CART_MAX_QUANTITY_PER_LINE) }];
    });
  }, []);

  const setQuantity = useCallback((productId: number, quantity: number) => {
    setItems((current) =>
      current.flatMap((line) => {
        if (line.productId !== productId) {
          return [line];
        }
        const next = Math.min(Math.max(0, Math.trunc(quantity)), CART_MAX_QUANTITY_PER_LINE);
        return next === 0 ? [] : [{ ...line, quantity: next }];
      }),
    );
  }, []);

  const remove = useCallback((productId: number) => {
    setItems((current) => current.filter((line) => line.productId !== productId));
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const refreshPrices = useCallback((updates: { productId: number; priceCentavos: number }[]) => {
    const prices = new Map(updates.map((update) => [update.productId, update.priceCentavos]));
    setItems((current) =>
      current.map((line) => {
        const next = prices.get(line.productId);
        return next === undefined ? line : { ...line, priceCentavos: next };
      }),
    );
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
