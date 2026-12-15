import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Alert, Button, PageLoader } from "../../components/ui";
import { ApiError } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { formatDate } from "../../lib/format";
import { OrderHistorySection } from "./account/OrderHistorySection";
import { PasswordSection } from "./account/PasswordSection";
import { ProfileSection } from "./account/ProfileSection";

export {
  OrderActions,
  OrderEligibilityHints,
  OrderTimeline,
  ReturnStatusBadge,
  ReturnSummaryCard,
} from "./account/OrderShared";

const HELP_LINKS = [
  { label: "Track an order", to: "/track-order" },
  { label: "Shipping and returns", to: "/support/shipping-returns" },
  { label: "Contact support", to: "/support/contact" },
  { label: "Terms & Conditions", to: "/terms" },
];

const SIGN_OUT_FALLBACK_MESSAGE = "We could not reach the server. Check your connection and try again.";

export function AccountPage() {
  const { status, user, loading, setUser, signOut, retry } = useAuth();
  const navigate = useNavigate();
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  if (loading) return <PageLoader label="Loading your account" />;
  if (status === "unavailable") {
    return (
      <div className="mx-auto max-w-lg px-4 py-20">
        <Alert tone="error" title="We could not load your account">
          <p>Check your connection and try again. You have not been signed out.</p>
          <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={() => void retry()}>
            Try again
          </Button>
        </Alert>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: "/account" }} />;

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError(null);
    try {
      await signOut();
      navigate("/", { replace: true });
    } catch (error) {
      setSignOutError(
        error instanceof ApiError ? error.message || SIGN_OUT_FALLBACK_MESSAGE : SIGN_OUT_FALLBACK_MESSAGE,
      );
    } finally {
      setSigningOut(false);
    }
  }

  const initials = user.name
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="mx-auto max-w-[1100px] px-4 py-8 sm:px-6 sm:py-12">
      <header className="flex flex-col gap-5 border-b border-line pb-8 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <span
            aria-hidden="true"
            className="grid size-14 shrink-0 place-items-center rounded-pill bg-ink text-base font-medium text-paper"
          >
            {initials}
          </span>
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.2em] text-muted">Your account</p>
            <h1 className="break-words font-display text-2xl sm:text-3xl">{user.name}</h1>
            <p className="mt-1 break-words text-sm text-muted">{user.email}</p>
            <p className="text-xs text-muted">Member since {formatDate(user.createdAt)}</p>
          </div>
        </div>
        <Button variant="secondary" loading={signingOut} onClick={handleSignOut} className="w-full sm:w-auto">
          Sign out
        </Button>
      </header>

      {signOutError ? (
        <div className="mt-4">
          <Alert tone="error">{signOutError}</Alert>
        </div>
      ) : null}

      <div className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-8">
        <ProfileSection user={user} onUserUpdated={setUser} />

        <div className="space-y-6">
          <PasswordSection />

          <section className="rounded-panel border border-line bg-surface p-5 sm:p-6">
            <h2 className="text-lg">Need a hand?</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">Delivery questions, returns and store policies.</p>
            <ul className="mt-4 divide-y divide-line border-y border-line text-sm">
              {HELP_LINKS.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="flex min-h-11 items-center justify-between gap-3 py-2 text-ink-soft transition-colors hover:text-ink"
                  >
                    {link.label}
                    <span aria-hidden="true" className="text-muted">
                      →
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <OrderHistorySection user={user} />
    </div>
  );
}
