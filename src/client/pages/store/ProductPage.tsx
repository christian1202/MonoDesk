import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import type { ProductReview, ProductReviews, StoreProduct, StoreProductDetail, StoreProductImage } from "../../../shared/dto";
import { ProductCard } from "../../components/ProductCard";
import { QuantityStepper } from "../../components/QuantityStepper";
import { StarRating } from "../../components/StarRating";
import {
  Alert,
  Button,
  EmptyState,
  ErrorNotice,
  Eyebrow,
  Field,
  Skeleton,
  cx,
  inputClass,
  textareaClass,
} from "../../components/ui";
import { api, ApiError, fieldErrors } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useCart } from "../../lib/cart";
import { formatCentavos, formatDate, pluralise } from "../../lib/format";

export function ProductPage() {
  const { slug = "" } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedVariant = searchParams.get("variant");
  const { add } = useCart();
  const [data, setData] = useState<{
    product: StoreProductDetail;
    images: StoreProductImage[];
    related: StoreProduct[];
  } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [notFound, setNotFound] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);
  const [added, setAdded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [activeImage, setActiveImage] = useState(0);
  const { user } = useAuth();
  const [reviewForm, setReviewForm] = useState({ authorName: "", rating: 5, title: "", body: "" });
  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const [reviewSuccess, setReviewSuccess] = useState(false);

  useEffect(() => {
    if (user?.name) {
      setReviewForm((current) => (current.authorName ? current : { ...current, authorName: user.name }));
    }
  }, [user]);

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError(null);
    setNotFound(false);
    setQuantity(1);
    setSelectedVariantId(null);
    setAdded(false);
    setActiveImage(0);
    setReviewError(null);
    setReviewSuccess(false);
    api<{
      product: StoreProductDetail;
      images: StoreProductImage[];
      related: StoreProduct[];
    }>("/api/store/products/" + encodeURIComponent(slug), {
      signal: controller.signal,
    })
      .then(setData)
      .catch((reason: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        if (reason instanceof ApiError && reason.status === 404) {
          setNotFound(true);
        } else {
          setError(reason);
        }
      });
    return () => controller.abort();
  }, [slug, attempt]);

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
      setAdded(false);
      setActiveImage(0);
      const next = new URLSearchParams(searchParams);
      next.set("variant", String(variantId));
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reviewing || !data) {
      return;
    }
    setReviewing(true);
    setReviewError(null);
    setReviewSuccess(false);
    try {
      const body = await api<{ review: ProductReview; reviews: ProductReviews }>(
        "/api/store/products/" + encodeURIComponent(slug) + "/reviews",
        {
          method: "POST",
          body: {
            authorName: reviewForm.authorName,
            rating: reviewForm.rating,
            title: reviewForm.title,
            body: reviewForm.body,
          },
        },
      );
      setData((current) =>
        current
          ? {
              ...current,
              product: {
                ...current.product,
                reviews: body.reviews,
                ratingAverage: body.reviews.summary.average,
                reviewCount: body.reviews.summary.count,
              },
            }
          : current,
      );
      setReviewForm((current) => ({ ...current, rating: 5, title: "", body: "" }));
      setReviewSuccess(true);
    } catch (reason: unknown) {
      setReviewError(reason);
    } finally {
      setReviewing(false);
    }
  }

  const addToCart = useCallback(() => {
    if (!data) {
      return;
    }
    const product = data.product;
    const variants = product.hasVariants ? product.variants : [];
    const variant = variants.find((entry) => entry.id === selectedVariantId) ?? null;
    const bundleAvailable =
      !product.isBundle ||
      (product.inStock &&
        product.stock > 0 &&
        product.bundleItems.every((component) => component.inStock && component.stock >= component.quantity));
    const available = product.hasVariants
      ? Boolean(variant && variant.inStock && variant.stock > 0)
      : product.inStock && product.stock > 0 && bundleAvailable;
    // A variant product must never reach the cart without an explicit option.
    if (!available || (product.hasVariants && !variant)) {
      return;
    }
    add(
      {
        productId: product.id,
        variantId: variant?.id ?? null,
        variantName: variant?.name ?? null,
        slug: product.slug,
        name: product.name,
        imageUrl: variant?.imageUrl ?? product.imageUrl,
        priceCentavos: variant?.priceCentavos ?? product.priceCentavos,
        bundleItemCount: product.isBundle ? product.bundleItems.length : undefined,
      },
      quantity,
    );
    setAdded(true);
  }, [add, data, quantity, selectedVariantId]);

  useEffect(() => {
    if (!added) {
      return;
    }
    const timer = window.setTimeout(() => setAdded(false), 4000);
    return () => window.clearTimeout(timer);
  }, [added]);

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
  const bundleAvailable =
    !item.isBundle ||
    (item.inStock &&
      item.stock > 0 &&
      item.bundleItems.every((component) => component.inStock && component.stock >= component.quantity));
  const effectivePrice = selectedVariant ? selectedVariant.priceCentavos : item.priceCentavos;
  const effectiveStock = selectedVariant ? selectedVariant.stock : item.stock;
  const effectiveInStock = item.hasVariants
    ? Boolean(selectedVariant && selectedVariant.inStock && selectedVariant.stock > 0)
    : item.inStock && bundleAvailable && item.stock > 0;
  const maxQuantity = Math.min(99, Math.max(1, effectiveStock));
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
  const reviews = item.reviews;
  const reviewFieldErrors = fieldErrors(reviewError);
  const distributionMax = Math.max(1, ...reviews.summary.distribution);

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
            <img
              key={active.url}
              src={active.url}
              alt={active.alt}
              width={1200}
              height={900}
              fetchPriority="high"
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
                    (index === activeIndex
                      ? "border-ink"
                      : "border-line hover:border-line-strong")
                  }
                >
                  <img
                    src={image.url}
                    alt=""
                    width={160}
                    height={120}
                    loading="lazy"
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
                  : effectiveStock <= 5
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
                              : variant.stock <= 5
                                ? "Only " + variant.stock + " left"
                                : "In stock"}
                          </span>
                        </span>
                      </span>
                      <span className="shrink-0 text-sm tabular-nums">
                        {formatCentavos(variant.priceCentavos)}
                      </span>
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
                      <img
                        src={component.imageUrl}
                        alt=""
                        width={80}
                        height={60}
                        loading="lazy"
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
                  ? item.stock <= 5
                    ? "Only " + item.stock + " bundle" + (item.stock === 1 ? "" : "s") + " left in stock"
                    : "In stock, ships in two working days"
                  : "This bundle cannot be shipped right now because a component is unavailable."}
              </p>
            </section>
          ) : null}

          <div className="space-y-3 border-t border-line pt-5">
            <div className="flex flex-wrap items-center gap-4">
              <QuantityStepper
                value={quantity}
                max={maxQuantity}
                disabled={!effectiveInStock}
                onChange={setQuantity}
              />
              <Button
                size="lg"
                className="flex-1 sm:flex-none sm:px-10"
                disabled={!effectiveInStock}
                onClick={addToCart}
              >
                {effectiveInStock || (item.hasVariants && !selectedVariant)
                  ? "Add to cart"
                  : item.isBundle
                    ? "Bundle unavailable"
                    : "Out of stock"}
              </Button>
            </div>
            {item.hasVariants && !selectedVariant ? (
              <p className="text-xs text-muted" role="status">
                Choose an option above before adding this product to your cart.
              </p>
            ) : null}
            {added ? (
              <Alert tone="success">
                Added {quantity} × {item.name}
                {selectedVariant ? " — " + selectedVariant.name : ""} to your cart.{" "}
                <Link to="/cart" className="font-medium underline underline-offset-4">
                  View cart
                </Link>
              </Alert>
            ) : null}
          </div>

          <dl className="grid grid-cols-1 gap-3 border-t border-line pt-5 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-[11px] uppercase tracking-[0.16em] text-muted">Delivery</dt>
              <dd className="mt-1 text-ink-soft">
                Philippines in 2–5 days · Worldwide in 5–10 days. We ship to 61 countries.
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

      <section id="reviews" className="mt-20 border-t border-line pt-10">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14">
          <div>
            <Eyebrow>Reviews</Eyebrow>
            <h2 className="mt-2 text-2xl sm:text-3xl">What owners say</h2>

            <div className="mt-5 flex items-end gap-4">
              <p className="font-display text-5xl leading-none tabular-nums">
                {reviews.summary.count > 0 ? reviews.summary.average.toFixed(1) : "—"}
              </p>
              <div className="pb-1">
                <StarRating value={reviews.summary.average} count={reviews.summary.count} size="md" />
                <p className="mt-1 text-xs text-muted">{pluralise(reviews.summary.count, "review")}</p>
              </div>
            </div>

            <dl className="mt-6 space-y-2">
              {[5, 4, 3, 2, 1].map((star) => {
                const amount = reviews.summary.distribution[star - 1] ?? 0;
                return (
                  <div key={star} className="flex items-center gap-3 text-xs text-muted">
                    <dt className="w-14 shrink-0 tabular-nums">{star} star</dt>
                    <dd className="flex flex-1 items-center gap-3">
                      <span className="h-1.5 flex-1 overflow-hidden rounded-pill bg-paper-deep" aria-hidden="true">
                        <span
                          className="block h-full rounded-pill bg-accent"
                          style={{ width: Math.round((amount / distributionMax) * 100) + "%" }}
                        />
                      </span>
                      <span className="w-8 text-right tabular-nums">{amount}</span>
                    </dd>
                  </div>
                );
              })}
            </dl>

            <p className="mt-4 text-xs leading-relaxed text-muted">
              Seeded reviews on this demo store are fictional examples. Reviews written here are published right
              away and can be removed by the store team.
            </p>

            <form onSubmit={submitReview} className="mt-6 space-y-4 border-t border-line pt-6" noValidate>
              <h3 className="text-lg">Write a review</h3>
              {reviewError ? <ErrorNotice error={reviewError} /> : null}
              {reviewSuccess ? (
                <Alert tone="success">Thank you. Your review is now on the page.</Alert>
              ) : null}

              <fieldset>
                <legend className="mb-2 flex items-center gap-1 text-[13px] font-medium text-ink-soft">
                  Your rating
                  <span className="text-accent">*</span>
                </legend>
                <div className="flex flex-wrap gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <label key={star} className="cursor-pointer">
                      <input
                        type="radio"
                        name="reviewRating"
                        value={star}
                        checked={reviewForm.rating === star}
                        onChange={() => setReviewForm((current) => ({ ...current, rating: star }))}
                        aria-label={star + (star === 1 ? " star" : " stars")}
                        className="peer sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className={cx(
                          "grid size-11 place-items-center rounded-control border text-lg transition-colors peer-focus-visible:ring-[3px] peer-focus-visible:ring-accent/25",
                          reviewForm.rating === star
                            ? "border-ink bg-ink text-paper"
                            : "border-line-strong bg-surface text-muted hover:border-ink/40",
                        )}
                      >
                        ★
                      </span>
                    </label>
                  ))}
                </div>
                {reviewFieldErrors.rating ? (
                  <p className="mt-1.5 text-xs text-[#7c3a34]" role="alert">
                    {reviewFieldErrors.rating}
                  </p>
                ) : null}
              </fieldset>

              <Field label="Your name" htmlFor="reviewAuthor" required error={reviewFieldErrors.authorName}>
                <input
                  id="reviewAuthor"
                  name="reviewAuthor"
                  autoComplete="name"
                  value={reviewForm.authorName}
                  maxLength={80}
                  onChange={(event) =>
                    setReviewForm((current) => ({ ...current, authorName: event.target.value }))
                  }
                  className={inputClass}
                  aria-invalid={Boolean(reviewFieldErrors.authorName)}
                />
              </Field>
              <Field
                label="Headline"
                htmlFor="reviewTitle"
                required
                error={reviewFieldErrors.title}
                hint="A few words that sum it up."
              >
                <input
                  id="reviewTitle"
                  name="reviewTitle"
                  value={reviewForm.title}
                  maxLength={100}
                  onChange={(event) => setReviewForm((current) => ({ ...current, title: event.target.value }))}
                  className={inputClass}
                  aria-invalid={Boolean(reviewFieldErrors.title)}
                />
              </Field>
              <Field label="Your review" htmlFor="reviewBody" required error={reviewFieldErrors.body}>
                <textarea
                  id="reviewBody"
                  name="reviewBody"
                  value={reviewForm.body}
                  maxLength={1500}
                  rows={4}
                  onChange={(event) => setReviewForm((current) => ({ ...current, body: event.target.value }))}
                  className={textareaClass}
                  aria-invalid={Boolean(reviewFieldErrors.body)}
                  placeholder="How does it feel in daily use? What surprised you?"
                />
              </Field>
              <Button type="submit" loading={reviewing}>
                Publish review
              </Button>
            </form>
          </div>

          <div className={reviews.items.length === 0 ? "hidden lg:block" : undefined}>
            {reviews.items.length === 0 ? (
              <EmptyState
                title="No reviews yet"
                description="Be the first to tell other desk people what this piece is like in daily use."
              />
            ) : (
              <ul className="divide-y divide-line border-y border-line">
                {reviews.items.map((review) => (
                  <li key={review.id} className="py-5">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <StarRating value={review.rating} size="sm" showValue={false} count={1} />
                      <h3 className="text-base font-medium text-ink">{review.title}</h3>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {review.authorName} · {formatDate(review.createdAt)}
                    </p>
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{review.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {related.length > 0 ? (
        <section className="mt-20 border-t border-line pt-10">
          <h2 className="text-2xl">Pairs well with</h2>
          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-3">
            {related.map((relatedItem) => (
              <ProductCard
                key={relatedItem.id}
                product={relatedItem}
                onAdd={(next) =>
                  add({
                    productId: next.id,
                    slug: next.slug,
                    name: next.name,
                    imageUrl: next.imageUrl,
                    priceCentavos: next.priceCentavos,
                  })
                }
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
