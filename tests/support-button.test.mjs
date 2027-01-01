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
