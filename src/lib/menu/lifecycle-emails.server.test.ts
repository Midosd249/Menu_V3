import assert from "node:assert/strict";
import test from "node:test";
import {
  runLifecycleEmailsWithDeps,
  unsubscribeToken,
  verifyUnsubscribeToken,
} from "./lifecycle-emails.server.ts";
import type { LifecycleEmailContent } from "./lifecycle-emails.ts";
import type { Sql } from "../db.ts";

const NOW = new Date("2026-12-21T09:00:00.000Z");
const SECRET = "s".repeat(32);

function candidateRow(overrides: Record<string, unknown> = {}) {
  return {
    user_id: "user-1",
    email: "owner@example.com",
    email_verified: true,
    owner_name: "سارة",
    banned: false,
    is_platform_admin: false,
    opted_out: false,
    tenant_id: "tenant-1",
    restaurant_name: "مطعم مذاق",
    tenant_created_at: new Date(NOW.getTime() - 2 * 60 * 60 * 1000).toISOString(),
    is_published: false,
    subscription_status: "trialing",
    trial_ends_at: new Date(NOW.getTime() + 12 * 24 * 60 * 60 * 1000).toISOString(),
    sent_kinds: [],
    ...overrides,
  };
}

// Minimal fake of the tagged-template Sql interface: dispatches on the SQL
// text so claim/send/delete behaviour can be asserted without a database.
function fakeSql(options: { rows: unknown[]; claimSucceeds?: boolean }) {
  const calls: string[] = [];
  const sql = (async (strings: TemplateStringsArray) => {
    const text = strings.join("?");
    calls.push(text);
    if (text.includes("from tenants t")) return options.rows;
    if (text.includes("insert into lifecycle_email_sends")) {
      return options.claimSucceeds === false ? [] : [{ id: "claim-1" }];
    }
    if (text.includes("delete from lifecycle_email_sends")) return [];
    throw new Error(`unexpected SQL in fake: ${text.slice(0, 80)}`);
  }) as unknown as Sql;
  return { sql, calls };
}

test("runner claims before sending and sends exactly once via injected provider", async () => {
  const sent: LifecycleEmailContent[] = [];
  const { sql, calls } = fakeSql({ rows: [candidateRow()] });
  const summary = await runLifecycleEmailsWithDeps({
    sql,
    send: async (input) => {
      sent.push(input);
    },
    now: NOW,
    appUrl: "https://www.menuun.com",
    secret: SECRET,
  });
  assert.deepEqual(summary, { examined: 1, sent: 1, skippedAlreadyClaimed: 0, failed: 0 });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "owner@example.com");
  assert.match(sent[0].footer, /api\/lifecycle\/unsubscribe\?u=user-1&t=[a-f0-9]{64}/);
  const claimIndex = calls.findIndex((c) => c.includes("insert into lifecycle_email_sends"));
  assert.ok(claimIndex > 0, "claim insert must run");
  assert.match(calls[claimIndex], /on conflict \(user_id, kind\) do nothing/);
});

test("already-claimed email is skipped without sending (duplicate prevention)", async () => {
  let sends = 0;
  const { sql } = fakeSql({ rows: [candidateRow()], claimSucceeds: false });
  const summary = await runLifecycleEmailsWithDeps({
    sql,
    send: async () => {
      sends += 1;
    },
    now: NOW,
    appUrl: "https://www.menuun.com",
    secret: SECRET,
  });
  assert.equal(sends, 0);
  assert.deepEqual(summary, { examined: 1, sent: 0, skippedAlreadyClaimed: 1, failed: 0 });
});

test("provider failure releases the claim so a later run can retry", async () => {
  const { sql, calls } = fakeSql({ rows: [candidateRow()] });
  const summary = await runLifecycleEmailsWithDeps({
    sql,
    send: async () => {
      throw new Error("provider down");
    },
    now: NOW,
    appUrl: "https://www.menuun.com",
    secret: SECRET,
  });
  assert.deepEqual(summary, { examined: 1, sent: 0, skippedAlreadyClaimed: 0, failed: 1 });
  assert.ok(calls.some((c) => c.includes("delete from lifecycle_email_sends")));
});

test("unsubscribe token verifies only for its user and secret", () => {
  const token = unsubscribeToken("user-1", SECRET);
  assert.equal(verifyUnsubscribeToken("user-1", token, SECRET), true);
  assert.equal(verifyUnsubscribeToken("user-2", token, SECRET), false);
  assert.equal(verifyUnsubscribeToken("user-1", token, "x".repeat(32)), false);
  assert.equal(verifyUnsubscribeToken("user-1", token, null), false);
  assert.equal(verifyUnsubscribeToken("user-1", "", SECRET), false);
});
