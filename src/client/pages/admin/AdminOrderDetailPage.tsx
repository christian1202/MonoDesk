import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import type { OrderDetail } from "../../../shared/dto";
import type { OrderStatus } from "../../../shared/order-rules";
import { countryName } from "../../../shared/countries";
import { formatPhoneDisplay } from "../../../shared/phone";
import { AdminDetailSkeleton, AdminPageHeader, Card } from "../../components/admin";
import { MapsLink } from "../../components/MapsLink";
import { OrderTimeline } from "../../components/OrderTimeline";
import { Alert, Button, ErrorNotice, Field, StatusBadge, textareaClass } from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import { formatCentavos, formatDateTime } from "../../lib/format";
import { statusActionLabel } from "../../lib/order-actions";

function returnStatusTone(status: string): string {
  if (status === "Declined") {
    return "border-[#e0c4bf] bg-[#f8ecea] text-[#7c3a34]";
  }
  if (status === "Received") {
    return "border-[#c9dcc3] bg-[#eef4eb] text-[#3a6335]";
  }
  return "border-[#e2d2b2] bg-[#f5eddd] text-[#7a5a20]";
}

export default function AdminOrderDetailPage() {
  const { orderId = "" } = useParams();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [updating, setUpdating] = useState<OrderStatus | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const [statusNote, setStatusNote] = useState("");
  const [noteText, setNoteText] = useState("");
  const [noteVisible, setNoteVisible] = useState(true);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [addingNote, setAddingNote] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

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
    setNotice(null);
    try {
      const body = await api<{ order: OrderDetail }>(
        "/api/admin/orders/" + encodeURIComponent(orderId) + "/status",
        {
          method: "PATCH",
          body: { status, note: statusNote.trim() },
        },
      );
      setOrder(body.order);
      setStatusNote("");
      setNotice("Order moved to " + body.order.status + ".");
    } catch (reason: unknown) {
      setActionError(reason);
    } finally {
      setUpdating(null);
    }
  }

  async function handleAddNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (addingNote) {
      return;
    }
    const trimmed = noteText.trim();
    if (trimmed.length < 2) {
      setNoteError("Write a short note for the order timeline (at least 2 characters).");
      return;
    }
    if (trimmed.length > 500) {
      setNoteError("Notes must be 500 characters or fewer.");
      return;
    }
    setAddingNote(true);
    setNoteError(null);
    setNotice(null);
    try {
      const body = await api<{ order: OrderDetail }>(
        "/api/admin/orders/" + encodeURIComponent(orderId) + "/notes",
        {
          method: "POST",
          body: { note: trimmed, isCustomerVisible: noteVisible },
        },
      );
      setOrder(body.order);
      setNoteText("");
      setNotice("Note added to the timeline.");
    } catch (reason: unknown) {
      setNoteError(
        reason instanceof ApiError
          ? reason.message
          : "We could not reach the server. Check your connection and try again.",
      );
    } finally {
      setAddingNote(false);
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

      {notice ? (
        <Alert tone="success">
          <div className="flex items-start justify-between gap-4">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="inline-flex min-h-11 shrink-0 items-center text-xs uppercase tracking-[0.12em] underline underline-offset-4 sm:min-h-0"
            >
              Dismiss
            </button>
          </div>
        </Alert>
      ) : null}

      {actionError ? <ErrorNotice error={actionError} onRetry={() => setActionError(null)} /> : null}

      {order.latestReturn ? (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg">Return summary</h2>
              <p className="text-xs text-muted">Most recent return request for this order.</p>
            </div>
            <span
              className={
                "inline-flex items-center rounded-pill border px-2.5 py-0.5 text-[11px] font-medium tracking-wide " +
                returnStatusTone(order.latestReturn.status)
              }
            >
              {order.latestReturn.status}
            </span>
          </div>
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs uppercase tracking-[0.14em] text-muted">Reason</dt>
              <dd className="mt-0.5 text-ink">{order.latestReturn.reason}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-[0.14em] text-muted">Requested</dt>
              <dd className="mt-0.5 text-ink-soft tabular-nums">{formatDateTime(order.latestReturn.createdAt)}</dd>
            </div>
            {order.latestReturn.resolvedAt ? (
              <div>
                <dt className="text-xs uppercase tracking-[0.14em] text-muted">Resolved</dt>
                <dd className="mt-0.5 text-ink-soft tabular-nums">{formatDateTime(order.latestReturn.resolvedAt)}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-xs uppercase tracking-[0.14em] text-muted">Last updated</dt>
              <dd className="mt-0.5 text-ink-soft tabular-nums">{formatDateTime(order.latestReturn.updatedAt)}</dd>
            </div>
          </dl>
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-muted">Details</p>
            <p className="mt-1 whitespace-pre-line text-sm text-ink-soft">{order.latestReturn.details}</p>
          </div>
          {order.latestReturn.adminNote ? (
            <div className="border-t border-line pt-3">
              <p className="text-xs uppercase tracking-[0.14em] text-muted">Admin note</p>
              <p className="mt-1 whitespace-pre-line text-sm text-ink-soft">{order.latestReturn.adminNote}</p>
            </div>
          ) : null}
        </Card>
      ) : null}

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
                      {item.variantName ? item.variantName + " · " : ""}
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

          <Card className="space-y-4">
            <div>
              <h2 className="text-lg">Timeline</h2>
              <p className="text-xs text-muted">
                Every status change and note, oldest first. Private notes are visible only to admins.
              </p>
            </div>
            <OrderTimeline events={order.events} showInternal />

            <form onSubmit={handleAddNote} className="space-y-3 border-t border-line pt-4" noValidate>
              <h3 className="text-base font-medium">Add note</h3>
              {noteError ? <Alert tone="error">{noteError}</Alert> : null}
              <Field label="Note" htmlFor="order-note" required hint="At least 2 characters, up to 500.">
                <textarea
                  id="order-note"
                  name="note"
                  value={noteText}
                  maxLength={500}
                  rows={3}
                  onChange={(event) => {
                    setNoteText(event.target.value);
                    if (noteError) {
                      setNoteError(null);
                    }
                  }}
                  className={textareaClass}
                  placeholder="e.g. Customer asked to deliver after 5pm."
                  disabled={addingNote}
                />
              </Field>
              <label htmlFor="order-note-visible" className="flex items-center gap-2 text-sm">
                <input
                  id="order-note-visible"
                  type="checkbox"
                  checked={noteVisible}
                  onChange={(event) => setNoteVisible(event.target.checked)}
                  disabled={addingNote}
                  className="size-4 accent-[#17181a]"
                />
                Visible to customer
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" loading={addingNote} disabled={addingNote}>
                  Add note
                </Button>
                <span className="text-xs text-muted">
                  {noteVisible
                    ? "The customer will see this note on their order timeline."
                    : "Private note: only admins can see it."}
                </span>
              </div>
            </form>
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
            <>
              <Field
                label="Status change note (optional)"
                htmlFor="status-note"
                hint="Shown to the customer on the timeline with this update."
              >
                <textarea
                  id="status-note"
                  name="statusNote"
                  value={statusNote}
                  maxLength={500}
                  rows={3}
                  onChange={(event) => setStatusNote(event.target.value)}
                  className={textareaClass}
                  placeholder="e.g. Courier picked up the parcel today."
                  disabled={updating !== null}
                />
              </Field>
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
            </>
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
