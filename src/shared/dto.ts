/**
 * Response contracts shared by the Worker and the SPA.
 *
 * These are the exact shapes the API returns, so the client can type its fetches without
 * importing any server code. Type-only module: no runtime dependencies beyond the shared
 * order rules.
 */
import type { OrderStatus, PaymentMethod } from "./order-rules";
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
}

export interface AdminProduct extends StoreProduct {
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  /** Every gallery URL in order; the first entry is the cover. */
  images: string[];
}

export interface AdminCategory extends StoreCategory {
  createdAt: string;
}

export type CartLineIssue = "missing" | "inactive" | "out_of_stock" | "insufficient_stock" | "price_changed";

export interface CartPreviewLine {
  productId: number;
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
  unitPriceCentavos: number;
  quantity: number;
  lineTotalCentavos: number;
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
}

export interface AdminOrderSummary {
  id: number;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  /** ISO 3166-1 alpha-2 code, so the desk can see where the parcel ships. */
  deliveryCountry: string;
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
}

/** Error envelope returned by every non-2xx API response. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details:
      | null
      | {
          fields?: { path: string; message: string }[];
          changes?: { productId: number; name?: string; issue: CartLineIssue; message: string }[];
          from?: OrderStatus;
          to?: OrderStatus;
          allowed?: OrderStatus[];
          [key: string]: unknown;
        };
  };
}
