import { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import type { StoreCategory } from "../../shared/dto";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useCart } from "../lib/cart";
import { cx } from "./ui";
import { CartIcon, UserIcon } from "./icons";

const NAV_LINK = "text-[11px] font-medium uppercase tracking-[0.18em] transition-colors hover:text-ink";

export function SiteHeader() {
  const { totalQuantity } = useCart();
  const { user, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const [categories, setCategories] = useState<StoreCategory[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api<{ categories: StoreCategory[] }>("/api/store/categories", { signal: controller.signal })
      .then((body) => setCategories(body.categories))
      .catch(() => setCategories([]));
    return () => controller.abort();
  }, []);

  async function handleSignOut() {
    await signOut();
    setMenuOpen(false);
    navigate("/");
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur-none">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-pill focus:bg-ink focus:px-4 focus:py-2 focus:text-xs focus:text-paper"
      >
        Skip to content
      </a>

      <div className="bg-ink px-4 py-2 text-center text-[10px] uppercase tracking-[0.22em] text-paper/85">
        Free Metro Manila delivery over PHP 2,000 · We ship worldwide
      </div>

      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5" aria-label="MonoDesk home">
          <img src="/favicon.svg" alt="" width={26} height={26} className="size-[26px]" />
          <span className="font-display text-xl tracking-tight">
            MonoDesk<span className="text-accent">.</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-4 text-muted md:flex lg:gap-7" aria-label="Store">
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
          {loading ? null : user ? (
            <details className="group relative hidden md:block">
              <summary className="flex h-11 cursor-pointer list-none items-center sm:h-10 gap-2 rounded-control pl-1 pr-3 text-[11px] font-medium uppercase tracking-[0.14em] text-ink transition-colors hover:bg-paper-deep [&::-webkit-details-marker]:hidden">
                <span className="grid size-8 place-items-center rounded-pill bg-ink text-paper"><UserIcon className="size-4" /></span>
                <span className="max-w-24 truncate normal-case tracking-normal">{user.name.split(" ")[0]}</span>
              </summary>
              <div className="absolute right-0 top-12 w-56 overflow-hidden rounded-surface border border-line bg-surface shadow-pop">
                <div className="border-b border-line px-4 py-3">
                  <p className="truncate text-sm font-medium text-ink">{user.name}</p>
                  <p className="truncate text-xs text-muted">{user.email}</p>
                </div>
                <Link to="/account" className="block px-4 py-2.5 text-sm text-ink-soft hover:bg-paper-deep">
                  Profile and orders
                </Link>
                <Link to="/track-order" className="block px-4 py-2.5 text-sm text-ink-soft hover:bg-paper-deep">
                  Track an order
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="block w-full px-4 py-2.5 text-left text-sm text-ink-soft hover:bg-paper-deep"
                >
                  Sign out
                </button>
              </div>
            </details>
          ) : (
            <Link
              to="/login"
              className="hidden h-10 items-center gap-2 rounded-control px-3 text-[11px] font-medium uppercase tracking-[0.16em] text-ink transition-colors hover:bg-paper-deep md:inline-flex"
            >
              <UserIcon className="size-4" />
              Sign in
            </Link>
          )}

          <Link
            to={user ? "/account" : "/login"}
            aria-label={user ? "Your account" : "Sign in"}
            className="inline-flex size-11 items-center justify-center rounded-control text-ink transition-colors hover:bg-paper-deep md:hidden"
          >
            <UserIcon className="size-5" />
          </Link>

          <Link
            to="/cart"
            aria-label={"Cart, " + totalQuantity + (totalQuantity === 1 ? " item" : " items")}
            className="relative inline-flex h-11 items-center gap-1.5 rounded-control px-2.5 text-[11px] font-medium uppercase tracking-[0.16em] text-ink transition-colors hover:bg-paper-deep sm:h-10 sm:gap-2 sm:px-3"
          >
            <CartIcon className="size-5" />
            <span className="hidden sm:inline">Cart</span>
            <span className="inline-flex min-w-5 items-center justify-center rounded-pill bg-ink px-1.5 py-0.5 text-[10px] text-paper tabular-nums">
              {totalQuantity}
            </span>
          </Link>

          <button
            type="button"
            className="inline-flex size-11 items-center justify-center rounded-control text-ink transition-colors hover:bg-paper-deep md:hidden"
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
        <nav id="mobile-menu" className="border-t border-line bg-paper px-4 pb-4 pt-2 md:hidden" aria-label="Store">
          <NavLink to="/products" end onClick={() => setMenuOpen(false)} className="block border-b border-line py-3 text-sm text-ink">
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

          <div className="mt-4 rounded-surface bg-paper-deep px-4 py-3">
            {user ? (
              <div className="space-y-2">
                <p className="text-sm font-medium text-ink">{user.name}</p>
                <p className="truncate text-xs text-muted">{user.email}</p>
                <div className="flex flex-wrap gap-4 pt-1 text-sm">
                  <Link to="/account" onClick={() => setMenuOpen(false)} className="underline underline-offset-4">
                    Profile
                  </Link>
                  <Link to="/track-order" onClick={() => setMenuOpen(false)} className="underline underline-offset-4">
                    Track order
                  </Link>
                  <button type="button" onClick={handleSignOut} className="underline underline-offset-4">
                    Sign out
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-4">
                <span className="text-sm text-muted">Have an account?</span>
                <span className="flex gap-4 text-sm">
                  <Link to="/login" onClick={() => setMenuOpen(false)} className="font-medium underline underline-offset-4">
                    Sign in
                  </Link>
                  <Link to="/register" onClick={() => setMenuOpen(false)} className="underline underline-offset-4">
                    Create
                  </Link>
                </span>
              </div>
            )}
          </div>
        </nav>
      ) : null}
    </header>
  );
}
