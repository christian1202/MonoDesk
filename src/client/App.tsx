import { lazy, Suspense, useEffect, type ComponentType, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { SiteFooter } from "./components/SiteFooter";
import { SiteHeader } from "./components/SiteHeader";
import { PageSkeleton } from "./components/ui";
import { HomePage } from "./pages/store/HomePage";
import { ProductPage } from "./pages/store/ProductPage";
import { ProductsPage } from "./pages/store/ProductsPage";
import { storePageLoaders } from "./lib/store-routes";

// Browse routes stay eager so opening a product never waits on a chunk.
// Every other store page loads on demand from the shared loader map in
// lib/store-routes, so a link prefetch and the route load request the same chunk.
// Store pages use named exports; lazy() expects a default export.
function lazyNamed<M, K extends keyof M>(loader: () => Promise<M>, name: K) {
  return lazy(async () => ({ default: (await loader())[name] as ComponentType }));
}

const AccountPage = lazyNamed(storePageLoaders.AccountPage, "AccountPage");
const CartPage = lazyNamed(storePageLoaders.CartPage, "CartPage");
const CheckoutPage = lazyNamed(storePageLoaders.CheckoutPage, "CheckoutPage");
const ConfirmationPage = lazyNamed(storePageLoaders.ConfirmationPage, "ConfirmationPage");
const ForgotPasswordPage = lazyNamed(storePageLoaders.ForgotPasswordPage, "ForgotPasswordPage");
const InfoPage = lazyNamed(storePageLoaders.InfoPage, "InfoPage");
const LoginPage = lazyNamed(storePageLoaders.LoginPage, "LoginPage");
const NotFoundPage = lazyNamed(storePageLoaders.NotFoundPage, "NotFoundPage");
const RegisterPage = lazyNamed(storePageLoaders.RegisterPage, "RegisterPage");
const ResetPasswordPage = lazyNamed(storePageLoaders.ResetPasswordPage, "ResetPasswordPage");
const TermsPage = lazyNamed(storePageLoaders.TermsPage, "TermsPage");
const TrackOrderPage = lazyNamed(storePageLoaders.TrackOrderPage, "TrackOrderPage");

// The whole admin area is a separate chunk: the storefront never pays for it.
const AdminLayout = lazy(() => import("./pages/admin/AdminLayout"));
const AdminCategoriesPage = lazy(() => import("./pages/admin/AdminCategoriesPage"));
const AdminCustomersPage = lazy(() => import("./pages/admin/AdminCustomersPage"));
const AdminLoginPage = lazy(() => import("./pages/admin/AdminLoginPage"));
const AdminOrderDetailPage = lazy(() => import("./pages/admin/AdminOrderDetailPage"));
const AdminOrdersPage = lazy(() => import("./pages/admin/AdminOrdersPage"));
const AdminOverviewPage = lazy(() => import("./pages/admin/AdminOverviewPage"));
const AdminProductsPage = lazy(() => import("./pages/admin/AdminProductsPage"));
const AdminPromosPage = lazy(() => import("./pages/admin/AdminPromosPage"));
const AdminReviewsPage = lazy(() => import("./pages/admin/AdminReviewsPage"));
const AdminReturnsPage = lazy(() => import("./pages/admin/AdminReturnsPage"));

function ScrollToTop() {
  const location = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [location.pathname]);
  return null;
}

function StoreShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="content" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

// The Suspense boundary sits inside StoreShell so the header and footer stay
// mounted while a lazy store page chunk is fetched.
function storePage(element: ReactNode) {
  return (
    <StoreShell>
      <Suspense fallback={<PageSkeleton label="Loading page" />}>{element}</Suspense>
    </StoreShell>
  );
}

export function App() {
  return (
    <>
      <ScrollToTop />
      <Suspense fallback={<PageSkeleton label="Loading console" />}>
        <Routes>
          <Route path="/" element={storePage(<HomePage />)} />
          <Route path="/products" element={storePage(<ProductsPage />)} />
          <Route path="/products/:slug" element={storePage(<ProductPage />)} />
          <Route path="/cart" element={storePage(<CartPage />)} />
          <Route path="/checkout" element={storePage(<CheckoutPage />)} />
          <Route path="/order/:orderNumber" element={storePage(<ConfirmationPage />)} />
          <Route path="/login" element={storePage(<LoginPage />)} />
          <Route path="/register" element={storePage(<RegisterPage />)} />
          <Route path="/forgot-password" element={storePage(<ForgotPasswordPage />)} />
          <Route path="/reset-password" element={storePage(<ResetPasswordPage />)} />
          <Route path="/account" element={storePage(<AccountPage />)} />
          <Route path="/track-order" element={storePage(<TrackOrderPage />)} />
          <Route path="/support/:slug" element={storePage(<InfoPage />)} />
          <Route path="/studio/:slug" element={storePage(<InfoPage />)} />
          <Route path="/terms" element={storePage(<TermsPage />)} />

          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Navigate to="overview" replace />} />
            <Route path="overview" element={<AdminOverviewPage />} />
            <Route path="products" element={<AdminProductsPage />} />
            <Route path="categories" element={<AdminCategoriesPage />} />
            <Route path="orders" element={<AdminOrdersPage />} />
            <Route path="orders/:orderId" element={<AdminOrderDetailPage />} />
            <Route path="customers" element={<AdminCustomersPage />} />
            <Route path="promos" element={<AdminPromosPage />} />
            <Route path="reviews" element={<AdminReviewsPage />} />
            <Route path="returns" element={<AdminReturnsPage />} />
          </Route>

          <Route path="*" element={storePage(<NotFoundPage />)} />
        </Routes>
      </Suspense>
    </>
  );
}
