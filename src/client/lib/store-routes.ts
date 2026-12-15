// Store-page chunks that are not part of the initial browse experience.
// lazy() and the hover/focus prefetch share this map, so both request exactly
// the same module and Vite emits one chunk per page.
export const storePageLoaders = {
  AccountPage: () => import("../pages/store/AccountPage"),
  CartPage: () => import("../pages/store/CartPage"),
  CheckoutPage: () => import("../pages/store/CheckoutPage"),
  ConfirmationPage: () => import("../pages/store/ConfirmationPage"),
  ForgotPasswordPage: () => import("../pages/store/ForgotPasswordPage"),
  InfoPage: () => import("../pages/store/InfoPage"),
  LoginPage: () => import("../pages/store/LoginPage"),
  NotFoundPage: () => import("../pages/store/NotFoundPage"),
  RegisterPage: () => import("../pages/store/RegisterPage"),
  ResetPasswordPage: () => import("../pages/store/ResetPasswordPage"),
  TermsPage: () => import("../pages/store/TermsPage"),
  TrackOrderPage: () => import("../pages/store/TrackOrderPage"),
} as const;

export type StorePageName = keyof typeof storePageLoaders;

/** Warm a route chunk from a link's pointer or focus handlers. Failures are non-fatal: navigation loads it again. */
export function prefetchStorePage(name: StorePageName): void {
  void storePageLoaders[name]().catch((error: unknown) => {
    console.warn("Could not prefetch the " + name + " page chunk", error);
  });
}

export function storePagePrefetchHandlers(name: StorePageName) {
  const warm = () => prefetchStorePage(name);
  return { onPointerEnter: warm, onPointerDown: warm, onFocus: warm };
}
