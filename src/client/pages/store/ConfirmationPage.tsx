import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import type { OrderDetail } from "../../../shared/dto";
import { countryName } from "../../../shared/countries";
import { MapsLink } from "../../components/MapsLink";
import { Alert, Button, EmptyState, Eyebrow, PageLoader, StatusBadge } from "../../components/ui";
import { api } from "../../lib/api";
import { formatCentavos, formatDateTime } from "../../lib/format";
import { OrderTimeline } from "./AccountPage";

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
          <dl className="space-y-2 border-t border-line pt-3 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-muted">Subtotal</dt>
              <dd className="tabular-nums">{formatCentavos(order.subtotalCentavos)}</dd>
            </div>
            {order.discountCentavos > 0 ? (
              <div className="flex items-center justify-between">
                <dt className="text-muted">
                  {order.promoCode ? "Promo " + order.promoCode : "Promo discount"}
                </dt>
                <dd className="tabular-nums text-[#3f6b52]">− {formatCentavos(order.discountCentavos)}</dd>
              </div>
            ) : null}
            <div className="flex items-center justify-between border-t border-line pt-2 text-base">
              <dt>Total</dt>
              <dd className="font-medium tabular-nums">{formatCentavos(order.totalCentavos)}</dd>
            </div>
          </dl>
          <Alert tone="info">
            Prices and product names on this order are frozen at the moment of purchase, even if the catalogue changes
            later.
          </Alert>
        </section>

        <section className="space-y-5">
          <div className="space-y-1.5">
            <h2 className="text-xl">Delivery</h2>
            <p className="text-sm font-medium text-ink">
              {countryName(order.deliveryCountry)} · {order.paymentMethod}
            </p>
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink-soft">{order.deliveryAddress}</p>
            <MapsLink address={order.deliveryAddress} country={countryName(order.deliveryCountry)} label="Find on Google Maps" />
            <p className="text-sm text-muted">
              {order.contactNumber}
            </p>
            <p className="text-xs text-muted">
              {order.deliveryCountry === "PH"
                ? "Usually delivered in 2–5 working days."
                : "Usually delivered in 5–10 working days; local customs duties are the recipient's responsibility."}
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
            <p className="text-xs leading-relaxed text-muted">
              Need to change something? You can cancel a Pending or Confirmed order from{" "}
              <Link to="/track-order" className="underline underline-offset-4 hover:text-ink">
                Track order
              </Link>{" "}
              or your{" "}
              <Link to="/account" className="underline underline-offset-4 hover:text-ink">
                account
              </Link>
              . Returns can be requested after delivery from either page.
            </p>
            <p className="text-xs leading-relaxed text-muted">
              Placing this order means you accepted our{" "}
              <Link to="/terms" className="underline underline-offset-4 hover:text-ink">
                Terms & Conditions
              </Link>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link to="/products" className="inline-flex">
              <Button variant="secondary">Keep shopping</Button>
            </Link>
            <Button type="button" variant="ghost" onClick={() => window.print()}>
              Print order
            </Button>
          </div>
        </section>
      </div>

      {Array.isArray(order.events) ? (
        <section className="mt-8 rounded-panel border border-line bg-surface p-5 sm:p-8">
          <h2 className="text-xl">Order timeline</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">Updates visible to you, oldest first.</p>
          <div className="mt-5">
            <OrderTimeline events={order.events} />
          </div>
        </section>
      ) : null}
    </div>
  );
}
