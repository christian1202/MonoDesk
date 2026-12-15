import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { AdminReturn } from "../../../shared/dto";
import { RETURN_STATUSES, RETURN_TRANSITIONS, type ReturnStatus } from "../../../shared/order-rules";
import { AdminPageHeader, AdminPageSkeleton } from "../../components/admin";
import { Alert, Button, EmptyState, ErrorNotice, Field, cx, textareaClass } from "../../components/ui";
import { api } from "../../lib/api";
import { formatCentavos, formatDateTime, pluralise } from "../../lib/format";

const COUNT = new Intl.NumberFormat("en-PH");
const MAX_NOTE = 500;
type FilterStatus = ReturnStatus | "All";
const FILTERS: FilterStatus[] = ["Requested", "Approved", "Declined", "Received", "All"];
const SUMMARY_STATUSES: ReturnStatus[] = ["Requested", "Approved", "Declined", "Received"];
const STATUS_HINTS: Record<ReturnStatus, string> = {
  Requested: "Awaiting a decision",
  Approved: "Awaiting the parcel",
  Declined: "Closed",
  Received: "Closed · stock restored",
};
const RETURN_TONES: Record<ReturnStatus, string> = {
  Requested: "bg-[#f5eddd] text-[#7a5a20] border-[#e2d2b2]",
  Approved: "bg-[#eaf0f5] text-[#3c5a71] border-[#cbd9e4]",
  Declined: "bg-[#f8ecea] text-[#7c3a34] border-[#e0c4bf]",
  Received: "bg-[#e9f2e6] text-[#3a6335] border-[#c9dcc3]",
};
const ACTION_LABELS: Record<ReturnStatus, string> = {
  Requested: "Requested",
  Approved: "Approve",
  Declined: "Decline",
  Received: "Mark received",
};

function isReturnStatus(value: string | null): value is ReturnStatus {
  return value !== null && (RETURN_STATUSES as readonly string[]).includes(value);
}

function ReturnStatusBadge({ status }: { status: ReturnStatus }) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-pill border px-2.5 py-0.5 text-[11px] font-medium tracking-wide",
        RETURN_TONES[status],
      )}
    >
      {status}
    </span>
  );
}

function countByStatus(returns: AdminReturn[]): Record<ReturnStatus, number> {
  const counts: Record<ReturnStatus, number> = { Requested: 0, Approved: 0, Declined: 0, Received: 0 };
  for (const item of returns) {
    counts[item.status] += 1;
  }
  return counts;
}

export default function AdminReturnsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [returns, setReturns] = useState<AdminReturn[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<{ id: number; status: ReturnStatus } | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const statusParam = searchParams.get("status");
  const filter: FilterStatus = isReturnStatus(statusParam) ? statusParam : "All";

  useEffect(() => {
    const controller = new AbortController();
    setReturns(null);
    setError(null);
    api<{ returns: AdminReturn[]; total: number }>("/api/admin/returns", { signal: controller.signal })
      .then((body) => setReturns(body.returns))
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(reason);
        }
      });
    return () => controller.abort();
  }, [attempt]);

  function changeFilter(next: FilterStatus) {
    const nextParams = new URLSearchParams(searchParams);
    if (next === "All") {
      nextParams.delete("status");
    } else {
      nextParams.set("status", next);
    }
    setSearchParams(nextParams, { replace: true });
  }

  async function updateStatus(item: AdminReturn, next: ReturnStatus) {
    if (busy !== null) {
      return;
    }
    setBusy({ id: item.id, status: next });
    setActionError(null);
    setNotice(null);
    const draft = noteDrafts[item.id] ?? item.adminNote ?? "";
    const adminNote = draft.trim();
    try {
      const body = await api<{ return: AdminReturn }>("/api/admin/returns/" + item.id, {
        method: "PATCH",
        body: { status: next, adminNote },
      });
      setReturns((current) => (current ? current.map((row) => (row.id === item.id ? body.return : row)) : current));
      setNoteDrafts((current) => {
        if (!(item.id in current)) {
          return current;
        }
        const nextDrafts = { ...current };
        delete nextDrafts[item.id];
        return nextDrafts;
      });
      setNotice(item.orderNumber + " return marked " + body.return.status + ".");
    } catch (reason: unknown) {
      setActionError(reason);
    } finally {
      setBusy(null);
    }
  }

  const counts = returns ? countByStatus(returns) : null;
  const visible = returns ? (filter === "All" ? returns : returns.filter((item) => item.status === filter)) : [];

  return (
    <div className="space-y-8">
      <AdminPageHeader
        eyebrow="Operations"
        title="Returns"
        description="Review return requests, record your decision and mark parcels as received. Marking a return received restores its stock automatically."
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

      {actionError ? <ErrorNotice error={actionError} /> : null}

      {error ? (
        <ErrorNotice error={error} onRetry={() => setAttempt((value) => value + 1)} />
      ) : returns === null || counts === null ? (
        <AdminPageSkeleton variant="cards" rows={4} label="Loading returns" />
      ) : (
        <>
          <section className="space-y-3" aria-labelledby="returns-summary-heading">
            <h2 id="returns-summary-heading" className="sr-only">
              Return request summary
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {SUMMARY_STATUSES.map((status) => (
                <div key={status} className="rounded-surface border border-line bg-surface p-4">
                  <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted">{status}</p>
                  <p className="mt-1 font-display text-2xl tabular-nums">{COUNT.format(counts[status])}</p>
                  <p className="mt-1 text-xs text-muted">{STATUS_HINTS[status]}</p>
                </div>
              ))}
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Filter returns by status" className="flex flex-wrap gap-1.5">
              {FILTERS.map((value) => {
                const active = filter === value;
                const count = value === "All" ? returns.length : counts[value];
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => changeFilter(value)}
                    aria-pressed={active}
                    className={cx(
                      "inline-flex min-h-11 items-center gap-1.5 rounded-control border px-3.5 text-xs font-medium transition-colors sm:min-h-9",
                      active
                        ? "border-ink bg-ink text-paper"
                        : "border-line-strong bg-surface text-ink-soft hover:border-ink/30 hover:bg-paper-deep",
                    )}
                  >
                    {value}
                    <span
                      className={cx(
                        "rounded-pill px-1.5 py-0.5 text-[10px] tabular-nums",
                        active ? "bg-paper/15 text-paper" : "bg-paper-deep text-muted",
                      )}
                    >
                      {COUNT.format(count)}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted" aria-live="polite">
              {filter === "All"
                ? pluralise(returns.length, "return")
                : `${visible.length} of ${pluralise(returns.length, "return")}`}
            </p>
          </div>

          {visible.length === 0 ? (
            <EmptyState
              title={filter === "All" ? "No returns yet" : "No " + filter.toLowerCase() + " returns"}
              description={
                filter === "All"
                  ? "Return requests from completed orders will appear here for review."
                  : "Try another status filter or choose All to see every return request."
              }
            />
          ) : (
            <ul className="space-y-4">
              {visible.map((item) => {
                const nextStatuses = RETURN_TRANSITIONS[item.status];
                const noteValue = noteDrafts[item.id] ?? item.adminNote ?? "";
                const isBusy = busy?.id === item.id;
                const anyBusy = busy !== null;
                return (
                  <li key={item.id}>
                    <article
                      className="rounded-surface border border-line bg-surface p-5"
                      aria-labelledby={`return-${item.id}-order`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <Link
                              id={`return-${item.id}-order`}
                              to={"/admin/orders/" + item.orderId}
                              className="inline-flex min-h-11 items-center font-medium tabular-nums text-ink underline underline-offset-4 hover:text-accent sm:min-h-0"
                            >
                              {item.orderNumber}
                            </Link>
                            <ReturnStatusBadge status={item.status} />
                          </div>
                          <p className="text-sm text-ink">{item.customerName}</p>
                          <p className="break-all text-xs text-muted">{item.customerEmail}</p>
                        </div>
                        <div className="text-right text-xs text-muted">
                          <p className="text-sm tabular-nums text-ink">{formatCentavos(item.totalCentavos)}</p>
                          <p>{pluralise(item.itemCount, "item")}</p>
                        </div>
                      </div>

                      <dl className="mt-4 grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
                        <div>
                          <dt className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted">Reason</dt>
                          <dd className="mt-1 text-sm font-medium text-ink">{item.reason}</dd>
                        </div>
                        <div>
                          <dt className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted">Details</dt>
                          <dd className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-ink-soft">
                            {item.details || "No additional details provided."}
                          </dd>
                        </div>
                      </dl>

                      <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-1 border-t border-line pt-3 text-xs text-muted sm:grid-cols-3">
                        <div className="flex gap-1.5">
                          <dt>Requested</dt>
                          <dd>
                            <time dateTime={item.createdAt}>{formatDateTime(item.createdAt)}</time>
                          </dd>
                        </div>
                        <div className="flex gap-1.5">
                          <dt>Updated</dt>
                          <dd>
                            <time dateTime={item.updatedAt}>{formatDateTime(item.updatedAt)}</time>
                          </dd>
                        </div>
                        <div className="flex gap-1.5">
                          <dt>Resolved</dt>
                          <dd>
                            {item.resolvedAt ? (
                              <time dateTime={item.resolvedAt}>{formatDateTime(item.resolvedAt)}</time>
                            ) : (
                              "Open"
                            )}
                          </dd>
                        </div>
                      </dl>

                      {item.adminNote && nextStatuses.length === 0 ? (
                        <div className="mt-4 rounded-surface border border-line bg-paper-deep/60 px-4 py-3">
                          <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted">Admin note</p>
                          <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-ink-soft">
                            {item.adminNote}
                          </p>
                        </div>
                      ) : null}

                      {nextStatuses.length > 0 ? (
                        <div className="mt-4 space-y-3 border-t border-line pt-4">
                          <Field
                            label="Admin note"
                            htmlFor={`return-note-${item.id}`}
                            hint="Optional. Up to 500 characters; saved with your decision."
                          >
                            <textarea
                              id={`return-note-${item.id}`}
                              value={noteValue}
                              onChange={(event) =>
                                setNoteDrafts((current) => ({ ...current, [item.id]: event.target.value }))
                              }
                              maxLength={MAX_NOTE}
                              rows={3}
                              disabled={anyBusy}
                              placeholder="Add a note for the customer or internal record"
                              className={textareaClass}
                            />
                          </Field>
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="text-[11px] tabular-nums text-muted">
                              {noteValue.length}/{MAX_NOTE}
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {nextStatuses.map((status) => (
                                <Button
                                  key={status}
                                  size="sm"
                                  variant={
                                    status === "Declined" ? "danger" : status === "Approved" ? "primary" : "secondary"
                                  }
                                  loading={isBusy && busy?.status === status}
                                  disabled={anyBusy && !(isBusy && busy?.status === status)}
                                  onClick={() => void updateStatus(item, status)}
                                  aria-label={`${ACTION_LABELS[status]} return for ${item.orderNumber}`}
                                >
                                  {ACTION_LABELS[status]}
                                </Button>
                              ))}
                            </div>
                          </div>
                        </div>
                      ) : item.adminNote ? null : (
                        <p className="mt-4 border-t border-line pt-3 text-xs text-muted">No admin note recorded.</p>
                      )}
                    </article>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
