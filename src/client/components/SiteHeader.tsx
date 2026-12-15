import { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import type { StoreCategory } from "../../shared/dto";
import { api, prefetchStorePath, readStoreCache } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useCart } from "../lib/cart";
import { cx, linkClass, PAGE_CONTAINER } from "./ui";
import { CartIcon, UserIcon } from "./icons";

const NAV_LINK =
  "inline-flex h-11 items-center whitespace-nowrap rounded-control text-[11px] font-medium uppercase tracking-[0.18em] text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25";
const NAV_ACTIVE = "text-ink underline decoration-accent decoration-2 underline-offset-[10px]";
const ICON_BUTTON =
  "inline-flex size-11 items-center justify-center rounded-control text-ink transition-colors hover:bg-paper-deep focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25";
const MENU_ITEM =
  "flex min-h-11 items-center gap-2 rounded-control border-b border-line py-3 text-sm text-ink transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25";
const DROPDOWN_ITEM =
  "flex min-h-11 w-full items-center px-4 text-left text-sm text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink focus-visible:bg-paper-deep focus-visible:text-ink focus-visible:outline-none";

export function SiteHeader() {
  const { totalQuantity } = useCart();
  const { user, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const [categories, setCategories] = useState<StoreCategory[]>(
    () => readStoreCache<{ categories: StoreCategory[] }>("/api/store/categories")?.categories ?? [],
  );
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api<{ categories: StoreCategory[] }>("/api/store/categories", { signal: controller.signal })
      .then((body) => setCategories(body.categories))
      .catch(() => setCategories([]));
    return () => controller.abort();
  }, []);

  const warmCategory = (slug: string) => {
    prefetchStorePath("/api/store/products?" + new URLSearchParams({ category: slug }).toString());
  };

  async function handleSignOut() {
    await signOut();
    setMenuOpen(false);
    navigate("/");
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur-sm">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-pill focus:bg-ink focus:px-4 focus:py-2 focus:text-xs focus:text-paper"
      >
        Skip to content
      </a>

      <div className="bg-ink px-4 py-2 text-center text-[10px] font-medium uppercase leading-snug tracking-[0.18em] text-paper/85 sm:text-[11px]">
        Free Metro Manila delivery over PHP 2,000 · We ship worldwide
      </div>

      <div className={cx(PAGE_CONTAINER, "flex h-16 items-center justify-between gap-3")}>
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2.5 rounded-control focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
          aria-label="MonoDesk home"
        >
          <img src="/favicon.svg" alt="" width={26} height={26} className="size-[26px]" />
          <span className="font-display text-xl tracking-tight">
            MonoDesk<span className="text-accent">.</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-4 lg:flex lg:gap-4 xl:gap-7" aria-label="Store">
          <NavLink to="/products" end className={({ isActive }) => cx(NAV_LINK, isActive && NAV_ACTIVE)}>
            Shop all
          </NavLink>
          {categories.slice(0, 4).map((category) => (
            <NavLink
              key={category.id}
              to={"/products?category=" + category.slug}
              onPointerEnter={() => warmCategory(category.slug)}
              onPointerDown={() => warmCategory(category.slug)}
              onFocus={() => warmCategory(category.slug)}
              className={({ isActive }) => cx(NAV_LINK, isActive && NAV_ACTIVE)}
            >
              {category.name}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-1">
          {loading ? null : user ? (
            <details className="group relative hidden lg:block">
              <summary className="flex h-11 cursor-pointer list-none items-center gap-2 rounded-control pl-1 pr-3 text-[11px] font-medium uppercase tracking-[0.18em] text-ink transition-colors hover:bg-paper-deep focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 [&::-webkit-details-marker]:hidden">
                <span className="grid size-8 place-items-center rounded-pill bg-ink text-paper"><UserIcon className="size-4" /></span>
                <span className="hidden max-w-24 truncate normal-case tracking-normal xl:inline">{user.name.split(" ")[0]}</span>
              </summary>
              <div className="absolute right-0 top-12 w-56 overflow-hidden rounded-surface border border-line bg-surface shadow-pop">
                <div className="border-b border-line px-4 py-3">
                  <p className="truncate text-sm font-medium text-ink">{user.name}</p>
                  <p className="truncate text-xs text-muted">{user.email}</p>
                </div>
                <Link to="/account" className={DROPDOWN_ITEM}>
                  Profile and orders
                </Link>
                <Link to="/track-order" className={DROPDOWN_ITEM}>
                  Track an order
                </Link>
                <button type="button" onClick={handleSignOut} className={DROPDOWN_ITEM}>
                  Sign out
                </button>
              </div>
            </details>
          ) : (
            <Link
              to="/login"
              className="hidden h-11 items-center gap-2 whitespace-nowrap rounded-control px-3 text-[11px] font-medium uppercase tracking-[0.18em] text-ink transition-colors hover:bg-paper-deep focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 lg:inline-flex"
            >
              <UserIcon className="size-4" />
              Sign in
            </Link>
          )}

          <Link
            to={user ? "/account" : "/login"}
            aria-label={user ? "Your account" : "Sign in"}
            className={cx(ICON_BUTTON, "lg:hidden")}
          >
            <UserIcon className="size-5" />
          </Link>

          <Link
            to="/cart"
            aria-label={"Cart, " + totalQuantity + (totalQuantity === 1 ? " item" : " items")}
            className="relative inline-flex h-11 items-center gap-1.5 rounded-control px-2.5 text-[11px] font-medium uppercase tracking-[0.18em] text-ink transition-colors hover:bg-paper-deep focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 sm:gap-2 sm:px-3"
          >
            <CartIcon className="size-5" />
            <span className="hidden xl:inline">Cart</span>
            <span className="inline-flex min-w-5 items-center justify-center rounded-pill bg-ink px-1.5 py-0.5 text-[10px] font-medium text-paper tabular-nums">
              {totalQuantity}
            </span>
          </Link>

          <button
            type="button"
            className={cx(ICON_BUTTON, "lg:hidden")}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span className="relative block h-3 w-4">
              <span
                className={cx("absolute left-0 h-px w-4 bg-current transition-transform", menuOpen ? "top-1.5 rotate-45" : "top-0")}
              />
              <span className={cx("absolute left-0 top-1.5 h-px w-4 bg-current transition-opacity", menuOpen && "opacity-0")} />
              <span
                className={cx("absolute left-0 h-px w-4 bg-current transition-transform", menuOpen ? "top-1.5 -rotate-45" : "top-3")}
              />
            </span>
          </button>
        </div>
      </div>

      {menuOpen ? (
        <nav id="mobile-menu" className="max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain border-t border-line bg-paper lg:hidden" aria-label="Store">
          <div className={cx(PAGE_CONTAINER, "pb-4 pt-2")}>
            <NavLink
              to="/products"
              end
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) => cx(MENU_ITEM, isActive && "font-medium")}
            >
              Shop all
            </NavLink>
            {categories.map((category) => (
              <NavLink
                key={category.id}
                to={"/products?category=" + category.slug}
                onClick={() => setMenuOpen(false)}
                onPointerEnter={() => warmCategory(category.slug)}
                onPointerDown={() => warmCategory(category.slug)}
                onFocus={() => warmCategory(category.slug)}
                className={({ isActive }) => cx(MENU_ITEM, "justify-between", isActive && "font-medium")}
              >
                {category.name}
                <span className="text-xs font-normal text-muted tabular-nums">{category.productCount}</span>
              </NavLink>
            ))}

            <div className="mt-4 rounded-surface border border-line bg-paper-deep px-4 py-3">
              {user ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-ink">{user.name}</p>
                  <p className="truncate text-xs text-muted">{user.email}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-sm">
                    <Link
                      to="/account"
                      onClick={() => setMenuOpen(false)}
                      className={cx("inline-flex min-h-11 items-center font-medium text-ink", linkClass)}
                    >
                      Profile
                    </Link>
                    <Link
                      to="/track-order"
                      onClick={() => setMenuOpen(false)}
                      className={cx("inline-flex min-h-11 items-center text-ink", linkClass)}
                    >
                      Track order
                    </Link>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className={cx("inline-flex min-h-11 items-center text-ink", linkClass)}
                    >
                      Sign out
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <span className="text-sm text-muted">Have an account?</span>
                  <span className="flex items-center gap-4 text-sm">
                    <Link
                      to="/login"
                      onClick={() => setMenuOpen(false)}
                      className={cx("inline-flex min-h-11 items-center font-medium text-ink", linkClass)}
                    >
                      Sign in
                    </Link>
                    <Link
                      to="/register"
                      onClick={() => setMenuOpen(false)}
                      className={cx("inline-flex min-h-11 items-center text-ink", linkClass)}
                    >
                      Create
                    </Link>
                  </span>
                </div>
              )}
            </div>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
