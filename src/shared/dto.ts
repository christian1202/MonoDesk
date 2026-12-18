/**
 * Response contracts shared by the Worker and the SPA.
 *
 * These are the exact shapes the API returns, so the client can type its fetches without
 * importing any server code. Type-only module: no runtime dependencies beyond the shared
 * order rules.
 */
import type { OrderStatus, PaymentMethod, ReturnReason, ReturnStatus } from "./order-rules";
import type { PromoKind, PromoQuote } from "./promo";

export interface StoreCategory {
  id: number;
  name: string;
  slug: string;
  productCount: number;
}

export interface StoreProduct {
  id: number;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  priceCentavos: number;
  stock: number;
  inStock: boolean;
  categoryId: number;
  categoryName: string;
  categorySlug: string;
  /** Mean of all review scores, 0 when there are none. Two decimals. */
  ratingAverage: number;
  reviewCount: number;
  /** Units sold, kept on the product row and maintained by the checkout and cancel paths. */
  soldCount: number;
  /** True when the product is sold as a bundle of other products. */
  isBundle: boolean;
  /** True when the product offers finish/colour/material options. */
  hasVariants: boolean;
}

/** One sellable option of a product. */
export interface StoreProductVariant {
  id: number;
  productId: number;
  name: string;
  finish: string | null;
  color: string | null;
  material: string | null;
  sku: string | null;
  priceCentavos: number;
  stock: number;
  inStock: boolean;
  imageUrl: string | null;
  isActive: boolean;
  position: number;
}

/** One component inside a bundle, with the quantity the bundle ships. */
export interface BundleComponent {
  productId: number;
  name: string;
  slug: string;
  imageUrl: string;
  priceCentavos: number;
  quantity: number;
  stock: number;
  inStock: boolean;
}

/** One published customer review. */
export interface ProductReview {
  id: number;
  authorName: string;
  rating: number;
  title: string;
  body: string;
  createdAt: string;
}

export interface ReviewSummary {
  count: number;
  average: number;
  /** Number of reviews for each star value, index 0 = one star. */
  distribution: number[];
}

export interface ProductReviews {
  summary: ReviewSummary;
  items: ProductReview[];
}

export interface AdminReview extends ProductReview {
  productId: number;
  productName: string;
  productSlug: string;
}

/** A public offer shown on the storefront. Private codes are never listed. */
export interface PublicPromo {
  code: string;
  description: string;
  kind: PromoKind;
  value: number;
  minSubtotalCentavos: number;
}

export interface AdminPromo {
  id: number;
  code: string;
  description: string;
  kind: PromoKind;
  value: number;
  minSubtotalCentavos: number;
  maxRedemptions: number | null;
  redemptionCount: number;
  isActive: boolean;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
}

/** One photograph in a product gallery. The first entry is always the cover. */
export interface StoreProductImage {
  url: string;
  alt: string;
}

/** Product detail adds the full gallery and its reviews; listings carry the cover and score. */
export interface StoreProductDetail extends StoreProduct {
  images: StoreProductImage[];
  reviews: ProductReviews;
  /** Active options, ordered by position. Empty for single-SKU products and bundles. */
  variants: StoreProductVariant[];
  /** Components when isBundle is true. Empty otherwise. */
  bundleItems: BundleComponent[];
}

/** Response envelope of GET /api/store/products/:slug. */
export interface ProductDetailResponse {
  product: StoreProductDetail;
  images: StoreProductImage[];
  related: StoreProduct[];
}

/** Filter values accepted by GET /api/admin/products. */
export type AdminProductStatusFilter = "all" | "active" | "inactive" | "out_of_stock";

export interface AdminProduct extends StoreProduct {
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  /** Every gallery URL in order; the first entry is the cover. */
  images: string[];
  /** All options, active or not, for the product editor. */
  variants: StoreProductVariant[];
  bundleItems: BundleComponent[];
}

export interface AdminCategory extends StoreCategory {
  createdAt: string;
}

export type CartLineIssue =
  | "missing"
  | "inactive"
  | "out_of_stock"
  | "insufficient_stock"
  | "price_changed"
  | "variant_required"
  | "variant_unavailable"
  | "bundle_unavailable";

export interface CartPreviewLine {
  productId: number;
  variantId: number | null;
  variantName: string | null;
  name: string;
  slug: string;
  imageUrl: string;
  unitPriceCentavos: number;
  quantity: number;
  lineTotalCentavos: number;
  stock: number;
  issue: CartLineIssue | null;
  message: string | null;
}

export interface CartPreview {
  lines: CartPreviewLine[];
  itemCount: number;
  subtotalCentavos: number;
  hasIssues: boolean;
  /** Discount from the applied promo, 0 when none is applied. */
  discountCentavos: number;
  /** subtotalCentavos - discountCentavos. */
  totalCentavos: number;
  promo: PromoQuote | null;
  /** Human-readable reason the entered code was not applied, if any. */
  promoError: string | null;
}

export interface OrderItemDetail {
  id: number;
  productId: number;
  productName: string;
  variantId: number | null;
  variantName: string | null;
  unitPriceCentavos: number;
  quantity: number;
  lineTotalCentavos: number;
}

/** One entry on the order timeline. Internal admin notes are filtered out for customers. */
export interface OrderEvent {
  id: number;
  status: OrderStatus;
  note: string | null;
  isCustomerVisible: boolean;
  createdBy: "system" | "admin" | "customer";
  createdAt: string;
}

export interface OrderReturnSummary {
  id: number;
  orderNumber: string;
  reason: ReturnReason;
  details: string;
  status: ReturnStatus;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

export interface OrderDetail {
  id: number;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  contactNumber: string;
  /** ISO 3166-1 alpha-2 code, e.g. "PH" or "US". */
  deliveryCountry: string;
  deliveryAddress: string;
  paymentMethod: PaymentMethod;
  notes: string | null;
  status: OrderStatus;
  subtotalCentavos: number;
  discountCentavos: number;
  promoCode: string | null;
  /** subtotalCentavos - discountCentavos. */
  totalCentavos: number;
  createdAt: string;
  updatedAt: string;
  items: OrderItemDetail[];
  availableStatuses: OrderStatus[];
  /** Customer-visible timeline entries, oldest first. */
  events: OrderEvent[];
  /** The most recent return request for this order, if any. */
  latestReturn: OrderReturnSummary | null;
  /** True while the customer may still cancel from the account or tracking page. */
  canCancel: boolean;
  /** True when the order is completed and has no open return request. */
  canReturnRequest: boolean;
}

export interface AdminOrderSummary {
  id: number;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  /** ISO 3166-1 alpha-2 code, so the desk can see where the parcel ships. */
  deliveryCountry: string;
  /** Payment method chosen at checkout, shown in the orders list. */
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  totalCentavos: number;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminOverview {
  totalProducts: number;
  totalOrders: number;
  pendingOrders: number;
  completedOrders: number;
  uniqueCustomers: number;
  completedSalesCentavos: number;
  /** Last 14 Manila days, oldest first, including days with no orders. */
  salesSeries: SalesDay[];
  lowStockThreshold: number;
  lowStockCount: number;
  lowStockProducts: LowStockProduct[];
  pendingOrderPreview: PendingOrderPreview[];
  /** Requested + Approved returns still open. */
  openReturns: number;
  /** Requested returns waiting for an admin decision. */
  requestedReturns: number;
}

export interface AdminCustomer {
  email: string;
  name: string;
  contactNumber: string;
  deliveryCountry: string;
  deliveryAddress: string;
  orderCount: number;
  completedOrders: number;
  completedCentavos: number;
  lastOrderAt: string;
}

export interface SalesDay {
  /** Local Manila date, YYYY-MM-DD. */
  date: string;
  orderCount: number;
  revenueCentavos: number;
}

export interface LowStockProduct {
  id: number;
  name: string;
  slug: string;
  imageUrl: string;
  stock: number;
  isBundle: boolean;
  hasVariants: boolean;
}

export interface PendingOrderPreview {
  id: number;
  orderNumber: string;
  customerName: string;
  totalCentavos: number;
  itemCount: number;
  createdAt: string;
}

/** Admin returns-list row, with the order context needed to resolve it. */
export interface AdminReturn extends OrderReturnSummary {
  orderId: number;
  customerName: string;
  customerEmail: string;
  totalCentavos: number;
  itemCount: number;
}

export interface AccountUser {
  id: number;
  name: string;
  email: string;
  contactNumber: string | null;
  deliveryCountry: string | null;
  deliveryAddress: string | null;
  createdAt: string;
}

export interface AccountOrderSummary {
  id: number;
  orderNumber: string;
  status: OrderStatus;
  totalCentavos: number;
  itemCount: number;
  createdAt: string;
  canCancel: boolean;
  canReturnRequest: boolean;
  latestReturnStatus: ReturnStatus | null;
}

/** Error envelope returned by every non-2xx API response. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details: null | {
      fields?: { path: string; message: string }[];
      changes?: { productId: number; name?: string; issue: CartLineIssue; message: string }[];
      from?: OrderStatus;
      to?: OrderStatus;
      allowed?: OrderStatus[];
      [key: string]: unknown;
    };
  };
}
