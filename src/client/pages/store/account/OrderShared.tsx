import { useEffect, useId, useState, type FormEvent } from "react";
import type { OrderDetail, OrderEvent, OrderReturnSummary } from "../../../../shared/dto";
import { RETURN_REASONS, type OrderStatus, type ReturnReason, type ReturnStatus } from "../../../../shared/order-rules";
import {
  Alert,
  Button,
  Field,
  StatusBadge,
  cx,
  invalidClass,
  selectClass,
  textareaClass,
} from "../../../components/ui";
import { api, ApiError, fieldErrors } from "../../../lib/api";
import { ReturnStatusBadge as SharedReturnStatusBadge } from "../../../components/ReturnStatusBadge";
import { formatDateTime } from "../../../lib/format";

export function ReturnStatusBadge({ status }: { status: ReturnStatus }) {
  return <SharedReturnStatusBadge status={status} showReturnPrefix />;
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
