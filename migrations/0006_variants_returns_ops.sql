-- Variants, bundles, customer self-service returns and order timeline.
-- Additive: existing single-SKU products continue to work with is_bundle = 0 and no variants.

ALTER TABLE products ADD COLUMN is_bundle INTEGER NOT NULL DEFAULT 0 CHECK (is_bundle IN (0, 1));

CREATE TABLE product_variants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  finish TEXT,
  color TEXT,
  material TEXT,
  sku TEXT,
  price_centavos INTEGER NOT NULL CHECK (price_centavos > 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  image_url TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (product_id, name)
);

CREATE INDEX idx_product_variants_product ON product_variants (product_id, is_active, position);

CREATE TABLE bundle_items (
  bundle_product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  component_product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  PRIMARY KEY (bundle_product_id, component_product_id),
  CHECK (bundle_product_id <> component_product_id)
);

CREATE INDEX idx_bundle_items_component ON bundle_items (component_product_id);

ALTER TABLE order_items ADD COLUMN variant_id INTEGER REFERENCES product_variants (id) ON DELETE SET NULL;
ALTER TABLE order_items ADD COLUMN variant_name TEXT;

CREATE TABLE order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('Pending', 'Confirmed', 'Preparing', 'Shipped', 'Completed', 'Cancelled')),
  note TEXT,
  is_customer_visible INTEGER NOT NULL DEFAULT 1 CHECK (is_customer_visible IN (0, 1)),
  created_by TEXT NOT NULL CHECK (created_by IN ('system', 'admin', 'customer')),
  created_at TEXT NOT NULL
);

CREATE INDEX idx_order_events_order ON order_events (order_id, created_at, id);

CREATE TABLE order_returns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  order_number TEXT NOT NULL,
  user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  customer_email_normalized TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('Damaged or defective', 'Wrong item received', 'Item not as described', 'Changed my mind', 'Other')),
  details TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Requested' CHECK (status IN ('Requested', 'Approved', 'Declined', 'Received')),
  admin_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE UNIQUE INDEX idx_order_returns_one_open ON order_returns (order_id) WHERE status IN ('Requested', 'Approved');
CREATE INDEX idx_order_returns_status ON order_returns (status, created_at DESC);

-- Backfill the timeline so existing orders immediately have a history to show.
INSERT INTO order_events (order_id, status, note, is_customer_visible, created_by, created_at)
SELECT o.id, 'Pending', 'Order placed.', 1, 'system', o.created_at
FROM orders o
WHERE NOT EXISTS (SELECT 1 FROM order_events e WHERE e.order_id = o.id);

INSERT INTO order_events (order_id, status, note, is_customer_visible, created_by, created_at)
SELECT o.id, o.status, 'Order status updated to ' || o.status || '.', 1, 'system', o.updated_at
FROM orders o
WHERE o.status <> 'Pending'
  AND NOT EXISTS (SELECT 1 FROM order_events e WHERE e.order_id = o.id AND e.status = o.status);

-- Reject ordering an inactive variant (or a variant that does not belong to the product).
CREATE TRIGGER order_items_require_active_variant
BEFORE INSERT ON order_items
WHEN NEW.variant_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'VARIANT_UNAVAILABLE')
  WHERE NOT EXISTS (
    SELECT 1 FROM product_variants v
    JOIN products p ON p.id = v.product_id
    WHERE v.id = NEW.variant_id
      AND v.product_id = NEW.product_id
      AND v.is_active = 1
      AND p.is_active = 1
  );
END;

-- Cancellation now restores simple product stock, variant stock and bundle component stock,
-- and reduces the sold counters once.
DROP TRIGGER IF EXISTS orders_cancel_restock;

CREATE TRIGGER orders_cancel_restock
AFTER UPDATE OF status ON orders
WHEN NEW.status = 'Cancelled' AND OLD.status IN ('Pending', 'Confirmed')
BEGIN
  UPDATE products
  SET
    stock = stock + (
      SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi
      WHERE oi.order_id = NEW.id
        AND oi.product_id = products.id
        AND products.is_bundle = 0
    ),
    units_sold = MAX(0, units_sold - (
      SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi
      WHERE oi.order_id = NEW.id AND oi.product_id = products.id
    )),
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE id IN (SELECT product_id FROM order_items WHERE order_id = NEW.id);

  UPDATE product_variants
  SET
    stock = stock + (
      SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi
      WHERE oi.order_id = NEW.id AND oi.variant_id = product_variants.id
    ),
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE id IN (SELECT variant_id FROM order_items WHERE order_id = NEW.id AND variant_id IS NOT NULL);

  UPDATE products
  SET
    stock = stock + (
      SELECT COALESCE(SUM(oi.quantity * bi.quantity), 0)
      FROM order_items oi
      JOIN bundle_items bi ON bi.bundle_product_id = oi.product_id
      WHERE oi.order_id = NEW.id AND bi.component_product_id = products.id
    ),
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE id IN (
    SELECT bi.component_product_id
    FROM order_items oi
    JOIN bundle_items bi ON bi.bundle_product_id = oi.product_id
    WHERE oi.order_id = NEW.id
  );
END;

-- A received return puts stock back exactly once, including variant and bundle lines.
CREATE TRIGGER order_returns_restock
AFTER UPDATE OF status ON order_returns
WHEN NEW.status = 'Received' AND OLD.status <> 'Received'
BEGIN
  UPDATE products
  SET
    stock = stock + (
      SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi
      WHERE oi.order_id = NEW.order_id
        AND oi.product_id = products.id
        AND products.is_bundle = 0
    ),
    units_sold = MAX(0, units_sold - (
      SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi
      WHERE oi.order_id = NEW.order_id AND oi.product_id = products.id
    )),
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE id IN (SELECT product_id FROM order_items WHERE order_id = NEW.order_id);

  UPDATE product_variants
  SET
    stock = stock + (
      SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi
      WHERE oi.order_id = NEW.order_id AND oi.variant_id = product_variants.id
    ),
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE id IN (SELECT variant_id FROM order_items WHERE order_id = NEW.order_id AND variant_id IS NOT NULL);

  UPDATE products
  SET
    stock = stock + (
      SELECT COALESCE(SUM(oi.quantity * bi.quantity), 0)
      FROM order_items oi
      JOIN bundle_items bi ON bi.bundle_product_id = oi.product_id
      WHERE oi.order_id = NEW.order_id AND bi.component_product_id = products.id
    ),
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE id IN (
    SELECT bi.component_product_id
    FROM order_items oi
    JOIN bundle_items bi ON bi.bundle_product_id = oi.product_id
    WHERE oi.order_id = NEW.order_id
  );
END;
