import assert from "node:assert/strict";
import test from "node:test";
import {
  isValidRating,
  normalizeGuestPhone,
  normalizeRatingComment,
  ratingEligibility,
  summarizeRatings,
} from "./guest-ratings-core.ts";

const now = new Date("2026-10-29T12:00:00Z");
const fresh = new Date("2026-10-29T11:00:00Z");

test("rating eligibility: happy path only when enabled, unrated, not cancelled, recent", () => {
  assert.deepEqual(
    ratingEligibility({ ratingsEnabled: true, alreadyRated: false, orderStatus: "new", orderCreatedAt: fresh, now }),
    { eligible: true },
  );
  assert.deepEqual(
    ratingEligibility({ ratingsEnabled: false, alreadyRated: false, orderStatus: "completed", orderCreatedAt: fresh, now }),
    { eligible: false, reason: "disabled" },
  );
  assert.deepEqual(
    ratingEligibility({ ratingsEnabled: true, alreadyRated: true, orderStatus: "completed", orderCreatedAt: fresh, now }),
    { eligible: false, reason: "already_rated" },
  );
  assert.deepEqual(
    ratingEligibility({ ratingsEnabled: true, alreadyRated: false, orderStatus: "cancelled", orderCreatedAt: fresh, now }),
    { eligible: false, reason: "cancelled" },
  );
  assert.deepEqual(
    ratingEligibility({ ratingsEnabled: true, alreadyRated: false, orderStatus: "completed", orderCreatedAt: new Date("2026-09-01T00:00:00Z"), now }),
    { eligible: false, reason: "expired" },
  );
});

test("rating values are integers 1..5 only", () => {
  for (const ok of [1, 3, 5]) assert.equal(isValidRating(ok), true);
  for (const bad of [0, 6, 2.5, "5", null, undefined, NaN]) assert.equal(isValidRating(bad), false);
});

test("comment is trimmed and capped, never invented", () => {
  assert.equal(normalizeRatingComment("  ممتاز  "), "ممتاز");
  assert.equal(normalizeRatingComment(undefined), "");
  assert.equal(normalizeRatingComment("x".repeat(600)).length, 500);
});

test("guest phone identity normalizes Saudi formats to one key", () => {
  assert.equal(normalizeGuestPhone("0551234567"), "551234567");
  assert.equal(normalizeGuestPhone("+966 55 123 4567"), "551234567");
  assert.equal(normalizeGuestPhone("551234567"), "551234567");
  assert.equal(normalizeGuestPhone("123"), null);
  assert.equal(normalizeGuestPhone(""), null);
  assert.equal(normalizeGuestPhone(null), null);
});

test("summary is real math: empty means no average, invalid values ignored", () => {
  assert.deepEqual(summarizeRatings([]), {
    count: 0,
    average: null,
    distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  });
  const summary = summarizeRatings([5, 4, 5, 1, 9, 0]);
  assert.equal(summary.count, 4);
  assert.equal(summary.average, 3.75);
  assert.deepEqual(summary.distribution, { 1: 1, 2: 0, 3: 0, 4: 1, 5: 2 });
});
