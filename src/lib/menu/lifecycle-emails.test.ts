import assert from "node:assert/strict";
import test from "node:test";
import {
  buildLifecycleEmail,
  dueLifecycleEmail,
  isAuthorizedCronRequest,
  type LifecycleCandidate,
} from "./lifecycle-emails.ts";

const NOW = new Date("2026-12-21T09:00:00.000Z");
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function candidate(overrides: Partial<LifecycleCandidate> = {}): LifecycleCandidate {
  return {
    userId: "user-1",
    email: "owner@example.com",
    emailVerified: true,
    ownerName: "سارة العتيبي",
    banned: false,
    isPlatformAdmin: false,
    optedOut: false,
    tenantId: "tenant-1",
    restaurantName: "مطعم مذاق",
    tenantCreatedAt: new Date(NOW.getTime() - 2 * HOUR),
    isPublished: false,
    subscriptionStatus: "trialing",
    trialEndsAt: new Date(NOW.getTime() + 12 * DAY),
    sentKinds: new Set(),
    ...overrides,
  };
}

test("welcome is due only within 24h of workspace creation and once", () => {
  assert.equal(dueLifecycleEmail(candidate(), NOW), "welcome");
  assert.equal(
    dueLifecycleEmail(candidate({ sentKinds: new Set(["welcome"]) }), NOW),
    null,
  );
  // A tenant created 3 days ago (published, trial far off) gets no stale welcome.
  assert.equal(
    dueLifecycleEmail(
      candidate({ tenantCreatedAt: new Date(NOW.getTime() - 3 * DAY), isPublished: true }),
      NOW,
    ),
    null,
  );
});

test("unpublished reminder starts at 24h, stops at publish or 14 days", () => {
  const aged = { tenantCreatedAt: new Date(NOW.getTime() - 25 * HOUR) };
  assert.equal(dueLifecycleEmail(candidate(aged), NOW), "unpublished_reminder");
  assert.equal(dueLifecycleEmail(candidate({ ...aged, isPublished: true }), NOW), null);
  assert.equal(
    dueLifecycleEmail(
      candidate({ tenantCreatedAt: new Date(NOW.getTime() - 15 * DAY) }),
      NOW,
    ),
    null,
  );
  assert.equal(
    dueLifecycleEmail(
      candidate({ ...aged, sentKinds: new Set(["unpublished_reminder"]) }),
      NOW,
    ),
    null,
  );
});

test("trial ending warning fires inside final 3 days and outranks reminder", () => {
  const endingSoon = {
    tenantCreatedAt: new Date(NOW.getTime() - 11 * DAY),
    trialEndsAt: new Date(NOW.getTime() + 2 * DAY),
  };
  assert.equal(dueLifecycleEmail(candidate(endingSoon), NOW), "trial_ending");
  // Not trialing anymore, or already sent: no warning.
  assert.equal(
    dueLifecycleEmail(candidate({ ...endingSoon, subscriptionStatus: "active" }), NOW),
    "unpublished_reminder",
  );
  assert.equal(
    dueLifecycleEmail(
      candidate({ ...endingSoon, sentKinds: new Set(["trial_ending"]) }),
      NOW,
    ),
    "unpublished_reminder",
  );
  // Trial already over: no warning.
  assert.equal(
    dueLifecycleEmail(
      candidate({ ...endingSoon, isPublished: true, trialEndsAt: new Date(NOW.getTime() - HOUR) }),
      NOW,
    ),
    null,
  );
});

test("banned, platform admin, opted-out and unverified accounts never receive lifecycle email", () => {
  assert.equal(dueLifecycleEmail(candidate({ banned: true }), NOW), null);
  assert.equal(dueLifecycleEmail(candidate({ isPlatformAdmin: true }), NOW), null);
  assert.equal(dueLifecycleEmail(candidate({ optedOut: true }), NOW), null);
  assert.equal(dueLifecycleEmail(candidate({ emailVerified: false }), NOW), null);
});

const context = {
  lang: "ar" as const,
  ownerName: "سارة العتيبي",
  restaurantName: "مطعم مذاق",
  appUrl: "https://www.menuun.com/",
  unsubscribeUrl: "https://www.menuun.com/api/lifecycle/unsubscribe?u=user-1&t=abc",
  supportWhatsAppNumber: "966549598318",
  trialEndsAt: new Date(NOW.getTime() + 2 * DAY),
};

test("templates are Arabic-first with correct return links and unsubscribe footer", () => {
  const welcome = buildLifecycleEmail("welcome", "owner@example.com", context);
  assert.equal(welcome.actionUrl, "https://www.menuun.com/studio/import");
  assert.match(welcome.subject, /مطعم مذاق/);
  assert.match(welcome.body, /صوّر منيوك/);
  assert.match(welcome.footer, /unsubscribe\?u=user-1/);

  const reminder = buildLifecycleEmail("unpublished_reminder", "owner@example.com", context);
  assert.equal(reminder.actionUrl, "https://www.menuun.com/studio");
  assert.match(reminder.body, /لم يُنشر بعد/);
  assert.match(reminder.footer, /لإيقاف رسائل المتابعة/);

  const trial = buildLifecycleEmail("trial_ending", "owner@example.com", context);
  assert.match(trial.actionUrl, /^https:\/\/wa\.me\/966549598318\?text=/);
  assert.match(decodeURIComponent(trial.actionUrl), /ترقية حساب مطعم مذاق/);
  assert.match(trial.body, /واتساب/);
});

test("English templates render when requested", () => {
  const welcome = buildLifecycleEmail("welcome", "owner@example.com", {
    ...context,
    lang: "en",
  });
  assert.match(welcome.subject, /workspace is ready/);
  assert.match(welcome.footer, /stop follow-up emails/);
});

test("cron authorization fails closed without a strong secret", () => {
  const secret = "a".repeat(32);
  assert.equal(isAuthorizedCronRequest(`Bearer ${secret}`, secret), true);
  assert.equal(isAuthorizedCronRequest("Bearer wrong", secret), false);
  assert.equal(isAuthorizedCronRequest(null, secret), false);
  assert.equal(isAuthorizedCronRequest(`Bearer ${secret}`, undefined), false);
  assert.equal(isAuthorizedCronRequest("Bearer short", "short"), false);
});
