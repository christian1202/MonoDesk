import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { OrderStatus } from "../../shared/order-rules";
import { ApiError } from "../lib/api";

export function cx(...values: (string | false | null | undefined)[]): string {
  return values.filter(Boolean).join(" ");
}

/** Shared page shells: every storefront page keeps the same max width, gutters and vertical padding. */
export const PAGE_CONTAINER = "mx-auto w-full max-w-[1200px] px-4 sm:px-6";
export const PROSE_CONTAINER = "mx-auto w-full max-w-[800px] px-4 sm:px-6";
export const PAGE_SHELL = cx(PAGE_CONTAINER, "py-12 lg:py-16");
export const PROSE_SHELL = cx(PROSE_CONTAINER, "py-12 lg:py-16");

/** Uppercase meta labels (eyebrows, filter labels, small kickers) share one scale. */
export const labelClass = "text-[11px] font-medium uppercase tracking-[0.18em] text-muted";

/** Inline links share underline weight, offset and hover colour. */
export const linkClass =
  "underline underline-offset-4 decoration-line-strong transition-colors hover:text-accent hover:decoration-accent";

/** Uppercase text action link used beside section headings and in callouts. */
export const actionLinkClass =
  "inline-flex min-h-11 items-center rounded-control text-[11px] font-medium uppercase tracking-[0.18em] text-muted underline underline-offset-4 decoration-line-strong transition-colors hover:text-ink hover:decoration-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 sm:min-h-0";

/** Card, callout and prose recipes shared across the storefront. */
export const cardClass = "rounded-surface border border-line bg-surface shadow-card";
export const calloutClass = "rounded-panel border border-line bg-surface p-5 shadow-card sm:p-6";
export const proseTextClass = "text-[15px] leading-relaxed text-ink-soft sm:leading-7";

const FOCUS_RING = "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25";

/**
 * One border, one radius, one focus ring for every control on the site.
 * text-base below 640px is deliberate: iOS Safari zooms any focused input under 16px,
 * which made every phone keystroke jump the page.
 */
const CONTROL =
  "rounded-control border border-line-strong bg-surface text-base text-ink outline-none " +
  "transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-muted/70 " +
  "hover:border-ink/30 focus:border-accent focus:ring-[3px] focus:ring-accent/25 " +
  "disabled:cursor-not-allowed disabled:bg-paper-deep disabled:text-muted sm:text-sm";

export const inputClass = `h-11 w-full ${CONTROL} px-3.5`;

export const textareaClass = `min-h-28 w-full ${CONTROL} px-3.5 py-3 leading-relaxed`;

const SELECT_BASE =
  `${CONTROL} min-w-0 cursor-pointer appearance-none bg-no-repeat pl-3.5 pr-10 ` +
  "bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%228%22 viewBox=%220 0 12 8%22><path d=%22M1 1.5 6 6.5l5-5%22 fill=%22none%22 stroke=%22%236d7076%22 stroke-width=%221.5%22 stroke-linecap=%22round%22/></svg>')] " +
  "bg-[position:right_0.875rem_center]";

export const selectClass = `h-11 w-full ${SELECT_BASE}`;

/** Inline select for toolbars where a full-width field would crowd a row. */
export const selectInlineClass = `h-11 ${SELECT_BASE}`;

/** Applied on top of a control when the server or the client rejects its value. */
export const invalidClass = "border-[#b3443a] hover:border-[#b3443a] focus:border-[#b3443a] focus:ring-[#b3443a]/15";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-ink text-paper hover:bg-ink-soft",
  secondary: "border border-line-strong bg-surface text-ink hover:border-ink/40 hover:bg-paper-deep",
  ghost: "text-ink hover:bg-paper-deep",
  danger: "border border-[#d8b6b0] bg-[#f8ecea] text-[#7c3a34] hover:bg-[#f3dedb]",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  // 44px tall on phones so every button is a comfortable tap target, then the
  // compact desktop height from 640px up where a pointer is doing the aiming.
  sm: "h-11 min-h-11 px-3.5 text-xs sm:h-9 sm:min-h-9",
  md: "h-11 min-h-11 px-4 text-sm sm:h-10 sm:min-h-10",
  lg: "h-12 min-h-12 px-6 text-[15px]",
};

const BUTTON_BASE = `inline-flex items-center justify-center gap-2 rounded-control font-medium tracking-wide transition-[background-color,border-color,color] duration-150 ${FOCUS_RING} disabled:cursor-not-allowed disabled:opacity-50`;

interface ButtonStyleOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

/** The exact recipe Button renders, so router links can look like buttons without nesting <button> in <a>. */
export function buttonClass({ variant = "primary", size = "md", className }: ButtonStyleOptions = {}): string {
  return cx(BUTTON_BASE, BUTTON_VARIANTS[variant], BUTTON_SIZES[size], className);
}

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
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button type={type} className={buttonClass({ variant, size, className })} disabled={disabled || loading} {...rest}>
      {loading ? <Spinner className="size-3.5" /> : null}
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "inline-block size-4 animate-spin rounded-pill border-2 border-current border-t-transparent",
        className,
      )}
    />
  );
}

export function PageLoader({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-muted">
      <Spinner className="size-5 text-accent" />
      <p className={labelClass}>{label}</p>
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
        "inline-flex items-center rounded-pill border px-2.5 py-0.5 text-[11px] font-medium tracking-wide",
        STATUS_TONES[status],
      )}
    >
      {status}
    </span>
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx(labelClass, className)}>{children}</p>;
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
        <Heading
          className={
            as === "h1"
              ? "font-display text-3xl leading-tight sm:text-4xl"
              : "font-display text-xl leading-snug sm:text-2xl"
          }
        >
          {title}
        </Heading>
        {description ? <p className="text-sm leading-relaxed text-muted">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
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
      <label htmlFor={htmlFor} className="flex items-center gap-1 text-[13px] font-medium text-ink-soft">
        {label}
        {required ? <span className="text-accent">*</span> : null}
      </label>
      {children}
      {error ? (
        <p className="text-xs text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs leading-relaxed text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

type AlertTone = "error" | "warning" | "success" | "info";

const ALERT_TONES: Record<AlertTone, string> = {
  error: "border-danger-border bg-[#f8ecea] text-danger",
  warning: "border-[#e2d2b2] bg-[#f7f1e4] text-warning",
  success: "border-[#c9dcc3] bg-[#eef4eb] text-success",
  info: "border-line-strong bg-paper-deep text-ink-soft",
};

export function Alert({ tone = "info", title, children }: { tone?: AlertTone; title?: string; children?: ReactNode }) {
  return (
    <div
      className={cx("rounded-surface border px-4 py-3 text-sm leading-relaxed", ALERT_TONES[tone])}
      role={tone === "error" ? "alert" : undefined}
    >
      {title ? <p className="mb-1 font-medium">{title}</p> : null}
      {children}
    </div>
  );
}

export function errorMessage(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : "We could not reach the server. Check your connection and try again.";
}

export function ErrorNotice({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = errorMessage(error);
  return (
    <Alert tone="error" title="Something went wrong">
      <p>{message}</p>
      {error instanceof ApiError && error.code === "RATE_LIMITED" ? (
        <p className="mt-1 text-xs">Too many attempts in a short window. Wait a minute, then try again.</p>
      ) : null}
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className={cx(
            "mt-1 inline-flex min-h-11 items-center rounded-control text-xs font-medium sm:min-h-0",
            linkClass,
            FOCUS_RING,
          )}
        >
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
    <div className="flex flex-col items-center justify-center gap-3 rounded-panel border border-line bg-surface px-6 py-14 text-center shadow-card sm:py-16">
      <p className="font-display text-xl text-ink">{title}</p>
      {description ? <p className="max-w-sm text-sm leading-relaxed text-muted">{description}</p> : null}
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded-surface bg-paper-deep", className)} />;
}

/** Route-level skeleton for lazy-loaded chunks: a header line and a content card. */
export function PageSkeleton({ label = "Loading" }: { label?: string }) {
  return (
    <div className={cx(PAGE_SHELL, "space-y-6")} role="status" aria-busy="true" aria-label={label}>
      <Skeleton className="h-3 w-24" />
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-4 w-full max-w-xl" />
      <div className={cx(cardClass, "space-y-3 p-5")}>
        {Array.from({ length: 5 }).map((_, index) => (
          <Skeleton key={index} className="h-4 w-full" />
        ))}
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}
