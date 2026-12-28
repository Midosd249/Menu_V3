// Pure rules for guest order ratings and loyalty stamps.
// Kept dependency-free so they are unit-testable without a database and so
// the server functions and the Studio UI share one definition of the truth.

export const RATING_MIN = 1;
export const RATING_MAX = 5;
export const RATING_COMMENT_MAX = 500;
/** A guest may rate while the anonymous session lives (30 days); the order
 * itself must be recent enough that the rating describes a real visit. */
export const RATING_WINDOW_DAYS = 30;
/** One stamp per completed order. No currency value is attached: redemption
 * is an owner decision that does not exist yet, so stamps are recorded for
 * the owner only and are never shown to the guest as a balance. */
export const LOYALTY_STAMP_POINTS = 1;
export const LOYALTY_STAMP_REASON = "order_completed_stamp";

export type RatingEligibility =
  | { eligible: true }
  | { eligible: false; reason: "disabled" | "already_rated" | "cancelled" | "expired" };

export function ratingEligibility(input: {
  ratingsEnabled: boolean;
  alreadyRated: boolean;
  orderStatus: string;
  orderCreatedAt: Date;
  now?: Date;
}): RatingEligibility {
  if (!input.ratingsEnabled) return { eligible: false, reason: "disabled" };
  if (input.alreadyRated) return { eligible: false, reason: "already_rated" };
  if (input.orderStatus === "cancelled") return { eligible: false, reason: "cancelled" };
  const now = input.now ?? new Date();
  const ageMs = now.getTime() - input.orderCreatedAt.getTime();
  if (!(ageMs >= 0) || ageMs > RATING_WINDOW_DAYS * 24 * 60 * 60 * 1000) {
    return { eligible: false, reason: "expired" };
  }
  return { eligible: true };
}

export function isValidRating(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= RATING_MIN && value <= RATING_MAX;
}

export function normalizeRatingComment(comment: string | undefined | null): string {
  return (comment ?? "").trim().slice(0, RATING_COMMENT_MAX);
}

/** Digits-only phone used for guest identity; returns null when too short to
 * identify a guest honestly (such orders simply get no profile/stamp). */
export function normalizeGuestPhone(phone: string | undefined | null): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  // Saudi numbers arrive as 05xxxxxxxx, 5xxxxxxxx, or 9665xxxxxxxx.
  const national = digits.startsWith("966") ? digits.slice(3) : digits.startsWith("0") ? digits.slice(1) : digits;
  return national.length >= 9 ? national : null;
}

export type RatingSummary = {
  count: number;
  average: number | null;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
};

export function summarizeRatings(ratings: readonly number[]): RatingSummary {
  const distribution: RatingSummary["distribution"] = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;
  let count = 0;
  for (const rating of ratings) {
    if (!isValidRating(rating)) continue;
    distribution[rating as 1 | 2 | 3 | 4 | 5] += 1;
    sum += rating;
    count += 1;
  }
  return { count, average: count ? sum / count : null, distribution };
}
