-- MonoDesk baseline schema.
-- Drizzle Kit cannot express SQLite triggers or COLLATE NOCASE uniqueness, so the
-- authoritative integrity guards live here and are mirrored by Drizzle types.

CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  image_url TEXT NOT NULL,
  price_centavos INTEGER NOT NULL CHECK (price_centavos > 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_products_catalog ON products (is_active, category_id, price_centavos);
CREATE INDEX idx_products_name ON products (name);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_number TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_email_normalized TEXT NOT NULL,
  contact_number TEXT NOT NULL,
  delivery_address TEXT NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('Cash on Delivery', 'E-Wallet', 'Bank Transfer')),
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Confirmed', 'Preparing', 'Shipped', 'Completed', 'Cancelled')),
  total_centavos INTEGER NOT NULL CHECK (total_centavos > 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_orders_created_at ON orders (created_at DESC);
CREATE INDEX idx_orders_status ON orders (status);
CREATE INDEX idx_orders_customer ON orders (customer_email_normalized);

CREATE TABLE order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
  product_name_snapshot TEXT NOT NULL,
  unit_price_centavos INTEGER NOT NULL CHECK (unit_price_centavos > 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  line_total_centavos INTEGER NOT NULL CHECK (line_total_centavos > 0)
);

CREATE INDEX idx_order_items_order ON order_items (order_id);
CREATE INDEX idx_order_items_product ON order_items (product_id);

-- Defence in depth: even a direct INSERT cannot create a line for a missing or
-- deactivated product. The checkout service reports this as a 409.
CREATE TRIGGER order_items_require_active_product
BEFORE INSERT ON order_items
FOR EACH ROW
BEGIN
  SELECT RAISE(ABORT, 'PRODUCT_UNAVAILABLE')
  WHERE NOT EXISTS (
    SELECT 1 FROM products WHERE id = NEW.product_id AND is_active = 1
  );
END;

-- Restock happens exactly once, driven by the same UPDATE that changes the status.
-- A repeated cancel can never double-restock because OLD.status becomes 'Cancelled'.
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
      updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE id IN (SELECT product_id FROM order_items WHERE order_id = NEW.id);
END;

