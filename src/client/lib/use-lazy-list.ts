import { useEffect, useMemo, useRef, useState } from "react";

/**
 * Shows a slice of a long list and grows it as the sentinel scrolls into view.
 * A "Show more" button in the footer is always offered as the non-observer
 * fallback, so the list stays usable without IntersectionObserver support.
 */
export function useLazyList<T>(items: readonly T[], step = 12, resetKey = "") {
  const [limit, setLimit] = useState(step);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // A new filter, search term or refresh starts from the first page again.
  useEffect(() => {
    setLimit(step);
  }, [resetKey, step]);

  useEffect(() => {
    if (limit >= items.length) {
      return;
    }
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setLimit((value) => Math.min(items.length, value + step));
        }
      },
      { rootMargin: "240px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [items.length, limit, step]);

  const visible = useMemo(() => items.slice(0, limit), [items, limit]);
  const hasMore = visible.length < items.length;

  return {
    visible,
    hasMore,
    total: items.length,
    showMore: () => setLimit((value) => Math.min(items.length, value + step)),
    sentinelRef,
  };
}
