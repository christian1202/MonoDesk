import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { OrderDetail } from "../../../shared/dto";
import type { OrderStatus } from "../../../shared/order-rules";
import { countryName } from "../../../shared/countries";
import { formatPhoneDisplay } from "../../../shared/phone";
import { AdminDetailSkeleton, AdminPageHeader, Card } from "../../components/admin";
import { MapsLink } from "../../components/MapsLink";
import { Alert, Button, ErrorNotice, StatusBadge } from "../../components/ui";
import { api } from "../../lib/api";
import { formatCentavos, formatDateTime } from "../../lib/format";
import { statusActionLabel } from "../../lib/order-actions";

export default function AdminOrderDetailPage() {
  const { orderId = "" } = useParams();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [updating, setUpdating] = useState<OrderStatus | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    api<{ order: OrderDetail }>("/api/admin/orders/" + encodeURIComponent(orderId), { signal: controller.signal })
      .then((body) => setOrder(body.order))
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(reason);
        }
      });
    return () => controller.abort();
  }, [orderId, attempt]);

  async function moveTo(status: OrderStatus) {
    if (updating) {
      return;
    }
    setUpdating(status);
    setActionError(null);
    try {
      const body = await api<{ order: OrderDetail }>("/api/admin/orders/" + encodeURIComponent(orderId) + "/status", {
        method: "PATCH",
        body: { status },
      });
      setOrder(body.order);
    } catch (reason: unknown) {
      setActionError(reason);
    } finally {
      setUpdating(null);
    }
  }

  if (error) {
    return (
      <div className="space-y-6">
        <AdminPageHeader eyebrow="Operations" title="Order" />
        <ErrorNotice error={error} onRetry={() => setAttempt((value) => value + 1)} />
      </div>
    );
  }

  if (!order) {
    return <AdminDetailSkeleton label="Loading order" />;
  }

  return (
    <div className="space-y-8">
      <Link
        to="/admin/orders"
        className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.16em] text-muted underline underline-offset-4 hover:text-ink sm:min-h-0"
      >
        ← All orders
      </Link>

      <AdminPageHeader
        eyebrow="Order"
        title={order.orderNumber}
        description={"Placed " + formatDateTime(order.createdAt) + " · last updated " + formatDateTime(order.updatedAt)}
        action={<StatusBadge status={order.status} />}
      />

      {actionError ? <ErrorNotice error={actionError} onRetry={() => setActionError(null)} /> : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Card className="space-y-4">
            <h2 className="text-lg">Items</h2>
            <ul className="divide-y divide-line">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-4 py-3 text-sm">
                  <span>
                    <span className="block leading-snug text-ink">{item.productName}</span>
                    <span className="text-xs text-muted tabular-nums">
                      {item.quantity} × {formatCentavos(item.unitPriceCentavos)} · product #{item.productId}
                    </span>
                  </span>
                  <span className="tabular-nums">{formatCentavos(item.lineTotalCentavos)}</span>
                </li>
              ))}
            </ul>
            <dl className="space-y-2 border-t border-line pt-3 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted">Subtotal</dt>
                <dd className="tabular-nums">{formatCentavos(order.subtotalCentavos)}</dd>
              </div>
              {order.discountCentavos > 0 ? (
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted">
                    Promo{order.promoCode ? " " + order.promoCode : ""}
                  </dt>
                  <dd className="tabular-nums text-[#3f6b52]">− {formatCentavos(order.discountCentavos)}</dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-4 border-t border-line pt-2">
                <dt className="text-muted">Order total</dt>
                <dd className="font-display text-xl tabular-nums">{formatCentavos(order.totalCentavos)}</dd>
              </div>
            </dl>
            <p className="text-xs text-muted">
              Names and prices above are the snapshots captured at checkout, not the current catalogue values.
            </p>
          </Card>

          <Card className="space-y-2">
            <h2 className="text-lg">Customer</h2>
            <p className="text-sm text-ink">{order.customerName}</p>
            <p className="text-sm text-muted">{order.customerEmail}</p>
            <p className="text-sm text-muted">{formatPhoneDisplay(order.contactNumber)}</p>
            <p className="border-t border-line pt-3 text-xs uppercase tracking-[0.16em] text-muted">
              Ships to {countryName(order.deliveryCountry)}
            </p>
            <p className="whitespace-pre-line text-sm text-ink-soft">{order.deliveryAddress}</p>
            <MapsLink
              address={order.deliveryAddress}
              country={countryName(order.deliveryCountry)}
              label="Open in Google Maps"
            />
            {order.notes ? (
              <p className="border-t border-line pt-3 text-xs text-muted">Courier notes: {order.notes}</p>
            ) : null}
            <p className="border-t border-line pt-3 text-xs text-muted">Payment: {order.paymentMethod}</p>
          </Card>
        </div>

        <Card className="space-y-4 lg:sticky lg:top-8 lg:self-start">
          <h2 className="text-lg">Status</h2>
          <p className="text-xs leading-relaxed text-muted">
            Only legal next steps are offered. Cancelling restores stock once, including after a page refresh.
          </p>

          {order.availableStatuses.length === 0 ? (
            <Alert tone="info">
              This order is {order.status.toLowerCase()} and has no further transitions.
            </Alert>
          ) : (
            <div className="flex flex-col gap-2">
              {order.availableStatuses.map((next) => (
                <Button
                  key={next}
                  variant={next === "Cancelled" ? "danger" : "secondary"}
                  onClick={() => moveTo(next)}
                  loading={updating === next}
                  disabled={updating !== null}
                >
                  {statusActionLabel(next)}
                </Button>
              ))}
            </div>
          )}

          <div className="space-y-1 border-t border-line pt-3 text-xs text-muted">
            <p>Order id #{order.id}</p>
            <p>Status transitions are audited by the database, not just the UI.</p>
          </div>
        </Card>
      </div>
    </div>
  );
}
