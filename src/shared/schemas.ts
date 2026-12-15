import { z } from "zod";
import { COUNTRIES, DEFAULT_COUNTRY } from "./countries";
import {
  CART_MAX_DISTINCT_ITEMS,
  CART_MAX_QUANTITY_PER_LINE,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  RETURN_REASONS,
} from "./order-rules";
import { PASSWORD_RULES } from "./password";
import { normalizePhoneToE164 } from "./phone";
import {
  PROMO_CODE_PATTERN,
  PROMO_KINDS,
  PROMO_MAX_FIXED_CENTAVOS,
  PROMO_MAX_PERCENT,
  PROMO_MAX_REDEMPTIONS_LIMIT,
  PROMO_MIN_SUBTOTAL_MAX_CENTAVOS,
} from "./promo";

export const PRODUCT_NAME_MAX_LENGTH = 120;
export const PRODUCT_DESCRIPTION_MAX_LENGTH = 2000;
export const PRODUCT_IMAGES_MAX = 6;
export const PRODUCT_PRICE_MAX_CENTAVOS = 100_000_000;
export const PRODUCT_STOCK_MAX = 1_000_000;
export const VARIANT_NAME_MAX_LENGTH = 80;
export const VARIANT_ATTRIBUTE_MAX_LENGTH = 60;
export const VARIANT_SKU_MAX_LENGTH = 80;
export const VARIANT_STOCK_MAX = 1_000_000;
export const PRODUCT_VARIANTS_MAX = 20;
export const BUNDLE_ITEMS_MAX = 20;

const PHONE_INVALID_MESSAGE = "Enter a phone number with 8 to 15 digits, including the country code";

const trimmed = (min: number, max: number, message: string) =>
  z.string().trim().min(min, message).max(max, `Must be ${max} characters or fewer`);

export const cartItemSchema = z.object({
  productId: z.number().int().positive(),
  /** Chosen option for a variant product; omitted for simple products and bundles. */
  variantId: z.number().int().positive().optional(),
  quantity: z
    .number()
    .int("Quantity must be a whole number")
    .min(1, "Quantity must be at least 1")
    .max(CART_MAX_QUANTITY_PER_LINE, `Quantity must be ${CART_MAX_QUANTITY_PER_LINE} or fewer`),
  seenPriceCentavos: z.number().int().nonnegative(),
});

export const cartSchema = z
  .array(cartItemSchema)
  .min(1, "Your cart is empty")
  .max(CART_MAX_DISTINCT_ITEMS, `A cart can hold at most ${CART_MAX_DISTINCT_ITEMS} products`);

/** Raw typed promo code; normalised to upper-case by the service, never trusted as-is. */
export const promoCodeInputSchema = z
  .string()
  .trim()
  .max(24, "Promo code is too long")
  .transform((value) => value.toUpperCase());

export const cartPreviewSchema = z.object({
  items: cartSchema,
  promoCode: promoCodeInputSchema.optional(),
});

export const customerNameSchema = trimmed(1, 120, "Customer name is required");
export const customerEmailSchema = z
  .string()
  .trim()
  .min(1, "Email address is required")
  .max(254, "Email address is too long")
  .email("Enter a valid email address");
/**
 * Contact numbers are stored as E.164. Punctuation and an optional leading "+" are accepted,
 * but the input must already carry a known country dial code; national/trunk forms such as
 * "0917 555 0143" or "0044 7700 900123" are rejected because the schema has no dial context.
 * Client forms convert their country selector with toE164(dial, national) before submitting.
 */
export const contactNumberSchema = z
  .string()
  .trim()
  .min(1, "Phone number is required")
  .max(40, "Phone number is too long")
  .transform((value, context) => {
    const normalized = normalizePhoneToE164(value);
    if (normalized === null) {
      context.addIssue({ code: "custom", message: PHONE_INVALID_MESSAGE });
      return z.NEVER;
    }
    return normalized;
  });

export const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine((value) => COUNTRIES.some((country) => country.code === value), "Choose a country we ship to");
export const deliveryAddressSchema = trimmed(1, 500, "Delivery address is required");
export const orderNotesSchema = z.string().trim().max(500, "Notes must be 500 characters or fewer").optional();

export const checkoutSchema = z.object({
  customerName: customerNameSchema,
  customerEmail: customerEmailSchema,
  contactNumber: contactNumberSchema,
  deliveryCountry: countryCodeSchema.default(DEFAULT_COUNTRY),
  deliveryAddress: deliveryAddressSchema,
  paymentMethod: z.enum(PAYMENT_METHODS, "Choose a valid payment method"),
  notes: orderNotesSchema,
  /** Optional promo code; the Worker re-evaluates it and recomputes the discount. */
  promoCode: promoCodeInputSchema.optional(),
  items: cartSchema,
});

export const reviewInputSchema = z.object({
  authorName: trimmed(2, 80, "Tell us who you are (at least 2 characters)"),
  rating: z
    .number()
    .int("Choose a star rating")
    .min(1, "Choose between 1 and 5 stars")
    .max(5, "Choose between 1 and 5 stars"),
  title: trimmed(3, 100, "Add a short headline (at least 3 characters)"),
  body: trimmed(10, 1500, "Tell us a little more (at least 10 characters)"),
});

const promoBaseObject = z.object({
  code: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase())
    .refine((value) => PROMO_CODE_PATTERN.test(value), "Use 3 to 24 letters, digits, dashes or underscores"),
  description: trimmed(1, 120, "Description is required"),
  kind: z.enum(PROMO_KINDS, "Choose percent or fixed"),
  value: z.number().int("Discount must be a whole number").positive("Discount must be greater than zero"),
  minSubtotalCentavos: z
    .number()
    .int("Minimum subtotal must be a whole number of centavos")
    .min(0, "Minimum subtotal cannot be negative")
    .max(PROMO_MIN_SUBTOTAL_MAX_CENTAVOS, "Minimum subtotal is too large"),
  maxRedemptions: z
    .number()
    .int("Usage limit must be a whole number")
    .positive("Usage limit must be greater than zero")
    .max(PROMO_MAX_REDEMPTIONS_LIMIT, "Usage limit is too large")
    .nullable()
    .optional(),
  isActive: z.boolean(),
  isPublic: z.boolean(),
});

// Creation applies the defaults; PATCH uses the base object so unmentioned fields are
// never reset to a default (that once wiped minSubtotalCentavos and isPublic).
const promoInputObject = z.object({
  ...promoBaseObject.shape,
  minSubtotalCentavos: promoBaseObject.shape.minSubtotalCentavos.default(0),
  isActive: promoBaseObject.shape.isActive.default(true),
  isPublic: promoBaseObject.shape.isPublic.default(false),
});

export const promoInputSchema = promoInputObject.superRefine((value, context) => {
  if (value.kind === "percent" && value.value > PROMO_MAX_PERCENT) {
    context.addIssue({
      code: "custom",
      path: ["value"],
      message: `A percentage code can be at most ${PROMO_MAX_PERCENT}`,
    });
  }
  if (value.kind === "fixed" && value.value > PROMO_MAX_FIXED_CENTAVOS) {
    context.addIssue({ code: "custom", path: ["value"], message: "Fixed discount is too large" });
  }
});

export const promoUpdateSchema = promoBaseObject
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Provide at least one field to update");

export const adminLoginSchema = z.object({
  email: z.string().trim().min(1, "Email is required").max(254).email("Enter a valid email address"),
  password: z.string().min(1, "Password is required").max(200),
});

export const productImageUrlSchema = z
  .string()
  .trim()
  .min(1, "Product image is required")
  .max(300)
  .regex(/^(\/images\/[A-Za-z0-9._\-/]+|https:\/\/[^\s]+)$/, "Use a local /images/ path or an https:// URL")
  .refine((value) => !value.includes(".."), "Invalid image path");

/** Gallery images, cover first. Two to six reads like a real marketplace listing. */
export const productImagesSchema = z
  .array(productImageUrlSchema)
  .min(1, "Add at least one product image")
  .max(PRODUCT_IMAGES_MAX, "Use at most six images per product");

const optionalVariantText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer`)
    .nullish()
    .transform((value) => (value && value.length > 0 ? value : null));

const optionalVariantImage = z
  .string()
  .trim()
  .max(300)
  .nullish()
  .transform((value) => (value && value.length > 0 ? value : null))
  .refine(
    (value) =>
      value === null || (/^(\/images\/[A-Za-z0-9._\-/]+|https:\/\/[^\s]+)$/.test(value) && !value.includes("..")),
    "Use a local /images/ path or an https:// URL",
  );

/** One finish/colour/material option. The product editor sends the complete list on every save. */
export const productVariantInputSchema = z.object({
  id: z.number().int().positive().optional(),
  name: trimmed(1, VARIANT_NAME_MAX_LENGTH, "Variant name is required"),
  finish: optionalVariantText(VARIANT_ATTRIBUTE_MAX_LENGTH),
  color: optionalVariantText(VARIANT_ATTRIBUTE_MAX_LENGTH),
  material: optionalVariantText(VARIANT_ATTRIBUTE_MAX_LENGTH),
  sku: optionalVariantText(VARIANT_SKU_MAX_LENGTH),
  priceCentavos: z
    .number()
    .int("Variant price must be a whole number of centavos")
    .positive("Variant price must be greater than zero")
    .max(PRODUCT_PRICE_MAX_CENTAVOS, "Variant price is too large"),
  stock: z
    .number()
    .int("Variant stock must be a whole number")
    .min(0, "Variant stock cannot be negative")
    .max(VARIANT_STOCK_MAX),
  imageUrl: optionalVariantImage,
  isActive: z.boolean(),
});

export const bundleItemInputSchema = z.object({
  productId: z.number().int().positive("Choose a component product"),
  quantity: z
    .number()
    .int("Bundle quantity must be a whole number")
    .min(1, "Bundle quantity must be at least 1")
    .max(CART_MAX_QUANTITY_PER_LINE, `Bundle quantity must be ${CART_MAX_QUANTITY_PER_LINE} or fewer`),
});

const productBaseObject = z.object({
  name: trimmed(1, PRODUCT_NAME_MAX_LENGTH, "Product name is required"),
  categoryId: z.number().int().positive("Choose a category"),
  description: trimmed(1, PRODUCT_DESCRIPTION_MAX_LENGTH, "Description is required"),
  images: productImagesSchema,
  priceCentavos: z
    .number()
    .int("Price must be a whole number of centavos")
    .positive("Price must be greater than zero")
    .max(PRODUCT_PRICE_MAX_CENTAVOS, "Price is too large"),
  stock: z.number().int("Stock must be a whole number").min(0, "Stock cannot be negative").max(PRODUCT_STOCK_MAX),
  isActive: z.boolean(),
  isBundle: z.boolean(),
  variants: z
    .array(productVariantInputSchema)
    .max(PRODUCT_VARIANTS_MAX, `Use at most ${PRODUCT_VARIANTS_MAX} variants per product`),
  bundleItems: z
    .array(bundleItemInputSchema)
    .max(BUNDLE_ITEMS_MAX, `Use at most ${BUNDLE_ITEMS_MAX} components per bundle`),
});

function validateProductShape(value: z.infer<typeof productBaseObject>, context: z.RefinementCtx) {
  if (value.isBundle && value.variants.length > 0) {
    context.addIssue({
      code: "custom",
      path: ["variants"],
      message: "A bundle cannot also have variants. Choose one or the other.",
    });
  }
  if (!value.isBundle && value.bundleItems.length > 0) {
    context.addIssue({
      code: "custom",
      path: ["bundleItems"],
      message: "Bundle components are only allowed when this product is a bundle.",
    });
  }
  if (value.isBundle && value.bundleItems.length === 0) {
    context.addIssue({
      code: "custom",
      path: ["bundleItems"],
      message: "Add at least one component to the bundle.",
    });
  }
  const names = new Set<string>();
  for (const variant of value.variants) {
    const key = variant.name.toLowerCase();
    if (names.has(key)) {
      context.addIssue({ code: "custom", path: ["variants"], message: "Variant names must be unique." });
      break;
    }
    names.add(key);
  }
  const components = new Set<number>();
  for (const item of value.bundleItems) {
    if (components.has(item.productId)) {
      context.addIssue({ code: "custom", path: ["bundleItems"], message: "Each component may appear only once." });
      break;
    }
    components.add(item.productId);
  }
}

// Creation applies the defaults; PATCH uses productBaseObject so unmentioned fields
// (including variants and bundle contents) are never reset.
export const productInputSchema = z
  .object({
    ...productBaseObject.shape,
    isBundle: productBaseObject.shape.isBundle.default(false),
    variants: productBaseObject.shape.variants.default([]),
    bundleItems: productBaseObject.shape.bundleItems.default([]),
  })
  .superRefine(validateProductShape);

export const productUpdateSchema = productBaseObject
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Provide at least one field to update");

export const categoryInputSchema = z.object({
  name: trimmed(1, 60, "Category name is required"),
});

export const orderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES, "Unknown order status"),
  /** Optional timeline note shown to the customer with this status change. */
  note: z.string().trim().max(500, "Notes must be 500 characters or fewer").optional(),
});

export const orderNoteSchema = z.object({
  note: trimmed(2, 500, "Write a short note for the order timeline"),
  isCustomerVisible: z.boolean().default(true),
});

export const orderNumberSchema = z.string().trim().min(4, "Enter your order number").max(40);

/** Proof for guest self-service: the order number plus the email it was placed with. */
export const guestOrderActionSchema = z.object({
  orderNumber: orderNumberSchema,
  email: customerEmailSchema,
});

export const returnRequestSchema = z.object({
  reason: z.enum(RETURN_REASONS, "Choose a reason for the return"),
  details: trimmed(10, 1000, "Tell us what happened (at least 10 characters)"),
});

export const guestReturnRequestSchema = guestOrderActionSchema.extend(returnRequestSchema.shape);

export const returnUpdateSchema = z.object({
  status: z.enum(["Approved", "Declined", "Received"], "Choose Approved, Declined or Received"),
  adminNote: z.string().trim().max(500, "Notes must be 500 characters or fewer").optional(),
});

/**
 * Built from PASSWORD_RULES so the strength meter on the client and this validator
 * enforce exactly the same five requirements.
 */
const passwordSchema = PASSWORD_RULES.reduce(
  (schema, rule) => schema.refine(rule.test, rule.label),
  z.string().min(1, "Password is required").max(200, "Password is too long"),
);

const optionalContact = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  contactNumberSchema.optional(),
);

const optionalAddress = z.string().trim().max(500, "Address must be 500 characters or fewer").optional();

export const registerSchema = z.object({
  name: customerNameSchema,
  email: customerEmailSchema,
  password: passwordSchema,
  contactNumber: optionalContact,
  deliveryCountry: countryCodeSchema.optional(),
  deliveryAddress: optionalAddress,
  remember: z.boolean().optional(),
});

export const loginSchema = z.object({
  email: customerEmailSchema,
  password: z.string().min(1, "Password is required").max(200),
  remember: z.boolean().optional(),
});

export const forgotPasswordSchema = z.object({ email: customerEmailSchema });

export const trackOrderSchema = z.object({
  orderNumber: z.string().trim().min(4, "Enter your order number").max(40),
  email: customerEmailSchema,
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(20, "This reset link is invalid").max(200),
  password: passwordSchema,
});

export const updateProfileSchema = z
  .object({
    name: customerNameSchema.optional(),
    contactNumber: optionalContact,
    deliveryCountry: countryCodeSchema.optional(),
    deliveryAddress: optionalAddress,
  })
  .refine((value) => Object.keys(value).length > 0, "Provide at least one field to update");

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password").max(200),
  newPassword: passwordSchema,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export type CartItemInput = z.infer<typeof cartItemSchema>;
export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type ProductInput = z.infer<typeof productInputSchema>;
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;
export type CategoryInput = z.infer<typeof categoryInputSchema>;
export type AdminLoginInput = z.infer<typeof adminLoginSchema>;
export type OrderStatusInput = z.infer<typeof orderStatusSchema>;
export type OrderNoteInput = z.infer<typeof orderNoteSchema>;
export type ReviewInput = z.infer<typeof reviewInputSchema>;
export type PromoInput = z.infer<typeof promoInputSchema>;
export type PromoUpdateInput = z.infer<typeof promoUpdateSchema>;
export type ProductVariantInput = z.infer<typeof productVariantInputSchema>;
export type BundleItemInput = z.infer<typeof bundleItemInputSchema>;
export type ReturnRequestInput = z.infer<typeof returnRequestSchema>;
export type GuestOrderActionInput = z.infer<typeof guestOrderActionSchema>;
export type GuestReturnRequestInput = z.infer<typeof guestReturnRequestSchema>;
export type ReturnUpdateInput = z.infer<typeof returnUpdateSchema>;
