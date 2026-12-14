import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { StoreCategory, StoreProduct } from "../../../shared/dto";
import { ProductCard } from "../../components/ProductCard";
import { Button, EmptyState, ErrorNotice, inputClass, SectionHeading, Skeleton } from "../../components/ui";
import { api } from "../../lib/api";
import { useCart } from "../../lib/cart";

const SORT_OPTIONS = [
  { value: "", label: "Featured" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
];

export function ProductsPage() {
  const [params, setParams] = useSearchParams();
  const { add } = useCart();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [categories, setCategories] = useState<StoreCategory[]>([]);
  const [products, setProducts] = useState<StoreProduct[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const skipDebounce = useRef(true);

  const category = params.get("category") ?? "";
  const sort = params.get("sort") ?? "";
  const query = params.get("q") ?? "";

  useEffect(() => {
    setSearch(query);
  }, [query]);

  useEffect(() => {
    if (skipDebounce.current) {
      skipDebounce.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      const next = new URLSearchParams(params);
      const value = search.trim();
      if (value) {
        next.set("q", value);
      } else {
        next.delete("q");
      }
      if (next.toString() !== params.toString()) {
        setParams(next, { replace: true });
      }
    }, 300);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    api<{ categories: StoreCategory[] }>("/api/store/categories", { signal: controller.signal })
      .then((body) => setCategories(body.categories))
      .catch(() => setCategories([]));
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const search_ = params.toString();
    setError(null);
    api<{ products: StoreProduct[] }>("/api/store/products" + (search_ ? "?" + search_ : ""), {
      signal: controller.signal,
    })
      .then((body) => setProducts(body.products))
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(reason);
          setProducts(null);
        }
      });
    return () => controller.abort();
  }, [params, attempt]);

  const update = useCallback(
    (key: string, value: string) => {
      const next = new URLSearchParams(params);
      if (value) {
        next.set(key, value);
      } else {
        next.delete(key);
      }
      setParams(next);
    },
    [params, setParams],
  );

  const clearAll = useCallback(() => {
    setSearch("");
    setParams(new URLSearchParams());
  }, [setParams]);

  const activeFilters = useMemo(() => [query, category, sort].filter(Boolean).length, [query, category, sort]);
  const activeCategory = categories.find((item) => item.slug === category) ?? null;

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6">
      <SectionHeading
        as="h1"
        eyebrow="Collection"
        title={activeCategory ? activeCategory.name : "Every object we make"}
        description="Eighty-eight pieces, made in small batches. Filter by shelf, search by name, or sort by price."
      />

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[220px_1fr]">
        <aside className="space-y-6">
          <div className="space-y-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted">Search</p>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Lamp, notebook, tray"
              aria-label="Search products"
              className={inputClass}
            />
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted">Shelves</p>
            <ul className="-mx-2 space-y-0.5">
              <li>
                <button
                  type="button"
                  onClick={() => update("category", "")}
                  className={
                    "flex min-h-11 w-full items-center justify-between rounded-control px-2 py-2 text-left text-sm transition-colors hover:bg-paper-deep sm:min-h-0 sm:py-1.5 " +
                    (category === "" ? "bg-paper-deep font-medium text-ink" : "text-ink-soft")
                  }
                >
                  All products
                </button>
              </li>
              {categories.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => update("category", item.slug)}
                    className={
                      "flex min-h-11 w-full items-center justify-between gap-2 rounded-control px-2 py-2 text-left text-sm transition-colors hover:bg-paper-deep sm:min-h-0 sm:py-1.5 " +
                      (category === item.slug ? "bg-paper-deep font-medium text-ink" : "text-ink-soft")
                    }
                  >
                    <span>{item.name}</span>
                    <span className="text-xs text-muted tabular-nums">{item.productCount}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <label htmlFor="sort" className="block text-[11px] font-medium uppercase tracking-[0.18em] text-muted">
              Sort
            </label>
            <select id="sort" value={sort} onChange={(event) => update("sort", event.target.value)} className={inputClass}>
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {activeFilters > 0 ? (
            <Button variant="ghost" size="sm" onClick={clearAll} className="-ml-3">
              Clear filters ({activeFilters})
            </Button>
          ) : null}
        </aside>

        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3 text-xs text-muted">
            <p>
              {products === null ? "Loading products" : products.length === 1 ? "1 product" : products.length + " products"}
              {query ? " for “" + query + "”" : ""}
            </p>
            <label className="flex items-center gap-2 lg:hidden">
              <span className="sr-only">Sort products</span>
              <select value={sort} onChange={(event) => update("sort", event.target.value)} className="h-11 rounded-control border border-line-strong bg-surface px-2 text-base sm:text-sm">
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {error ? (
            <ErrorNotice error={error} onRetry={() => setAttempt((value) => value + 1)} />
          ) : products === null ? (
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((key) => (
                <div key={key} className="space-y-3">
                  <Skeleton className="aspect-[4/3] w-full" />
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-4 w-1/3" />
                </div>
              ))}
            </div>
          ) : products.length === 0 ? (
            <EmptyState
              title="Nothing matches that combination"
              description="Try a shorter search term, another shelf, or clear the filters to see the full collection."
              action={
                <Button variant="secondary" onClick={clearAll}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-3">
              {products.map((product, index) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  eager={index < 3}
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
          )}
        </div>
      </div>
    </div>
  );
}
