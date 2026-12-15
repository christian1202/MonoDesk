import { useEffect, useState, type FormEvent } from "react";
import type { ProductReview, ProductReviews } from "../../shared/dto";
import { api, fieldErrors } from "../lib/api";
import { useAuth } from "../lib/auth";
import { formatDate, pluralise } from "../lib/format";
import { StarRating, StarRatingInput } from "./StarRating";
import { Alert, Button, EmptyState, ErrorNotice, Eyebrow, Field, inputClass, textareaClass } from "./ui";

const RATING_VALUES_DESC = [5, 4, 3, 2, 1] as const;
const DEFAULT_REVIEW_RATING = 5;
const REVIEW_AUTHOR_MAX_LENGTH = 80;
const REVIEW_TITLE_MAX_LENGTH = 100;
const REVIEW_BODY_MAX_LENGTH = 1500;
const REVIEW_RATING_ERROR_ID = "reviewRatingError";
// A zero maximum would divide by zero when a product has no ratings yet.
const MIN_DISTRIBUTION_MAX = 1;

interface ReviewFormState {
  authorName: string;
  rating: number;
  title: string;
  body: string;
}

const INITIAL_REVIEW_FORM: ReviewFormState = {
  authorName: "",
  rating: DEFAULT_REVIEW_RATING,
  title: "",
  body: "",
};

interface PublishReviewResponse {
  review: ProductReview;
  reviews: ProductReviews;
}

interface ProductReviewsSectionProps {
  slug: string;
  reviews: ProductReviews;
  /** Changes when the product reloads, so stale form feedback does not carry across products. */
  resetKey: string;
  onReviewsPublished: (reviews: ProductReviews) => void;
}

function reviewEndpoint(slug: string): string {
  return "/api/store/products/" + encodeURIComponent(slug) + "/reviews";
}

function ratingBarWidthPercent(amount: number, distributionMax: number): string {
  return Math.round((amount / distributionMax) * 100) + "%";
}

export function ProductReviewsSection({ slug, reviews, resetKey, onReviewsPublished }: ProductReviewsSectionProps) {
  const { user } = useAuth();
  const [reviewForm, setReviewForm] = useState<ReviewFormState>(INITIAL_REVIEW_FORM);
  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const [reviewSuccess, setReviewSuccess] = useState(false);

  useEffect(() => {
    if (user?.name) {
      setReviewForm((current) => (current.authorName ? current : { ...current, authorName: user.name }));
    }
  }, [user]);

  useEffect(() => {
    setReviewError(null);
    setReviewSuccess(false);
  }, [resetKey]);

  function updateReviewField<K extends keyof ReviewFormState>(field: K, value: ReviewFormState[K]): void {
    setReviewForm((current) => ({ ...current, [field]: value }));
  }

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reviewing) {
      return;
    }
    setReviewing(true);
    setReviewError(null);
    setReviewSuccess(false);
    try {
      const response = await api<PublishReviewResponse>(reviewEndpoint(slug), {
        method: "POST",
        body: {
          authorName: reviewForm.authorName,
          rating: reviewForm.rating,
          title: reviewForm.title,
          body: reviewForm.body,
        },
      });
      onReviewsPublished(response.reviews);
      setReviewForm((current) => ({
        ...current,
        rating: DEFAULT_REVIEW_RATING,
        title: "",
        body: "",
      }));
      setReviewSuccess(true);
    } catch (reason: unknown) {
      setReviewError(reason);
    } finally {
      setReviewing(false);
    }
  }

  const reviewFieldErrors = fieldErrors(reviewError);
  const distributionMax = Math.max(MIN_DISTRIBUTION_MAX, ...reviews.summary.distribution);

  return (
    <section id="reviews" className="mt-20 border-t border-line pt-10">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14">
        <div>
          <Eyebrow>Reviews</Eyebrow>
          <h2 className="mt-2 text-2xl sm:text-3xl">What owners say</h2>

          <div className="mt-5 flex items-end gap-4">
            <p className="font-display text-5xl leading-none tabular-nums">
              {reviews.summary.count > 0 ? reviews.summary.average.toFixed(1) : "—"}
            </p>
            <div className="pb-1">
              <StarRating value={reviews.summary.average} count={reviews.summary.count} size="md" />
              <p className="mt-1 text-xs text-muted">{pluralise(reviews.summary.count, "review")}</p>
            </div>
          </div>

          <dl className="mt-6 space-y-2">
            {RATING_VALUES_DESC.map((star) => {
              const amount = reviews.summary.distribution[star - 1] ?? 0;
              return (
                <div key={star} className="flex items-center gap-3 text-xs text-muted">
                  <dt className="w-14 shrink-0 tabular-nums">{star} star</dt>
                  <dd className="flex flex-1 items-center gap-3">
                    <span className="h-1.5 flex-1 overflow-hidden rounded-pill bg-paper-deep" aria-hidden="true">
                      <span
                        className="block h-full rounded-pill bg-accent"
                        style={{ width: ratingBarWidthPercent(amount, distributionMax) }}
                      />
                    </span>
                    <span className="w-8 text-right tabular-nums">{amount}</span>
                  </dd>
                </div>
              );
            })}
          </dl>

          <p className="mt-4 text-xs leading-relaxed text-muted">
            Seeded reviews on this demo store are fictional examples. Reviews written here are published right away and
            can be removed by the store team.
          </p>

          <form onSubmit={submitReview} className="mt-6 space-y-4 border-t border-line pt-6" noValidate>
            <h3 className="text-lg">Write a review</h3>
            {reviewError ? <ErrorNotice error={reviewError} /> : null}
            {reviewSuccess ? <Alert tone="success">Thank you. Your review is now on the page.</Alert> : null}

            <fieldset>
              <legend className="mb-2 flex items-center gap-1 text-[13px] font-medium text-ink-soft">
                Your rating
                <span className="text-accent">*</span>
              </legend>
              <StarRatingInput
                name="reviewRating"
                value={reviewForm.rating}
                onChange={(rating) => updateReviewField("rating", rating)}
                ariaLabel="Your rating"
                ariaInvalid={Boolean(reviewFieldErrors.rating)}
                ariaDescribedBy={reviewFieldErrors.rating ? REVIEW_RATING_ERROR_ID : undefined}
              />
              {reviewFieldErrors.rating ? (
                <p id={REVIEW_RATING_ERROR_ID} className="mt-1.5 text-xs text-[#7c3a34]" role="alert">
                  {reviewFieldErrors.rating}
                </p>
              ) : null}
            </fieldset>

            <Field label="Your name" htmlFor="reviewAuthor" required error={reviewFieldErrors.authorName}>
              <input
                id="reviewAuthor"
                name="reviewAuthor"
                autoComplete="name"
                value={reviewForm.authorName}
                maxLength={REVIEW_AUTHOR_MAX_LENGTH}
                onChange={(event) => updateReviewField("authorName", event.target.value)}
                className={inputClass}
                aria-invalid={Boolean(reviewFieldErrors.authorName)}
              />
            </Field>
            <Field
              label="Headline"
              htmlFor="reviewTitle"
              required
              error={reviewFieldErrors.title}
              hint="A few words that sum it up."
            >
              <input
                id="reviewTitle"
                name="reviewTitle"
                value={reviewForm.title}
                maxLength={REVIEW_TITLE_MAX_LENGTH}
                onChange={(event) => updateReviewField("title", event.target.value)}
                className={inputClass}
                aria-invalid={Boolean(reviewFieldErrors.title)}
              />
            </Field>
            <Field label="Your review" htmlFor="reviewBody" required error={reviewFieldErrors.body}>
              <textarea
                id="reviewBody"
                name="reviewBody"
                value={reviewForm.body}
                maxLength={REVIEW_BODY_MAX_LENGTH}
                rows={4}
                onChange={(event) => updateReviewField("body", event.target.value)}
                className={textareaClass}
                aria-invalid={Boolean(reviewFieldErrors.body)}
                placeholder="How does it feel in daily use? What surprised you?"
              />
            </Field>
            <Button type="submit" loading={reviewing}>
              Publish review
            </Button>
          </form>
        </div>

        <div className={reviews.items.length === 0 ? "hidden lg:block" : undefined}>
          {reviews.items.length === 0 ? (
            <EmptyState
              title="No reviews yet"
              description="Be the first to tell other desk people what this piece is like in daily use."
            />
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {reviews.items.map((review) => (
                <li key={review.id} className="py-5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <StarRating value={review.rating} size="sm" showValue={false} count={1} />
                    <h3 className="text-base font-medium text-ink">{review.title}</h3>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {review.authorName} · {formatDate(review.createdAt)}
                  </p>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{review.body}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
