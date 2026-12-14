import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { AdminReview } from "../../../shared/dto";
import { AdminPageHeader, AdminPageSkeleton, ConfirmButton, LazyListFooter } from "../../components/admin";
import { StarRating } from "../../components/StarRating";
import { Alert, EmptyState, ErrorNotice } from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import { formatDate } from "../../lib/format";
import { useLazyList } from "../../lib/use-lazy-list";

export default function AdminReviewsPage() {
  const [reviews, setReviews] = useState<AdminReview[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<"info" | "error">("info");
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const refresh = useCallback(() => setAttempt((value) => value + 1), []);
  const lazy = useLazyList(reviews ?? [], 10, String(attempt));

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    api<{ reviews: AdminReview[]; total: number }>("/api/admin/reviews", { signal: controller.signal })
      .then((body) => {
        setReviews(body.reviews);
        setTotal(body.total);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(reason);
        }
      });
    return () => controller.abort();
  }, [attempt]);

  function report(message: string, tone: "info" | "error" = "info") {
    setNotice(message);
    setNoticeTone(tone);
  }

  async function handleDelete(review: AdminReview) {
    setDeletingId(review.id);
    try {
      await api("/api/admin/reviews/" + review.id, { method: "DELETE" });
      setPendingDelete(null);
      report("Review removed. The product rating has been recalculated.");
      refresh();
    } catch (reason: unknown) {
      setPendingDelete(null);
      report(reason instanceof ApiError ? reason.message : "Could not remove this review.", "error");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-8">
      <AdminPageHeader
        eyebrow="Catalogue"
        title="Reviews"
        description="Published customer reviews, newest first. Deleting a review recalculates that product's star average. Seeded demo reviews are fictional examples and can be removed here."
      />

      {notice ? (
        <Alert tone={noticeTone}>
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

      {error ? (
        <ErrorNotice error={error} onRetry={refresh} />
      ) : reviews === null ? (
        <AdminPageSkeleton variant="cards" rows={4} label="Loading reviews" />
      ) : reviews.length === 0 ? (
        <EmptyState
          title="No reviews yet"
          description="Reviews published from product pages will appear here as soon as a customer writes one."
        />
      ) : (
        <>
          <p className="text-xs uppercase tracking-[0.14em] text-muted tabular-nums">
            {total} published {total === 1 ? "review" : "reviews"}
          </p>
          <ul className="space-y-4">
            {lazy.visible.map((review) => (
              <li key={review.id} className="space-y-3 rounded-surface border border-line bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      to={"/products/" + review.productSlug}
                      className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-ink-soft underline underline-offset-4 hover:text-ink sm:min-h-0"
                    >
                      {review.productName}
                    </Link>
                    <h2 className="mt-1 text-base font-medium text-ink">{review.title}</h2>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <StarRating value={review.rating} count={1} size="sm" showValue={false} />
                      <span className="text-xs text-muted">
                        {review.authorName} · {formatDate(review.createdAt)}
                      </span>
                    </div>
                  </div>
                  <ConfirmButton
                    armed={pendingDelete === review.id}
                    busy={deletingId === review.id}
                    onArm={() => setPendingDelete(review.id)}
                    onCancel={() => setPendingDelete(null)}
                    onConfirm={() => handleDelete(review)}
                  />
                </div>
                <p className="whitespace-pre-line text-sm leading-relaxed text-ink-soft">{review.body}</p>
              </li>
            ))}
          </ul>

          <LazyListFooter
            shown={lazy.visible.length}
            total={lazy.total}
            hasMore={lazy.hasMore}
            onShowMore={lazy.showMore}
            sentinelRef={lazy.sentinelRef}
          />
        </>
      )}
    </div>
  );
}
