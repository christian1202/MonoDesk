import { cx } from "./ui";

const STAR_PATH =
  "M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3 6.2 20.4l1.1-6.5L2.6 9.3l6.5-.9z";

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
              <svg viewBox="0 0 24 24" aria-hidden="true" className={cx(dimension, "text-line-strong")} fill="currentColor">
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
