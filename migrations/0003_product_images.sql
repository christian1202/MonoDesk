-- Product gallery: one row per photograph, ordered by position.
-- products.image_url stays as the denormalised cover so listing, cart and order
-- snapshots never need a join; the rows here carry the rest of the set.

CREATE TABLE product_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  alt_text TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX idx_product_images_position ON product_images (product_id, position);
CREATE INDEX idx_product_images_product ON product_images (product_id);
