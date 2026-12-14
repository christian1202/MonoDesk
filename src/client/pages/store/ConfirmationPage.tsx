import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import type { OrderDetail } from "../../../shared/dto";
import { Alert, Button, EmptyState, Eyebrow, PageLoader, StatusBadge } from "../../components/ui";
import { api } from "../../lib/api";
import { formatCentavos, formatDateTime } from "../../lib/format";

export function ConfirmationPage() {
  const { orderNumber = "" } = useParams();
  const location = useLocation();
  const [order, setOrder] = useState<OrderDetail | null>(null);

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fromState = (location.state as { order?: OrderDetail } | null)?.order;
    if (fromState) {
      setOrder(fromState);
      setLoading(false);
      return;
    }

    try {
      const stored = window.sessionStorage.getItem("monodesk.lastOrder");
      if (stored) {
        const parsed = JSON.parse(stored) as OrderDetail;
        if (parsed.orderNumber === orderNumber) {
          setOrder(parsed);
          setLoading(false);
          return;
        }
      }
    } catch {
      // Ignore a corrupt session entry and fall through to the server lookup.
    }

    // Signed-in customers can reopen any of their orders by number; guests cannot.
    let active = true;
    api<{ order: OrderDetail }>("/api/account/orders/" + orderNumber)
      .then((body) => {
        if (active) setOrder(body.order);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [location.state, orderNumber]);

  if (loading) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6">
        <PageLoader label="Loading your order" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6">
        <EmptyState
          title="We could not find that order in this tab"
          description="Order confirmations are shown once, directly after checkout. Our team can still look it up from the order number."
          action={
            <Link to="/products">
              <Button>Back to the collection</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[880px] px-4 py-12 sm:px-6">
      <div className="space-y-3">
        <Eyebrow>Order placed</Eyebrow>
        <h1 className="text-3xl sm:text-4xl">Thank you, {order.customerName.split(" ")[0]}.</h1>
        <p className="max-w-xl text-sm leading-relaxed text-muted">
          We have your order and have reserved the stock. A confirmation is on its way to {order.customerEmail}.
        </p>
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-4 rounded-surface border border-line bg-surface px-5 py-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Order number</p>
          <p className="mt-1 font-display text-xl tabular-nums">{order.orderNumber}</p>
        </div>
        <div className="sm:ml-auto">
          <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Status</p>
          <p className="mt-1">
            <StatusBadge status={order.status} />
          </p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Placed</p>
          <p className="mt-1 text-sm">{formatDateTime(order.createdAt)}</p>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[1.3fr_1fr]">
        <section className="space-y-3">
          <h2 className="text-xl">What you ordered</h2>
          <ul className="divide-y divide-line border-y border-line">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-4 py-3 text-sm">
                <span>
                  <span className="block leading-snug">{item.productName}</span>
                  <span className="text-xs text-muted tabular-nums">
                    {item.quantity} × {formatCentavos(item.unitPriceCentavos)}
                  </span>
                </span>
                <span className="tabular-nums">{formatCentavos(item.lineTotalCentavos)}</span>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between text-base">
            <span>Total</span>
            <span className="font-medium tabular-nums">{formatCentavos(order.totalCentavos)}</span>
          </div>
          <Alert tone="info">
            Prices and product names on this order are frozen at the moment of purchase, even if the catalogue changes
            later.
          </Alert>
        </section>

        <section className="space-y-5">
          <div className="space-y-1.5">
            <h2 className="text-xl">Delivery</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink-soft">{order.deliveryAddress}</p>
            <p className="text-sm text-muted">
              {order.contactNumber} · {order.paymentMethod}
            </p>
            {order.notes ? <p className="text-xs text-muted">Notes: {order.notes}</p> : null}
          </div>

          <div className="space-y-2 border-t border-line pt-4">
            <h3 className="text-sm font-medium">What happens next</h3>
            <ol className="space-y-2 text-sm text-muted">
              <li>1. We confirm stock and send payment details.</li>
              <li>2. Your parcel is packed in Makati and handed to the courier.</li>
              <li>3. The status moves through Confirmed, Preparing and Shipped.</li>
            </ol>
          </div>

          <Link to="/products" className="inline-block">
            <Button variant="secondary">Keep shopping</Button>
          </Link>
        </section>
      </div>
    </div>
  );
}
