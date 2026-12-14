import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { SiteFooter } from "./components/SiteFooter";
import { SiteHeader } from "./components/SiteHeader";
import { PageSkeleton } from "./components/ui";
import { AccountPage } from "./pages/store/AccountPage";
import { CartPage } from "./pages/store/CartPage";
import { CheckoutPage } from "./pages/store/CheckoutPage";
import { ConfirmationPage } from "./pages/store/ConfirmationPage";
import { ForgotPasswordPage } from "./pages/store/ForgotPasswordPage";
import { HomePage } from "./pages/store/HomePage";
import { InfoPage } from "./pages/store/InfoPage";
import { LoginPage } from "./pages/store/LoginPage";
import { NotFoundPage } from "./pages/store/NotFoundPage";
import { ProductPage } from "./pages/store/ProductPage";
import { ProductsPage } from "./pages/store/ProductsPage";
import { RegisterPage } from "./pages/store/RegisterPage";
import { ResetPasswordPage } from "./pages/store/ResetPasswordPage";
import { TermsPage } from "./pages/store/TermsPage";
import { TrackOrderPage } from "./pages/store/TrackOrderPage";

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

function StoreShell({ children }: { children: React.ReactNode }) {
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

function storePage(element: React.ReactNode) {
  return <StoreShell>{element}</StoreShell>;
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
