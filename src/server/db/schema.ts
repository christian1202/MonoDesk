import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * Drizzle mirror of migrations/*.sql. The SQL migrations are authoritative for
 * CHECK constraints, COLLATE NOCASE uniqueness and triggers (Drizzle Kit cannot emit
 * SQLite triggers), while this file powers typed queries.
 */

export const categories = sqliteTable(
  "categories",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    createdAt: text("created_at").notNull(),
  },
);

export const products = sqliteTable(
  "products",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    description: text("description").notNull(),
    imageUrl: text("image_url").notNull(),
    priceCentavos: integer("price_centavos").notNull(),
    stock: integer("stock").notNull(),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("idx_products_catalog").on(table.isActive, table.categoryId, table.priceCentavos)],
);

export const productImages = sqliteTable(
  "product_images",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    imageUrl: text("image_url").notNull(),
    altText: text("alt_text").notNull(),
    position: integer("position").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("idx_product_images_product").on(table.productId, table.position)],
);

export const users = sqliteTable(
  "users",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    emailNormalized: text("email_normalized").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    contactNumber: text("contact_number"),
    deliveryCountry: text("delivery_country"),
    deliveryAddress: text("delivery_address"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("idx_users_created_at").on(table.createdAt)],
);

export const userSessions = sqliteTable(
  "user_sessions",
  {
    id: text("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: text("expires_at").notNull(),
    remember: integer("remember", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("idx_user_sessions_user").on(table.userId), index("idx_user_sessions_expires").on(table.expiresAt)],
);

export const passwordResets = sqliteTable(
  "password_resets",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: text("expires_at").notNull(),
    usedAt: text("used_at"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("idx_password_resets_user").on(table.userId)],
);

export const orders = sqliteTable(
  "orders",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    orderNumber: text("order_number").notNull().unique(),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    customerName: text("customer_name").notNull(),
    customerEmail: text("customer_email").notNull(),
    customerEmailNormalized: text("customer_email_normalized").notNull(),
    contactNumber: text("contact_number").notNull(),
    deliveryCountry: text("delivery_country").notNull().default("PH"),
    deliveryAddress: text("delivery_address").notNull(),
    paymentMethod: text("payment_method").notNull(),
    notes: text("notes"),
    status: text("status").notNull().default("Pending"),
    totalCentavos: integer("total_centavos").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("idx_orders_created_at").on(table.createdAt),
    index("idx_orders_status").on(table.status),
    index("idx_orders_customer").on(table.customerEmailNormalized),
    index("idx_orders_user").on(table.userId),
    index("idx_orders_country").on(table.deliveryCountry),
  ],
);

export const orderItems = sqliteTable(
  "order_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    productNameSnapshot: text("product_name_snapshot").notNull(),
    unitPriceCentavos: integer("unit_price_centavos").notNull(),
    quantity: integer("quantity").notNull(),
    lineTotalCentavos: integer("line_total_centavos").notNull(),
  },
  (table) => [index("idx_order_items_order").on(table.orderId), index("idx_order_items_product").on(table.productId)],
);

export type CategoryRow = typeof categories.$inferSelect;
export type ProductRow = typeof products.$inferSelect;
export type ProductImageRow = typeof productImages.$inferSelect;
export type OrderRow = typeof orders.$inferSelect;
export type OrderItemRow = typeof orderItems.$inferSelect;
export type UserRow = typeof users.$inferSelect;
