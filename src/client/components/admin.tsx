import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { Skeleton, cx } from "./ui";

export function AdminPageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
      <div className="space-y-2">
        {eyebrow ? <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-muted">{eyebrow}</p> : null}
        <h1 className="text-2xl sm:text-3xl">{title}</h1>
        {description ? <p className="max-w-2xl text-sm leading-relaxed text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  emphasis = false,
}: {
  label: string;
  value: string;
  hint?: string;
  emphasis?: boolean;
}) {
  return (
    <div
      className={cx(
        "space-y-1.5 rounded-surface border p-5",
        emphasis ? "border-ink bg-ink text-paper" : "border-line bg-surface",
      )}
    >
      <p
        className={cx("text-[10px] font-medium uppercase tracking-[0.18em]", emphasis ? "text-paper/60" : "text-muted")}
      >
        {label}
      </p>
      <p className="font-display text-2xl tabular-nums sm:text-[1.7rem]">{value}</p>
      {hint ? <p className={cx("text-xs", emphasis ? "text-paper/60" : "text-muted")}>{hint}</p> : null}
    </div>
  );
}

export function TableShell({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-surface border border-line bg-surface">
      <table className="w-full min-w-[720px] border-collapse text-left">{children}</table>
    </div>
  );
}

export function Th({ children, align = "left" }: { children?: ReactNode; align?: "left" | "right" }) {
  return (
    <th
      scope="col"
      className={cx(
        "whitespace-nowrap border-b border-line bg-paper-deep px-4 py-3 text-[10px] font-medium uppercase tracking-[0.16em] text-muted",
        align === "right" && "text-right",
      )}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  align = "left",
  className,
}: {
  children?: ReactNode;
  align?: "left" | "right";
  className?: string;
}) {
  return (
    <td
      className={cx(
        "border-b border-line px-4 py-3 align-middle text-sm text-ink-soft",
        align === "right" && "text-right tabular-nums",
        className,
      )}
    >
      {children}
    </td>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("rounded-surface border border-line bg-surface p-5", className)}>{children}</div>;
}

/** Inline two-step delete: the first click arms the row instead of firing a destructive request. */
export function ConfirmButton({
  armed,
  onArm,
  onCancel,
  onConfirm,
  label = "Delete",
  busy = false,
}: {
  armed: boolean;
  onArm: () => void;
  onCancel: () => void;
  onConfirm: () => void;
  label?: string;
  busy?: boolean;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (armed) {
      cancelRef.current?.focus();
    }
  }, [armed]);

  if (!armed) {
    return (
      <button
        type="button"
        onClick={onArm}
        className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-[#7c3a34] underline underline-offset-4 hover:text-[#5e2b26] sm:min-h-0"
      >
        {label}
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={onConfirm}
        disabled={busy}
        className="inline-flex min-h-11 items-center rounded-pill bg-[#7c3a34] px-3 text-[10px] uppercase tracking-[0.12em] text-white disabled:opacity-50 sm:min-h-0 sm:py-1"
      >
        Confirm
      </button>
      <button
        ref={cancelRef}
        type="button"
        onClick={onCancel}
        className="inline-flex min-h-11 items-center text-[10px] uppercase tracking-[0.12em] text-muted underline underline-offset-4 sm:min-h-0"
      >
        Cancel
      </button>
    </span>
  );
}

/**
 * Loading placeholder for an admin list page. Mirrors the header, filter row and
 * table/card rhythm so the real content does not jump when it arrives.
 */
export function AdminPageSkeleton({
  rows = 6,
  variant = "table",
  label = "Loading admin content",
}: {
  rows?: number;
  variant?: "table" | "cards";
  label?: string;
}) {
  return (
    <div className="space-y-8" role="status" aria-busy="true" aria-label={label}>
      <div className="space-y-2 border-b border-line pb-6">
        <Skeleton className="h-2.5 w-20" />
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-full max-w-xl" />
      </div>
      <div className="flex flex-wrap gap-3">
        <Skeleton className="h-11 w-64 rounded-control" />
        <Skeleton className="h-11 w-36 rounded-control" />
      </div>
      {variant === "cards" ? (
        <div className="space-y-4">
          {Array.from({ length: rows }).map((_, index) => (
            <div key={index} className="space-y-3 rounded-surface border border-line bg-surface p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-4 w-16" />
              </div>
              <Skeleton className="h-3 w-40" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-5/6" />
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-surface border border-line bg-surface md:block">
            <div className="flex gap-4 border-b border-line bg-paper-deep px-4 py-3">
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton key={index} className="h-3 flex-1" />
              ))}
            </div>
            {Array.from({ length: rows }).map((_, index) => (
              <div key={index} className="flex items-center gap-4 border-b border-line px-4 py-4 last:border-b-0">
                <Skeleton className="size-10 shrink-0 rounded-control" />
                <Skeleton className="h-3 flex-1" />
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-3 w-16" />
              </div>
            ))}
          </div>
          <div className="space-y-3 md:hidden">
            {Array.from({ length: rows }).map((_, index) => (
              <div key={index} className="space-y-3 rounded-surface border border-line bg-surface p-4">
                <div className="flex items-center justify-between gap-3">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-5 w-16 rounded-pill" />
                </div>
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            ))}
          </div>
        </>
      )}
      <span className="sr-only">{label}</span>
    </div>
  );
}

/** Loading placeholder for an admin detail page: header plus stacked cards. */
export function AdminDetailSkeleton({ label = "Loading admin detail" }: { label?: string }) {
  return (
    <div className="space-y-8" role="status" aria-busy="true" aria-label={label}>
      <div className="space-y-2 border-b border-line pb-6">
        <Skeleton className="h-2.5 w-28" />
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-3 w-40" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-4 rounded-surface border border-line bg-surface p-5">
          <Skeleton className="h-5 w-32" />
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-4 w-full" />
          ))}
        </div>
        <div className="space-y-4 rounded-surface border border-line bg-surface p-5">
          <Skeleton className="h-5 w-28" />
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-4 w-full" />
          ))}
        </div>
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}

/** "Showing 12 of 40" footer with an always-available Show more fallback. */
export function LazyListFooter({
  shown,
  total,
  hasMore,
  onShowMore,
  sentinelRef,
}: {
  shown: number;
  total: number;
  hasMore: boolean;
  onShowMore: () => void;
  sentinelRef: RefObject<HTMLDivElement | null>;
}) {
  if (!hasMore) {
    return null;
  }
  return (
    <div className="space-y-3">
      <p className="text-center text-xs text-muted tabular-nums" aria-live="polite">
        Showing {shown} of {total}
      </p>
      <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />
      <div className="flex justify-center">
        <button
          type="button"
          onClick={onShowMore}
          className="inline-flex min-h-11 items-center rounded-control border border-line-strong bg-surface px-4 text-xs font-medium uppercase tracking-[0.14em] text-ink transition-colors hover:bg-paper-deep sm:min-h-9"
        >
          Show more
        </button>
      </div>
    </div>
  );
}
