import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const migration = fs.readFileSync("migrations/20261029090000_guest_ratings_loyalty.sql", "utf8");
const ratings = fs.readFileSync("src/lib/menu/guest-ratings.ts", "utf8");
const recorder = fs.readFileSync("src/lib/menu/guest-relationships.server.ts", "utf8");
const orders = fs.readFileSync("src/lib/menu/orders.ts", "utf8");
const overview = fs.readFileSync("src/lib/menu/guest-relationships.ts", "utf8");
const prompt = fs.readFileSync("src/components/order-rating-prompt.tsx", "utf8");

test("migration: owner toggles with honest defaults, once-per-order at the DB level", () => {
  assert.match(migration, /ratings_enabled boolean not null default true/);
  // Loyalty implies a reward expectation: opt-in only.
  assert.match(migration, /loyalty_enabled boolean not null default false/);
  assert.match(migration, /create unique index if not exists guest_feedback_order_unique_idx\s+on guest_feedback \(order_id\)\s+where order_id is not null/);
  assert.match(migration, /create unique index if not exists guest_loyalty_ledger_order_unique_idx/);
  assert.match(migration, /guest_profiles \(tenant_id, coalesce\(branch_id, ''\), identity_hash\)/);
});

test("rating writer is bound to the ordering session, not just the order id", () => {
  assert.match(ratings, /ANONYMOUS_SESSION_COOKIE/);
  assert.match(ratings, /o\.anonymous_session_id = \$\{cookie\}/);
  assert.match(ratings, /s\.revoked_at is null/);
  assert.match(ratings, /insert into guest_feedback/);
  assert.match(ratings, /on conflict \(order_id\) where order_id is not null do nothing/);
  assert.match(ratings, /t\.ratings_enabled/);
  // Pre-migration the guest dialog degrades to no prompt, never an error.
  assert.match(ratings, /notEligible/);
});

test("completed orders derive the guest profile and stamp exactly once", () => {
  assert.match(recorder, /status !== "completed"/);
  assert.match(recorder, /createHash\("sha256"\)/);
  assert.match(recorder, /insert into guest_profiles/);
  assert.match(recorder, /update orders set guest_profile_id/);
  assert.match(recorder, /guest_profile_id is null/);
  assert.match(recorder, /loyalty_enabled !== true/);
  assert.match(recorder, /insert into guest_loyalty_ledger/);
  assert.match(recorder, /on conflict \(order_id\) where order_id is not null do nothing/);
  // The status update must never fail because of guest bookkeeping.
  assert.match(orders, /try \{ await recordCompletedOrderGuest\(sql, data\.id\); \} catch/);
});

test("studio reads real aggregates and owner toggles are isolated from updateTenant", () => {
  assert.match(overview, /avg\(rating\)/);
  assert.match(overview, /ratingDistribution/);
  assert.match(overview, /recentFeedback/);
  assert.match(overview, /updateGuestRelationshipSettings/);
  assert.match(overview, /owner.*admin/);
  const owner = fs.readFileSync("src/lib/menu/owner.ts", "utf8");
  assert.doesNotMatch(owner, /ratings_enabled|loyalty_enabled/);
});

test("every order-success dialog offers the same rating prompt", () => {
  for (const file of [
    "src/components/public-menu.tsx",
    "src/components/templates/signal-table.tsx",
    "src/components/templates/taste.tsx",
    "src/components/templates/contemporary-restaurant.tsx",
    "src/components/templates/specialty-cafe.tsx",
  ]) {
    assert.match(fs.readFileSync(file, "utf8"), /<OrderRatingPrompt orderId=/, file);
  }
  assert.match(prompt, /getOrderRatingState/);
  assert.match(prompt, /if \(!state\.eligible\) return null/);
});
