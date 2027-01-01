import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(
  "migrations/20261024090000_activation_lifecycle_emails.sql",
  "utf8",
);
const cronRoute = readFileSync("src/routes/api/cron/lifecycle-emails.ts", "utf8");
const unsubscribeRoute = readFileSync("src/routes/api/lifecycle/unsubscribe.ts", "utf8");
const onboarding = readFileSync("src/routes/onboarding.tsx", "utf8");
const provisioning = readFileSync("src/lib/menu/self-serve-provisioning.ts", "utf8");
const vercel = JSON.parse(readFileSync("vercel.json", "utf8"));

test("migration is additive, server-only, and dedupes by (user, kind)", () => {
  assert.match(migration, /create table if not exists menu_v3\.lifecycle_email_sends/);
  assert.match(migration, /unique \(user_id, kind\)/);
  assert.match(migration, /enable row level security/);
  assert.match(migration, /revoke all on table menu_v3\.lifecycle_email_sends from anon, authenticated/);
  assert.match(migration, /add column if not exists "whatsappConsentAt" timestamptz/);
  assert.match(migration, /add column if not exists "lifecycleEmailsOptedOutAt" timestamptz/);
  assert.doesNotMatch(migration, /drop table|drop column/i);
});

test("cron endpoint requires the bearer secret and is scheduled daily", () => {
  assert.match(cronRoute, /isAuthorizedCronRequest\(request\.headers\.get\("authorization"\), process\.env\.CRON_SECRET\)/);
  assert.match(cronRoute, /status: 401/);
  assert.deepEqual(vercel.crons, [{ path: "/api/cron/lifecycle-emails", schedule: "0 6 * * *" }, { path: "/api/cron/support-expiry", schedule: "0 7 * * *" }]);
});

test("unsubscribe route verifies the signed token before opting out", () => {
  assert.match(unsubscribeRoute, /unsubscribeFromLifecycleEmails\(userId, token\)/);
});

test("WhatsApp consent is an unchecked optional checkbox saved on provisioning", () => {
  assert.match(onboarding, /type="checkbox" name="whatsappConsent"/);
  assert.doesNotMatch(onboarding, /name="whatsappConsent"[^>]*checked/);
  assert.match(onboarding, /whatsappConsent: form\.get\("whatsappConsent"\) === "on"/);
  assert.match(provisioning, /whatsappConsent: z\.boolean\(\)\.optional\(\)/);
  assert.match(provisioning, /recordWhatsAppConsent\(context\.userId, data\.whatsappConsent === true\)/);
});
