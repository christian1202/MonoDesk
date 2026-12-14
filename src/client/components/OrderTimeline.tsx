import type { OrderEvent } from "../../shared/dto";
import { formatDateTime } from "../lib/format";
import { StatusBadge, cx } from "./ui";

export interface OrderTimelineProps {
  events: OrderEvent[];
  /** Include notes and events hidden from customers. Defaults to false. */
  showInternal?: boolean;
}

const AUTHOR_LABELS: Record<OrderEvent["createdBy"], string> = {
  admin: "Admin",
  system: "System",
  customer: "Customer",
};

const AUTHOR_TONES: Record<OrderEvent["createdBy"], string> = {
  admin: "border-[#cbd9e4] bg-[#eaf0f5] text-[#3c5a71]",
  system: "border-line-strong bg-paper-deep text-muted",
  customer: "border-[#e2d2b2] bg-[#f5eddd] text-[#7a5a20]",
};

function eventTime(value: string): number {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/** Chronological, read-only order history. Customers see the same entries minus internal notes. */
export function OrderTimeline({ events, showInternal = false }: OrderTimelineProps) {
  const visible = events
    .filter((event) => showInternal || event.isCustomerVisible)
    .slice()
    .sort((a, b) => eventTime(a.createdAt) - eventTime(b.createdAt) || a.id - b.id);

  if (visible.length === 0) {
    return (
      <div className="rounded-surface border border-dashed border-line-strong bg-paper-deep px-4 py-8 text-center">
        <p className="text-sm font-medium text-ink">No timeline entries yet</p>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Status changes and order notes will appear here as the order moves.
        </p>
      </div>
    );
  }

  return (
    <ol className="relative space-y-4 border-l border-line pl-5" aria-label="Order timeline">
      {visible.map((event) => (
        <li key={event.id} className="relative">
          <span
            aria-hidden="true"
            className={cx(
              "absolute -left-[1.58rem] top-2 size-2.5 rounded-pill border-2 border-surface",
              event.isCustomerVisible ? "bg-ink" : "bg-muted",
            )}
          />
          <div
            className={cx(
              "space-y-2 rounded-surface border p-3.5",
              event.isCustomerVisible
                ? "border-line bg-surface"
                : "border-dashed border-line-strong bg-paper-deep/70",
            )}
          >
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={event.status} />
              <span
                className={cx(
                  "inline-flex items-center rounded-pill border px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.1em]",
                  AUTHOR_TONES[event.createdBy] ?? AUTHOR_TONES.system,
                )}
              >
                {AUTHOR_LABELS[event.createdBy] ?? event.createdBy}
              </span>
              {!event.isCustomerVisible ? (
                <span className="inline-flex items-center rounded-pill border border-line-strong bg-paper px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.1em] text-muted">
                  Private note
                </span>
              ) : null}
              <time dateTime={event.createdAt} className="ml-auto text-xs text-muted tabular-nums">
                {formatDateTime(event.createdAt)}
              </time>
            </div>
            {event.note ? (
              <p
                className={cx(
                  "whitespace-pre-line text-sm leading-relaxed",
                  event.isCustomerVisible ? "text-ink-soft" : "italic text-muted",
                )}
              >
                {event.note}
              </p>
            ) : null}
            {!event.isCustomerVisible ? (
              <p className="text-[11px] text-muted">Only admins can see this entry.</p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

export default OrderTimeline;
