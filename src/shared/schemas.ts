import { z } from "zod";
import { COUNTRIES, DEFAULT_COUNTRY } from "./countries";
import { CART_MAX_DISTINCT_ITEMS, CART_MAX_QUANTITY_PER_LINE, ORDER_STATUSES, PAYMENT_METHODS } from "./order-rules";
import { PASSWORD_RULES } from "./password";
import { PROMO_CODE_PATTERN, PROMO_KINDS, PROMO_MAX_FIXED_CENTAVOS, PROMO_MAX_PERCENT } from "./promo";

const trimmed = (min: number, max: number, message: string) =>
  z.string().trim().min(min, message).max(max, `Must be ${max} characters or fewer`);

export const cartItemSchema = z.object({
  productId: z.number().int().positive(),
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
 * Phones arrive in whatever shape the visitor's own country uses — "+1 (415) 555-0132",
 * "0917 555 0143", "0044 7700 900123" — so we normalise instead of rejecting punctuation.
 * Stored value is always E.164, which is the only format that survives an international order.
 */
export const contactNumberSchema = z
  .string()
  .trim()
  .min(1, "Phone number is required")
  .max(40, "Phone number is too long")
  .transform((value) => "+" + value.replace(/\D/g, ""))
  .refine((value) => /^\+\d{8,15}$/.test(value), "Enter a phone number with 8 to 15 digits, including the country code");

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
      .max(100_000_000, "Minimum subtotal is too large"),
    maxRedemptions: z
      .number()
      .int("Usage limit must be a whole number")
      .positive("Usage limit must be greater than zero")
      .max(1_000_000, "Usage limit is too large")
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
  .max(6, "Use at most six images per product");

export const productInputSchema = z.object({
  name: trimmed(1, 120, "Product name is required"),
  categoryId: z.number().int().positive("Choose a category"),
  description: trimmed(1, 2000, "Description is required"),
  images: productImagesSchema,
  priceCentavos: z
    .number()
    .int("Price must be a whole number of centavos")
    .positive("Price must be greater than zero")
    .max(100_000_000, "Price is too large"),
  stock: z.number().int("Stock must be a whole number").min(0, "Stock cannot be negative").max(1_000_000),
  isActive: z.boolean(),
});

export const productUpdateSchema = productInputSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  "Provide at least one field to update",
);

export const categoryInputSchema = z.object({
  name: trimmed(1, 60, "Category name is required"),
});

export const orderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES, "Unknown order status"),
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
export type ReviewInput = z.infer<typeof reviewInputSchema>;
export type PromoInput = z.infer<typeof promoInputSchema>;
export type PromoUpdateInput = z.infer<typeof promoUpdateSchema>;
