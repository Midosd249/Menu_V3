// Pure Web Push logic (batch D, 2026-12-27): VAPID config reading,
// payload building, subscription validation, send-error classification and
// the client UI state machine. No server/browser imports so unit tests can
// exercise every degradation path directly.
//
// Activation (owner, one step): generate a VAPID key pair once
// (`npx web-push generate-vapid-keys`), set VAPID_PUBLIC_KEY /
// VAPID_PRIVATE_KEY (and optionally VAPID_SUBJECT) in the server env, and
// apply migrations/20261028100000_push_subscriptions.sql. Until both are
// done every entry point degrades silently: order creation and Studio are
// unaffected and the bell panel says «غير مفعّل على الخادم بعد».
// Rotating the VAPID keys invalidates every existing subscription —
// treat rotation as a rare, deliberate operation.

export type VapidConfig = {
  publicKey: string;
  privateKey: string;
  subject: string;
};

const BASE64URL = /^[A-Za-z0-9_-]+={0,2}$/;

/** Decoded byte length of a base64url string, or -1 when malformed. */
export function base64UrlByteLength(value: string): number {
  if (!BASE64URL.test(value)) return -1;
  const unpadded = value.replace(/=+$/, "");
  if (unpadded.length % 4 === 1) return -1;
  return Math.floor((unpadded.length * 6) / 8);
}

/**
 * VAPID config from env only. Returns null (silent degradation) when the
 * key pair is absent or malformed — never invent keys, never throw.
 * The subject defaults to the site URL (not a secret) when unset.
 */
export function readVapidConfig(
  env: Record<string, string | undefined>,
): VapidConfig | null {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim() ?? "";
  const privateKey = env.VAPID_PRIVATE_KEY?.trim() ?? "";
  // Uncompressed P-256 point = 65 bytes; private scalar = 32 bytes.
  if (base64UrlByteLength(publicKey) !== 65) return null;
  if (base64UrlByteLength(privateKey) !== 32) return null;
  const configuredSubject = env.VAPID_SUBJECT?.trim() ?? "";
  const subject =
    configuredSubject.startsWith("mailto:") ||
    configuredSubject.startsWith("https://")
      ? configuredSubject
      : "https://www.menuun.com";
  return { publicKey, privateKey, subject };
}

export type PushSubscriptionInput = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

/**
 * Validate a browser PushSubscription before persisting. The endpoint is
 * a secret capability: callers must never log it or return it to clients.
 */
export function validatePushSubscription(
  input: unknown,
): PushSubscriptionInput | null {
  if (!input || typeof input !== "object") return null;
  const record = input as Record<string, unknown>;
  const endpoint = typeof record.endpoint === "string" ? record.endpoint.trim() : "";
  if (!endpoint || endpoint.length > 2048) return null;
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const keys =
    record.keys && typeof record.keys === "object"
      ? (record.keys as Record<string, unknown>)
      : {};
  const p256dh = typeof keys.p256dh === "string" ? keys.p256dh.trim() : "";
  const auth = typeof keys.auth === "string" ? keys.auth.trim() : "";
  // p256dh is a 65-byte uncompressed P-256 point; auth is 16 bytes.
  if (base64UrlByteLength(p256dh) !== 65) return null;
  if (base64UrlByteLength(auth) !== 16) return null;
  return { endpoint, keys: { p256dh, auth } };
}

export type OrderPushInput = {
  orderId: string;
  orderNumber: number;
  tenantName: string;
  branchName: string | null;
  total: number;
  currency: string;
  newCount: number;
};

/**
 * Minimal lock-screen payload: order number, business/branch, total and
 * the new-order count. Deliberately NO customer name/phone (privacy on a
 * locked phone). Well under the ~4KB push payload limit.
 */
export function buildOrderPushPayload(input: OrderPushInput): string {
  const place = input.branchName
    ? `${input.tenantName} · ${input.branchName}`
    : input.tenantName;
  return JSON.stringify({
    title: `طلب جديد #${input.orderNumber}`,
    body: `${place} · ${input.total.toFixed(2)} ${input.currency}`,
    url: `/studio/orders?order=${encodeURIComponent(input.orderId)}`,
    tag: `menuun-order-${input.orderId}`,
    orderId: input.orderId,
    newCount: Math.max(1, Math.floor(input.newCount) || 1),
  });
}

export function buildTestPushPayload(tenantName: string): string {
  return JSON.stringify({
    title: "تنبيهات الطلبات تعمل ✓",
    body: tenantName
      ? `هذا تنبيه اختباري من Menuun لنشاط ${tenantName}`
      : "هذا تنبيه اختباري من Menuun",
    url: "/studio/orders",
    tag: "menuun-push-test",
    orderId: null,
    newCount: 0,
  });
}

/** Collapse key for queued pushes while a device is offline (≤32 chars). */
export function pushTopicForTenant(tenantId: string): string {
  const safe = tenantId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24);
  return `menuun-${safe || "orders"}`;
}

export type PushSendOutcome = "gone" | "retryable" | "fatal";

/**
 * 404/410 mean the subscription is dead — delete it. 429/5xx/network are
 * transient — count the failure, keep the subscription. Anything else
 * (e.g. 400/401/403 from a misconfigured VAPID pair) is fatal for this
 * send but must not delete healthy subscriptions.
 */
export function classifyPushSendError(statusCode: number | null): PushSendOutcome {
  if (statusCode === 404 || statusCode === 410) return "gone";
  if (statusCode === null || statusCode === 429 || statusCode >= 500) {
    return "retryable";
  }
  return "fatal";
}

/** One send per endpoint even if duplicate rows somehow exist. */
export function dedupeByEndpoint<T extends { endpoint: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    if (seen.has(row.endpoint)) return false;
    seen.add(row.endpoint);
    return true;
  });
}

/** Postgres 42P01 (undefined_table): migration not applied yet. */
export function isMissingPushTableError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: unknown }).code;
  return code === "42P01";
}

export type PushUiState =
  | "ios-install"
  | "unsupported"
  | "denied"
  | "server-unconfigured"
  | "enabled"
  | "ready";

export type PushUiInput = {
  /** serviceWorker + PushManager + Notification all present. */
  supported: boolean;
  isIos: boolean;
  /** Installed to the home screen (display-mode standalone / navigator.standalone). */
  isStandalone: boolean;
  permission: "granted" | "denied" | "default" | "unknown";
  /** VAPID env present AND push_subscriptions table applied. */
  serverReady: boolean;
  subscribed: boolean;
};

/**
 * Explicit bell-panel state. iOS in a Safari tab has no PushManager at
 * all, so "install first" guidance must win over "unsupported" there —
 * otherwise every iPhone owner sees a dead end.
 */
export function pushUiState(input: PushUiInput): PushUiState {
  if (input.isIos && !input.isStandalone) return "ios-install";
  if (!input.supported) return "unsupported";
  if (input.permission === "denied") return "denied";
  if (!input.serverReady) return "server-unconfigured";
  if (input.subscribed && input.permission === "granted") return "enabled";
  return "ready";
}

/** applicationServerKey for pushManager.subscribe. */
export function urlBase64ToUint8Array(base64Url: string): Uint8Array {
  const padding = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}
