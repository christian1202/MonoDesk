import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import type { ProductDetailResponse, ProductReviews, StoreProductImage } from "../../../shared/dto";
import { COUNTRIES } from "../../../shared/countries";
import { LOW_STOCK_THRESHOLD } from "../../../shared/order-rules";
import { ProductCard } from "../../components/ProductCard";
import { ProductImage } from "../../components/ProductImage";
import { ProductReviewsSection } from "../../components/ProductReviewsSection";
import { QuantityStepper } from "../../components/QuantityStepper";
import { StarRating } from "../../components/StarRating";
import { Alert, Button, EmptyState, ErrorNotice, Eyebrow, Skeleton } from "../../components/ui";
import { api, ApiError, invalidateStoreCachePath, readStoreCache } from "../../lib/api";
import {
  cartLineFromProduct,
  getProductPurchaseState,
  useCart,
  type CartAddResult,
  type ProductPurchaseReason,
} from "../../lib/cart";
import { describeCartAddResult } from "../../lib/cart-feedback";
import { formatCentavos, pluralise } from "../../lib/format";

function purchaseButtonLabel(reason: ProductPurchaseReason | null): string {
  switch (reason) {
    case "choose_option":
      return "Choose an option";
    case "out_of_stock":
      return "Out of stock";
    case "bundle_unavailable":
      return "Bundle unavailable";
    case "variant_unavailable":
      return "Option unavailable";
    case "inactive":
      return "Unavailable";
    default:
      return "Add to cart";
  }
}

export function ProductPage() {
  const { slug = "" } = useParams();
  // Keying by slug remounts the detail view (and its cache read) on navigation.
  return <ProductDetail key={slug} slug={slug} />;
}

function ProductDetail({ slug }: { slug: string }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedVariant = searchParams.get("variant");
  const { add } = useCart();
  const requestPath = "/api/store/products/" + encodeURIComponent(slug);
  const [loaded, setLoaded] = useState<{ slug: string; data: ProductDetailResponse } | null>(() => {
    const cached = readStoreCache<ProductDetailResponse>(requestPath);
    return cached ? { slug, data: cached } : null;
  });
  const data = loaded && loaded.slug === slug ? loaded.data : null;
  const [error, setError] = useState<unknown>(null);
  const [notFound, setNotFound] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);
  const [addResult, setAddResult] = useState<CartAddResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [activeImage, setActiveImage] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    setNotFound(false);
    setQuantity(1);
    setSelectedVariantId(null);
    setAddResult(null);
    setActiveImage(0);
    api<ProductDetailResponse>(requestPath, {
      signal: controller.signal,
    })
      .then((body) => setLoaded({ slug, data: body }))
      .catch((reason: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setLoaded((current) => (current && current.slug === slug ? null : current));
        if (reason instanceof ApiError && reason.status === 404) {
          setNotFound(true);
        } else {
          setError(reason);
        }
      });
    return () => controller.abort();
  }, [requestPath, slug, attempt]);

  // Deep links such as /products/slug?variant=12 select the option once the detail arrives.
  useEffect(() => {
    if (!data || !data.product.hasVariants) {
      setSelectedVariantId(null);
      return;
    }
    const parsed = requestedVariant === null ? Number.NaN : Number(requestedVariant);
    const match = data.product.variants.find((variant) => variant.id === parsed) ?? null;
    setSelectedVariantId(match ? match.id : null);
  }, [data, requestedVariant]);

  const chooseVariant = useCallback(
    (variantId: number) => {
      setSelectedVariantId(variantId);
      setQuantity(1);
      setAddResult(null);
      setActiveImage(0);
      const next = new URLSearchParams(searchParams);
      next.set("variant", String(variantId));
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  function handleReviewsPublished(nextReviews: ProductReviews) {
    invalidateStoreCachePath(requestPath);
    setLoaded((current) => {
      if (!current || current.slug !== slug) {
        return current;
      }
      return {
        slug,
        data: {
          ...current.data,
          product: {
            ...current.data.product,
            reviews: nextReviews,
            ratingAverage: nextReviews.summary.average,
            reviewCount: nextReviews.summary.count,
          },
        },
      };
    });
  }

  const addToCart = useCallback(() => {
    if (!data) {
      return;
    }
    const product = data.product;
    const variant = product.hasVariants
      ? (product.variants.find((entry) => entry.id === selectedVariantId) ?? null)
      : null;
    const purchase = getProductPurchaseState(product, variant);
    if (!purchase.canAdd) {
      return;
    }
    const result = add(cartLineFromProduct(product, variant), quantity, { stock: purchase.stock });
    setAddResult(result);
  }, [add, data, quantity, selectedVariantId]);

  useEffect(() => {
    if (!addResult) {
      return;
    }
    const timer = window.setTimeout(() => setAddResult(null), 6000);
    return () => window.clearTimeout(timer);
  }, [addResult]);

  if (notFound) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6">
        <EmptyState
          title="That product is no longer on the shelf"
          description="It may have been retired or renamed. The rest of the collection is still here."
          action={
            <Link to="/products">
              <Button>Browse the collection</Button>
            </Link>
          }
        />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6">
        <ErrorNotice error={error} onRetry={() => setAttempt((value) => value + 1)} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto grid grid-cols-1 max-w-[1200px] gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2">
        <Skeleton className="aspect-[4/3] w-full" />
        <div className="space-y-4">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-10 w-3/4" />
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }

  const { product: item, related } = data;
  const variants = item.hasVariants ? item.variants : [];
  const selectedVariant = variants.find((variant) => variant.id === selectedVariantId) ?? null;
  const purchase = getProductPurchaseState(item, selectedVariant);
  const bundleAvailable = !item.isBundle || purchase.available;
  const effectivePrice = purchase.priceCentavos;
  const effectiveStock = purchase.stock;
  const effectiveInStock = purchase.available;
  const maxQuantity = purchase.maxQuantity;
  const addFeedback = addResult ? describeCartAddResult(addResult) : null;
  const baseGallery: StoreProductImage[] =
    data.images.length > 0 ? data.images : [{ url: item.imageUrl, alt: item.name }];
  const variantImageUrl = selectedVariant?.imageUrl ?? null;
  const gallery: StoreProductImage[] =
    variantImageUrl && !baseGallery.some((image) => image.url === variantImageUrl)
      ? [{ url: variantImageUrl, alt: item.name + " – " + (selectedVariant?.name ?? "") }, ...baseGallery]
      : baseGallery;
  const activeIndex = Math.min(activeImage, gallery.length - 1);
  const active = gallery[activeIndex] ?? { url: item.imageUrl, alt: item.name };
  const bundleValueCentavos = item.bundleItems.reduce(
    (total, component) => total + component.priceCentavos * component.quantity,
    0,
  );
  const bundleSavingsCentavos =
    item.isBundle && bundleValueCentavos > item.priceCentavos ? bundleValueCentavos - item.priceCentavos : 0;
  const bundlePieceCount = item.bundleItems.reduce((total, component) => total + component.quantity, 0);
  const hasSelectedAttributes = Boolean(
    selectedVariant &&
    (selectedVariant.finish || selectedVariant.color || selectedVariant.material || selectedVariant.sku),
  );
  const reviewResetKey = slug + ":" + attempt;

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6">
      <nav aria-label="Breadcrumb" className="mb-8 flex flex-wrap items-center gap-2 text-xs text-muted">
        <Link to="/" className="hover:text-ink">
          Home
        </Link>
        <span aria-hidden="true">/</span>
        <Link to="/products" className="hover:text-ink">
          Shop
        </Link>
        <span aria-hidden="true">/</span>
        <Link to={"/products?category=" + item.categorySlug} className="hover:text-ink">
          {item.categoryName}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-ink">{item.name}</span>
      </nav>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <div className="overflow-hidden rounded-surface border border-line bg-paper-deep">
            <ProductImage
              key={active.url}
              src={active.url}
              alt={active.alt}
              loading="eager"
              fetchPriority="high"
              sizes="(min-width: 1024px) 640px, calc(100vw - 32px)"
              className="aspect-[4/3] w-full object-cover"
            />
          </div>

          {gallery.length > 1 ? (
            <div
              className="mt-3 flex gap-2 overflow-x-auto pb-1"
              role="group"
              aria-label="Product photographs"
              onKeyDown={(event) => {
                if (event.key === "ArrowRight") {
                  setActiveImage((index) => (index + 1) % gallery.length);
                } else if (event.key === "ArrowLeft") {
                  setActiveImage((index) => (index - 1 + gallery.length) % gallery.length);
                }
              }}
            >
              {gallery.map((image, index) => (
                <button
                  key={image.url}
                  type="button"
                  onClick={() => setActiveImage(index)}
                  aria-label={"View " + (index + 1) + ": " + image.alt}
                  aria-pressed={index === activeIndex}
                  className={
                    "shrink-0 overflow-hidden rounded-surface border bg-paper-deep " +
                    (index === activeIndex ? "border-ink" : "border-line hover:border-line-strong")
                  }
                >
                  <ProductImage
                    src={image.url}
                    alt=""
                    width={160}
                    height={120}
                    loading="lazy"
                    sizes="96px"
                    className="h-16 w-20 object-cover sm:h-20 sm:w-24"
                  />
                </button>
              ))}
            </div>
          ) : null}

          <p className="mt-3 flex items-center justify-between gap-4 text-xs text-muted">
            <span>Product render from our studio artwork. Colour varies slightly with the material.</span>
            {gallery.length > 1 ? (
              <span className="shrink-0 tabular-nums">
                {activeIndex + 1} / {gallery.length}
              </span>
            ) : null}
          </p>
        </div>

        <div className="space-y-6">
          <div className="space-y-3">
            <Eyebrow>{item.categoryName}</Eyebrow>
            <h1 className="text-3xl leading-tight sm:text-4xl">{item.name}</h1>
            <p className="text-xl tabular-nums">
              {item.hasVariants && !selectedVariant ? (
                <span className="text-xs font-normal text-muted">From </span>
              ) : null}
              {formatCentavos(effectivePrice)}
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
              <a href="#reviews" className="inline-flex items-center gap-1.5 hover:text-ink">
                {item.reviewCount > 0 ? (
                  <StarRating value={item.ratingAverage} count={item.reviewCount} />
                ) : (
                  <span className="underline underline-offset-4">No reviews yet</span>
                )}
              </a>
              <span aria-hidden="true">·</span>
              <span>{item.soldCount > 0 ? item.soldCount + " sold" : "New arrival"}</span>
            </div>
            <p className="text-xs uppercase tracking-[0.16em] text-muted">
              {item.hasVariants && !selectedVariant
                ? "Choose an option to check availability"
                : !effectiveInStock
                  ? item.isBundle
                    ? "This bundle is currently unavailable"
                    : item.hasVariants
                      ? "This option is out of stock"
                      : "Currently out of stock"
                  : effectiveStock <= LOW_STOCK_THRESHOLD
                    ? "Only " + effectiveStock + " left in stock"
                    : "In stock, ships in two working days"}
            </p>
          </div>

          <p className="border-t border-line pt-5 text-sm leading-relaxed text-ink-soft">{item.description}</p>

          {variants.length > 0 ? (
            <fieldset className="border-t border-line pt-5">
              <legend className="text-[11px] uppercase tracking-[0.16em] text-muted">
                Choose an option{selectedVariant ? " — " + selectedVariant.name : ""}
              </legend>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {variants.map((variant) => {
                  const unavailable = !variant.inStock || variant.stock <= 0;
                  const selected = variant.id === selectedVariantId;
                  return (
                    <label
                      key={variant.id}
                      className={
                        "flex min-h-11 items-center justify-between gap-3 rounded-control border px-3.5 py-2.5 text-sm transition-colors " +
                        (selected
                          ? "border-ink bg-paper-deep text-ink"
                          : "border-line text-ink-soft hover:border-line-strong") +
                        (unavailable ? " cursor-not-allowed opacity-55" : " cursor-pointer")
                      }
                    >
                      <span className="flex min-w-0 flex-1 items-center gap-2.5">
                        <input
                          type="radio"
                          name="variant"
                          value={variant.id}
                          checked={selected}
                          disabled={unavailable}
                          onChange={() => chooseVariant(variant.id)}
                          className="h-4 w-4 shrink-0 accent-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
                        />
                        <span className="min-w-0">
                          <span className="block truncate">{variant.name}</span>
                          <span className="block text-[11px] text-muted">
                            {unavailable
                              ? "Out of stock"
                              : variant.stock <= LOW_STOCK_THRESHOLD
                                ? "Only " + variant.stock + " left"
                                : "In stock"}
                          </span>
                        </span>
                      </span>
                      <span className="shrink-0 text-sm tabular-nums">{formatCentavos(variant.priceCentavos)}</span>
                    </label>
                  );
                })}
              </div>
              {!selectedVariant ? (
                <p className="mt-2 text-xs text-muted" role="status">
                  Choose an option to see its price and availability.
                </p>
              ) : null}
            </fieldset>
          ) : null}

          {selectedVariant && hasSelectedAttributes ? (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-surface border border-line bg-paper-deep p-4 text-sm sm:grid-cols-4">
              {selectedVariant.finish ? (
                <div>
                  <dt className="text-[11px] uppercase tracking-[0.16em] text-muted">Finish</dt>
                  <dd className="mt-0.5">{selectedVariant.finish}</dd>
                </div>
              ) : null}
              {selectedVariant.color ? (
                <div>
                  <dt className="text-[11px] uppercase tracking-[0.16em] text-muted">Colour</dt>
                  <dd className="mt-0.5">{selectedVariant.color}</dd>
                </div>
              ) : null}
              {selectedVariant.material ? (
                <div>
                  <dt className="text-[11px] uppercase tracking-[0.16em] text-muted">Material</dt>
                  <dd className="mt-0.5">{selectedVariant.material}</dd>
                </div>
              ) : null}
              {selectedVariant.sku ? (
                <div>
                  <dt className="text-[11px] uppercase tracking-[0.16em] text-muted">SKU</dt>
                  <dd className="mt-0.5 font-mono text-xs">{selectedVariant.sku}</dd>
                </div>
              ) : null}
            </dl>
          ) : null}

          {item.isBundle && item.bundleItems.length > 0 ? (
            <section className="border-t border-line pt-5" aria-labelledby="bundle-contents-heading">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h2 id="bundle-contents-heading" className="font-display text-lg">
                  What's inside
                </h2>
                <span className="text-xs text-muted">
                  {pluralise(item.bundleItems.length, "item")} · {pluralise(bundlePieceCount, "piece")}
                </span>
              </div>
              <ul className="mt-3 divide-y divide-line overflow-hidden rounded-surface border border-line">
                {item.bundleItems.map((component) => {
                  const componentAvailable = component.inStock && component.stock >= component.quantity;
                  return (
                    <li key={component.productId} className="flex items-start gap-3 p-3">
                      <ProductImage
                        src={component.imageUrl}
                        alt=""
                        width={80}
                        height={60}
                        loading="lazy"
                        sizes="64px"
                        className="h-14 w-16 shrink-0 rounded-[6px] border border-line bg-paper-deep object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <Link
                          to={"/products/" + component.slug}
                          className="font-display text-sm leading-snug hover:text-accent"
                        >
                          {component.name}
                        </Link>
                        <p className="mt-0.5 text-xs text-muted tabular-nums">
                          Qty {component.quantity} · {formatCentavos(component.priceCentavos)} each
                        </p>
                        <p className={"mt-0.5 text-[11px] " + (componentAvailable ? "text-muted" : "text-danger")}>
                          {!component.inStock || component.stock <= 0
                            ? "Out of stock"
                            : component.stock < component.quantity
                              ? "Only " + component.stock + " available (bundle needs " + component.quantity + ")"
                              : "In stock"}
                        </p>
                      </div>
                      <p className="shrink-0 text-sm tabular-nums">
                        {formatCentavos(component.priceCentavos * component.quantity)}
                      </p>
                    </li>
                  );
                })}
              </ul>
              {bundleSavingsCentavos > 0 ? (
                <p className="mt-3 text-sm text-ink-soft">
                  Components bought separately:{" "}
                  <span className="tabular-nums line-through">{formatCentavos(bundleValueCentavos)}</span> · Save{" "}
                  <span className="font-medium tabular-nums">{formatCentavos(bundleSavingsCentavos)}</span> with the
                  bundle.
                </p>
              ) : null}
              <p className="mt-1 text-xs text-muted">
                {bundleAvailable
                  ? item.stock <= LOW_STOCK_THRESHOLD
                    ? "Only " + item.stock + " bundle" + (item.stock === 1 ? "" : "s") + " left in stock"
                    : "In stock, ships in two working days"
                  : "This bundle cannot be shipped right now because a component is unavailable."}
              </p>
            </section>
          ) : null}

          <div className="space-y-3 border-t border-line pt-5">
            <div className="flex flex-wrap items-center gap-4">
              <QuantityStepper value={quantity} max={maxQuantity} disabled={!purchase.canAdd} onChange={setQuantity} />
              <Button
                size="lg"
                className="flex-1 sm:flex-none sm:px-10"
                disabled={!purchase.canAdd}
                aria-describedby={item.hasVariants && !selectedVariant ? "add-to-cart-hint" : undefined}
                onClick={addToCart}
              >
                {purchaseButtonLabel(purchase.reason)}
              </Button>
            </div>
            {item.hasVariants && !selectedVariant ? (
              <p id="add-to-cart-hint" className="text-xs text-muted" role="status">
                Choose an option above before adding this product to your cart.
              </p>
            ) : null}
            {addResult && addFeedback ? (
              <Alert tone={addFeedback.tone}>
                {addResult.status === "added" ? (
                  <>
                    Added {addResult.addedQuantity} × {item.name}
                    {selectedVariant ? " — " + selectedVariant.name : ""} to your cart.{" "}
                    <Link to="/cart" className="font-medium underline underline-offset-4">
                      View cart
                    </Link>
                  </>
                ) : (
                  <>
                    {addFeedback.message}
                    {addResult.addedQuantity > 0 ? (
                      <>
                        {" "}
                        <Link to="/cart" className="font-medium underline underline-offset-4">
                          View cart
                        </Link>
                      </>
                    ) : null}
                  </>
                )}
              </Alert>
            ) : null}
          </div>

          <dl className="grid grid-cols-1 gap-3 border-t border-line pt-5 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-[11px] uppercase tracking-[0.16em] text-muted">Delivery</dt>
              <dd className="mt-1 text-ink-soft">
                Philippines in 2–5 days · Worldwide in 5–10 days. We ship to {COUNTRIES.length} countries.
              </dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-[0.16em] text-muted">Payment</dt>
              <dd className="mt-1 text-ink-soft">
                Cash on delivery or e-wallet in the Philippines; bank transfer for international orders.
              </dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-[0.16em] text-muted">Returns</dt>
              <dd className="mt-1 text-ink-soft">30 days, unused and in original packaging.</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-[0.16em] text-muted">Care</dt>
              <dd className="mt-1 text-ink-soft">Wipe with a dry cloth. No solvents on walnut.</dd>
            </div>
          </dl>
        </div>
      </div>

      <ProductReviewsSection
        key={slug}
        slug={slug}
        reviews={item.reviews}
        resetKey={reviewResetKey}
        onReviewsPublished={handleReviewsPublished}
      />

      {related.length > 0 ? (
        <section className="mt-20 border-t border-line pt-10">
          <h2 className="text-2xl">Pairs well with</h2>
          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-3">
            {related.map((relatedItem) => (
              <ProductCard
                key={relatedItem.id}
                product={relatedItem}
                onAdd={(next) => add(cartLineFromProduct(next), 1, { stock: next.stock })}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
