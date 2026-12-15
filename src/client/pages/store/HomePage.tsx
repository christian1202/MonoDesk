import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { PublicPromo, StoreCategory, StoreProduct } from "../../../shared/dto";
import { promoValueLabel } from "../../../shared/promo";
import { ProductCard } from "../../components/ProductCard";
import {
  actionLinkClass,
  buttonClass,
  cardClass,
  cx,
  EmptyState,
  ErrorNotice,
  Eyebrow,
  labelClass,
  linkClass,
  PAGE_CONTAINER,
  SectionHeading,
  Skeleton,
} from "../../components/ui";
import { api, prefetchStorePath, prefetchStorePathSoon, readStoreCache } from "../../lib/api";
import { useCart } from "../../lib/cart";
import { formatCentavos } from "../../lib/format";

const PROMISES = [
  {
    index: "01",
    title: "Made in small batches",
    body: "Every run is machined in Pasig and hand-finished, so a stand or tray feels the same in year five as it did in week one.",
  },
  {
    index: "02",
    title: "One material, one job",
    body: "Aluminium where weight matters, walnut where warmth does, brass where you touch it every day. No decorative layers.",
  },
  {
    index: "03",
    title: "Kept, not replaced",
    body: "Spare parts are stocked for every product we have shipped. Send us a message and we will post them out.",
  },
];

const SECTION = cx(PAGE_CONTAINER, "pt-16 sm:pt-20");
const CARD_INTERACTIVE = cx(
  cardClass,
  "transition-colors hover:border-line-strong hover:bg-paper-deep focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25",
);

export function HomePage() {
  const { add } = useCart();
  const [catalog, setCatalog] = useState<{ categories: StoreCategory[]; products: StoreProduct[] } | null>(() => {
    const categories = readStoreCache<{ categories: StoreCategory[] }>("/api/store/categories")?.categories;
    const products = readStoreCache<{ products: StoreProduct[] }>("/api/store/products")?.products;
    return categories && products ? { categories, products } : null;
  });
  const [promos, setPromos] = useState<PublicPromo[]>(
    () => readStoreCache<{ promos: PublicPromo[] }>("/api/store/promos")?.promos ?? [],
  );
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    // Offers are optional decoration: a promo outage must never hide the catalogue.
    api<{ promos: PublicPromo[] }>("/api/store/promos", { signal: controller.signal })
      .then((body) => setPromos(body.promos))
      .catch(() => setPromos([]));
    return () => controller.abort();
  }, [attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    Promise.all([
      api<{ categories: StoreCategory[] }>("/api/store/categories", { signal: controller.signal }),
      api<{ products: StoreProduct[] }>("/api/store/products", { signal: controller.signal }),
    ])
      .then(([categories, products]) => {
        setCatalog({ categories: categories.categories, products: products.products });
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(reason);
        }
      });
    return () => controller.abort();
  }, [attempt]);

  const heroProduct =
    catalog?.products.find((product) => product.slug === "brass-task-lamp") ?? catalog?.products[0] ?? null;
  const featured = catalog?.products.slice(0, 4) ?? [];
  const heroPath = heroProduct
    ? "/api/store/products/" + encodeURIComponent(heroProduct.slug)
    : null;

  useEffect(() => {
    if (heroPath) {
      prefetchStorePathSoon(heroPath);
    }
  }, [heroPath]);

  const warmHero = () => {
    if (heroPath) {
      prefetchStorePath(heroPath);
    }
  };

  const warmCategory = (slug: string) => {
    prefetchStorePath("/api/store/products?" + new URLSearchParams({ category: slug }).toString());
  };

  return (
    <div>
      <section className="border-b border-line">
        <div className={cx(PAGE_CONTAINER, "grid grid-cols-1 items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1.05fr_0.95fr] lg:py-20")}>
          <div className="space-y-6">
            <Eyebrow>Manila · Est. 2019</Eyebrow>
            <h1 className="max-w-xl font-display text-4xl leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.4rem]">
              A quieter desk, assembled from better parts.
            </h1>
            <p className="max-w-md text-base leading-relaxed text-ink-soft">
              MonoDesk makes the eighty-eight objects that do the most work on a desk: stands, trays, notebooks and light.
              No seasonal drops, no plastic filler. Buy one, keep it. We ship worldwide from Makati.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link to="/products" className={buttonClass({ size: "lg" })}>
                Shop the collection
              </Link>
              <Link to="/products?sort=price_asc" className={buttonClass({ size: "lg", variant: "secondary" })}>
                Under PHP 500
              </Link>
            </div>
            <dl className="flex flex-wrap gap-x-10 gap-y-4 border-t border-line pt-6 text-sm">
              <div>
                <dt className={labelClass}>Delivery</dt>
                <dd className="mt-1">PH 2–5 days · Worldwide 5–10</dd>
              </div>
              <div>
                <dt className={labelClass}>Returns</dt>
                <dd className="mt-1">30 days, unused</dd>
              </div>
              <div>
                <dt className={labelClass}>Payment</dt>
                <dd className="mt-1">COD, e-wallet, bank</dd>
              </div>
            </dl>
          </div>

          <div className="relative">
            <div className="overflow-hidden rounded-panel border border-line bg-paper-deep shadow-card">
              {heroProduct ? (
                <img
                  src={heroProduct.imageUrl}
                  alt={heroProduct.name}
                  width={1200}
                  height={900}
                  fetchPriority="high"
                  className="aspect-[4/3] w-full object-cover"
                />
              ) : (
                <Skeleton className="aspect-[4/3] w-full" />
              )}
            </div>
            {heroProduct ? (
              <Link
                to={"/products/" + heroProduct.slug}
                onPointerEnter={warmHero}
                onPointerDown={warmHero}
                onFocus={warmHero}
                className="absolute -bottom-5 left-4 right-4 flex items-center justify-between gap-4 rounded-surface border border-line bg-surface px-4 py-3 shadow-pop transition-colors hover:border-line-strong hover:bg-paper-deep focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 sm:left-6 sm:right-auto sm:w-72"
              >
                <span>
                  <span className={cx("block", labelClass)}>Featured</span>
                  <span className="mt-0.5 block font-display text-base leading-tight">{heroProduct.name}</span>
                </span>
                <span className="shrink-0 text-sm tabular-nums">{formatCentavos(heroProduct.priceCentavos)}</span>
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      <section className={SECTION}>
        {error ? (
          <ErrorNotice error={error} onRetry={reload} />
        ) : catalog === null ? (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((key) => (
              <Skeleton key={key} className="h-32" />
            ))}
          </div>
        ) : (
          <div className="space-y-6">
            <SectionHeading
              eyebrow="Browse"
              title="Four shelves, eighty-eight objects"
              description="Start with the corner of the desk you look at most."
              action={
                <Link to="/products" className={actionLinkClass}>
                  View all
                </Link>
              }
            />
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {catalog.categories.map((category) => (
                <Link
                  key={category.id}
                  to={"/products?category=" + category.slug}
                  onPointerEnter={() => warmCategory(category.slug)}
                  onPointerDown={() => warmCategory(category.slug)}
                  onFocus={() => warmCategory(category.slug)}
                  className={cx(CARD_INTERACTIVE, "group flex flex-col justify-between gap-6 p-4 sm:p-5")}
                >
                  <span className="font-display text-lg leading-snug sm:text-xl">{category.name}</span>
                  <span className={cx("flex items-center justify-between gap-2", labelClass)}>
                    <span>{category.productCount} items</span>
                    <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">
                      →
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className={SECTION}>
        <SectionHeading
          eyebrow="Featured"
          title="What people keep coming back for"
          action={
            <Link to="/products" className={actionLinkClass}>
              All products
            </Link>
          }
        />
        <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
          {catalog === null
            ? [0, 1, 2, 3].map((key) => (
                <div key={key} className="space-y-3">
                  <Skeleton className="aspect-[4/3] w-full" />
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-4 w-1/3" />
                </div>
              ))
            : featured.length === 0
              ? (
                  <div className="col-span-2 lg:col-span-4">
                    <EmptyState title="The shelves are being restocked" description="Check back shortly for the next batch." />
                  </div>
                )
              : featured.map((product, index) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    eager={index === 0}
                    onAdd={(item) =>
                      add({
                        productId: item.id,
                        slug: item.slug,
                        name: item.name,
                        imageUrl: item.imageUrl,
                        priceCentavos: item.priceCentavos,
                      })
                    }
                  />
                ))}
        </div>
      </section>

      {promos.length > 0 ? (
        <section className={SECTION}>
          <SectionHeading
            eyebrow="Offers"
            title="Codes for your order"
            description="Enter a code at checkout. One code per order, and the discount is confirmed by the server when you apply it."
          />
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {promos.map((promo) => (
              <div key={promo.code} className={cx(cardClass, "p-5")}>
                <p className="font-display text-2xl tracking-tight">{promo.code}</p>
                <p className="mt-1 text-sm leading-relaxed text-ink-soft">{promo.description}</p>
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  {promoValueLabel(promo.kind, promo.value)}
                  {promo.minSubtotalCentavos > 0
                    ? " · Minimum spend " + formatCentavos(promo.minSubtotalCentavos)
                    : " · No minimum spend"}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="mt-16 border-y border-line bg-paper-deep sm:mt-20">
        <div className={cx(PAGE_CONTAINER, "grid grid-cols-1 gap-10 py-12 sm:py-16 lg:grid-cols-3")}>
          {PROMISES.map((promise) => (
            <div key={promise.index} className="space-y-3">
              <p className="font-display text-2xl text-accent">{promise.index}</p>
              <h3 className="font-display text-lg">{promise.title}</h3>
              <p className="text-sm leading-relaxed text-muted">{promise.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={cx(PAGE_CONTAINER, "pt-16 sm:pt-20")}>
        <div className="flex flex-col items-start justify-between gap-6 rounded-panel border border-line bg-surface p-6 shadow-panel sm:flex-row sm:items-center sm:p-10">
          <div className="space-y-2">
            <h2 className="font-display text-2xl leading-tight sm:text-3xl">Build a desk that outlasts the lease.</h2>
            <p className="max-w-lg text-sm leading-relaxed text-muted">
              Every order ships from our Makati warehouse with a care card and a lifetime spare-parts promise.
              Philippines in 2–5 days, 61 countries in 5–10.{" "}
              <Link to="/support/shipping-returns" className={linkClass}>
                Shipping details
              </Link>
            </p>
          </div>
          <Link to="/products" className={cx(buttonClass({ size: "lg", variant: "secondary" }), "shrink-0")}>
            Start with one object
          </Link>
        </div>
      </section>
    </div>
  );
}
