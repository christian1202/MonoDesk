import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import type { AccountOrderSummary, OrderDetail, OrderEvent, OrderReturnSummary } from "../../../shared/dto";
import { COUNTRIES, byCode, countryName } from "../../../shared/countries";
import { RETURN_REASONS, type OrderStatus, type ReturnReason, type ReturnStatus } from "../../../shared/order-rules";
import { passwordMeetsRules } from "../../../shared/password";
import { phoneError, splitE164, toE164 } from "../../../shared/phone";
import { PasswordStrength } from "../../components/PasswordStrength";
import { PhoneField } from "../../components/PhoneField";
import { MapsLink } from "../../components/MapsLink";
import {
  Alert,
  Button,
  Field,
  PageLoader,
  SectionHeading,
  Skeleton,
  StatusBadge,
  cx,
  inputClass,
  invalidClass,
  selectClass,
  textareaClass,
} from "../../components/ui";
import { api, ApiError, fieldErrors } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { formatCentavos, formatDate, formatDateTime } from "../../lib/format";

const HELP_LINKS = [
  { label: "Track an order", to: "/track-order" },
  { label: "Shipping and returns", to: "/support/shipping-returns" },
  { label: "Contact support", to: "/support/contact" },
  { label: "Terms & Conditions", to: "/terms" },
];

const RETURN_TONES: Record<ReturnStatus, string> = {
  Requested: "bg-[#f5eddd] text-[#7a5a20] border-[#e2d2b2]",
  Approved: "bg-[#e6f1ef] text-[#2c625a] border-[#c3ded9]",
  Declined: "bg-[#f8ecea] text-[#7c3a34] border-[#e0c4bf]",
  Received: "bg-[#e9f2e6] text-[#3a6335] border-[#c9dcc3]",
};

export function ReturnStatusBadge({ status }: { status: ReturnStatus }) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-pill border px-2.5 py-0.5 text-[11px] font-medium tracking-wide",
        RETURN_TONES[status],
      )}
    >
      Return: {status}
    </span>
  );
}

const EVENT_AUTHOR_LABELS: Record<OrderEvent["createdBy"], string> = {
  system: "Store system",
  admin: "Store team",
  customer: "You",
};

/** Customer-facing vertical timeline; internal notes are never rendered. */
export function OrderTimeline({ events }: { events: readonly OrderEvent[] | null | undefined }) {
  const visible = (events ?? []).filter((event) => event.isCustomerVisible !== false);
  if (visible.length === 0) {
    return (
      <p className="text-sm leading-relaxed text-muted">Timeline updates will appear here as your order moves along.</p>
    );
  }

  return (
    <ol className="ml-1 space-y-4 border-l border-line pl-5">
      {visible.map((event, index) => (
        <li key={event.id} className="relative min-w-0">
          <span
            aria-hidden="true"
            className={cx(
              "absolute -left-[1.5625rem] top-1.5 size-2.5 rounded-pill border-2 border-surface",
              index === visible.length - 1 ? "bg-accent" : "bg-line-strong",
            )}
          />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <StatusBadge status={event.status} />
            <span className="inline-flex items-center rounded-pill border border-line bg-paper px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em] text-muted">
              {EVENT_AUTHOR_LABELS[event.createdBy] ?? event.createdBy}
            </span>
            <time dateTime={event.createdAt} className="text-xs text-muted">
              {formatDateTime(event.createdAt)}
            </time>
          </div>
          {event.note ? (
            <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-relaxed text-ink-soft">{event.note}</p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

export function ReturnSummaryCard({ latestReturn }: { latestReturn: OrderReturnSummary | null | undefined }) {
  if (!latestReturn) return null;
  return (
    <div className="min-w-0 space-y-3 rounded-surface border border-line bg-paper p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-medium text-ink">Latest return request</h3>
          <p className="text-xs text-muted">
            Requested {formatDateTime(latestReturn.createdAt)}
            {latestReturn.resolvedAt ? ` · Resolved ${formatDateTime(latestReturn.resolvedAt)}` : ""}
          </p>
        </div>
        <ReturnStatusBadge status={latestReturn.status} />
      </div>
      <dl className="space-y-2 text-sm">
        <div>
          <dt className="text-[11px] uppercase tracking-[0.16em] text-muted">Reason</dt>
          <dd className="mt-0.5 break-words">{latestReturn.reason}</dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-[0.16em] text-muted">Details</dt>
          <dd className="mt-0.5 whitespace-pre-line break-words leading-relaxed text-ink-soft">
            {latestReturn.details}
          </dd>
        </div>
        {latestReturn.adminNote ? (
          <div>
            <dt className="text-[11px] uppercase tracking-[0.16em] text-muted">Note from our team</dt>
            <dd className="mt-0.5 whitespace-pre-line break-words leading-relaxed text-ink-soft">
              {latestReturn.adminNote}
            </dd>
          </div>
        ) : null}
      </dl>
      {latestReturn.status === "Requested" ? (
        <p className="text-xs leading-relaxed text-muted">We will review your request and update this status.</p>
      ) : null}
      {latestReturn.status === "Approved" ? (
        <p className="text-xs leading-relaxed text-muted">
          Your return is approved. We will mark it received once the item reaches us.
        </p>
      ) : null}
    </div>
  );
}

interface EligibilityOrder {
  status: OrderStatus;
  canCancel: boolean;
  canReturnRequest: boolean;
  latestReturnStatus?: ReturnStatus | null;
}

function eligibilityHints(order: EligibilityOrder): string[] {
  const hints: string[] = [];
  if (!order.canCancel) {
    if (order.status === "Cancelled") {
      hints.push("This order is cancelled and can no longer be changed.");
    } else if (order.status !== "Pending" && order.status !== "Confirmed") {
      hints.push("Cancellation is only available while an order is Pending or Confirmed.");
    }
  }
  if (!order.canReturnRequest && order.status !== "Cancelled") {
    if (order.status !== "Completed") {
      hints.push("Returns can be requested once your order is marked Completed.");
    } else if (order.latestReturnStatus === "Requested" || order.latestReturnStatus === "Approved") {
      hints.push("A return request for this order is already in progress.");
    } else if (order.latestReturnStatus === "Received") {
      hints.push("This order already has a completed return.");
    } else {
      hints.push("Returns are not available for this order right now.");
    }
  }
  if (order.canReturnRequest && order.latestReturnStatus === "Declined") {
    hints.push("Your previous return request was declined. You can submit a new request if you still need help.");
  }
  return hints;
}

export function OrderEligibilityHints({ order }: { order: EligibilityOrder }) {
  const hints = eligibilityHints(order);
  if (hints.length === 0) return null;
  return (
    <div className="space-y-1 text-xs leading-relaxed text-muted">
      {hints.map((hint) => (
        <p key={hint}>{hint}</p>
      ))}
    </div>
  );
}

function orderActionErrorMessage(error: unknown, action: "cancel" | "return", isGuest: boolean): string {
  if (error instanceof ApiError) {
    if (error.status === 409) {
      return (
        error.message ||
        (action === "cancel"
          ? "This order can no longer be cancelled. Refresh to see its latest status."
          : "A return request cannot be submitted for this order right now. Refresh to see its latest status.")
      );
    }
    if (error.status === 404) {
      return isGuest
        ? "We couldn't find an order matching that order number and email. Check both and try again."
        : "We couldn't find that order in your account. Refresh the page and try again.";
    }
    return error.message || "Something went wrong. Please try again.";
  }
  return "We could not reach the server. Check your connection and try again.";
}

interface OrderActionsProps {
  orderNumber: string;
  canCancel: boolean;
  canReturnRequest: boolean;
  status: OrderStatus;
  /** Email used at checkout; when present the guest endpoints are used. */
  guestEmail?: string;
  latestReturnStatus?: ReturnStatus | null;
  onUpdated: (order: OrderDetail, message: string) => void;
  onStale?: () => void;
  showHints?: boolean;
  className?: string;
}

/** Cancel / return controls shared by the account order list and guest tracking. */
export function OrderActions({
  orderNumber,
  canCancel,
  canReturnRequest,
  status,
  guestEmail,
  latestReturnStatus = null,
  onUpdated,
  onStale,
  showHints = true,
  className,
}: OrderActionsProps) {
  const idPrefix = useId();
  const reasonId = idPrefix + "-return-reason";
  const detailsId = idPrefix + "-return-details";
  const isGuest = guestEmail !== undefined;

  const [mode, setMode] = useState<"idle" | "confirmCancel" | "returnForm">("idle");
  const [reason, setReason] = useState<ReturnReason | "">("");
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!canCancel && mode === "confirmCancel") setMode("idle");
    if (!canReturnRequest && mode === "returnForm") setMode("idle");
  }, [canCancel, canReturnRequest, mode]);

  function resetReturnForm() {
    setMode("idle");
    setReason("");
    setDetails("");
    setReasonError(null);
    setDetailsError(null);
    setError(null);
  }

  async function handleCancel() {
    setBusy(true);
    setError(null);
    try {
      const body = await api<{ order: OrderDetail }>(
        isGuest ? "/api/store/orders/cancel" : `/api/account/orders/${encodeURIComponent(orderNumber)}/cancel`,
        {
          method: "POST",
          body: isGuest ? { orderNumber, email: guestEmail } : undefined,
        },
      );
      setMode("idle");
      onUpdated(body.order, "Order cancelled. Any reserved stock has been released.");
    } catch (caught) {
      setError(orderActionErrorMessage(caught, "cancel", isGuest));
      if (caught instanceof ApiError && (caught.status === 409 || caught.status === 404)) {
        onStale?.();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleReturn(event: FormEvent) {
    event.preventDefault();
    const trimmedDetails = details.trim();
    let invalid = false;
    if (!reason) {
      setReasonError("Choose a reason for the return.");
      invalid = true;
    } else {
      setReasonError(null);
    }
    if (trimmedDetails.length < 10) {
      setDetailsError("Tell us what happened (at least 10 characters).");
      invalid = true;
    } else if (trimmedDetails.length > 1000) {
      setDetailsError("Details must be 1000 characters or fewer.");
      invalid = true;
    } else {
      setDetailsError(null);
    }
    if (invalid) return;

    setBusy(true);
    setError(null);
    try {
      const body = await api<{ return: OrderReturnSummary; order: OrderDetail }>(
        isGuest ? "/api/store/orders/return" : `/api/account/orders/${encodeURIComponent(orderNumber)}/return`,
        {
          method: "POST",
          body: isGuest
            ? { orderNumber, email: guestEmail, reason, details: trimmedDetails }
            : { reason, details: trimmedDetails },
        },
      );
      resetReturnForm();
      onUpdated(body.order, "Return request submitted. We will review it and update the status here.");
    } catch (caught) {
      const fields = caught instanceof ApiError ? fieldErrors(caught) : {};
      setReasonError(fields.reason ?? null);
      setDetailsError(fields.details ?? null);
      if (
        Object.keys(fields).length === 0 ||
        (caught instanceof ApiError && (caught.status === 409 || caught.status === 404))
      ) {
        setError(orderActionErrorMessage(caught, "return", isGuest));
      }
      if (caught instanceof ApiError && (caught.status === 409 || caught.status === 404)) {
        onStale?.();
      }
    } finally {
      setBusy(false);
    }
  }

  const hints = eligibilityHints({ status, canCancel, canReturnRequest, latestReturnStatus });
  const hasVisibleContent = Boolean(error) || canCancel || canReturnRequest || (showHints && hints.length > 0);
  if (!hasVisibleContent) return null;

  return (
    <div className={cx("space-y-3", className)}>
      {error ? <Alert tone="error">{error}</Alert> : null}

      {mode === "idle" ? (
        <>
          {canCancel || canReturnRequest ? (
            <div className="flex flex-wrap gap-2">
              {canCancel ? (
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  className="w-full sm:w-auto"
                  onClick={() => {
                    setError(null);
                    setMode("confirmCancel");
                  }}
                >
                  Cancel order
                </Button>
              ) : null}
              {canReturnRequest ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="w-full sm:w-auto"
                  onClick={() => {
                    setError(null);
                    setReasonError(null);
                    setDetailsError(null);
                    setMode("returnForm");
                  }}
                >
                  Request return
                </Button>
              ) : null}
            </div>
          ) : null}
          {showHints ? (
            <OrderEligibilityHints order={{ status, canCancel, canReturnRequest, latestReturnStatus }} />
          ) : null}
        </>
      ) : null}

      {mode === "confirmCancel" && canCancel ? (
        <div
          role="group"
          aria-label="Confirm cancellation"
          className="space-y-3 rounded-surface border border-[#e0c4bf] bg-[#f8ecea] p-4"
        >
          <div className="space-y-1">
            <p className="text-sm font-medium text-[#7c3a34]">Cancel this order?</p>
            <p className="text-xs leading-relaxed text-[#7c3a34]">
              This cannot be undone. Any reserved stock will be released.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="danger"
              size="sm"
              loading={busy}
              onClick={handleCancel}
              className="w-full sm:w-auto"
            >
              Yes, cancel order
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => {
                setMode("idle");
                setError(null);
              }}
              className="w-full sm:w-auto"
            >
              Keep order
            </Button>
          </div>
        </div>
      ) : null}

      {mode === "returnForm" && canReturnRequest ? (
        <form className="space-y-4 rounded-surface border border-line bg-paper p-4" onSubmit={handleReturn} noValidate>
          <div className="space-y-1">
            <h3 className="text-sm font-medium text-ink">Request a return</h3>
            <p className="text-xs leading-relaxed text-muted">
              Tell us why you are sending this order back. We will review it and update the status here.
            </p>
          </div>
          <Field label="Reason" htmlFor={reasonId} required error={reasonError ?? undefined}>
            <select
              id={reasonId}
              className={cx(selectClass, reasonError ? invalidClass : undefined)}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value as ReturnReason | "");
                if (reasonError) setReasonError(null);
              }}
              aria-invalid={reasonError ? true : undefined}
              required
            >
              <option value="">Choose a reason</option>
              {RETURN_REASONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="What happened?"
            htmlFor={detailsId}
            required
            error={detailsError ?? undefined}
            hint="At least 10 characters, up to 1000."
          >
            <textarea
              id={detailsId}
              className={cx(textareaClass, detailsError ? invalidClass : undefined)}
              value={details}
              onChange={(event) => {
                setDetails(event.target.value);
                if (detailsError) setDetailsError(null);
              }}
              maxLength={1000}
              minLength={10}
              aria-invalid={detailsError ? true : undefined}
              placeholder="Describe what happened or what you would like us to know."
              required
            />
          </Field>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="submit" size="sm" loading={busy} className="w-full sm:w-auto">
              Submit return request
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={resetReturnForm}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

export function AccountPage() {
  const { status, user, loading, setUser, signOut, retry } = useAuth();
  const navigate = useNavigate();
  const saved = splitE164(user?.contactNumber);

  const [profile, setProfile] = useState({
    name: "",
    deliveryCountry: "PH",
    deliveryAddress: "",
  });
  const [national, setNational] = useState("");
  const [phoneCountry, setPhoneCountry] = useState(saved.country.code);
  const [profileState, setProfileState] = useState<{ tone: "error" | "success"; message: string } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [passwordState, setPasswordState] = useState<{ tone: "error" | "success"; message: string } | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  const [orders, setOrders] = useState<AccountOrderSummary[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [orderFeedback, setOrderFeedback] = useState<string | null>(null);
  const [expandedOrderNumber, setExpandedOrderNumber] = useState<string | null>(null);
  const [orderDetails, setOrderDetails] = useState<Record<string, OrderDetail>>({});
  const [detailLoading, setDetailLoading] = useState<string | null>(null);
  const [detailErrors, setDetailErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!user) return;
    const parsed = splitE164(user.contactNumber);
    setProfile({
      name: user.name,
      deliveryCountry: user.deliveryCountry ?? "PH",
      deliveryAddress: user.deliveryAddress ?? "",
    });
    setNational(parsed.national);
    setPhoneCountry(parsed.country.code);
  }, [user]);

  const loadOrders = useCallback(async (signal?: AbortSignal) => {
    try {
      const body = await api<{ orders: AccountOrderSummary[] }>("/api/account/orders", { signal });
      if (signal?.aborted) return;
      setOrders(body.orders);
      setOrdersError(null);
    } catch (caught) {
      if (signal?.aborted) return;
      setOrdersError(
        caught instanceof ApiError
          ? caught.message
          : "We could not load your orders. Check your connection and try again.",
      );
    } finally {
      if (!signal?.aborted) setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    setOrdersLoading(true);
    void loadOrders(controller.signal);
    return () => controller.abort();
  }, [user, loadOrders]);

  async function loadOrderDetail(orderNumber: string) {
    setDetailLoading(orderNumber);
    setDetailErrors((previous) => {
      if (!(orderNumber in previous)) return previous;
      const next = { ...previous };
      delete next[orderNumber];
      return next;
    });
    try {
      const body = await api<{ order: OrderDetail }>("/api/account/orders/" + encodeURIComponent(orderNumber));
      setOrderDetails((previous) => ({ ...previous, [body.order.orderNumber]: body.order }));
    } catch (caught) {
      setDetailErrors((previous) => ({
        ...previous,
        [orderNumber]:
          caught instanceof ApiError
            ? caught.status === 404
              ? "We could not find that order in your account. Refresh the page and try again."
              : caught.message
            : "We could not load this order's details. Check your connection and try again.",
      }));
    } finally {
      setDetailLoading((current) => (current === orderNumber ? null : current));
    }
  }

  function toggleOrderDetails(orderNumber: string) {
    if (expandedOrderNumber === orderNumber) {
      setExpandedOrderNumber(null);
      return;
    }
    setExpandedOrderNumber(orderNumber);
    void loadOrderDetail(orderNumber);
  }

  async function handleOrderUpdated(updated: OrderDetail, message: string) {
    setOrderDetails((previous) => ({ ...previous, [updated.orderNumber]: updated }));
    setOrderFeedback(`${updated.orderNumber}: ${message}`);
    const tasks: Promise<void>[] = [loadOrders()];
    if (expandedOrderNumber === updated.orderNumber) {
      tasks.push(loadOrderDetail(updated.orderNumber));
    }
    await Promise.all(tasks);
  }

  function handleOrderStale(orderNumber: string) {
    void loadOrders();
    if (expandedOrderNumber === orderNumber) {
      void loadOrderDetail(orderNumber);
    }
  }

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

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setSavingProfile(true);
    setProfileState(null);
    const problem = national.trim() ? phoneError(byCode(phoneCountry), national) : null;
    if (problem) {
      setProfileState({ tone: "error", message: problem });
      setSavingProfile(false);
      return;
    }
    try {
      const body = await api<{ user: typeof user }>("/api/auth/profile", {
        method: "PATCH",
        body: {
          name: profile.name,
          contactNumber: national.trim() ? toE164(byCode(phoneCountry).dial, national) : "",
          deliveryCountry: profile.deliveryCountry,
          deliveryAddress: profile.deliveryAddress,
        },
      });
      setUser(body.user);
      setProfileState({ tone: "success", message: "Profile saved." });
    } catch (error) {
      const fields = error instanceof ApiError ? fieldErrors(error) : {};
      setProfileState({
        tone: "error",
        message:
          Object.values(fields)[0] ?? (error instanceof ApiError ? error.message : "Could not save your profile."),
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function savePassword(event: FormEvent) {
    event.preventDefault();
    setSavingPassword(true);
    setPasswordState(null);
    if (!passwordMeetsRules(passwords.newPassword)) {
      setPasswordState({ tone: "error", message: "Your new password does not meet every rule yet." });
      setSavingPassword(false);
      return;
    }
    if (passwords.newPassword !== passwords.confirm) {
      setPasswordState({ tone: "error", message: "The new passwords do not match." });
      setSavingPassword(false);
      return;
    }
    try {
      await api("/api/auth/password", {
        method: "POST",
        body: { currentPassword: passwords.currentPassword, newPassword: passwords.newPassword },
      });
      setPasswords({ currentPassword: "", newPassword: "", confirm: "" });
      setPasswordState({ tone: "success", message: "Password updated. Other devices were signed out." });
    } catch (error) {
      const fields = error instanceof ApiError ? fieldErrors(error) : {};
      setPasswordState({
        tone: "error",
        message:
          Object.values(fields)[0] ?? (error instanceof ApiError ? error.message : "Could not update your password."),
      });
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleSignOut() {
    await signOut();
    navigate("/", { replace: true });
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
        <Button variant="secondary" onClick={handleSignOut} className="w-full sm:w-auto">
          Sign out
        </Button>
      </header>

      <div className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-8">
        <section className="space-y-5 rounded-panel border border-line bg-surface p-5 sm:p-8">
          <SectionHeading title="Delivery details" description="Saved here and pre-filled at checkout." />
          {profileState ? <Alert tone={profileState.tone}>{profileState.message}</Alert> : null}
          <form className="space-y-4" onSubmit={saveProfile}>
            <Field label="Full name" htmlFor="acc-name" required>
              <input
                id="acc-name"
                className={inputClass}
                value={profile.name}
                onChange={(event) => setProfile({ ...profile, name: event.target.value })}
                required
              />
            </Field>
            <Field label="Phone number" htmlFor="acc-contact">
              <PhoneField
                countryCode={phoneCountry}
                onCountryCodeChange={setPhoneCountry}
                national={national}
                onNationalChange={setNational}
                id="acc-contact"
              />
            </Field>
            <Field label="Country" htmlFor="acc-country">
              <select
                id="acc-country"
                autoComplete="country"
                className={selectClass}
                value={profile.deliveryCountry}
                onChange={(event) => setProfile({ ...profile, deliveryCountry: event.target.value })}
              >
                {COUNTRIES.map((country) => (
                  <option key={country.code} value={country.code}>
                    {country.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Delivery address"
              htmlFor="acc-address"
              hint="Street address, city, state or province, postal code."
            >
              <textarea
                id="acc-address"
                className={textareaClass}
                value={profile.deliveryAddress}
                onChange={(event) => setProfile({ ...profile, deliveryAddress: event.target.value })}
                placeholder="Street address, city, state or province, postal code"
              />
            </Field>
            {profile.deliveryAddress.trim() ? (
              <div className="flex flex-col gap-3 rounded-surface border border-line bg-paper px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-relaxed text-muted">
                  Check the address opens where you expect before you save.
                </p>
                <MapsLink
                  address={profile.deliveryAddress}
                  country={countryName(profile.deliveryCountry)}
                  label="Find on Google Maps"
                  className="self-start sm:self-auto"
                />
              </div>
            ) : null}
            <div className="border-t border-line pt-5">
              <Button type="submit" loading={savingProfile} className="w-full sm:w-auto">
                Save changes
              </Button>
            </div>
          </form>
        </section>

        <div className="space-y-6">
          <section className="space-y-5 rounded-panel border border-line bg-surface p-5 sm:p-8">
            <SectionHeading title="Password" description="Changing it signs out every other device." />
            {passwordState ? <Alert tone={passwordState.tone}>{passwordState.message}</Alert> : null}
            <form className="space-y-4" onSubmit={savePassword}>
              <Field label="Current password" htmlFor="acc-current" required>
                <input
                  id="acc-current"
                  type="password"
                  autoComplete="current-password"
                  className={inputClass}
                  value={passwords.currentPassword}
                  onChange={(event) => setPasswords({ ...passwords, currentPassword: event.target.value })}
                  required
                />
              </Field>
              <div className="space-y-2">
                <Field label="New password" htmlFor="acc-new" required>
                  <input
                    id="acc-new"
                    type="password"
                    autoComplete="new-password"
                    spellCheck={false}
                    aria-describedby="password-rules"
                    className={inputClass}
                    value={passwords.newPassword}
                    onChange={(event) => setPasswords({ ...passwords, newPassword: event.target.value })}
                    required
                  />
                </Field>
                <PasswordStrength value={passwords.newPassword} />
              </div>
              <Field
                label="Confirm new password"
                htmlFor="acc-confirm"
                required
                error={
                  passwords.confirm &&
                  passwords.confirm !== passwords.newPassword &&
                  passwords.confirm.length >= passwords.newPassword.length
                    ? "Passwords do not match."
                    : undefined
                }
              >
                <input
                  id="acc-confirm"
                  type="password"
                  autoComplete="new-password"
                  spellCheck={false}
                  className={inputClass}
                  value={passwords.confirm}
                  onChange={(event) => setPasswords({ ...passwords, confirm: event.target.value })}
                  required
                />
              </Field>
              <div className="border-t border-line pt-5">
                <Button type="submit" variant="secondary" loading={savingPassword} className="w-full sm:w-auto">
                  Update password
                </Button>
              </div>
            </form>
          </section>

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

      <section className="mt-6 rounded-panel border border-line bg-surface p-5 sm:mt-8 sm:p-8">
        <SectionHeading
          title="Order history"
          description="Orders placed while signed in appear here with their current status."
          action={
            <Link
              to="/track-order"
              className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.16em] text-muted underline underline-offset-4 hover:text-ink sm:min-h-0"
            >
              Track a guest order
            </Link>
          }
        />
        {orderFeedback ? (
          <div className="mt-4" aria-live="polite">
            <Alert tone="success">{orderFeedback}</Alert>
          </div>
        ) : null}
        {ordersError ? (
          <div className="mt-4">
            <Alert tone="error">
              {ordersError}
              <button
                type="button"
                onClick={() => {
                  setOrdersLoading(true);
                  void loadOrders();
                }}
                className="mt-2 inline-flex min-h-11 items-center text-xs font-medium underline underline-offset-4 sm:min-h-0"
              >
                Try again
              </button>
            </Alert>
          </div>
        ) : null}
        {ordersLoading ? (
          <div className="mt-5 space-y-3" role="status" aria-label="Loading orders">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-3/5" />
          </div>
        ) : orders.length === 0 ? (
          ordersError ? null : (
            <div className="mt-5 flex flex-col items-center gap-3 rounded-surface border border-dashed border-line-strong bg-paper px-5 py-8 text-center">
              <div className="space-y-1">
                <p className="text-sm font-medium text-ink">No orders yet</p>
                <p className="mx-auto max-w-sm text-sm leading-relaxed text-muted">
                  Orders you place while signed in appear here with their current status.
                </p>
              </div>
              <Link
                to="/products"
                className="inline-flex min-h-11 items-center justify-center rounded-control border border-line-strong bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink/40 hover:bg-paper-deep sm:min-h-10"
              >
                Browse the collection
              </Link>
            </div>
          )
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {orders.map((order) => {
              const expanded = expandedOrderNumber === order.orderNumber;
              const detailId = "account-order-detail-" + order.orderNumber;
              const detail = orderDetails[order.orderNumber];
              const detailError = detailErrors[order.orderNumber];
              const loadingDetail = detailLoading === order.orderNumber;
              return (
                <li key={order.id} className="py-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <Link
                        to={"/order/" + order.orderNumber}
                        className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 sm:min-h-0"
                      >
                        {order.orderNumber}
                      </Link>
                      <p className="text-xs text-muted">
                        {formatDate(order.createdAt)} · {order.itemCount} {order.itemCount === 1 ? "item" : "items"}
                      </p>
                      {order.latestReturnStatus ? (
                        <div className="mt-2">
                          <ReturnStatusBadge status={order.latestReturnStatus} />
                        </div>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:justify-end">
                      <StatusBadge status={order.status} />
                      <span className="text-sm tabular-nums">{formatCentavos(order.totalCentavos)}</span>
                    </div>
                  </div>

                  <OrderActions
                    orderNumber={order.orderNumber}
                    canCancel={order.canCancel}
                    canReturnRequest={order.canReturnRequest}
                    status={order.status}
                    latestReturnStatus={order.latestReturnStatus}
                    showHints={false}
                    className="mt-3"
                    onUpdated={(updated, message) => {
                      void handleOrderUpdated(updated, message);
                    }}
                    onStale={() => handleOrderStale(order.orderNumber)}
                  />

                  <div className="mt-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-expanded={expanded}
                      aria-controls={detailId}
                      onClick={() => toggleOrderDetails(order.orderNumber)}
                      className="w-full justify-start sm:w-auto"
                    >
                      {expanded ? "Hide details" : "View details"}
                    </Button>
                  </div>

                  {expanded ? (
                    <div id={detailId} className="mt-2 space-y-4 rounded-surface border border-line bg-paper p-4">
                      {loadingDetail && !detail ? (
                        <div className="space-y-2" role="status" aria-label="Loading order details">
                          <Skeleton className="h-4 w-2/3" />
                          <Skeleton className="h-4 w-1/2" />
                        </div>
                      ) : null}
                      {detailError ? <Alert tone="error">{detailError}</Alert> : null}
                      {detail ? (
                        <>
                          <div className="min-w-0">
                            <h3 className="text-sm font-medium text-ink">Order timeline</h3>
                            <p className="mt-1 text-xs text-muted">Updates visible to you, oldest first.</p>
                            <div className="mt-4">
                              <OrderTimeline events={detail.events} />
                            </div>
                          </div>
                          {detail.latestReturn ? <ReturnSummaryCard latestReturn={detail.latestReturn} /> : null}
                          <OrderEligibilityHints
                            order={{
                              status: detail.status,
                              canCancel: detail.canCancel,
                              canReturnRequest: detail.canReturnRequest,
                              latestReturnStatus: detail.latestReturn?.status ?? null,
                            }}
                          />
                        </>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
