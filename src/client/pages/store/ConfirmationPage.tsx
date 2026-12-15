import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import type { OrderDetail } from "../../../shared/dto";
import { countryName } from "../../../shared/countries";
import { MapsLink } from "../../components/MapsLink";
import {
  Button,
  buttonClass,
  cx,
  EmptyState,
  ErrorNotice,
  Eyebrow,
  PAGE_CONTAINER,
  PageLoader,
  StatusBadge,
} from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import { formatCentavos, formatDateTime } from "../../lib/format";
import { readLastOrder } from "../../lib/order-handoff";
import { OrderTimeline } from "./AccountPage";

const NEXT_STEPS = [
  {
    title: "We check and confirm",
    body: "We confirm stock and send the payment details for your chosen method.",
  },
  {
    title: "Packed in Makati",
    body: "Your parcel is packed by hand and handed to the courier.",
  },
  {
    title: "On its way",
    body: "The status moves through Confirmed, Preparing and Shipped until it arrives.",
  },
];

export function ConfirmationPage() {
  const { orderNumber = "" } = useParams();
  const location = useLocation();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const fromState = (location.state as { order?: OrderDetail } | null)?.order;
    if (fromState) {
      setOrder(fromState);
      setLoading(false);
      return;
    }

    const stored = readLastOrder(orderNumber);
    if (stored) {
      setOrder(stored);
      setLoading(false);
      return;
    }

    // Signed-in customers can reopen any of their orders by number; guests cannot.
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setOrder(null);
    api<{ order: OrderDetail }>("/api/account/orders/" + encodeURIComponent(orderNumber), {
      signal: controller.signal,
    })
      .then((body) => {
        if (!controller.signal.aborted) setOrder(body.order);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        if (reason instanceof ApiError && reason.status === 404) {
          setOrder(null);
        } else {
          setError(reason);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [location.state, orderNumber, attempt]);

  if (loading) {
    return (
      <div className={cx(PAGE_CONTAINER, "py-20")}>
        <PageLoader label="Loading your order" />
      </div>
    );
  }

  if (error) {
    return (
      <div className={cx(PAGE_CONTAINER, "py-20")}>
        <ErrorNotice error={error} onRetry={() => setAttempt((value) => value + 1)} />
      </div>
    );
  }

  if (!order) {
    return (
      <div className={cx(PAGE_CONTAINER, "py-20")}>
        <EmptyState
          title="We could not find that order in this tab"
          description="Order confirmations are shown once, directly after checkout. Our team can still look it up from the order number."
          action={
            <Link to="/products" className={buttonClass()}>
              Back to the collection
            </Link>
          }
        />
      </div>
    );
  }

  const deliveryEstimate =
    order.deliveryCountry === "PH"
      ? "Usually delivered in 2–5 working days."
      : "Usually delivered in 5–10 working days; local customs duties are the recipient's responsibility.";

  return (
    <div className={cx(PAGE_CONTAINER, "py-10 sm:py-12 lg:py-16")}>
      <div className="mx-auto w-full max-w-[1080px]">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <Eyebrow>Order placed</Eyebrow>
            <h1 className="mt-3 font-display text-3xl leading-tight sm:text-4xl">
              Thank you, {order.customerName.split(" ")[0]}.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Your order is saved and the stock is reserved. Keep the order number below for tracking; the timeline on
              this page shows updates from the studio.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 md:shrink-0">
            <Link to="/products" className={buttonClass({ variant: "secondary" })}>
              Keep shopping
            </Link>
            <Button type="button" variant="ghost" onClick={() => window.print()}>
              Print order
            </Button>
          </div>
        </div>

        <div className="mt-8 overflow-hidden rounded-panel border border-line bg-surface shadow-card">
          <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <p className="text-[11px] uppercase tracking-[0.18em] text-muted">Order number</p>
              <p className="mt-1 break-all font-display text-2xl tabular-nums sm:text-3xl">{order.orderNumber}</p>
            </div>
            <StatusBadge status={order.status} />
          </div>
          <dl className="grid grid-cols-2 gap-4 px-5 py-4 sm:grid-cols-3 sm:px-6">
            <div>
              <dt className="text-[11px] uppercase tracking-[0.18em] text-muted">Placed</dt>
              <dd className="mt-1 text-sm">{formatDateTime(order.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-[0.18em] text-muted">Payment</dt>
              <dd className="mt-1 text-sm">{order.paymentMethod}</dd>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <dt className="text-[11px] uppercase tracking-[0.18em] text-muted">Customer</dt>
              <dd className="mt-1 text-sm">{order.customerName}</dd>
            </div>
          </dl>
        </div>

        <div className="mt-6 grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)]">
          <section className="flex h-full flex-col rounded-panel border border-line bg-surface p-5 shadow-card sm:p-6">
            <h2 className="text-xl">Order summary</h2>
            <ul className="mt-4 flex-1 divide-y divide-line border-y border-line">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-4 py-3 text-sm">
                  <span className="min-w-0">
                    <span className="block leading-snug text-ink">{item.productName}</span>
                    {item.variantName ? (
                      <span className="block text-xs text-muted">Option: {item.variantName}</span>
                    ) : null}
                    <span className="block text-xs text-muted tabular-nums">
                      {item.quantity} × {formatCentavos(item.unitPriceCentavos)}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums">{formatCentavos(item.lineTotalCentavos)}</span>
                </li>
              ))}
            </ul>
            <dl className="space-y-2 pt-3 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted">Subtotal</dt>
                <dd className="tabular-nums">{formatCentavos(order.subtotalCentavos)}</dd>
              </div>
              {order.discountCentavos > 0 ? (
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted">{order.promoCode ? "Promo " + order.promoCode : "Promo discount"}</dt>
                  <dd className="tabular-nums text-[#3f6b52]">− {formatCentavos(order.discountCentavos)}</dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-4 border-t border-line pt-2 text-base">
                <dt>Total</dt>
                <dd className="font-medium tabular-nums">{formatCentavos(order.totalCentavos)}</dd>
              </div>
            </dl>
            <p className="mt-4 rounded-surface bg-paper-deep px-3 py-2 text-xs leading-relaxed text-muted">
              Prices and product names on this order are frozen at the moment of purchase, even if the catalogue changes
              later.
            </p>
          </section>

          <section className="flex h-full flex-col rounded-panel border border-line bg-surface p-5 shadow-card sm:p-6">
            <h2 className="text-xl">Delivery details</h2>
            <div className="mt-4 space-y-1 text-sm">
              <p className="font-medium text-ink">{order.customerName}</p>
              <p className="break-all text-muted">{order.customerEmail}</p>
              <p className="text-muted">{order.contactNumber}</p>
            </div>
            <div className="mt-4 space-y-1.5 border-t border-line pt-4">
              <p className="text-sm font-medium text-ink">
                {countryName(order.deliveryCountry)} · {order.paymentMethod}
              </p>
              <p className="whitespace-pre-line text-sm leading-relaxed text-ink-soft">{order.deliveryAddress}</p>
              <div className="pt-1">
                <MapsLink
                  address={order.deliveryAddress}
                  country={countryName(order.deliveryCountry)}
                  label="Find on Google Maps"
                />
              </div>
              <p className="text-xs leading-relaxed text-muted">{deliveryEstimate}</p>
              {order.notes ? (
                <p className="border-t border-line pt-3 text-xs leading-relaxed text-muted">Notes: {order.notes}</p>
              ) : null}
            </div>
          </section>
        </div>

        <section className="mt-6 rounded-panel border border-line bg-surface p-5 shadow-card sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl">What happens next</h2>
            <p className="text-xs text-muted">You can track and manage this order at any time.</p>
          </div>
          <ol className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {NEXT_STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-3">
                <span
                  aria-hidden="true"
                  className="grid size-6 shrink-0 place-items-center rounded-pill bg-ink text-[11px] font-medium text-paper"
                >
                  {index + 1}
                </span>
                <span>
                  <span className="block text-sm font-medium text-ink">{step.title}</span>
                  <span className="mt-1 block text-xs leading-relaxed text-muted">{step.body}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-5 flex flex-col gap-3 border-t border-line pt-4 text-xs leading-relaxed text-muted sm:flex-row sm:items-start sm:justify-between sm:gap-6">
            <p className="max-w-xl">
              Need to change something? Cancel a Pending or Confirmed order from{" "}
              <Link to="/track-order" className="underline underline-offset-4 hover:text-ink">
                Track order
              </Link>{" "}
              or{" "}
              <Link to="/account" className="underline underline-offset-4 hover:text-ink">
                your account
              </Link>
              . Returns can be requested after delivery from either page.
            </p>
            <p className="sm:shrink-0">
              Placing this order means you accepted our{" "}
              <Link to="/terms" className="underline underline-offset-4 hover:text-ink">
                Terms &amp; Conditions
              </Link>
              .
            </p>
          </div>
        </section>

        {Array.isArray(order.events) && order.events.length > 0 ? (
          <section className="mt-6 rounded-panel border border-line bg-surface p-5 shadow-card sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-xl">Order timeline</h2>
              <p className="text-xs text-muted">Updates visible to you, oldest first.</p>
            </div>
            <div className="mt-5">
              <OrderTimeline events={order.events} />
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
