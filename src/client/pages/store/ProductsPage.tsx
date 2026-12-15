import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { StoreProduct } from "../../../shared/dto";
import { ProductCard } from "../../components/ProductCard";
import {
  Button,
  cx,
  EmptyState,
  ErrorNotice,
  inputClass,
  labelClass,
  linkClass,
  PAGE_SHELL,
  SectionHeading,
  selectClass,
  selectInlineClass,
  Skeleton,
} from "../../components/ui";
import { api, prefetchStorePath, readStoreCache } from "../../lib/api";
import { cartLineFromProduct, useCart } from "../../lib/cart";
import { useStoreCategories } from "../../lib/use-store-categories";

const SORT_OPTIONS = [
  { value: "", label: "Featured" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
];

const SHELF_BUTTON =
  "inline-flex min-h-11 items-center justify-between gap-2 rounded-pill border border-line-strong px-3 py-2 text-left text-xs transition-colors hover:border-ink/40 hover:bg-paper-deep focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 lg:flex lg:w-full lg:rounded-control lg:border-0 lg:px-2.5 lg:py-1.5 lg:text-sm";

const PRODUCT_GRID = "grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3";

export function ProductsPage() {
  const [params, setParams] = useSearchParams();
  const { add } = useCart();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const { categories, error: categoriesError, retry: retryCategories } = useStoreCategories();
  const [products, setProducts] = useState<StoreProduct[] | null>(() => {
    const search_ = params.toString();
    return (
      readStoreCache<{ products: StoreProduct[] }>("/api/store/products" + (search_ ? "?" + search_ : ""))?.products ??
      null
    );
  });
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const skipDebounce = useRef(true);
  // Keyboard/filter actions can change params while the search debounce is pending;
  // the timer must merge into the newest params rather than the render that scheduled it.
  const paramsRef = useRef(params);
  paramsRef.current = params;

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
      const current = paramsRef.current;
      const next = new URLSearchParams(current);
      const value = search.trim();
      if (value) {
        next.set("q", value);
      } else {
        next.delete("q");
      }
      if (next.toString() !== current.toString()) {
        setParams(next, { replace: true });
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search, setParams]);

  useEffect(() => {
    const controller = new AbortController();
    const search_ = params.toString();
    const path = "/api/store/products" + (search_ ? "?" + search_ : "");
    setError(null);
    const cached = readStoreCache<{ products: StoreProduct[] }>(path);
    if (cached) {
      setProducts(cached.products);
    }
    api<{ products: StoreProduct[] }>(path, {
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

  const warmCategory = useCallback(
    (slug: string) => {
      const next = new URLSearchParams(params);
      if (slug) {
        next.set("category", slug);
      } else {
        next.delete("category");
      }
      const query_ = next.toString();
      prefetchStorePath("/api/store/products" + (query_ ? "?" + query_ : ""));
    },
    [params],
  );

  return (
    <div className={PAGE_SHELL}>
      <SectionHeading
        as="h1"
        eyebrow="Collection"
        title={activeCategory ? activeCategory.name : "Every object we make"}
        description="Eighty-eight pieces, made in small batches. Filter by shelf, search by name, or sort by price."
      />

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[220px_1fr]">
        <aside className="space-y-5 rounded-panel border border-line bg-surface p-4 sm:p-5 lg:space-y-6 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0">
          <div className="space-y-2">
            <p className={labelClass}>Search</p>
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
            <p className={labelClass}>Shelves</p>
            <ul className="flex flex-wrap gap-2 lg:block lg:space-y-0.5">
              <li>
                <button
                  type="button"
                  onClick={() => update("category", "")}
                  onPointerEnter={() => warmCategory("")}
                  onPointerDown={() => warmCategory("")}
                  onFocus={() => warmCategory("")}
                  aria-pressed={category === ""}
                  className={cx(
                    SHELF_BUTTON,
                    category === ""
                      ? "bg-paper-deep font-medium text-ink"
                      : "bg-surface text-ink-soft lg:bg-transparent",
                  )}
                >
                  All products
                </button>
              </li>
              {categories.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => update("category", item.slug)}
                    onPointerEnter={() => warmCategory(item.slug)}
                    onPointerDown={() => warmCategory(item.slug)}
                    onFocus={() => warmCategory(item.slug)}
                    aria-pressed={category === item.slug}
                    className={cx(
                      SHELF_BUTTON,
                      category === item.slug
                        ? "bg-paper-deep font-medium text-ink"
                        : "bg-surface text-ink-soft lg:bg-transparent",
                    )}
                  >
                    <span>{item.name}</span>
                    <span className="text-xs text-muted tabular-nums">{item.productCount}</span>
                  </button>
                </li>
              ))}
            </ul>
            {categoriesError ? (
              <p className="flex flex-wrap items-center gap-1 text-xs leading-relaxed text-muted" role="status">
                <span>Categories unavailable —</span>
                <button type="button" onClick={retryCategories} className={linkClass}>
                  Retry
                </button>
              </p>
            ) : null}
          </div>

          <div className="hidden space-y-2 lg:block">
            <label htmlFor="sort" className={cx("block", labelClass)}>
              Sort
            </label>
            <select
              id="sort"
              value={sort}
              onChange={(event) => update("sort", event.target.value)}
              className={selectClass}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {activeFilters > 0 ? (
            <Button variant="ghost" size="sm" onClick={clearAll} className="-ml-0 lg:-ml-3">
              Clear filters ({activeFilters})
            </Button>
          ) : null}
        </aside>

        <div className="min-w-0 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3 text-xs text-muted">
            <p className="leading-relaxed">
              {products === null
                ? "Loading products"
                : products.length === 1
                  ? "1 product"
                  : products.length + " products"}
              {query ? " for “" + query + "”" : ""}
            </p>
            <label className="flex items-center gap-2 lg:hidden">
              <span className="sr-only">Sort products</span>
              <select
                value={sort}
                onChange={(event) => update("sort", event.target.value)}
                className={selectInlineClass}
              >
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
            <div className={PRODUCT_GRID}>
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
            <div className={PRODUCT_GRID}>
              {products.map((product, index) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  eager={index < 3}
                  prefetchWhenVisible={index < 6}
                  onAdd={(item) => add(cartLineFromProduct(item), 1, { stock: item.stock })}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
