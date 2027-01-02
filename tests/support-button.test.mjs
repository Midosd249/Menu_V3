import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// Contract: the exact call shapes the UI sends must match the server-fn
// validators (the salon RPC lesson: a mismatched call broke a real client
// silently). If either side changes, this test must change with it.
test("UI call contract matches server validators", () => {
  const button = read("src/components/studio/support-request-button.tsx");
  const inbox = read("src/components/admin/support-inbox.tsx");
  const server = read("src/lib/menu/support.ts");
  assert.match(button, /requestSupport\(\{\s*data: \{ reason, mode, hours, message:/);
  assert.match(server, /reason: z\.enum\(SUPPORT_REASONS\)/);
  assert.match(server, /mode: z\.enum\(SUPPORT_MODES\)/);
  assert.match(server, /hours: z\.union\(\[z\.literal\(24\), z\.literal\(48\), z\.literal\(168\)\]\)/);
  assert.match(button, /revokeSupport\(\{ data: \{ grantId/);
  assert.match(button, /extendSupport\(\{ data: \{ grantId, hours:/);
  assert.match(button, /exitSupportSession\(\)/);
  assert.match(inbox, /enterSupport\(\{ ?data: \{ ?grantId/);
  assert.match(inbox, /revokeSupportAsAdmin\(\{\s*data: \{ grantId/);
  assert.match(server, /export const enterSupport/);
  assert.match(server, /export const listSupportGrants/);
});

test("support session fails closed and never falls back to oldest membership", () => {
  const auth = read("src/lib/auth/authorization.server.ts");
  assert.match(auth, /resolveSupportSession/);
  assert.match(auth, /support === "invalid"\) return null/);
  assert.match(auth, /tenantId !== support\.tenantId\) return null/);
  const owner = read("src/lib/menu/owner.ts");
  assert.match(owner, /getMembership\(sql, userId, tenantId\)/);
  assert.doesNotMatch(owner, /order by created_at\n {4}limit 1/);
});

test("billing and team are always blocked in support mode", () => {
  assert.match(read("src/lib/menu/billing.ts"), /readSupportCookie\(\)\) return null/);
  assert.match(read("src/lib/menu/commercial.ts"), /readSupportCookie\(\)\) return null/);
  const permissions = read("src/lib/auth/permissions.ts");
  assert.doesNotMatch(permissions, /support_edit: new Set\(\[[^\]]*team/);
  assert.doesNotMatch(permissions, /support_view: new Set\(\[[^\]]*team/);
});

test("order contacts are masked and phone search disabled in support mode", () => {
  const orders = read("src/lib/menu/orders.ts");
  assert.match(orders, /maskCustomerContact\(String\(row\.customer_phone/);
  assert.match(orders, /not \$\{maskContacts\}::boolean and o\.customer_phone like/);
  assert.match(orders, /member\?\.support\) return \[member\.tenant_id\]/);
});

test("grant lifecycle: owner-only, one live grant, rate limit, audit, publish audited", () => {
  const server = read("src/lib/menu/support.ts");
  assert.match(server, /role = 'owner'/);
  assert.match(server, /readSupportCookie\(\)\) return null/);
  assert.match(server, />= 3/);
  assert.match(server, /update support_grants set revoked_at = now\(\)/);
  assert.match(server, /notifyPlatformAdmins/);
  const owner = read("src/lib/menu/owner.ts");
  assert.match(owner, /"نشر المنيو"/);
  assert.match(owner, /auditSupport\(sql, member, context\.userId/);
});

test("migration is file-only, restaurant ref named, hidden until applied", () => {
  const migration = read("migrations/20270102090000_support_grants.sql");
  assert.match(migration, /ublxptcqefujkbeepylc/);
  assert.match(migration, /create table if not exists support_grants/);
  assert.match(migration, /create table if not exists support_audit/);
  assert.match(migration, /enable row level security/);
  assert.match(read("src/lib/menu/support.ts"), /supportTablesExist/);
});

test("no allergen purpose anywhere in support surfaces", () => {
  for (const path of [
    "src/lib/menu/support-core.ts",
    "src/components/studio/support-request-button.tsx",
    "src/components/admin/support-inbox.tsx",
  ]) {
    assert.doesNotMatch(read(path), /حساسية|allergen/i, path);
  }
});

test("help button only on Studio home; support banner slim in-flow, exit readable", () => {
  const shell = read("src/components/studio-shell.tsx");
  assert.match(shell, /pathname === "\/studio" && role !== "support_view"/);
  const button = read("src/components/studio/support-request-button.tsx");
  // Banner pushes content (sticky in flow), never a fixed overlay.
  assert.match(button, /data-support-banner/);
  assert.match(button, /sticky top-0 z-40/);
  assert.doesNotMatch(button, /fixed inset-x-0 top-0 z-50/);
  // Explicit hex (tokens flip in dark and made exit black-on-black):
  // #102A22 on #FFF8EC contrast = 14.45:1, verified numerically.
  assert.match(button, /bg-\[#102A22\] text-\[#FFF8EC\]/);
  assert.match(button, /bg-\[#FFF8EC\] px-3 text-\[13px\] font-bold text-\[#102A22\]/);
  assert.match(button, /bannerExpanded/);
  assert.match(button, /getSupportSessionInfo/);
  assert.match(button, /formatRemaining\(sessionInfo\.expiresAt/);
});

test("admin push: env-configured admins included, notify not fire-and-forget", () => {
  const push = read("src/lib/menu/push.server.ts");
  assert.match(push, /platformAdminSubscriptions/);
  assert.match(push, /isPlatformAdminConfigured\(row\.user_id, row\.email\)/);
  assert.match(push, /saveAdminPushSubscription/);
  const server = read("src/lib/menu/support.ts");
  assert.match(server, /waitUntil\(notifyWork\)/);
  assert.doesNotMatch(server, /void notifyPlatformAdmins/);
  assert.match(server, /getSupportAdminSummary/);
  assert.match(server, /subscribeAdminPush/);
  const inbox = read("src/components/admin/support-inbox.tsx");
  assert.match(inbox, /data-admin-push-panel/);
  assert.match(inbox, /تفعيل التنبيهات على هذا الجهاز/);
  assert.match(read("src/components/admin/platform-admin-page.tsx"), /supportBadge/);
});

test("two-way support messages contract", () => {
  const server = read("src/lib/menu/support.ts");
  assert.match(server, /export const sendSupportMessageAsAdmin/);
  assert.match(server, /body: z\.string\(\)\.trim\(\)\.min\(1\)\.max\(1000\)/);
  assert.match(server, /export const getMySupportMessages/);
  assert.match(server, /export const replySupportMessage/);
  assert.match(server, /export const markMySupportMessagesRead/);
  assert.match(server, /audience: "tenant_owners"/);
  const inbox = read("src/components/admin/support-inbox.tsx");
  assert.match(inbox, /sendSupportMessageAsAdmin\(\{ data: \{ grantId: grant\.id, body: trimmed \} \}\)/);
  assert.match(inbox, /أنجزت العمل المطلوب/);
  const shell = read("src/components/studio-shell.tsx");
  assert.match(shell, /data-support-messages/);
  assert.match(shell, /replySupportMessage\(\{ data: \{ body \} \}\)/);
  assert.match(shell, /notificationSummary\.newCount \+ supportUnread/);
  const migration = read("migrations/20270103090000_support_messages_admin_push.sql");
  assert.match(migration, /ublxptcqefujkbeepylc/);
  assert.match(migration, /create table if not exists support_messages/);
  assert.match(migration, /alter column tenant_id drop not null/);
  assert.match(migration, /admin_seen_at/);
});
