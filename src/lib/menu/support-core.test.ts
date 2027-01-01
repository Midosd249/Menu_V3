import assert from "node:assert/strict";
import test from "node:test";
import {
  SUPPORT_REASONS, decodeSupportSession, defaultSupportMode,
  encodeSupportSession, maskCustomerContact,
} from "./support-core.ts";
import { hasPermission } from "../auth/permissions.ts";

const sign = (data: string) => `sig-${data.length}-${[...data].reduce((a, c) => a + c.charCodeAt(0), 0)}`;

test("support reasons are managed setup/fix/training/complaint — never allergen work", () => {
  assert.deepEqual([...SUPPORT_REASONS], ["managed_setup", "fix", "training", "complaint", "other"]);
  assert.equal(defaultSupportMode("managed_setup"), "edit");
  assert.equal(defaultSupportMode("complaint"), "view");
});

test("support roles are trimmed: no team permission in either mode", () => {
  assert.equal(hasPermission("support_view", "menu.write"), false);
  assert.equal(hasPermission("support_view", "orders.read"), true);
  assert.equal(hasPermission("support_edit", "menu.write"), true);
  assert.equal(hasPermission("support_edit", "settings.write"), true);
  assert.equal(hasPermission("support_edit", "team.write"), false);
  assert.equal(hasPermission("support_edit", "team.read"), false);
});

test("customer contacts are masked to last 3 digits in support mode", () => {
  assert.equal(maskCustomerContact("+966501234567"), "••••••567");
  assert.equal(maskCustomerContact("ahmed@example.com"), "a•••@example.com");
  assert.equal(maskCustomerContact(""), "");
});

test("signed support session round-trips and rejects tampering/expiry", () => {
  const payload = { grantId: "g1", tenantId: "t1", userId: "u1", exp: Date.now() + 60_000 };
  const value = encodeSupportSession(payload, sign);
  assert.deepEqual(decodeSupportSession(value, sign), payload);
  assert.equal(decodeSupportSession(`${value}x`, sign), null);
  assert.equal(decodeSupportSession(value, sign, payload.exp + 1), null);
  assert.equal(decodeSupportSession("garbage", sign), null);
  assert.equal(decodeSupportSession(null, sign), null);
});
