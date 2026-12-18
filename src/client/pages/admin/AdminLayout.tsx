import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AdminPageSkeleton } from "../../components/admin";
import { Alert, ErrorNotice, Skeleton, cx, errorMessage } from "../../components/ui";
import { api } from "../../lib/api";

const NAV: { to: string; label: string; icon: string }[] = [
  {
    to: "overview",
    label: "Overview",
    icon: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  },
  {
    to: "products",
    label: "Products",
    icon: "M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM12 12l8-4.5M12 12v9M12 12L4 7.5",
  },
  {
    to: "categories",
    label: "Categories",
    icon: "M4 11V4h7l9 9-7 7-9-9zM8 8h.01",
  },
  {
    to: "orders",
    label: "Orders",
    icon: "M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6",
  },
  {
    to: "returns",
    label: "Returns",
    icon: "M9 14l-4-4 4-4M5 10h9a5 5 0 015 5v1",
  },
  {
    to: "customers",
    label: "Customers",
    icon: "M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8M22 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75",
  },
  {
    to: "promos",
    label: "Promo codes",
    icon: "M3 8a2 2 0 012-2h14a2 2 0 012 2v2a2 2 0 000 4v2a2 2 0 01-2 2H5a2 2 0 01-2-2v-2a2 2 0 000-4V8zM9 9l6 6M9.5 9.5h.01M14.5 14.5h.01",
  },
  {
    to: "reviews",
    label: "Reviews",
    icon: "M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1L3.2 9.4l6.1-.9L12 3z",
  },
];

function NavGlyph({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-4 shrink-0"
    >
      <path d={d} />
    </svg>
  );
}

const ADMIN_MOBILE_MENU_ID = "admin-mobile-nav";

function AdminBrand() {
  return (
    <Link to="/admin/overview" className="inline-flex items-center gap-2.5 font-display text-xl leading-none">
      <span
        aria-hidden="true"
        className="grid size-8 place-items-center rounded-control bg-paper/10 font-sans text-xs font-medium tracking-[0.08em] text-paper"
      >
        M
      </span>
      <span>
        MonoDesk<span className="text-accent">.</span>
      </span>
    </Link>
  );
}

function ConsoleBadge() {
  return (
    <span className="rounded-pill border border-paper/25 px-2 py-0.5 text-[9px] uppercase tracking-[0.16em] text-paper/70">
      Console
    </span>
  );
}

function HamburgerIcon({ open }: { open: boolean }) {
  return (
    <span className="relative block h-3 w-4">
      <span
        className={cx("absolute left-0 h-px w-4 bg-current transition-transform", open ? "top-1.5 rotate-45" : "top-0")}
      />
      <span className={cx("absolute left-0 top-1.5 h-px w-4 bg-current transition-opacity", open && "opacity-0")} />
      <span
        className={cx(
          "absolute left-0 h-px w-4 bg-current transition-transform",
          open ? "top-1.5 -rotate-45" : "top-3",
        )}
      />
    </span>
  );
}

function AdminNav({ variant }: { variant: "sidebar" | "grid" }) {
  const sidebar = variant === "sidebar";
  return (
    <nav aria-label="Admin" className={sidebar ? "hidden px-3 md:block" : "px-3 py-3"}>
      <p
        className={cx(
          "pb-2 text-[10px] font-medium uppercase tracking-[0.2em] text-paper/40",
          sidebar ? "px-3" : "px-1",
        )}
      >
        Workspace
      </p>
      <ul className={sidebar ? "space-y-1" : "grid grid-cols-4 gap-1"}>
        {NAV.map((item) => (
          <li key={item.to} className={sidebar ? undefined : "min-w-0"}>
            <NavLink
              to={item.to}
              className={({ isActive }) =>
                cx(
                  sidebar
                    ? "group flex items-center gap-3 rounded-control px-3 py-2.5 text-sm transition-colors"
                    : "flex min-h-[3.75rem] flex-col items-center justify-center gap-1.5 rounded-control px-1 py-2 text-center text-[11px] leading-tight transition-colors",
                  isActive
                    ? sidebar
                      ? "bg-paper text-ink shadow-card"
                      : "bg-paper text-ink"
                    : "text-paper/65 hover:bg-paper/10 hover:text-paper",
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cx(
                      sidebar && "transition-colors",
                      isActive ? "text-accent" : sidebar ? "text-paper/45 group-hover:text-paper/80" : "text-paper/45",
                    )}
                  >
                    <NavGlyph d={item.icon} />
                  </span>
                  <span className={sidebar ? "flex-1" : "whitespace-nowrap"}>{item.label}</span>
                  {sidebar && isActive ? <span aria-hidden="true" className="size-1.5 rounded-pill bg-accent" /> : null}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function AdminAccount({
  email,
  initial,
  signingOut,
  onSignOut,
  signOutError,
}: {
  email: string;
  initial: string;
  signingOut: boolean;
  onSignOut: () => void;
  signOutError: unknown;
}) {
  return (
    <div className="border-t border-paper/10 px-4 py-3 text-xs md:px-5 md:py-5">
      <div className="flex items-center gap-3 md:block md:space-y-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-pill bg-paper/10 text-[11px] font-medium text-paper/80"
          >
            {initial}
          </span>
          <div className="min-w-0">
            <p className="hidden text-paper/50 md:block">Signed in as</p>
            <p className="truncate text-paper/90">{email}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-x-3 md:flex-wrap md:gap-x-4 md:gap-y-1 md:pt-1">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center text-paper/70 underline underline-offset-4 hover:text-paper sm:min-h-0"
          >
            View store
          </Link>
          <button
            type="button"
            onClick={onSignOut}
            disabled={signingOut}
            className="inline-flex min-h-11 items-center text-paper/70 underline underline-offset-4 hover:text-paper disabled:opacity-50 sm:min-h-0"
          >
            {signingOut ? "Signing out" : "Sign out"}
          </button>
        </div>
      </div>
      {signOutError ? (
        <Alert tone="error" title="You are still signed in">
          {errorMessage(signOutError)}
        </Alert>
      ) : null}
    </div>
  );
}

export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [state, setState] = useState<
    { status: "loading" } | { status: "ready"; email: string } | { status: "error"; error: unknown }
  >({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<unknown>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  // Keep the path in a ref so the session check below can redirect after a 401
  // without depending on the route. The old dependency on location.pathname made
  // every admin click tear the page down, re-check /api/admin/me and remount the
  // section, which doubled requests and added a full skeleton flash each time.
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;
  // useNavigate returns a new function when the location changes in this router,
  // so keeping it out of the effect deps stops a route change from re-running the
  // session check. The ref always holds the current navigator.
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  // Close the mobile menu whenever a link changes the route.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      menuButtonRef.current?.focus();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  useEffect(() => {
    let active = true;
    setState({ status: "loading" });
    api<{ admin: { email: string } }>("/api/admin/me")
      .then((body) => {
        if (active) {
          setState({ status: "ready", email: body.admin.email });
        }
      })
      .catch((error: unknown) => {
        if (!active) {
          return;
        }
        if (error instanceof Error && "status" in error && (error as { status: number }).status === 401) {
          navigateRef.current("/admin/login", { replace: true, state: { from: pathnameRef.current } });
          return;
        }
        setState({ status: "error", error });
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  // Warm the lazy admin page chunks once the console is open. Clicking a section
  // then renders from the local cache instead of waiting for a chunk download.
  useEffect(() => {
    if (state.status !== "ready") return;
    // Start warming as soon as the console is open. The sections are a few kB each
    // and the browser caches the modules, so a click never waits on a download.
    void Promise.all([
      import("./AdminOverviewPage"),
      import("./AdminProductsPage"),
      import("./AdminCategoriesPage"),
      import("./AdminOrdersPage"),
      import("./AdminOrderDetailPage"),
      import("./AdminReturnsPage"),
      import("./AdminCustomersPage"),
      import("./AdminPromosPage"),
      import("./AdminReviewsPage"),
    ]).catch(() => undefined);
  }, [state.status]);

  const signOut = useCallback(async () => {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError(null);
    try {
      await api("/api/admin/logout", { method: "POST" });
      navigate("/admin/login", { replace: true });
    } catch (error) {
      setSignOutError(error);
    } finally {
      setSigningOut(false);
    }
  }, [navigate, signingOut]);

  if (state.status === "loading") {
    return (
      <div
        className="flex min-h-dvh flex-col bg-paper md:flex-row"
        role="status"
        aria-busy="true"
        aria-label="Checking admin session"
      >
        <aside className="space-y-4 bg-ink px-5 py-6 md:w-64 md:shrink-0">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-9 w-full rounded-control" />
          <Skeleton className="h-9 w-full rounded-control" />
          <Skeleton className="h-9 w-full rounded-control" />
          <Skeleton className="h-9 w-full rounded-control" />
          <Skeleton className="h-9 w-full rounded-control" />
        </aside>
        <div className="min-w-0 flex-1">
          <div className="mx-auto max-w-[1100px] px-4 py-8 sm:px-8 sm:py-10">
            <AdminPageSkeleton rows={5} label="Checking admin session" />
          </div>
        </div>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="mx-auto max-w-lg px-4 py-20">
        <ErrorNotice error={state.error} onRetry={() => setAttempt((value) => value + 1)} />
      </div>
    );
  }

  const initial = state.email.trim().charAt(0).toUpperCase() || "A";

  return (
    <div className="flex min-h-dvh flex-col bg-paper md:flex-row">
      <aside className="sticky top-0 z-40 flex flex-col justify-between border-b border-paper/10 bg-ink text-paper md:h-dvh md:w-64 md:shrink-0 md:overflow-y-auto md:border-b-0 md:border-r">
        <div className="relative md:hidden">
          <div className="flex items-center justify-between gap-3 px-5 py-4">
            <AdminBrand />
            <div className="flex items-center gap-1.5">
              <ConsoleBadge />
              <button
                ref={menuButtonRef}
                type="button"
                aria-expanded={menuOpen}
                aria-controls={ADMIN_MOBILE_MENU_ID}
                aria-label={menuOpen ? "Close admin menu" : "Open admin menu"}
                onClick={() => setMenuOpen((open) => !open)}
                className="inline-flex size-11 items-center justify-center rounded-control text-paper transition-colors hover:bg-paper/10 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/40"
              >
                <HamburgerIcon open={menuOpen} />
              </button>
            </div>
          </div>
          <div
            id={ADMIN_MOBILE_MENU_ID}
            hidden={!menuOpen}
            className="absolute inset-x-0 top-full z-50 max-h-[calc(100dvh-4.75rem)] overflow-y-auto overscroll-contain border-y border-paper/10 bg-ink"
          >
            <AdminNav variant="grid" />
            <AdminAccount
              email={state.email}
              initial={initial}
              signingOut={signingOut}
              onSignOut={signOut}
              signOutError={signOutError}
            />
          </div>
        </div>
        <div className="hidden md:flex md:min-h-0 md:flex-1 md:flex-col md:justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 px-5 pb-5 pt-6">
              <AdminBrand />
              <ConsoleBadge />
            </div>
            <AdminNav variant="sidebar" />
          </div>
          <AdminAccount
            email={state.email}
            initial={initial}
            signingOut={signingOut}
            onSignOut={signOut}
            signOutError={signOutError}
          />
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <div className="mx-auto max-w-[1100px] px-4 py-8 sm:px-8 sm:py-10">
          {/* The route-level Suspense boundary in App.tsx is outside this layout.
              Without a boundary here, a lazy section chunk suspends the whole tree,
              unmounts the console shell and re-runs the session check on click. */}
          <Suspense fallback={<AdminPageSkeleton rows={5} label="Loading section" />}>
            <Outlet />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
