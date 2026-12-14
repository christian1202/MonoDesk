import type { ReactNode } from "react";
import { cx } from "./ui";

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
        {eyebrow ? (
          <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-muted">{eyebrow}</p>
        ) : null}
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
      <p className={cx("text-[10px] font-medium uppercase tracking-[0.18em]", emphasis ? "text-paper/60" : "text-muted")}>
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
        type="button"
        onClick={onCancel}
        className="inline-flex min-h-11 items-center text-[10px] uppercase tracking-[0.12em] text-muted underline underline-offset-4 sm:min-h-0"
      >
        Cancel
      </button>
    </span>
  );
}
