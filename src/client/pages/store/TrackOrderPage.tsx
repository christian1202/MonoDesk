import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import type { OrderDetail } from "../../../shared/dto";
import {
  Alert,
  Button,
  cx,
  ErrorNotice,
  Eyebrow,
  Field,
  linkClass,
  PAGE_CONTAINER,
  PageLoader,
  StatusBadge,
  inputClass,
} from "../../components/ui";
import { formatCentavos } from "../../../shared/money";
import { formatDateTime } from "../../lib/format";
import { api, ApiError } from "../../lib/api";
import { ORDER_STATUSES } from "../../../shared/order-rules";
import { OrderActions, OrderTimeline, ReturnSummaryCard } from "./AccountPage";

const PROGRESS_STATUSES = ORDER_STATUSES.filter((status) => status !== "Cancelled");

export function TrackOrderPage() {
  const [orderNumber, setOrderNumber] = useState("");
  const [email, setEmail] = useState("");
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [trackedEmail, setTrackedEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const submittedOrderNumber = orderNumber.trim();
    const submittedEmail = email.trim();
    setLoading(true);
    setError(null);
    setFeedback(null);
    setRefreshError(null);
    setOrder(null);
    setTrackedEmail(null);
    try {
      const body = await api<{ order: OrderDetail }>("/api/store/orders/track", {
        method: "POST",
        body: { orderNumber: submittedOrderNumber, email: submittedEmail },
      });
      setOrder(body.order);
      setTrackedEmail(submittedEmail);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "We could not reach the server. Try again.");
    } finally {
      setLoading(false);
    }
  }

  async function refreshOrder(orderNumberToTrack: string, emailToUse: string) {
    setRefreshError(null);
    try {
      const body = await api<{ order: OrderDetail }>("/api/store/orders/track", {
        method: "POST",
        body: { orderNumber: orderNumberToTrack, email: emailToUse },
      });
      setOrder(body.order);
    } catch (caught) {
      // Keep the last known order visible, but tell the visitor it may be stale and offer a retry.
      setRefreshError(caught);
    }
  }

  const orderCancelled = order?.status === "Cancelled";
  const currentStep = order ? ORDER_STATUSES.indexOf(order.status) : -1;

  return (
    <div className={cx(PAGE_CONTAINER, "py-10 sm:py-12 lg:py-16")}>
      <div className="mx-auto w-full max-w-[1080px]">
        <div className="max-w-2xl">
          <Eyebrow>Support</Eyebrow>
          <h1 className="mt-3 font-display text-3xl leading-tight sm:text-4xl">Track an order</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Enter the order number from your confirmation page and the email used at checkout. Guests and account
            holders use the same form.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.6fr)] lg:items-start">
          <div className="min-w-0 space-y-4">
            <form
              onSubmit={handleSubmit}
              className="rounded-panel border border-line bg-surface p-5 shadow-card sm:p-6"
            >
              <div>
                <h2 className="text-xl">Find your order</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  Both fields must match the order. You will see its status, timeline and available actions next.
                </p>
              </div>
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Order number" htmlFor="orderNumber" required>
                  <input
                    id="orderNumber"
                    name="orderNumber"
                    className={inputClass}
                    value={orderNumber}
                    onChange={(event) => setOrderNumber(event.target.value)}
                    placeholder="ORD-20261214-ABCD"
                    autoComplete="off"
                    required
                  />
                </Field>
                <Field label="Email on the order" htmlFor="email" required>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    className={inputClass}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    required
                  />
                </Field>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Button type="submit" size="lg" loading={loading}>
                  Track
                </Button>
                {order ? (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setOrder(null);
                      setTrackedEmail(null);
                      setFeedback(null);
                      setError(null);
                      setRefreshError(null);
                    }}
                  >
                    Track another order
                  </Button>
                ) : null}
              </div>
            </form>

            {error ? <Alert tone="error">{error}</Alert> : null}
            {loading ? <PageLoader label="Looking up your order" /> : null}
          </div>

          <aside className="space-y-4">
            <div className="rounded-panel border border-line bg-surface p-5 shadow-card sm:p-6">
              <h2 className="text-lg">What you can do here</h2>
              <ul className="mt-4 space-y-3 text-sm leading-relaxed text-ink-soft">
                <li className="flex gap-3">
                  <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-pill bg-accent" />
                  <span>
                    <span className="font-medium text-ink">Cancel while Pending or Confirmed.</span> The reserved stock
                    is released straight away.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-pill bg-accent" />
                  <span>
                    <span className="font-medium text-ink">Request a return after delivery.</span> Once the order is
                    Completed we review it and show the outcome here.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-pill bg-accent" />
                  <span>
                    <span className="font-medium text-ink">Follow the timeline.</span> Customer-visible notes from the
                    studio appear on the order.
                  </span>
                </li>
              </ul>
            </div>

            <div className="rounded-panel border border-line bg-paper-deep p-5 text-sm sm:p-6">
              <h2 className="text-lg">Where is my order number?</h2>
              <p className="mt-2 text-xs leading-relaxed text-muted sm:text-sm">
                It starts with ORD- and appears on your confirmation page and in your account order history.
              </p>
              <div className="mt-4 flex flex-col items-start gap-1">
                <Link
                  to="/account"
                  className={cx(linkClass, "inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em]")}
                >
                  Go to your account
                </Link>
                <Link
                  to="/support/contact"
                  className={cx(linkClass, "inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em]")}
                >
                  Contact support
                </Link>
                <Link
                  to="/support/shipping-returns"
                  className={cx(linkClass, "inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em]")}
                >
                  Shipping &amp; returns
                </Link>
              </div>
            </div>
          </aside>
        </div>

        {order ? (
          <div className="mt-8 space-y-6">
            {feedback ? (
              <div aria-live="polite">
                <Alert tone="success">{feedback}</Alert>
              </div>
            ) : null}
            {refreshError ? (
              <ErrorNotice
                error={refreshError}
                onRetry={trackedEmail ? () => void refreshOrder(order.orderNumber, trackedEmail) : undefined}
              />
            ) : null}

            <div className="rounded-panel border border-line bg-surface p-5 shadow-card sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Order</p>
                  <p className="mt-1 break-all font-display text-2xl tabular-nums">{order.orderNumber}</p>
                </div>
                <StatusBadge status={order.status} />
              </div>
              <dl className="mt-6 grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-[11px] uppercase tracking-[0.18em] text-muted">Placed</dt>
                  <dd className="mt-1">{formatDateTime(order.createdAt)}</dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-[0.18em] text-muted">Total</dt>
                  <dd className="mt-1 tabular-nums">{formatCentavos(order.totalCentavos)}</dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-[0.18em] text-muted">Payment</dt>
                  <dd className="mt-1">{order.paymentMethod}</dd>
                </div>
              </dl>

              <ol aria-label="Order progress" className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-5">
                {PROGRESS_STATUSES.map((status) => {
                  const reached = !orderCancelled && ORDER_STATUSES.indexOf(status) <= currentStep;
                  return (
                    <li key={status} className="space-y-2">
                      <span className={["block h-1 rounded-pill", reached ? "bg-ink" : "bg-line"].join(" ")} />
                      <span
                        className={[
                          "text-[11px] uppercase tracking-[0.14em]",
                          reached ? "text-ink" : "text-muted/60",
                        ].join(" ")}
                      >
                        {status}
                      </span>
                    </li>
                  );
                })}
              </ol>

              <ul className="mt-8 divide-y divide-line border-t border-line">
                {order.items.map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-4 py-3 text-sm">
                    <span className="min-w-0 break-words">
                      {item.productName}
                      <span className="ml-2 text-muted">× {item.quantity}</span>
                    </span>
                    <span className="shrink-0 tabular-nums">{formatCentavos(item.lineTotalCentavos)}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
              <section className="min-w-0 rounded-panel border border-line bg-surface p-5 shadow-card sm:p-6">
                <h2 className="text-xl">Order timeline</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted">Updates visible to you, oldest first.</p>
                <div className="mt-5">
                  <OrderTimeline events={order.events} />
                </div>
              </section>

              <section className="min-w-0 space-y-5 rounded-panel border border-line bg-surface p-5 shadow-card sm:p-6">
                <div>
                  <h2 className="text-xl">Manage this order</h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted">
                    Cancel while Pending or Confirmed, or request a return after delivery.
                  </p>
                </div>
                {order.latestReturn ? <ReturnSummaryCard latestReturn={order.latestReturn} /> : null}
                {trackedEmail ? (
                  <OrderActions
                    key={order.orderNumber}
                    orderNumber={order.orderNumber}
                    canCancel={order.canCancel}
                    canReturnRequest={order.canReturnRequest}
                    status={order.status}
                    latestReturnStatus={order.latestReturn?.status ?? null}
                    guestEmail={trackedEmail}
                    onUpdated={(updated, message) => {
                      setOrder(updated);
                      setFeedback(message);
                      setRefreshError(null);
                    }}
                    onStale={() => {
                      void refreshOrder(order.orderNumber, trackedEmail);
                    }}
                  />
                ) : null}
              </section>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
