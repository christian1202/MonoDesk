import type { AdminProduct } from "@/shared/dto";
import { centavosToInput, parsePesoInputToCentavos } from "@/shared/money";
import { CART_MAX_QUANTITY_PER_LINE } from "@/shared/order-rules";
import {
  BUNDLE_ITEMS_MAX,
  PRODUCT_DESCRIPTION_MAX_LENGTH,
  PRODUCT_IMAGES_MAX,
  PRODUCT_NAME_MAX_LENGTH,
  PRODUCT_PRICE_MAX_CENTAVOS,
  PRODUCT_STOCK_MAX,
  PRODUCT_VARIANTS_MAX,
  VARIANT_ATTRIBUTE_MAX_LENGTH,
  VARIANT_NAME_MAX_LENGTH,
  VARIANT_SKU_MAX_LENGTH,
  VARIANT_STOCK_MAX,
} from "@/shared/schemas";

export interface VariantFormState {
  key: string;
  id?: number;
  name: string;
  finish: string;
  color: string;
  material: string;
  sku: string;
  price: string;
  stock: string;
  isActive: boolean;
  imageUrl: string | null;
}

export interface BundleItemFormState {
  productId: number;
  quantity: string;
}

export interface ProductFormState {
  name: string;
  categoryId: string;
  description: string;
  /** One URL per line; the first line is the cover shown on cards. */
  images: string;
  price: string;
  stock: string;
  isActive: boolean;
  isBundle: boolean;
  variants: VariantFormState[];
  bundleItems: BundleItemFormState[];
}

export interface VariantPayload {
  id?: number;
  name: string;
  finish: string | null;
  color: string | null;
  material: string | null;
  sku: string | null;
  priceCentavos: number;
  stock: number;
  imageUrl: string | null;
  isActive: boolean;
}

export interface BundleItemPayload {
  productId: number;
  quantity: number;
}

export interface ProductPayload {
  name: string;
  categoryId: number;
  description: string;
  images: string[];
  priceCentavos: number;
  stock: number;
  isActive: boolean;
  isBundle: boolean;
  variants: VariantPayload[];
  bundleItems: BundleItemPayload[];
}

const VARIANT_KEY_PREFIX = "variant-row-";
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const MIN_PRODUCT_PRICE_CENTAVOS = 1;
const MIN_BUNDLE_QUANTITY = 1;

const PRODUCT_NAME_REQUIRED = "Product name is required";
const CATEGORY_REQUIRED = "Choose a category";
const DESCRIPTION_REQUIRED = "Description is required";
const IMAGES_REQUIRED = "Add at least one image path, one per line";
const PRICE_REQUIRED = "Enter a price greater than zero, for example 1250.00";
const VARIANT_PRICE_REQUIRED = "Enter a price greater than zero";
const PRICE_TOO_LARGE = "Price is too large";
const STOCK_INVALID = "Stock must be a whole number, zero or more";
const BUNDLE_ITEMS_REQUIRED = "Add at least one component to the bundle.";
const BUNDLE_COMPONENT_INVALID = "Choose a component product";
const BUNDLE_COMPONENT_DUPLICATE = "Each component may appear only once.";
const VARIANT_NAME_REQUIRED = "Variant name is required";
const VARIANT_NAME_DUPLICATE = "Variant names must be unique.";

let variantKeySeed = 0;

function newVariantKey(): string {
  variantKeySeed += 1;
  return VARIANT_KEY_PREFIX + variantKeySeed;
}

function tooLongMessage(maxLength: number): string {
  return `Must be ${maxLength} characters or fewer`;
}

export function splitImageLines(value: string): string[] {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function parseStockInput(value: string, max = PRODUCT_STOCK_MAX): number | null {
  const trimmed = value.trim();
  if (!WHOLE_NUMBER_PATTERN.test(trimmed)) {
    return null;
  }
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= max ? parsed : null;
}

/** Stock shown in the form preview and submitted by the form. Null means the manual stock field is in use. */
export function resolveDisplayedStock(form: Pick<ProductFormState, "isBundle" | "variants" | "stock">): number | null {
  if (form.isBundle) {
    return 0;
  }
  if (form.variants.length > 0) {
    return form.variants.reduce((sum, variant) => {
      const parsed = parseStockInput(variant.stock, VARIANT_STOCK_MAX);
      return sum + (variant.isActive && parsed !== null ? parsed : 0);
    }, 0);
  }
  return parseStockInput(form.stock, PRODUCT_STOCK_MAX);
}

export function createEmptyVariantForm(price = ""): VariantFormState {
  return {
    key: newVariantKey(),
    name: "",
    finish: "",
    color: "",
    material: "",
    sku: "",
    price,
    stock: "0",
    isActive: true,
    imageUrl: null,
  };
}

export function createEmptyProductForm(categoryId = ""): ProductFormState {
  return {
    name: "",
    categoryId,
    description: "",
    images: "",
    price: "",
    stock: "0",
    isActive: true,
    isBundle: false,
    variants: [],
    bundleItems: [],
  };
}

export function createProductFormFromAdminProduct(product: AdminProduct): ProductFormState {
  return {
    name: product.name,
    categoryId: String(product.categoryId),
    description: product.description,
    images: product.images.join("\n"),
    price: centavosToInput(product.priceCentavos),
    stock: String(product.stock),
    isActive: product.isActive,
    isBundle: product.isBundle,
    variants: product.variants.map((variant) => ({
      key: newVariantKey(),
      id: variant.id,
      name: variant.name,
      finish: variant.finish ?? "",
      color: variant.color ?? "",
      material: variant.material ?? "",
      sku: variant.sku ?? "",
      price: centavosToInput(variant.priceCentavos),
      stock: String(variant.stock),
      isActive: variant.isActive,
      imageUrl: variant.imageUrl ?? null,
    })),
    bundleItems: product.bundleItems.map((item) => ({
      productId: item.productId,
      quantity: String(item.quantity),
    })),
  };
}

export function addVariantToForm(form: ProductFormState): ProductFormState {
  if (form.variants.length >= PRODUCT_VARIANTS_MAX) {
    return form;
  }
  const price = parsePesoInputToCentavos(form.price) !== null ? form.price : "";
  return {
    ...form,
    variants: [...form.variants, createEmptyVariantForm(price)],
  };
}

export function addBundleItemToForm(form: ProductFormState, productId: number): ProductFormState {
  if (form.bundleItems.length >= BUNDLE_ITEMS_MAX) {
    return form;
  }
  if (form.bundleItems.some((item) => item.productId === productId)) {
    return form;
  }
  return {
    ...form,
    bundleItems: [...form.bundleItems, { productId, quantity: "1" }],
  };
}

export function validateProductForm(form: ProductFormState): Record<string, string> {
  const errors: Record<string, string> = {};
  validateCoreFields(form, errors);
  if (form.isBundle) {
    validateBundleItems(form.bundleItems, errors);
  } else {
    validateVariantsAndStock(form, errors);
  }
  return errors;
}

function validateCoreFields(form: ProductFormState, errors: Record<string, string>): void {
  const name = form.name.trim();
  if (!name) {
    errors.name = PRODUCT_NAME_REQUIRED;
  } else if (name.length > PRODUCT_NAME_MAX_LENGTH) {
    errors.name = tooLongMessage(PRODUCT_NAME_MAX_LENGTH);
  }

  const categoryId = Number.parseInt(form.categoryId, 10);
  if (!Number.isInteger(categoryId) || categoryId <= 0) {
    errors.categoryId = CATEGORY_REQUIRED;
  }

  const description = form.description.trim();
  if (!description) {
    errors.description = DESCRIPTION_REQUIRED;
  } else if (description.length > PRODUCT_DESCRIPTION_MAX_LENGTH) {
    errors.description = tooLongMessage(PRODUCT_DESCRIPTION_MAX_LENGTH);
  }

  const images = splitImageLines(form.images);
  if (images.length === 0) {
    errors.images = IMAGES_REQUIRED;
  } else if (images.length > PRODUCT_IMAGES_MAX) {
    errors.images = `Use at most ${PRODUCT_IMAGES_MAX} images per product`;
  }

  const priceCentavos = parsePesoInputToCentavos(form.price);
  if (priceCentavos === null || priceCentavos < MIN_PRODUCT_PRICE_CENTAVOS) {
    errors.priceCentavos = PRICE_REQUIRED;
  } else if (priceCentavos > PRODUCT_PRICE_MAX_CENTAVOS) {
    errors.priceCentavos = PRICE_TOO_LARGE;
  }
}

function validateBundleItems(items: BundleItemFormState[], errors: Record<string, string>): void {
  if (items.length === 0) {
    errors.bundleItems = BUNDLE_ITEMS_REQUIRED;
  } else if (items.length > BUNDLE_ITEMS_MAX) {
    errors.bundleItems = `Use at most ${BUNDLE_ITEMS_MAX} components per bundle.`;
  }

  const seenComponents = new Set<number>();
  items.forEach((item, index) => {
    if (!Number.isInteger(item.productId) || item.productId <= 0) {
      errors[`bundleItems.${index}.productId`] = BUNDLE_COMPONENT_INVALID;
    }
    if (seenComponents.has(item.productId)) {
      errors.bundleItems = BUNDLE_COMPONENT_DUPLICATE;
    }
    seenComponents.add(item.productId);
    if (!isValidBundleQuantity(item.quantity)) {
      errors[`bundleItems.${index}.quantity`] =
        `Quantity must be a whole number from 1 to ${CART_MAX_QUANTITY_PER_LINE}`;
    }
  });
}

function isValidBundleQuantity(value: string): boolean {
  const trimmed = value.trim();
  if (!WHOLE_NUMBER_PATTERN.test(trimmed)) {
    return false;
  }
  const quantity = Number.parseInt(trimmed, 10);
  return Number.isInteger(quantity) && quantity >= MIN_BUNDLE_QUANTITY && quantity <= CART_MAX_QUANTITY_PER_LINE;
}

function validateVariantsAndStock(form: ProductFormState, errors: Record<string, string>): void {
  if (form.variants.length > PRODUCT_VARIANTS_MAX) {
    errors.variants = `Use at most ${PRODUCT_VARIANTS_MAX} variants per product.`;
  }

  const variantNames = new Set<string>();
  form.variants.forEach((variant, index) => validateVariant(variant, index, variantNames, errors));

  if (form.variants.length === 0 && parseStockInput(form.stock, PRODUCT_STOCK_MAX) === null) {
    errors.stock = STOCK_INVALID;
  }
}

function validateVariant(
  variant: VariantFormState,
  index: number,
  variantNames: Set<string>,
  errors: Record<string, string>,
): void {
  validateVariantName(variant, index, variantNames, errors);
  validateVariantPrice(variant, index, errors);
  if (parseStockInput(variant.stock, VARIANT_STOCK_MAX) === null) {
    errors[`variants.${index}.stock`] = STOCK_INVALID;
  }
  validateVariantAttributes(variant, index, errors);
}

function validateVariantName(
  variant: VariantFormState,
  index: number,
  variantNames: Set<string>,
  errors: Record<string, string>,
): void {
  const key = `variants.${index}.name`;
  const variantName = variant.name.trim();
  if (!variantName) {
    errors[key] = VARIANT_NAME_REQUIRED;
    return;
  }
  if (variantName.length > VARIANT_NAME_MAX_LENGTH) {
    errors[key] = tooLongMessage(VARIANT_NAME_MAX_LENGTH);
    return;
  }
  const normalizedName = variantName.toLowerCase();
  if (variantNames.has(normalizedName)) {
    errors[key] = VARIANT_NAME_DUPLICATE;
    return;
  }
  variantNames.add(normalizedName);
}

function validateVariantPrice(variant: VariantFormState, index: number, errors: Record<string, string>): void {
  const key = `variants.${index}.priceCentavos`;
  const variantPrice = parsePesoInputToCentavos(variant.price);
  if (variantPrice === null || variantPrice < MIN_PRODUCT_PRICE_CENTAVOS) {
    errors[key] = VARIANT_PRICE_REQUIRED;
    return;
  }
  if (variantPrice > PRODUCT_PRICE_MAX_CENTAVOS) {
    errors[key] = PRICE_TOO_LARGE;
  }
}

function validateVariantAttributes(variant: VariantFormState, index: number, errors: Record<string, string>): void {
  if (variant.finish.trim().length > VARIANT_ATTRIBUTE_MAX_LENGTH) {
    errors[`variants.${index}.finish`] = tooLongMessage(VARIANT_ATTRIBUTE_MAX_LENGTH);
  }
  if (variant.color.trim().length > VARIANT_ATTRIBUTE_MAX_LENGTH) {
    errors[`variants.${index}.color`] = tooLongMessage(VARIANT_ATTRIBUTE_MAX_LENGTH);
  }
  if (variant.material.trim().length > VARIANT_ATTRIBUTE_MAX_LENGTH) {
    errors[`variants.${index}.material`] = tooLongMessage(VARIANT_ATTRIBUTE_MAX_LENGTH);
  }
  if (variant.sku.trim().length > VARIANT_SKU_MAX_LENGTH) {
    errors[`variants.${index}.sku`] = tooLongMessage(VARIANT_SKU_MAX_LENGTH);
  }
}

export function buildProductPayload(form: ProductFormState): ProductPayload {
  const priceCentavos = parsePesoInputToCentavos(form.price);
  const parsedCategoryId = Number.parseInt(form.categoryId, 10);
  return {
    name: form.name.trim(),
    categoryId: Number.isInteger(parsedCategoryId) && parsedCategoryId > 0 ? parsedCategoryId : 0,
    description: form.description.trim(),
    images: splitImageLines(form.images),
    priceCentavos: priceCentavos ?? 0,
    stock: resolveDisplayedStock(form) ?? 0,
    isActive: form.isActive,
    isBundle: form.isBundle,
    variants: form.isBundle ? [] : form.variants.map(toVariantPayload),
    bundleItems: form.isBundle ? form.bundleItems.map(toBundleItemPayload) : [],
  };
}

function toVariantPayload(variant: VariantFormState): VariantPayload {
  const variantPrice = parsePesoInputToCentavos(variant.price);
  const variantStock = parseStockInput(variant.stock, VARIANT_STOCK_MAX);
  return {
    ...(variant.id !== undefined ? { id: variant.id } : {}),
    name: variant.name.trim(),
    finish: variant.finish.trim() || null,
    color: variant.color.trim() || null,
    material: variant.material.trim() || null,
    sku: variant.sku.trim() || null,
    priceCentavos: variantPrice ?? 0,
    stock: variantStock ?? 0,
    imageUrl: variant.imageUrl,
    isActive: variant.isActive,
  };
}

function toBundleItemPayload(item: BundleItemFormState): BundleItemPayload {
  return {
    productId: item.productId,
    quantity: Number.parseInt(item.quantity.trim(), 10),
  };
}
