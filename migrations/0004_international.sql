-- International shipping: the delivery country decides which payment methods are
-- offered and gives the admin a printable destination. Phones are already stored as
-- E.164 (see src/shared/schemas.ts), so no phone columns change hands here.
ALTER TABLE orders ADD COLUMN delivery_country TEXT NOT NULL DEFAULT 'PH';
ALTER TABLE users ADD COLUMN delivery_country TEXT;
CREATE INDEX idx_orders_country ON orders (delivery_country);
