-- Reviews, promo codes and units sold.
-- Additive: the store keeps working for existing data.

ALTER TABLE products ADD COLUMN units_sold INTEGER NOT NULL DEFAULT 0 CHECK (units_sold >= 0);

CREATE TABLE reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_reviews_product ON reviews (product_id, created_at DESC);

CREATE TABLE promo_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  description TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('percent', 'fixed')),
  value INTEGER NOT NULL CHECK (value > 0),
  min_subtotal_centavos INTEGER NOT NULL DEFAULT 0 CHECK (min_subtotal_centavos >= 0),
  max_redemptions INTEGER CHECK (max_redemptions IS NULL OR max_redemptions > 0),
  redemption_count INTEGER NOT NULL DEFAULT 0 CHECK (redemption_count >= 0),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  is_public INTEGER NOT NULL DEFAULT 0 CHECK (is_public IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (max_redemptions IS NULL OR redemption_count <= max_redemptions)
);

CREATE INDEX idx_promo_codes_active ON promo_codes (is_active, is_public);

ALTER TABLE orders ADD COLUMN subtotal_centavos INTEGER;
ALTER TABLE orders ADD COLUMN discount_centavos INTEGER NOT NULL DEFAULT 0 CHECK (discount_centavos >= 0);
ALTER TABLE orders ADD COLUMN promo_code TEXT;

UPDATE orders SET subtotal_centavos = total_centavos WHERE subtotal_centavos IS NULL;

-- Keep the sales counter honest when a cancellation restocks: same single trigger
-- that restores stock also takes the cancelled units back off units_sold.
DROP TRIGGER IF EXISTS orders_cancel_restock;
CREATE TRIGGER orders_cancel_restock
AFTER UPDATE OF status ON orders
FOR EACH ROW
WHEN NEW.status = 'Cancelled' AND OLD.status IN ('Pending', 'Confirmed')
BEGIN
  UPDATE products
  SET stock = stock + (
        SELECT COALESCE(SUM(oi.quantity), 0)
        FROM order_items oi
        WHERE oi.order_id = NEW.id AND oi.product_id = products.id
      ),
      units_sold = MAX(0, units_sold - (
        SELECT COALESCE(SUM(oi.quantity), 0)
        FROM order_items oi
        WHERE oi.order_id = NEW.id AND oi.product_id = products.id
      )),
      updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE id IN (SELECT product_id FROM order_items WHERE order_id = NEW.id);
END;

-- Checkout safety net: an order that names a promo code can only be inserted while that
-- code is still active and has redemptions left. The checkout batch increments the
-- redemption count right after the insert, and the CHECK above refuses an overrun, so
-- two concurrent checkouts for the last use can never both succeed.
CREATE TRIGGER orders_promo_guard
BEFORE INSERT ON orders
FOR EACH ROW
WHEN NEW.promo_code IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'PROMO_UNAVAILABLE')
  WHERE NOT EXISTS (
    SELECT 1 FROM promo_codes p
    WHERE p.code = NEW.promo_code
      AND p.is_active = 1
      AND (p.max_redemptions IS NULL OR p.redemption_count < p.max_redemptions)
  );
END;
