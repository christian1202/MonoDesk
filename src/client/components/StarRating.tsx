import { useId, useState } from "react";
import { cx } from "./ui";

const STAR_PATH = "M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3 6.2 20.4l1.1-6.5L2.6 9.3l6.5-.9z";

interface StarRatingProps {
  value: number;
  count?: number;
  size?: "sm" | "md" | "lg";
  /** Prints "4.7 (24)" beside the stars. Off inside repeating cards or when a label lives elsewhere. */
  showValue?: boolean;
  className?: string;
}

/** Read-only star rating. Halves are rendered with a clipped overlay so 4.5 reads honestly. */
export function StarRating({ value, count, size = "sm", showValue = true, className }: StarRatingProps) {
  const rounded = Math.round(value * 2) / 2;
  const dimension = size === "lg" ? "size-5" : size === "md" ? "size-4" : "size-3.5";
  const reviews = count ?? 0;
  const label =
    reviews > 0
      ? `Rated ${value.toFixed(1)} out of 5 from ${reviews} ${reviews === 1 ? "review" : "reviews"}`
      : "No reviews yet";

  return (
    <span className={cx("inline-flex flex-wrap items-center gap-1.5", className)}>
      <span className="inline-flex items-center gap-0.5" role="img" aria-label={label}>
        {[1, 2, 3, 4, 5].map((star) => {
          const fill = rounded >= star ? "full" : rounded >= star - 0.5 ? "half" : "none";
          return (
            <span key={star} className={cx("relative inline-block", dimension)}>
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className={cx(dimension, "text-line-strong")}
                fill="currentColor"
              >
                <path d={STAR_PATH} />
              </svg>
              {fill !== "none" ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-0 overflow-hidden"
                  style={{ width: fill === "half" ? "50%" : "100%" }}
                >
                  <svg viewBox="0 0 24 24" className={cx(dimension, "text-[#b07b22]")} fill="currentColor">
                    <path d={STAR_PATH} />
                  </svg>
                </span>
              ) : null}
            </span>
          );
        })}
      </span>
      {showValue && reviews > 0 ? (
        <span className="text-[11px] text-muted tabular-nums">
          {value.toFixed(1)} ({reviews})
        </span>
      ) : null}
    </span>
  );
}

export interface StarRatingInputProps {
  /** Current rating, 0 (unrated) through 5. */
  value: number;
  /** Called with the chosen rating (1-5) when the user picks a star. */
  onChange: (value: number) => void;
  /** Radio group name. Defaults to a unique generated name. */
  name?: string;
  disabled?: boolean;
  /** Accessible name for the rating group. Defaults to "Rating". */
  ariaLabel?: string;
  /** Applied to the radiogroup container. */
  id?: string;
  className?: string;
  /** Optional id of an error/hint element that describes the rating group. */
  ariaDescribedBy?: string;
  /** Exposes an invalid state to assistive tech. */
  ariaInvalid?: boolean;
}

const INPUT_STARS = [1, 2, 3, 4, 5] as const;

/**
 * Interactive Google Play-style star picker. Real radio inputs provide arrow/Home/End
 * navigation, roving tabindex and checked-state announcements for free; the hidden input
 * drives the visible star via peer classes and hover/focus fills a preview up to that star.
 * 44px hit areas stay fixed, so previewing or selecting never shifts layout.
 */
export function StarRatingInput({
  value,
  onChange,
  name,
  disabled = false,
  ariaLabel = "Rating",
  id,
  className,
  ariaDescribedBy,
  ariaInvalid,
}: StarRatingInputProps) {
  const generatedName = useId();
  const [preview, setPreview] = useState<number | null>(null);
  const groupName = name ?? generatedName;
  const selected = Math.round(value);
  const shown = preview ?? selected;

  return (
    <div
      id={id}
      role="radiogroup"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      aria-describedby={ariaDescribedBy}
      aria-invalid={ariaInvalid || undefined}
      className={cx("inline-flex items-center gap-1", disabled && "opacity-50", className)}
      onMouseLeave={() => setPreview(null)}
      onKeyDown={(event) => {
        if (disabled || (event.key !== "Home" && event.key !== "End")) return;
        event.preventDefault();
        const next = event.key === "Home" ? 1 : 5;
        const inputs = event.currentTarget.querySelectorAll<HTMLInputElement>('input[type="radio"]');
        inputs[next - 1]?.focus();
        if (next !== selected) onChange(next);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPreview(null);
      }}
    >
      {INPUT_STARS.map((star) => {
        const filled = star <= shown;
        return (
          <label
            key={star}
            className={cx(
              "relative inline-flex size-11 items-center justify-center rounded-pill",
              disabled ? "cursor-not-allowed" : "cursor-pointer",
            )}
            onMouseEnter={() => {
              if (!disabled) setPreview(star);
            }}
          >
            <input
              type="radio"
              name={groupName}
              value={star}
              checked={selected === star}
              disabled={disabled}
              aria-label={`${star} ${star === 1 ? "star" : "stars"}`}
              onChange={() => {
                if (!disabled) onChange(star);
              }}
              onFocus={() => {
                if (!disabled) setPreview(star);
              }}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className={cx(
                "grid size-9 place-items-center rounded-pill transition-colors duration-150",
                "peer-focus-visible:ring-[3px] peer-focus-visible:ring-accent/35",
                filled ? "text-[#b07b22]" : "text-line-strong",
              )}
            >
              <svg
                viewBox="0 0 24 24"
                className="size-7 sm:size-8"
                fill={filled ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth={1.6}
                strokeLinejoin="round"
                strokeLinecap="round"
              >
                <path d={STAR_PATH} />
              </svg>
            </span>
          </label>
        );
      })}
    </div>
  );
}
