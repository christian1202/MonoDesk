import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { StoreProduct } from "../../../shared/dto";
import { ProductCard } from "../../components/ProductCard";
import { QuantityStepper } from "../../components/QuantityStepper";
import { Alert, Button, EmptyState, ErrorNotice, Eyebrow, Skeleton } from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import { useCart } from "../../lib/cart";
import { formatCentavos } from "../../lib/format";

export function ProductPage() {
  const { slug = "" } = useParams();
  const { add } = useCart();
  const [data, setData] = useState<{ product: StoreProduct; related: StoreProduct[] } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [notFound, setNotFound] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError(null);
    setNotFound(false);
    setQuantity(1);
    setAdded(false);
    api<{ product: StoreProduct; related: StoreProduct[] }>("/api/store/products/" + encodeURIComponent(slug), {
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

  const addToCart = useCallback(() => {
    if (!data) {
      return;
    }
    add(
      {
        productId: data.product.id,
        slug: data.product.slug,
        name: data.product.name,
        imageUrl: data.product.imageUrl,
        priceCentavos: data.product.priceCentavos,
      },
      quantity,
    );
    setAdded(true);
  }, [add, data, quantity]);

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
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2">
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
  const maxQuantity = Math.min(99, Math.max(1, item.stock));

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

      <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <div className="overflow-hidden rounded-sm border border-line bg-paper-deep">
            <img
              src={item.imageUrl}
              alt={item.name}
              width={1200}
              height={900}
              fetchPriority="high"
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
          <p className="mt-3 text-xs text-muted">
            Photographed in the studio. Colour varies slightly with the grain of the material.
          </p>
        </div>

        <div className="space-y-6">
          <div className="space-y-3">
            <Eyebrow>{item.categoryName}</Eyebrow>
            <h1 className="text-3xl leading-tight sm:text-4xl">{item.name}</h1>
            <p className="text-xl tabular-nums">{formatCentavos(item.priceCentavos)}</p>
            <p className="text-xs uppercase tracking-[0.16em] text-muted">
              {item.inStock
                ? item.stock <= 5
                  ? "Only " + item.stock + " left in stock"
                  : "In stock, ships in two working days"
                : "Currently out of stock"}
            </p>
          </div>

          <p className="border-t border-line pt-5 text-sm leading-relaxed text-ink-soft">{item.description}</p>

          <div className="space-y-3 border-t border-line pt-5">
            <div className="flex flex-wrap items-center gap-4">
              <QuantityStepper
                value={quantity}
                max={maxQuantity}
                disabled={!item.inStock}
                onChange={setQuantity}
              />
              <Button size="lg" className="flex-1 sm:flex-none sm:px-10" disabled={!item.inStock} onClick={addToCart}>
                {item.inStock ? "Add to cart" : "Out of stock"}
              </Button>
            </div>
            {added ? (
              <Alert tone="success">
                Added {quantity} × {item.name} to your cart.{" "}
                <Link to="/cart" className="font-medium underline underline-offset-4">
                  View cart
                </Link>
              </Alert>
            ) : null}
          </div>

          <dl className="grid gap-3 border-t border-line pt-5 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-[11px] uppercase tracking-[0.16em] text-muted">Delivery</dt>
              <dd className="mt-1 text-ink-soft">Metro Manila in 2 days, provincial in 3 to 5.</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-[0.16em] text-muted">Payment</dt>
              <dd className="mt-1 text-ink-soft">Cash on delivery, e-wallet, or bank transfer.</dd>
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
