import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AdminPageSkeleton } from "../../components/admin";
import { ErrorNotice, Skeleton, cx } from "../../components/ui";
import { api } from "../../lib/api";

const NAV = [
  { to: "overview", label: "Overview" },
  { to: "products", label: "Products" },
  { to: "categories", label: "Categories" },
  { to: "orders", label: "Orders" },
  { to: "customers", label: "Customers" },
  { to: "promos", label: "Promo codes" },
  { to: "reviews", label: "Reviews" },
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [state, setState] = useState<
    { status: "loading" } | { status: "ready"; email: string } | { status: "error"; error: unknown }
  >({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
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
      import("./AdminCustomersPage"),
      import("./AdminPromosPage"),
      import("./AdminReviewsPage"),
    ]).catch(() => undefined);
  }, [state.status]);

  const signOut = useCallback(async () => {
    setSigningOut(true);
    try {
      await api("/api/admin/logout", { method: "POST" });
    } finally {
      navigate("/admin/login", { replace: true });
    }
  }, [navigate]);

  if (state.status === "loading") {
    return (
      <div className="flex min-h-dvh flex-col bg-paper md:flex-row" role="status" aria-busy="true" aria-label="Checking admin session">
        <aside className="space-y-4 bg-ink px-5 py-6 md:w-60 md:shrink-0">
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

  return (
    <div className="flex min-h-dvh flex-col bg-paper md:flex-row">
      <aside className="flex flex-col justify-between bg-ink text-paper md:w-60 md:shrink-0">
        <div>
          <div className="flex items-center justify-between px-5 pb-5 pt-6">
            <Link to="/admin/overview" className="font-display text-xl">
              MonoDesk<span className="text-accent">.</span>
            </Link>
            <span className="rounded-pill border border-paper/25 px-2 py-0.5 text-[9px] uppercase tracking-[0.16em] text-paper/70">
              Console
            </span>
          </div>
          <nav aria-label="Admin" className="hidden px-3 md:block">
            <ul className="space-y-0.5">
              {NAV.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    className={({ isActive }) =>
                      cx(
                        "flex items-center justify-between rounded-control px-3 py-2 text-sm transition-colors",
                        isActive ? "bg-paper/10 text-paper" : "text-paper/65 hover:bg-paper/5 hover:text-paper",
                      )
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Admin" className="overflow-x-auto border-t border-paper/10 px-3 py-2 md:hidden">
            <ul className="flex gap-1">
              {NAV.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    className={({ isActive }) =>
                      cx(
                        "whitespace-nowrap rounded-control px-3 py-1.5 text-xs transition-colors",
                        isActive ? "bg-paper/10 text-paper" : "text-paper/65",
                      )
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="space-y-3 px-5 py-5 text-xs">
          <p className="text-paper/50">Signed in as</p>
          <p className="truncate text-paper/90">{state.email}</p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link to="/" className="inline-flex min-h-11 items-center text-paper/70 underline underline-offset-4 hover:text-paper sm:min-h-0">
              View store
            </Link>
            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              className="inline-flex min-h-11 items-center text-paper/70 underline underline-offset-4 hover:text-paper disabled:opacity-50 sm:min-h-0"
            >
              {signingOut ? "Signing out" : "Sign out"}
            </button>
          </div>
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
