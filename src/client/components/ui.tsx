import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { OrderStatus } from "../../shared/order-rules";
import { ApiError } from "../lib/api";

export function cx(...values: (string | false | null | undefined)[]): string {
  return values.filter(Boolean).join(" ");
}

export const inputClass =
  "h-11 w-full rounded-xl border border-line-strong bg-surface px-3.5 text-sm text-ink outline-none transition-[border-color,box-shadow] placeholder:text-muted/70 focus:border-accent focus:ring-4 focus:ring-accent/10";

export const textareaClass =
  "min-h-28 w-full rounded-xl border border-line-strong bg-surface px-3.5 py-3 text-sm leading-relaxed text-ink outline-none transition-[border-color,box-shadow] placeholder:text-muted/70 focus:border-accent focus:ring-4 focus:ring-accent/10";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-ink text-paper shadow-[0_10px_24px_-16px_rgba(23,24,26,0.9)] hover:bg-ink-soft",
  secondary: "border border-line-strong bg-surface text-ink hover:border-ink/40 hover:bg-paper-deep",
  ghost: "text-ink hover:bg-paper-deep",
  danger: "border border-[#d8b6b0] bg-[#f8ecea] text-[#7c3a34] hover:bg-[#f3dedb]",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-6 text-sm",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  className,
  disabled,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-full font-medium tracking-wide transition-[background-color,border-color,color] duration-150 disabled:cursor-not-allowed disabled:opacity-50",
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <Spinner className="size-3.5" /> : null}
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx("inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent", className)}
    />
  );
}

export function PageLoader({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-muted">
      <Spinner className="size-5 text-accent" />
      <p className="text-[11px] uppercase tracking-[0.2em]">{label}</p>
    </div>
  );
}

const STATUS_TONES: Record<OrderStatus, string> = {
  Pending: "bg-[#f5eddd] text-[#7a5a20] border-[#e2d2b2]",
  Confirmed: "bg-[#eaf0f5] text-[#3c5a71] border-[#cbd9e4]",
  Preparing: "bg-[#efeaf6] text-[#564579] border-[#d6cce9]",
  Shipped: "bg-[#e6f1ef] text-[#2c625a] border-[#c3ded9]",
  Completed: "bg-[#e9f2e6] text-[#3a6335] border-[#c9dcc3]",
  Cancelled: "bg-[#f8ecea] text-[#7c3a34] border-[#e0c4bf]",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide",
        STATUS_TONES[status],
      )}
    >
      {status}
    </span>
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cx("text-[11px] font-medium uppercase tracking-[0.22em] text-muted", className)}>{children}</p>
  );
}

interface SectionHeadingProps {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  /** Page-level headings pass "h1"; section headings keep the default h2. */
  as?: "h1" | "h2";
}

export function SectionHeading({ eyebrow, title, description, action, as = "h2" }: SectionHeadingProps) {
  const Heading = as;
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
      <div className="max-w-2xl space-y-2">
        {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
        <Heading className="text-2xl sm:text-3xl">{title}</Heading>
        {description ? <p className="text-sm leading-relaxed text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

interface FieldProps {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}

export function Field({ label, htmlFor, error, hint, required, children }: FieldProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">
        {label}
        {required ? <span className="text-accent">*</span> : null}
      </label>
      {children}
      {error ? (
        <p className="text-xs text-[#7c3a34]" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

type AlertTone = "error" | "warning" | "success" | "info";

const ALERT_TONES: Record<AlertTone, string> = {
  error: "border-[#e0c4bf] bg-[#f8ecea] text-[#7c3a34]",
  warning: "border-[#e2d2b2] bg-[#f7f1e4] text-[#7a5a20]",
  success: "border-[#c9dcc3] bg-[#eef4eb] text-[#3a6335]",
  info: "border-line-strong bg-paper-deep text-ink-soft",
};

export function Alert({ tone = "info", title, children }: { tone?: AlertTone; title?: string; children?: ReactNode }) {
  return (
    <div className={cx("rounded-2xl border px-4 py-3 text-sm leading-relaxed", ALERT_TONES[tone])} role={tone === "error" ? "alert" : undefined}>
      {title ? <p className="mb-1 font-medium">{title}</p> : null}
      {children}
    </div>
  );
}

export function ErrorNotice({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message =
    error instanceof ApiError
      ? error.message
      : "We could not reach the server. Check your connection and try again.";
  return (
    <Alert tone="error" title="Something went wrong">
      <p>{message}</p>
      {error instanceof ApiError && error.code === "RATE_LIMITED" ? (
        <p className="mt-1 text-xs">Too many attempts in a short window. Wait a minute, then try again.</p>
      ) : null}
      {onRetry ? (
        <button type="button" onClick={onRetry} className="mt-2 text-xs font-medium underline underline-offset-4">
          Try again
        </button>
      ) : null}
    </Alert>
  );
}

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-line-strong bg-surface px-6 py-16 text-center">
      <p className="font-display text-xl text-ink">{title}</p>
      {description ? <p className="max-w-sm text-sm leading-relaxed text-muted">{description}</p> : null}
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded-xl bg-paper-deep", className)} />;
}
