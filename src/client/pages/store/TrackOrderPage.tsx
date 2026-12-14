import { useState, type FormEvent } from "react";
import type { OrderDetail } from "../../../shared/dto";
import { Button, Field, PageLoader, StatusBadge, inputClass } from "../../components/ui";
import { formatCentavos } from "../../../shared/money";
import { formatDateTime } from "../../lib/format";
import { api, ApiError } from "../../lib/api";
import { Alert } from "../../components/ui";
import { ORDER_STATUSES } from "../../../shared/order-rules";

export function TrackOrderPage() {
  const [orderNumber, setOrderNumber] = useState("");
  const [email, setEmail] = useState("");
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setOrder(null);
    try {
      const body = await api<{ order: OrderDetail }>("/api/store/orders/track", {
        method: "POST",
        body: { orderNumber, email },
      });
      setOrder(body.order);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "We could not reach the server. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-[900px] px-4 py-12 sm:px-6 lg:py-16">
      <p className="text-[11px] uppercase tracking-[0.22em] text-muted">Support</p>
      <h1 className="mt-3 font-display text-3xl sm:text-4xl">Track an order</h1>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
        Enter the order number from your confirmation page and the email used at checkout. Guests and account holders
        use the same form.
      </p>

      <form onSubmit={handleSubmit} className="mt-8 grid grid-cols-1 gap-4 rounded-panel border border-line bg-surface p-6 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:p-8">
        <Field label="Order number" htmlFor="orderNumber" required>
          <input
            id="orderNumber"
            className={inputClass}
            value={orderNumber}
            onChange={(event) => setOrderNumber(event.target.value)}
            placeholder="ORD-20261214-ABCD"
            required
          />
        </Field>
        <Field label="Email on the order" htmlFor="email" required>
          <input
            id="email"
            type="email"
            className={inputClass}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            required
          />
        </Field>
        <Button type="submit" size="lg" loading={loading}>
          Track
        </Button>
      </form>

      {error ? <div className="mt-6"><Alert tone="error">{error}</Alert></div> : null}
      {loading ? <PageLoader label="Looking up your order" /> : null}

      {order ? (
        <div className="mt-8 space-y-6">
          <div className="rounded-panel border border-line bg-surface p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Order</p>
                <p className="mt-1 font-display text-2xl">{order.orderNumber}</p>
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

            <ol className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-6">
              {ORDER_STATUSES.filter((status) => status !== "Cancelled").map((status) => {
                const reached = ORDER_STATUSES.indexOf(status) <= ORDER_STATUSES.indexOf(order.status);
                return (
                  <li key={status} className="space-y-2">
                    <span className={["block h-1 rounded-pill", reached ? "bg-ink" : "bg-line"].join(" ")} />
                    <span className={["text-[11px] uppercase tracking-[0.14em]", reached ? "text-ink" : "text-muted/60"].join(" ")}>
                      {status}
                    </span>
                  </li>
                );
              })}
            </ol>

            <ul className="mt-8 divide-y divide-line border-t border-line">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                  <span>
                    {item.productName}
                    <span className="ml-2 text-muted">× {item.quantity}</span>
                  </span>
                  <span className="tabular-nums">{formatCentavos(item.lineTotalCentavos)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  );
}
