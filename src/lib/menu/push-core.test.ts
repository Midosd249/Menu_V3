import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildOrderPushPayload,
  buildTestPushPayload,
  classifyPushSendError,
  dedupeByEndpoint,
  isMissingPushTableError,
  pushTopicForTenant,
  pushUiState,
  readVapidConfig,
  validatePushSubscription,
} from "./push-core.ts";

// Throwaway byte patterns with correct lengths — not real keys.
const publicKey = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString("base64url");
const privateKey = Buffer.alloc(32, 9).toString("base64url");
const authKey = Buffer.alloc(16, 3).toString("base64url");

test("vapid config: absent or malformed env degrades to null, never throws", () => {
  assert.equal(readVapidConfig({}), null);
  assert.equal(readVapidConfig({ VAPID_PUBLIC_KEY: publicKey }), null);
  assert.equal(readVapidConfig({ VAPID_PRIVATE_KEY: privateKey }), null);
  assert.equal(
    readVapidConfig({ VAPID_PUBLIC_KEY: "not-a-key", VAPID_PRIVATE_KEY: privateKey }),
    null,
  );
  assert.equal(
    readVapidConfig({ VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: publicKey }),
    null,
  );
});

test("vapid config: valid pair passes, subject defaults and validates", () => {
  const config = readVapidConfig({
    VAPID_PUBLIC_KEY: publicKey,
    VAPID_PRIVATE_KEY: privateKey,
  });
  assert.deepEqual(config, {
    publicKey,
    privateKey,
    subject: "https://www.menuun.com",
  });
  assert.equal(
    readVapidConfig({
      VAPID_PUBLIC_KEY: publicKey,
      VAPID_PRIVATE_KEY: privateKey,
      VAPID_SUBJECT: "mailto:owner@example.com",
    })?.subject,
    "mailto:owner@example.com",
  );
  assert.equal(
    readVapidConfig({
      VAPID_PUBLIC_KEY: publicKey,
      VAPID_PRIVATE_KEY: privateKey,
      VAPID_SUBJECT: "javascript:alert(1)",
    })?.subject,
    "https://www.menuun.com",
  );
});

test("subscription validation: https endpoint and exact key lengths only", () => {
  const valid = {
    endpoint: "https://push.example.com/send/abc",
    keys: { p256dh: publicKey, auth: authKey },
  };
  assert.deepEqual(validatePushSubscription(valid), valid);
  assert.equal(validatePushSubscription(null), null);
  assert.equal(validatePushSubscription({ ...valid, endpoint: "http://push.example.com/x" }), null);
  assert.equal(validatePushSubscription({ ...valid, endpoint: "not a url" }), null);
  assert.equal(
    validatePushSubscription({ ...valid, keys: { p256dh: authKey, auth: authKey } }),
    null,
  );
  assert.equal(
    validatePushSubscription({ ...valid, keys: { p256dh: publicKey, auth: publicKey } }),
    null,
  );
  assert.equal(validatePushSubscription({ endpoint: valid.endpoint }), null);
});

test("order payload: minimal, deep-links to the order, no customer data", () => {
  const payload = JSON.parse(
    buildOrderPushPayload({
      orderId: "order-123",
      orderNumber: 42,
      tenantName: "مقهى زهر النعناع",
      branchName: "الفرع الرئيسي",
      total: 85.5,
      currency: "SAR",
      newCount: 3,
    }),
  ) as Record<string, unknown>;
  assert.equal(payload.title, "طلب جديد #42");
  assert.match(String(payload.body), /مقهى زهر النعناع · الفرع الرئيسي · 85\.50 SAR/);
  assert.equal(payload.url, "/studio/orders?order=order-123");
  assert.equal(payload.tag, "menuun-order-order-123");
  assert.equal(payload.newCount, 3);
  assert.ok(!("customerName" in payload) && !("customerPhone" in payload));
  assert.ok(Buffer.byteLength(JSON.stringify(payload)) < 4096);
});

test("test payload and topic stay small and url-safe", () => {
  const payload = JSON.parse(buildTestPushPayload("مطعم")) as Record<string, unknown>;
  assert.equal(payload.url, "/studio/orders");
  assert.equal(payload.orderId, null);
  assert.match(pushTopicForTenant("tenant/with spaces and a very long identifier"), /^[A-Za-z0-9_-]{1,32}$/);
});

test("send-error classification: 404/410 delete, transient keeps, fatal keeps", () => {
  assert.equal(classifyPushSendError(404), "gone");
  assert.equal(classifyPushSendError(410), "gone");
  assert.equal(classifyPushSendError(429), "retryable");
  assert.equal(classifyPushSendError(503), "retryable");
  assert.equal(classifyPushSendError(null), "retryable");
  assert.equal(classifyPushSendError(400), "fatal");
  assert.equal(classifyPushSendError(401), "fatal");
  assert.equal(classifyPushSendError(403), "fatal");
});

test("dedupe by endpoint keeps first row per device", () => {
  const rows = [
    { id: "1", endpoint: "https://push.example.com/a" },
    { id: "2", endpoint: "https://push.example.com/a" },
    { id: "3", endpoint: "https://push.example.com/b" },
  ];
  assert.deepEqual(dedupeByEndpoint(rows).map((row) => row.id), ["1", "3"]);
});

test("missing-table detection only matches Postgres 42P01", () => {
  assert.equal(isMissingPushTableError({ code: "42P01" }), true);
  assert.equal(isMissingPushTableError({ code: "23505" }), false);
  assert.equal(isMissingPushTableError(new Error("boom")), false);
  assert.equal(isMissingPushTableError(null), false);
});

test("ui state machine: every explicit bell-panel state", () => {
  const base = {
    supported: true,
    isIos: false,
    isStandalone: false,
    permission: "default" as const,
    serverReady: true,
    subscribed: false,
  };
  assert.equal(pushUiState(base), "ready");
  assert.equal(pushUiState({ ...base, subscribed: true, permission: "granted" }), "enabled");
  assert.equal(pushUiState({ ...base, serverReady: false }), "server-unconfigured");
  assert.equal(pushUiState({ ...base, permission: "denied" }), "denied");
  assert.equal(pushUiState({ ...base, supported: false }), "unsupported");
  // iPhone Safari tab: no PushManager at all, but guidance is "install".
  assert.equal(
    pushUiState({ ...base, supported: false, isIos: true, isStandalone: false }),
    "ios-install",
  );
  assert.equal(
    pushUiState({ ...base, isIos: true, isStandalone: true }),
    "ready",
  );
  // Denied wins over server state so the owner gets actionable guidance.
  assert.equal(
    pushUiState({ ...base, permission: "denied", serverReady: false }),
    "denied",
  );
});

test("contract: service worker shows, badges, routes clicks, renews, no shell cache", () => {
  const sw = readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf8");
  assert.match(sw, /addEventListener\("push"/);
  assert.match(sw, /showNotification/);
  assert.match(sw, /setAppBadge/);
  assert.match(sw, /addEventListener\("notificationclick"/);
  assert.match(sw, /\/studio\/orders/);
  assert.match(sw, /addEventListener\("pushsubscriptionchange"/);
  assert.doesNotMatch(sw, /caches\.(open|match|put)/);
});

test("contract: migration is additive, server-only, unique per tenant+endpoint", () => {
  const migration = readFileSync(
    new URL("../../../migrations/20261028100000_push_subscriptions.sql", import.meta.url),
    "utf8",
  );
  assert.match(migration, /CREATE TABLE IF NOT EXISTS menu_v3\.push_subscriptions/);
  assert.match(migration, /UNIQUE \(tenant_id, endpoint\)/);
  assert.match(migration, /ENABLE ROW LEVEL SECURITY/);
  assert.match(migration, /REVOKE ALL ON TABLE menu_v3\.push_subscriptions FROM anon, authenticated/);
  assert.doesNotMatch(migration, /DROP TABLE|DELETE FROM|TRUNCATE/i);
});

test("contract: push fires only on actual order creation, never replay", () => {
  const source = readFileSync(new URL("./order-public.ts", import.meta.url), "utf8");
  const scheduleAt = source.indexOf("scheduleOrderPush(");
  assert.ok(scheduleAt > 0);
  // The idempotent-replay return sits before the schedule call, and the
  // duplicate branch returns before it too.
  assert.ok(source.indexOf("existing[0].order_id") < scheduleAt);
  assert.ok(source.indexOf('acceptedRateLimit.kind === "duplicate"') < scheduleAt);
  assert.equal(source.match(/scheduleOrderPush\(/g)?.length, 1);
});

test("contract: endpoints are never logged or returned by push server code", () => {
  for (const file of ["./push.server.ts", "./push.ts"]) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.doesNotMatch(source, /console\.(log|error|warn)\([^)]*endpoint/);
  }
  const panel = readFileSync(
    new URL("../../components/studio/push-notifications-panel.tsx", import.meta.url),
    "utf8",
  );
  assert.match(panel, /غير مفعّلة على الخادم بعد/);
  assert.match(panel, /إضافة إلى الشاشة الرئيسية/);
});
