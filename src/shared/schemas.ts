import { z } from "zod";
import { CART_MAX_DISTINCT_ITEMS, CART_MAX_QUANTITY_PER_LINE, ORDER_STATUSES, PAYMENT_METHODS } from "./order-rules";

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

export const cartPreviewSchema = z.object({ items: cartSchema });

export const customerNameSchema = trimmed(1, 120, "Customer name is required");
export const customerEmailSchema = z
  .string()
  .trim()
  .min(1, "Email address is required")
  .max(254, "Email address is too long")
  .email("Enter a valid email address");
export const contactNumberSchema = z
  .string()
  .trim()
  .min(7, "Contact number is required")
  .max(40, "Contact number is too long")
  .regex(/^[+()\-\s\d]+$/, "Contact number may contain digits, spaces, +, - and parentheses")
  .refine((value) => (value.match(/\d/g) ?? []).length >= 7, "Enter a valid contact number");
export const deliveryAddressSchema = trimmed(1, 500, "Delivery address is required");
export const orderNotesSchema = z.string().trim().max(500, "Notes must be 500 characters or fewer").optional();

export const checkoutSchema = z.object({
  customerName: customerNameSchema,
  customerEmail: customerEmailSchema,
  contactNumber: contactNumberSchema,
  deliveryAddress: deliveryAddressSchema,
  paymentMethod: z.enum(PAYMENT_METHODS, "Choose a valid payment method"),
  notes: orderNotesSchema,
  items: cartSchema,
});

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

export const productInputSchema = z.object({
  name: trimmed(1, 120, "Product name is required"),
  categoryId: z.number().int().positive("Choose a category"),
  description: trimmed(1, 2000, "Description is required"),
  imageUrl: productImageUrlSchema,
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

export type CartItemInput = z.infer<typeof cartItemSchema>;
export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type ProductInput = z.infer<typeof productInputSchema>;
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;
export type CategoryInput = z.infer<typeof categoryInputSchema>;
export type AdminLoginInput = z.infer<typeof adminLoginSchema>;
export type OrderStatusInput = z.infer<typeof orderStatusSchema>;
