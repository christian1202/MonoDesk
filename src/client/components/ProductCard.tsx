import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { CartAddResult } from "../../shared/cart";
import type { StoreProduct } from "../../shared/dto";
import { LOW_STOCK_THRESHOLD } from "../../shared/order-rules";
import { prefetchStorePath, prefetchStorePathSoon } from "../lib/api";
import { describeCartAddResult, type CartFeedback } from "../lib/cart-feedback";
import { formatCentavos } from "../lib/format";
import { ProductImage } from "./ProductImage";
import { StarRating } from "./StarRating";
import { Button } from "./ui";

interface ProductCardProps {
  product: StoreProduct;
  onAdd: (product: StoreProduct) => CartAddResult;
  eager?: boolean;
  /** Warm the detail endpoint once the card enters the viewport; capped by the caller. */
  prefetchWhenVisible?: boolean;
}

const CARD_FEEDBACK_TONE: Record<CartFeedback["tone"], string> = {
  success: "text-success",
  warning: "text-warning",
  error: "text-danger",
};

const CARD_LINK_BUTTON =
  "inline-flex h-11 min-h-11 items-center justify-center rounded-control border border-line-strong bg-surface px-3.5 text-xs font-medium tracking-wide text-ink transition-colors hover:border-ink/40 hover:bg-paper-deep focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 sm:h-9 sm:min-h-9";

export function ProductCard({ product, onAdd, eager = false, prefetchWhenVisible = true }: ProductCardProps) {
  const lowStock = product.inStock && product.stock <= LOW_STOCK_THRESHOLD;
  const detailPath = "/api/store/products/" + encodeURIComponent(product.slug);
  const prefetch = () => prefetchStorePath(detailPath);
  const cardRef = useRef<HTMLElement | null>(null);
  const [feedback, setFeedback] = useState<CartFeedback | null>(null);

  useEffect(() => {
    if (!prefetchWhenVisible) {
      return;
    }
    const node = cardRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          prefetchStorePathSoon(detailPath);
        }
      },
      { rootMargin: "160px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [detailPath, prefetchWhenVisible]);

  useEffect(() => {
    if (!feedback) {
      return;
    }
    const timer = window.setTimeout(() => setFeedback(null), 6000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  function addToCart() {
    setFeedback(describeCartAddResult(onAdd(product)));
  }

  return (
    <article ref={cardRef} className="group flex h-full flex-col">
      <Link
        to={"/products/" + product.slug}
        className="block overflow-hidden rounded-surface border border-line bg-paper-deep"
        tabIndex={-1}
        aria-hidden="true"
        onPointerEnter={prefetch}
        onPointerDown={prefetch}
      >
        <ProductImage
          src={product.imageUrl}
          alt=""
          eager={eager}
          className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </Link>

      <div className="flex flex-1 flex-col gap-1 pt-3">
        <p className="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-muted">
          <span>{product.categoryName}</span>
          {product.isBundle ? (
            <span className="rounded-pill border border-line-strong bg-surface px-2 py-0.5 text-[10px] font-medium tracking-[0.14em] text-ink-soft">
              Bundle
            </span>
          ) : null}
        </p>
        <h3 className="font-display text-lg leading-snug">
          <Link
            to={"/products/" + product.slug}
            className="hover:text-accent"
            onPointerEnter={prefetch}
            onPointerDown={prefetch}
            onFocus={prefetch}
          >
            {product.name}
          </Link>
        </h3>
        <p className="line-clamp-2 text-sm leading-relaxed text-muted">{product.description}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
          {product.reviewCount > 0 ? (
            <StarRating value={product.ratingAverage} count={product.reviewCount} />
          ) : (
            <span>No reviews yet</span>
          )}
          {product.soldCount > 0 ? <span>· {product.soldCount} sold</span> : null}
        </div>

        <div className="mt-auto space-y-3 border-t border-line pt-3">
          <div>
            <p className="text-sm font-medium tabular-nums">
              {product.hasVariants ? <span className="text-[11px] font-normal text-muted">From </span> : null}
              {formatCentavos(product.priceCentavos)}
            </p>
            <p className="text-[11px] text-muted">
              {product.inStock ? (lowStock ? "Only " + product.stock + " left" : "In stock") : "Out of stock"}
            </p>
          </div>
          <div className="flex flex-col gap-2 xl:flex-row xl:items-center">
            <Link
              to={"/products/" + product.slug}
              aria-label={"View details for " + product.name}
              onPointerEnter={prefetch}
              onPointerDown={prefetch}
              onFocus={prefetch}
              className="inline-flex min-h-11 items-center justify-center rounded-control px-2 text-[11px] uppercase tracking-[0.14em] text-ink-soft underline underline-offset-4 transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 lg:min-h-0 lg:py-1.5 xl:flex-1"
            >
              View details
            </Link>
            {product.hasVariants ? (
              product.inStock ? (
                <Link
                  to={"/products/" + product.slug}
                  className={CARD_LINK_BUTTON + " w-full xl:w-auto xl:flex-1"}
                  aria-label={"Choose options for " + product.name}
                  onPointerEnter={prefetch}
                  onPointerDown={prefetch}
                  onFocus={prefetch}
                >
                  Choose options
                </Link>
              ) : (
                <Button size="sm" variant="secondary" disabled className="w-full xl:w-auto xl:flex-1">
                  Out of stock
                </Button>
              )
            ) : (
              <Button
                size="sm"
                variant="secondary"
                disabled={!product.inStock}
                onClick={addToCart}
                className="w-full xl:w-auto xl:flex-1"
              >
                Add to cart
              </Button>
            )}
          </div>
          {feedback ? (
            <p
              role={feedback.tone === "error" ? "alert" : "status"}
              aria-live={feedback.tone === "error" ? "assertive" : "polite"}
              className={"text-[11px] leading-snug " + CARD_FEEDBACK_TONE[feedback.tone]}
            >
              {feedback.message}
              {feedback.tone === "success" ? (
                <>
                  {" "}
                  <Link to="/cart" className="font-medium underline underline-offset-2">
                    View cart
                  </Link>
                </>
              ) : null}
            </p>
          ) : null}
        </div>
      </div>
    </article>
  );
}
