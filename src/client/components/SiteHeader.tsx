import { useEffect, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import type { StoreCategory } from "../../shared/dto";
import { api } from "../lib/api";
import { useCart } from "../lib/cart";
import { cx } from "./ui";

const NAV_LINK = "text-[11px] font-medium uppercase tracking-[0.18em] transition-colors hover:text-ink";

export function SiteHeader() {
  const { totalQuantity } = useCart();
  const [categories, setCategories] = useState<StoreCategory[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api<{ categories: StoreCategory[] }>("/api/store/categories", { signal: controller.signal })
      .then((body) => setCategories(body.categories))
      .catch(() => setCategories([]));
    return () => controller.abort();
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-sm focus:bg-ink focus:px-3 focus:py-2 focus:text-xs focus:text-paper"
      >
        Skip to content
      </a>

      <div className="bg-ink px-4 py-2 text-center text-[10px] uppercase tracking-[0.22em] text-paper/85">
        Free Metro Manila delivery over PHP 2,000 · Ships in two working days
      </div>

      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5" aria-label="MonoDesk home">
          <img src="/favicon.svg" alt="" width={26} height={26} className="size-[26px]" />
          <span className="font-display text-xl tracking-tight">
            MonoDesk<span className="text-accent">.</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-7 text-muted md:flex" aria-label="Store">
          <NavLink to="/products" end className={({ isActive }) => cx(NAV_LINK, isActive && "text-ink")}>
            Shop all
          </NavLink>
          {categories.slice(0, 4).map((category) => (
            <NavLink
              key={category.id}
              to={"/products?category=" + category.slug}
              className={({ isActive }) => cx(NAV_LINK, isActive && "text-ink")}
            >
              {category.name}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-1">
          <Link
            to="/cart"
            className="relative inline-flex h-10 items-center gap-2 rounded-sm px-3 text-[11px] font-medium uppercase tracking-[0.16em] text-ink transition-colors hover:bg-paper-deep"
          >
            Cart
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-ink px-1.5 py-0.5 text-[10px] text-paper tabular-nums">
              {totalQuantity}
            </span>
          </Link>
          <button
            type="button"
            className="inline-flex size-10 items-center justify-center rounded-sm text-ink transition-colors hover:bg-paper-deep md:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span className="relative block h-3 w-4">
              <span
                className={cx(
                  "absolute left-0 h-px w-4 bg-current transition-transform",
                  menuOpen ? "top-1.5 rotate-45" : "top-0",
                )}
              />
              <span className={cx("absolute left-0 top-1.5 h-px w-4 bg-current transition-opacity", menuOpen && "opacity-0")} />
              <span
                className={cx(
                  "absolute left-0 h-px w-4 bg-current transition-transform",
                  menuOpen ? "top-1.5 -rotate-45" : "top-3",
                )}
              />
            </span>
          </button>
        </div>
      </div>

      {menuOpen ? (
        <nav id="mobile-menu" className="border-t border-line bg-paper px-4 pb-4 pt-2 md:hidden" aria-label="Store">
          <NavLink
            to="/products"
            end
            onClick={() => setMenuOpen(false)}
            className="block border-b border-line py-3 text-sm text-ink"
          >
            Shop all
          </NavLink>
          {categories.map((category) => (
            <NavLink
              key={category.id}
              to={"/products?category=" + category.slug}
              onClick={() => setMenuOpen(false)}
              className="flex items-center justify-between border-b border-line py-3 text-sm text-ink"
            >
              {category.name}
              <span className="text-xs text-muted tabular-nums">{category.productCount}</span>
            </NavLink>
          ))}
        </nav>
      ) : null}
    </header>
  );
}
