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
    // Bundles sell a fixed set of component products; their stock is derived from the
    // components rather than stored on the bundle row itself.
    isBundle: integer("is_bundle", { mode: "boolean" }).notNull().default(false),
    // Denormalised sales counter: incremented in the same checkout batch as the stock
    // decrement (and decremented by the cancellation trigger), so listings never need
    // to aggregate the order tables.
    unitsSold: integer("units_sold").notNull().default(0),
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

export const productVariants = sqliteTable(
  "product_variants",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    finish: text("finish"),
    color: text("color"),
    material: text("material"),
    sku: text("sku"),
    priceCentavos: integer("price_centavos").notNull(),
    stock: integer("stock").notNull().default(0),
    imageUrl: text("image_url"),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    position: integer("position").notNull().default(0),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("idx_product_variants_product").on(table.productId, table.isActive, table.position)],
);

export const bundleItems = sqliteTable(
  "bundle_items",
  {
    bundleProductId: integer("bundle_product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    componentProductId: integer("component_product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull().default(1),
  },
  (table) => [index("idx_bundle_items_component").on(table.componentProductId)],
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
    subtotalCentavos: integer("subtotal_centavos").notNull().default(0),
    discountCentavos: integer("discount_centavos").notNull().default(0),
    promoCode: text("promo_code"),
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
    // Variant chosen at checkout, snapshotted so history stays readable if the variant is later removed.
    variantId: integer("variant_id").references(() => productVariants.id, { onDelete: "set null" }),
    variantName: text("variant_name"),
    unitPriceCentavos: integer("unit_price_centavos").notNull(),
    quantity: integer("quantity").notNull(),
    lineTotalCentavos: integer("line_total_centavos").notNull(),
  },
  (table) => [index("idx_order_items_order").on(table.orderId), index("idx_order_items_product").on(table.productId)],
);

export const reviews = sqliteTable(
  "reviews",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    authorName: text("author_name").notNull(),
    rating: integer("rating").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("idx_reviews_product").on(table.productId, table.createdAt)],
);

export const promoCodes = sqliteTable(
  "promo_codes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    code: text("code").notNull().unique(),
    description: text("description").notNull(),
    kind: text("kind").notNull(),
    value: integer("value").notNull(),
    minSubtotalCentavos: integer("min_subtotal_centavos").notNull().default(0),
    maxRedemptions: integer("max_redemptions"),
    redemptionCount: integer("redemption_count").notNull().default(0),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    isPublic: integer("is_public", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("idx_promo_codes_active").on(table.isActive, table.isPublic)],
);

export const orderEvents = sqliteTable(
  "order_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    status: text("status").notNull(),
    note: text("note"),
    isCustomerVisible: integer("is_customer_visible", { mode: "boolean" }).notNull().default(true),
    createdBy: text("created_by").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("idx_order_events_order").on(table.orderId, table.createdAt, table.id)],
);

export const orderReturns = sqliteTable(
  "order_returns",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    orderNumber: text("order_number").notNull(),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    customerEmailNormalized: text("customer_email_normalized").notNull(),
    reason: text("reason").notNull(),
    details: text("details").notNull(),
    status: text("status").notNull().default("Requested"),
    adminNote: text("admin_note"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    resolvedAt: text("resolved_at"),
  },
  (table) => [
    index("idx_order_returns_status").on(table.status, table.createdAt),
    index("idx_order_returns_order").on(table.orderId),
  ],
);

export type CategoryRow = typeof categories.$inferSelect;
export type ReviewRow = typeof reviews.$inferSelect;
export type PromoCodeRow = typeof promoCodes.$inferSelect;
export type ProductRow = typeof products.$inferSelect;
export type ProductImageRow = typeof productImages.$inferSelect;
export type OrderRow = typeof orders.$inferSelect;
export type OrderItemRow = typeof orderItems.$inferSelect;
export type ProductVariantRow = typeof productVariants.$inferSelect;
export type BundleItemRow = typeof bundleItems.$inferSelect;
export type OrderEventRow = typeof orderEvents.$inferSelect;
export type OrderReturnRow = typeof orderReturns.$inferSelect;
export type UserRow = typeof users.$inferSelect;