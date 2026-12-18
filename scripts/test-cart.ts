/**
 * Pure cart/domain assertions (no DOM, no network).
 *
 *   npx tsx scripts/test-cart.ts
 */
import {
  addCartItem,
  cartLineFromProduct,
  cartLineKey,
  cartSignature,
  clampQuantity,
  getProductPurchaseState,
  mergeCartLines,
  normalizeCart,
  toCartRequestItem,
  CART_MAX_DISTINCT_ITEMS,
  CART_MAX_QUANTITY_PER_LINE,
  type CartLineInput,
  type CartSnapshot,
} from "../src/shared/cart";
import type {
  BundleComponent,
  ProductDetailResponse,
  StoreProduct,
  StoreProductDetail,
  StoreProductVariant,
} from "../src/shared/dto";

let passed = 0;
let failed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    console.log(`  PASS  ${name}`);
  } else {
    failed += 1;
    const message = detail === undefined ? "" : ` -> ${JSON.stringify(detail).slice(0, 500)}`;
    failures.push(name + message);
    console.log(`  FAIL  ${name}${message}`);
  }
}

function equal(name: string, actual: unknown, expected: unknown): void {
  check(name, JSON.stringify(actual) === JSON.stringify(expected), { actual, expected });
}

const baseProduct: StoreProduct = {
  id: 10,
  name: "Felt Desk Mat",
  slug: "felt-desk-mat",
  description: "A mat.",
  imageUrl: "/images/mat.webp",
  priceCentavos: 50000,
  stock: 20,
  inStock: true,
  categoryId: 1,
  categoryName: "Desk",
  categorySlug: "desk",
  ratingAverage: 0,
  reviewCount: 0,
  soldCount: 0,
  isBundle: false,
  hasVariants: false,
};

function makeProduct(overrides: Partial<StoreProductDetail> = {}): StoreProductDetail {
  return {
    ...baseProduct,
    images: [],
    reviews: { summary: { count: 0, average: 0, distribution: [0, 0, 0, 0, 0] }, items: [] },
    variants: [],
    bundleItems: [],
    ...overrides,
  };
}

function makeVariant(overrides: Partial<StoreProductVariant> = {}): StoreProductVariant {
  return {
    id: 7,
    productId: 10,
    name: "Charcoal",
    finish: "Matte",
    color: "Charcoal",
    material: "Wool felt",
    sku: "MAT-CHAR",
    priceCentavos: 62000,
    stock: 4,
    inStock: true,
    imageUrl: "/images/mat-charcoal.webp",
    isActive: true,
    position: 0,
    ...overrides,
  };
}

function makeComponent(overrides: Partial<BundleComponent> = {}): BundleComponent {
  return {
    productId: 20,
    name: "Pen",
    slug: "pen",
    imageUrl: "/images/pen.webp",
    priceCentavos: 10000,
    quantity: 1,
    stock: 5,
    inStock: true,
    ...overrides,
  };
}

const simpleProduct = makeProduct();
const variant = makeVariant();
const variantProduct = makeProduct({
  hasVariants: true,
  variants: [variant],
  stock: 20,
  priceCentavos: 62000,
});
const bundleProduct = makeProduct({
  id: 11,
  name: "Writer's Desk Set",
  slug: "writers-desk-set",
  priceCentavos: 74900,
  stock: 10,
  isBundle: true,
  hasVariants: false,
  bundleItems: [makeComponent(), makeComponent({ productId: 21, name: "Notebook", slug: "notebook" })],
});

const simpleLine: CartSnapshot = cartLineFromProduct(simpleProduct);
const variantLine: CartSnapshot = cartLineFromProduct(variantProduct, variant);

console.log("\nLimits and keys");
check("limits come from order-rules", CART_MAX_DISTINCT_ITEMS === 50 && CART_MAX_QUANTITY_PER_LINE === 99, {
  CART_MAX_DISTINCT_ITEMS,
  CART_MAX_QUANTITY_PER_LINE,
});
equal("cartLineKey simple/null variant", cartLineKey({ productId: 10, variantId: null }), "10:");
equal(
  "cartLineKey undefined variant matches null",
  cartLineKey({ productId: 10 }),
  cartLineKey({ productId: 10, variantId: null }),
);
equal("cartLineKey with variant", cartLineKey({ productId: 10, variantId: 7 }), "10:7");
check(
  "different variants of one product have different keys",
  cartLineKey({ productId: 10, variantId: 7 }) !== cartLineKey({ productId: 10, variantId: 8 }),
);
equal("cartSignature serializes key, quantity and price", cartSignature([simpleLine]), "10::1:50000");
equal("cartSignature serializes variant key", cartSignature([variantLine]), "10:7:1:62000");
equal(
  "cartSignature concatenates lines in order",
  cartSignature([simpleLine, variantLine]),
  "10::1:50000|10:7:1:62000",
);
equal("cartSignature empty cart", cartSignature([]), "");
check("cartSignature stable for equivalent lines", cartSignature([{ ...simpleLine }]) === cartSignature([simpleLine]));
check(
  "cartSignature changes with quantity",
  cartSignature([{ ...simpleLine, quantity: 2 }]) !== cartSignature([simpleLine]),
);
check(
  "cartSignature changes with price",
  cartSignature([{ ...simpleLine, priceCentavos: 50001 }]) !== cartSignature([simpleLine]),
);
check(
  "cartSignature changes with variant",
  cartSignature([{ ...simpleLine, variantId: 7 }]) !== cartSignature([simpleLine]),
);
equal("clampQuantity defaults to per-line max", clampQuantity(250), 99);
equal("clampQuantity honours lower stock cap", clampQuantity(10, 3), 3);
equal("clampQuantity repairs non-finite input", clampQuantity(Number.NaN), 1);

console.log("\ncartLineFromProduct");
equal("simple snapshot", simpleLine, {
  productId: 10,
  variantId: null,
  variantName: null,
  slug: "felt-desk-mat",
  name: "Felt Desk Mat",
  imageUrl: "/images/mat.webp",
  priceCentavos: 50000,
  quantity: 1,
});
equal("variant snapshot", variantLine, {
  productId: 10,
  variantId: 7,
  variantName: "Charcoal",
  slug: "felt-desk-mat",
  name: "Felt Desk Mat",
  imageUrl: "/images/mat-charcoal.webp",
  priceCentavos: 62000,
  quantity: 1,
});
const variantNoImageLine = cartLineFromProduct(variantProduct, makeVariant({ imageUrl: null }));
equal("variant without image falls back to product image", variantNoImageLine.imageUrl, "/images/mat.webp");
const bundleLine = cartLineFromProduct(bundleProduct);
equal("bundle snapshot carries component count", bundleLine, {
  productId: 11,
  variantId: null,
  variantName: null,
  slug: "writers-desk-set",
  name: "Writer's Desk Set",
  imageUrl: "/images/mat.webp",
  priceCentavos: 74900,
  quantity: 1,
  bundleItemCount: 2,
});

console.log("\nAdd, merge, clamp, full, unavailable, invalid");
const first = addCartItem([], simpleLine, 2);
check("first add succeeds", first.result.status === "added", first.result);
equal(
  "first add quantities",
  {
    requested: first.result.requestedQuantity,
    previous: first.result.previousQuantity,
    added: first.result.addedQuantity,
    quantity: first.result.quantity,
    maxQuantity: first.result.maxQuantity,
    distinct: first.result.distinctItemCount,
  },
  { requested: 2, previous: 0, added: 2, quantity: 2, maxQuantity: 99, distinct: 1 },
);
equal("first add writes one line", first.items.length === 1 && first.items[0]?.quantity, 2);

const second = addCartItem(first.items, { ...simpleLine, name: "Felt Desk Mat (updated)" }, 3);
check(
  "duplicate add merges into same line",
  second.items.length === 1 && second.result.status === "added",
  second.result,
);
equal(
  "merge quantities",
  {
    previous: second.result.previousQuantity,
    added: second.result.addedQuantity,
    quantity: second.result.quantity,
  },
  { previous: 2, added: 3, quantity: 5 },
);
equal("merge refreshes snapshot metadata", second.items[0]?.name, "Felt Desk Mat (updated)");

const withVariant = addCartItem(second.items, variantLine, 1);
check(
  "variant line merges separately from simple line",
  withVariant.items.length === 2 && withVariant.result.distinctItemCount === 2,
);

const clampedMax = addCartItem([], simpleLine, 150);
equal(
  "over per-line max clamps",
  {
    status: clampedMax.result.status,
    reason: clampedMax.result.reason,
    requested: clampedMax.result.requestedQuantity,
    added: clampedMax.result.addedQuantity,
    quantity: clampedMax.result.quantity,
    maxQuantity: clampedMax.result.maxQuantity,
  },
  {
    status: "clamped",
    reason: "max_quantity",
    requested: 150,
    added: 99,
    quantity: 99,
    maxQuantity: 99,
  },
);
const atMax = addCartItem(clampedMax.items, simpleLine, 1);
check(
  "adding at per-line max reports clamped with zero delta",
  atMax.result.status === "clamped" && atMax.result.addedQuantity === 0 && atMax.result.quantity === 99,
  atMax.result,
);
check("clamped zero-delta add leaves items untouched", atMax.items === clampedMax.items);

const stockCapped = addCartItem([], simpleLine, 5, { stock: 3 });
equal(
  "stock cap clamps to available stock",
  {
    status: stockCapped.result.status,
    reason: stockCapped.result.reason,
    added: stockCapped.result.addedQuantity,
    quantity: stockCapped.result.quantity,
    maxQuantity: stockCapped.result.maxQuantity,
  },
  { status: "clamped", reason: "stock", added: 3, quantity: 3, maxQuantity: 3 },
);
const stockExhausted = addCartItem(stockCapped.items, simpleLine, 2, { stock: 3 });
check(
  "adding beyond supplied stock reports clamped and adds nothing",
  stockExhausted.result.status === "clamped" &&
    stockExhausted.result.reason === "stock" &&
    stockExhausted.result.addedQuantity === 0 &&
    stockExhausted.result.quantity === 3 &&
    stockExhausted.items === stockCapped.items,
  stockExhausted.result,
);
const stockPartial = addCartItem(stockCapped.items, simpleLine, 10, { stock: 10 });
equal(
  "stock cap allows remaining capacity",
  {
    previous: stockPartial.result.previousQuantity,
    added: stockPartial.result.addedQuantity,
    quantity: stockPartial.result.quantity,
    maxQuantity: stockPartial.result.maxQuantity,
  },
  { previous: 3, added: 7, quantity: 10, maxQuantity: 10 },
);
const stockDroppedItems: CartSnapshot[] = [{ ...simpleLine, quantity: 5 }];
const stockDropped = addCartItem(stockDroppedItems, simpleLine, 1, { stock: 2 });
check(
  "stock cap never lowers an existing line",
  stockDropped.result.status === "clamped" &&
    stockDropped.result.addedQuantity === 0 &&
    stockDropped.result.quantity === 5 &&
    stockDropped.items === stockDroppedItems &&
    stockDropped.items[0]?.quantity === 5,
  stockDropped.result,
);
const stockLarge = addCartItem([], simpleLine, 150, { stock: 200 });
check(
  "per-line max still wins when stock is higher",
  stockLarge.result.status === "clamped" &&
    stockLarge.result.reason === "max_quantity" &&
    stockLarge.result.addedQuantity === 99,
  stockLarge.result,
);

const emptyCart: CartSnapshot[] = [];
const unavailable = addCartItem(emptyCart, simpleLine, 1, { stock: 0 });
check(
  "zero stock add is unavailable",
  unavailable.result.status === "unavailable" &&
    unavailable.result.reason === "out_of_stock" &&
    unavailable.result.addedQuantity === 0 &&
    unavailable.result.maxQuantity === 0 &&
    unavailable.items === emptyCart,
  unavailable.result,
);
const negativeStock = addCartItem(emptyCart, simpleLine, 1, { stock: -4 });
check("negative stock add is unavailable", negativeStock.result.status === "unavailable", negativeStock.result);
const invalidStock = addCartItem(emptyCart, simpleLine, 1, { stock: Number.NaN });
check(
  "non-finite stock is invalid",
  invalidStock.result.status === "invalid" && invalidStock.result.reason === "invalid_stock",
  invalidStock.result,
);
const invalidQuantity = addCartItem(emptyCart, simpleLine, 0);
check(
  "zero quantity is invalid",
  invalidQuantity.result.status === "invalid" &&
    invalidQuantity.result.reason === "invalid_quantity" &&
    invalidQuantity.items === emptyCart,
  invalidQuantity.result,
);
const invalidNaN = addCartItem(emptyCart, simpleLine, Number.NaN);
check(
  "NaN quantity is invalid",
  invalidNaN.result.status === "invalid" && invalidNaN.result.reason === "invalid_quantity",
  invalidNaN.result,
);
const badItem: CartLineInput = { ...simpleLine, priceCentavos: Number.NaN };
const invalidItem = addCartItem(emptyCart, badItem, 1);
check(
  "invalid item fields are invalid",
  invalidItem.result.status === "invalid" &&
    invalidItem.result.reason === "invalid_item" &&
    invalidItem.result.lineKey === null,
  invalidItem.result,
);

let fullCart: CartSnapshot[] = [];
for (let index = 1; index <= CART_MAX_DISTINCT_ITEMS; index += 1) {
  fullCart = addCartItem(fullCart, { ...simpleLine, productId: index }, 1).items;
}
check("cart fills to MAX_DISTINCT_ITEMS", fullCart.length === CART_MAX_DISTINCT_ITEMS, fullCart.length);
const fullAdd = addCartItem(fullCart, { ...simpleLine, productId: 999 }, 1);
check(
  "new line at MAX_DISTINCT_ITEMS returns full instead of silently no-oping",
  fullAdd.result.status === "full" &&
    fullAdd.result.reason === "max_distinct_items" &&
    fullAdd.result.addedQuantity === 0 &&
    fullAdd.result.distinctItemCount === CART_MAX_DISTINCT_ITEMS &&
    fullAdd.items === fullCart,
  fullAdd.result,
);
const fullExistingAdd = addCartItem(fullCart, { ...simpleLine, productId: 1 }, 1);
check(
  "existing line can still grow when distinct cart is full",
  fullExistingAdd.result.status === "added" &&
    fullExistingAdd.result.quantity === 2 &&
    fullExistingAdd.items.length === CART_MAX_DISTINCT_ITEMS,
  fullExistingAdd.result,
);

console.log("\nRequest item mapping");
const requestSimple = toCartRequestItem({ ...simpleLine, quantity: 2 });
equal("simple request item omits variantId and carries seen price", requestSimple, {
  productId: 10,
  quantity: 2,
  seenPriceCentavos: 50000,
});
check("simple request item has no variantId key", !("variantId" in requestSimple));
equal("variant request item includes variantId", toCartRequestItem({ ...variantLine, quantity: 1 }), {
  productId: 10,
  variantId: 7,
  quantity: 1,
  seenPriceCentavos: 62000,
});

console.log("\nProduct purchase state");
const variantDetailResponse: ProductDetailResponse = {
  product: variantProduct,
  images: [],
  related: [],
};
equal("ProductDetailResponse is shared from dto", variantDetailResponse.product.id, 10);
const chooseOption = getProductPurchaseState(variantDetailResponse.product, null);
equal(
  "variant product without option requires a choice",
  {
    available: chooseOption.available,
    canAdd: chooseOption.canAdd,
    reason: chooseOption.reason,
    priceCentavos: chooseOption.priceCentavos,
    stock: chooseOption.stock,
    maxQuantity: chooseOption.maxQuantity,
  },
  {
    available: false,
    canAdd: false,
    reason: "choose_option",
    priceCentavos: 62000,
    stock: 20,
    maxQuantity: 20,
  },
);
const variantAvailable = getProductPurchaseState(variantProduct, variant);
equal(
  "available variant exposes its own price, stock and cap",
  {
    available: variantAvailable.available,
    canAdd: variantAvailable.canAdd,
    reason: variantAvailable.reason,
    priceCentavos: variantAvailable.priceCentavos,
    stock: variantAvailable.stock,
    maxQuantity: variantAvailable.maxQuantity,
  },
  {
    available: true,
    canAdd: true,
    reason: null,
    priceCentavos: 62000,
    stock: 4,
    maxQuantity: 4,
  },
);
const variantOut = getProductPurchaseState(variantProduct, makeVariant({ stock: 0, inStock: false }));
check(
  "zero-stock variant is out_of_stock",
  !variantOut.available && !variantOut.canAdd && variantOut.reason === "out_of_stock" && variantOut.maxQuantity === 1,
  variantOut,
);
const variantInactive = getProductPurchaseState(variantProduct, makeVariant({ isActive: false, stock: 8 }));
check(
  "inactive variant is variant_unavailable",
  !variantInactive.available && variantInactive.reason === "variant_unavailable" && variantInactive.stock === 8,
  variantInactive,
);
const simpleAvailable = getProductPurchaseState(makeProduct({ stock: 120 }));
equal(
  "simple product caps maxQuantity at 99",
  {
    available: simpleAvailable.available,
    canAdd: simpleAvailable.canAdd,
    reason: simpleAvailable.reason,
    priceCentavos: simpleAvailable.priceCentavos,
    stock: simpleAvailable.stock,
    maxQuantity: simpleAvailable.maxQuantity,
  },
  {
    available: true,
    canAdd: true,
    reason: null,
    priceCentavos: 50000,
    stock: 120,
    maxQuantity: 99,
  },
);
const simpleOut = getProductPurchaseState(makeProduct({ stock: 0, inStock: false }));
check(
  "zero-stock simple product is out_of_stock",
  !simpleOut.available && simpleOut.reason === "out_of_stock" && simpleOut.stock === 0,
  simpleOut,
);
const simpleInactiveStock = getProductPurchaseState(makeProduct({ stock: 5, inStock: false }));
check(
  "simple product not in stock is out_of_stock",
  !simpleInactiveStock.available && simpleInactiveStock.reason === "out_of_stock",
  simpleInactiveStock,
);

const bundleAvailable = getProductPurchaseState(
  makeProduct({
    ...bundleProduct,
    stock: 10,
    inStock: true,
    bundleItems: [
      makeComponent({ quantity: 2, stock: 5, inStock: true }),
      makeComponent({ productId: 21, quantity: 1, stock: 3, inStock: true }),
    ],
  }),
);
equal(
  "bundle derives effective stock from component quantities",
  {
    available: bundleAvailable.available,
    canAdd: bundleAvailable.canAdd,
    reason: bundleAvailable.reason,
    priceCentavos: bundleAvailable.priceCentavos,
    stock: bundleAvailable.stock,
    maxQuantity: bundleAvailable.maxQuantity,
  },
  {
    available: true,
    canAdd: true,
    reason: null,
    priceCentavos: 74900,
    stock: 2,
    maxQuantity: 2,
  },
);
const bundleInactiveComponent = getProductPurchaseState(
  makeProduct({
    ...bundleProduct,
    bundleItems: [makeComponent({ inStock: false, stock: 5, quantity: 1 })],
  }),
);
check(
  "bundle with inactive component is bundle_unavailable",
  !bundleInactiveComponent.available &&
    bundleInactiveComponent.reason === "bundle_unavailable" &&
    bundleInactiveComponent.stock === 0,
  bundleInactiveComponent,
);
const bundleShortComponent = getProductPurchaseState(
  makeProduct({
    ...bundleProduct,
    bundleItems: [makeComponent({ inStock: true, stock: 1, quantity: 2 })],
  }),
);
check(
  "bundle with too little component stock is bundle_unavailable",
  !bundleShortComponent.available &&
    bundleShortComponent.reason === "bundle_unavailable" &&
    bundleShortComponent.stock === 0,
  bundleShortComponent,
);
const bundleNotInStock = getProductPurchaseState(makeProduct({ ...bundleProduct, inStock: false }));
check(
  "bundle not in stock is bundle_unavailable",
  !bundleNotInStock.available && bundleNotInStock.reason === "bundle_unavailable",
  bundleNotInStock,
);
const bundleEmpty = getProductPurchaseState(makeProduct({ ...bundleProduct, bundleItems: [] }));
check(
  "bundle with no components is bundle_unavailable",
  !bundleEmpty.available && bundleEmpty.reason === "bundle_unavailable" && bundleEmpty.stock === 0,
  bundleEmpty,
);

console.log("\nNormalize");
const legacy = normalizeCart(
  JSON.stringify([
    { productId: 1, slug: "a", name: "A", priceCentavos: 100, quantity: 2 },
    {
      productId: 1,
      variantId: null,
      variantName: "   ",
      slug: "a",
      name: "A",
      imageUrl: "/a.webp",
      priceCentavos: 100,
      quantity: 3,
    },
    { productId: 2, variantId: 7, variantName: "Blue", slug: "b", name: "B", priceCentavos: 200, quantity: 120 },
    { productId: 3, slug: "c", name: "C", priceCentavos: 0, quantity: 1, bundleItemCount: 4 },
    null,
    { productId: 4, slug: "d", name: "D", priceCentavos: Number.NaN, quantity: 1 },
    { productId: 5, slug: "e", name: "E", priceCentavos: 100, quantity: 0 },
  ]),
);
equal("normalize drops invalid entries, merges legacy duplicates and clamps", legacy, [
  {
    productId: 1,
    variantId: null,
    variantName: null,
    slug: "a",
    name: "A",
    imageUrl: "",
    priceCentavos: 100,
    quantity: 5,
  },
  {
    productId: 2,
    variantId: 7,
    variantName: "Blue",
    slug: "b",
    name: "B",
    imageUrl: "",
    priceCentavos: 200,
    quantity: 99,
  },
  {
    productId: 3,
    variantId: null,
    variantName: null,
    slug: "c",
    name: "C",
    imageUrl: "",
    priceCentavos: 0,
    quantity: 1,
    bundleItemCount: 4,
  },
]);
equal("normalize rejects malformed JSON", normalizeCart("{not json"), []);
equal("normalize rejects non-array payloads", normalizeCart({ items: [] }), []);
const duplicateClamp = mergeCartLines([
  { ...simpleLine, quantity: 60 },
  { ...simpleLine, quantity: 60 },
]);
check(
  "merge clamps duplicate totals to per-line max",
  duplicateClamp.length === 1 && duplicateClamp[0]?.quantity === 99,
  duplicateClamp,
);
const overDistinct = normalizeCart(
  Array.from({ length: CART_MAX_DISTINCT_ITEMS + 3 }, (_, index) => ({
    ...simpleLine,
    productId: index + 1,
    quantity: 1,
  })),
);
check(
  "normalize limits distinct lines to CART_MAX_DISTINCT_ITEMS",
  overDistinct.length === CART_MAX_DISTINCT_ITEMS,
  overDistinct.length,
);
check("normalize also accepts an already parsed array", normalizeCart([{ ...simpleLine, quantity: 1 }]).length === 1);

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) {
  console.log("Failures:");
  for (const failure of failures) {
    console.log(" - " + failure);
  }
  process.exitCode = 1;
}
