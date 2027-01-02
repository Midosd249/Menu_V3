// Server-side Web Push (batch D, 2026-12-27): subscription persistence and
// order-notification sending, direct to browser push services via VAPID —
// no intermediary provider.
//
// Invariants:
// - Endpoints are secret capabilities: never logged, never returned.
// - Membership (tenant owner or active owner/admin member) is re-checked
//   at subscribe time AND on every send, so removing a member cuts their
//   notifications immediately.
// - Missing VAPID env or missing push_subscriptions table (migration not
//   applied yet) degrades silently; order creation never fails or slows
//   because of push.
// - Sends are scheduled with Vercel waitUntil when available so the
//   customer's response is not delayed and the work is not frozen after
//   the response; otherwise a documented fire-and-forget with a catch
//   handler (local/dev, where the process outlives the response).
import type { Sql } from "../db.ts";
import { newId } from "../utils.ts";
import {
  buildOrderPushPayload,
  buildTestPushPayload,
  classifyPushSendError,
  dedupeByEndpoint,
  isMissingPushTableError,
  pushTopicForTenant,
  readVapidConfig,
  type PushSubscriptionInput,
  type VapidConfig,
} from "./push-core.ts";

export type PushServerStatus = {
  /** VAPID env configured and push_subscriptions table present. */
  ready: boolean;
  publicKey: string | null;
};

async function loadSql(): Promise<Sql> {
  const { getSql } = await import("../db.ts");
  return getSql();
}

function vapid(): VapidConfig | null {
  return readVapidConfig(process.env);
}

export async function getPushServerStatus(): Promise<PushServerStatus> {
  const config = vapid();
  if (!config) return { ready: false, publicKey: null };
  try {
    const sql = await loadSql();
    const rows = await sql<{ reg: string | null }>`
      select to_regclass('menu_v3.push_subscriptions')::text as reg
    `;
    return { ready: Boolean(rows[0]?.reg), publicKey: config.publicKey };
  } catch {
    return { ready: false, publicKey: config.publicKey };
  }
}

/** Tenant owner or active owner/admin member — same rule as order alerts. */
export async function hasTenantPushAccess(
  sql: Sql,
  tenantId: string,
  userId: string,
): Promise<boolean> {
  const rows = await sql<{ id: string }>`
    select t.id
    from tenants t
    where t.id = ${tenantId}
      and (
        t.owner_user_id = ${userId}
        or exists (
          select 1 from tenant_members tm
          where tm.tenant_id = t.id
            and tm.user_id = ${userId}
            and tm.is_active = true
            and tm.role in ('owner', 'admin')
        )
      )
    limit 1
  `;
  return Boolean(rows[0]);
}

export type SaveSubscriptionResult =
  | { ok: true }
  | { ok: false; code: "forbidden" | "unavailable" };

export async function savePushSubscription(input: {
  tenantId: string;
  userId: string;
  subscription: PushSubscriptionInput;
  platform: string | null;
}): Promise<SaveSubscriptionResult> {
  try {
    const sql = await loadSql();
    if (!(await hasTenantPushAccess(sql, input.tenantId, input.userId))) {
      return { ok: false, code: "forbidden" };
    }
    await sql`
      insert into push_subscriptions
        (id, tenant_id, user_id, endpoint, p256dh, auth, platform)
      values (
        ${newId()}, ${input.tenantId}, ${input.userId},
        ${input.subscription.endpoint},
        ${input.subscription.keys.p256dh},
        ${input.subscription.keys.auth},
        ${input.platform}
      )
      on conflict (tenant_id, endpoint) do update set
        user_id = excluded.user_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        platform = excluded.platform,
        failure_count = 0,
        disabled_at = null,
        last_seen_at = now(),
        updated_at = now()
    `;
    return { ok: true };
  } catch (error) {
    if (!isMissingPushTableError(error)) {
      console.error("savePushSubscription failed", errorName(error));
    }
    return { ok: false, code: "unavailable" };
  }
}

export async function removePushSubscription(input: {
  tenantId: string;
  userId: string;
  endpoint: string;
}): Promise<{ ok: boolean }> {
  try {
    const sql = await loadSql();
    await sql`
      delete from push_subscriptions
      where tenant_id = ${input.tenantId}
        and user_id = ${input.userId}
        and endpoint = ${input.endpoint}
    `;
    return { ok: true };
  } catch (error) {
    if (!isMissingPushTableError(error)) {
      console.error("removePushSubscription failed", errorName(error));
    }
    return { ok: false };
  }
}

function errorName(error: unknown): string {
  // Never log the raw error object from the push path: web-push errors
  // embed the endpoint, which is a secret capability.
  if (error && typeof error === "object") {
    const record = error as { name?: unknown; code?: unknown; statusCode?: unknown };
    return [record.name, record.code, record.statusCode]
      .filter((part) => part !== undefined && part !== null)
      .join(":");
  }
  return "unknown";
}

type SubscriptionRow = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

async function deliver(
  sql: Sql,
  config: VapidConfig,
  rows: SubscriptionRow[],
  payload: string,
  topic: string,
): Promise<{ sent: number; removed: number; failed: number }> {
  const webpush = (await import("web-push")).default;
  const summary = { sent: 0, removed: 0, failed: 0 };
  await Promise.all(
    dedupeByEndpoint(rows).map(async (row) => {
      try {
        await webpush.sendNotification(
          { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
          payload,
          {
            TTL: 30 * 60,
            urgency: "high",
            topic,
            vapidDetails: {
              subject: config.subject,
              publicKey: config.publicKey,
              privateKey: config.privateKey,
            },
          },
        );
        summary.sent += 1;
        await sql`
          update push_subscriptions
          set failure_count = 0, last_seen_at = now(), updated_at = now()
          where id = ${row.id}
        `.catch(() => undefined);
      } catch (error) {
        const statusCode =
          error && typeof error === "object" && "statusCode" in error
            ? Number((error as { statusCode: unknown }).statusCode) || null
            : null;
        const outcome = classifyPushSendError(statusCode);
        if (outcome === "gone") {
          summary.removed += 1;
          await sql`delete from push_subscriptions where id = ${row.id}`.catch(
            () => undefined,
          );
        } else {
          summary.failed += 1;
          if (outcome === "retryable") {
            await sql`
              update push_subscriptions
              set failure_count = failure_count + 1,
                  disabled_at = case when failure_count + 1 >= 5 then now() else disabled_at end,
                  updated_at = now()
              where id = ${row.id}
            `.catch(() => undefined);
          }
        }
      }
    }),
  );
  return summary;
}

export type SendOrderPushResult =
  | { skipped: "unconfigured" | "no-subscriptions" | "order-not-found" | "unavailable" }
  | { sent: number; removed: number; failed: number };

/**
 * Notify every currently-authorized device of a tenant about a freshly
 * created order. Call ONLY on actual creation — never on idempotent
 * replay. Best-effort: resolves with a summary, never throws.
 */
export async function sendOrderPush(input: {
  tenantId: string;
  orderId: string;
}): Promise<SendOrderPushResult> {
  const config = vapid();
  if (!config) return { skipped: "unconfigured" };
  try {
    const sql = await loadSql();
    const orderRows = await sql<Record<string, unknown>>`
      select o.order_number, o.total, o.currency,
        coalesce(t.name_ar, '') as tenant_name,
        b.name_ar as branch_name,
        (select count(*)::int from orders n
          where n.tenant_id = o.tenant_id and n.status = 'new'
            and n.archived_at is null) as new_count
      from orders o
      join tenants t on t.id = o.tenant_id
      left join branches b on b.id = o.branch_id
      where o.id = ${input.orderId} and o.tenant_id = ${input.tenantId}
      limit 1
    `;
    const order = orderRows[0];
    if (!order) return { skipped: "order-not-found" };

    // Membership is re-verified here, at send time: a removed member's
    // stored subscription receives nothing.
    const rows = await sql<SubscriptionRow>`
      select ps.id, ps.endpoint, ps.p256dh, ps.auth
      from push_subscriptions ps
      join tenants t on t.id = ps.tenant_id
      where ps.tenant_id = ${input.tenantId}
        and ps.disabled_at is null
        and (
          t.owner_user_id = ps.user_id
          or exists (
            select 1 from tenant_members tm
            where tm.tenant_id = ps.tenant_id
              and tm.user_id = ps.user_id
              and tm.is_active = true
              and tm.role in ('owner', 'admin')
          )
        )
    `;
    if (rows.length === 0) return { skipped: "no-subscriptions" };

    const payload = buildOrderPushPayload({
      orderId: input.orderId,
      orderNumber: Number(order.order_number ?? 0),
      tenantName: String(order.tenant_name ?? ""),
      branchName: order.branch_name ? String(order.branch_name) : null,
      total: Number(order.total ?? 0),
      currency: String(order.currency ?? "SAR"),
      newCount: Number(order.new_count ?? 1),
    });
    return await deliver(sql, config, rows, payload, pushTopicForTenant(input.tenantId));
  } catch (error) {
    if (!isMissingPushTableError(error)) {
      console.error("sendOrderPush failed", errorName(error));
    }
    return { skipped: "unavailable" };
  }
}

export type SendTestPushResult =
  | { ok: true }
  | { ok: false; code: "forbidden" | "unavailable" | "rate_limited" | "not_subscribed" };

/** Test push to the caller's own device only, at most once per 30s. */
export async function sendTestPush(input: {
  tenantId: string;
  userId: string;
  endpoint: string;
}): Promise<SendTestPushResult> {
  const config = vapid();
  if (!config) return { ok: false, code: "unavailable" };
  try {
    const sql = await loadSql();
    if (!(await hasTenantPushAccess(sql, input.tenantId, input.userId))) {
      return { ok: false, code: "forbidden" };
    }
    const claimed = await sql<SubscriptionRow & { tenant_name: string }>`
      update push_subscriptions ps
      set last_test_at = now(), updated_at = now()
      from tenants t
      where t.id = ps.tenant_id
        and ps.tenant_id = ${input.tenantId}
        and ps.user_id = ${input.userId}
        and ps.endpoint = ${input.endpoint}
        and ps.disabled_at is null
        and (ps.last_test_at is null or ps.last_test_at < now() - interval '30 seconds')
      returning ps.id, ps.endpoint, ps.p256dh, ps.auth,
        coalesce(t.name_ar, '') as tenant_name
    `;
    if (!claimed[0]) {
      const existing = await sql<{ id: string }>`
        select id from push_subscriptions
        where tenant_id = ${input.tenantId}
          and user_id = ${input.userId}
          and endpoint = ${input.endpoint}
        limit 1
      `;
      return { ok: false, code: existing[0] ? "rate_limited" : "not_subscribed" };
    }
    const row = claimed[0];
    const summary = await deliver(
      sql,
      config,
      [row],
      buildTestPushPayload(String(row.tenant_name ?? "")),
      pushTopicForTenant(input.tenantId),
    );
    return summary.sent > 0 ? { ok: true } : { ok: false, code: "unavailable" };
  } catch (error) {
    if (!isMissingPushTableError(error)) {
      console.error("sendTestPush failed", errorName(error));
    }
    return { ok: false, code: "unavailable" };
  }
}

/**
 * Schedule an order push without delaying the customer's response.
 * Uses Vercel waitUntil when the runtime provides it (production), so
 * the function is not frozen mid-send; falls back to fire-and-forget
 * with a catch handler elsewhere. Never throws to the caller.
 */
export function scheduleOrderPush(input: { tenantId: string; orderId: string }): void {
  const work = sendOrderPush(input).catch(() => undefined);
  void import("@vercel/functions")
    .then(({ waitUntil }) => waitUntil(work))
    .catch(() => undefined);
}

/** Support-request push: to platform admins, or to a tenant's owners.
 * Best-effort, never throws, no customer contact data in payload. */
export async function sendSupportPush(input: {
  audience: "platform_admins" | "tenant_owners";
  tenantId?: string;
  title: string;
  body: string;
  url: string;
  tag: string;
}): Promise<{ sent: number }> {
  const config = vapid();
  if (!config) return { sent: 0 };
  try {
    const sql = await loadSql();
    const rows = input.audience === "platform_admins"
      ? await platformAdminSubscriptions(sql)
      : await sql<SubscriptionRow>`
          select ps.id, ps.endpoint, ps.p256dh, ps.auth
          from push_subscriptions ps
          join tenants t on t.id = ps.tenant_id
          where ps.tenant_id = ${input.tenantId ?? ""}
            and ps.disabled_at is null
            and (t.owner_user_id = ps.user_id or exists (
              select 1 from tenant_members tm
              where tm.tenant_id = ps.tenant_id and tm.user_id = ps.user_id
                and tm.is_active = true and tm.role = 'owner'))`;
    if (!rows.length) return { sent: 0 };
    const payload = JSON.stringify({ title: input.title, body: input.body, url: input.url, tag: input.tag, orderId: null, newCount: 0 });
    const summary = await deliver(sql, config, rows, payload, "menuun-support");
    return { sent: summary.sent };
  } catch (error) {
    if (!isMissingPushTableError(error)) console.error("sendSupportPush failed", errorName(error));
    return { sent: 0 };
  }
}

/**
 * Every enabled device belonging to a platform admin — whether admin
 * rights come from the platform_admins table OR from env configuration
 * (PLATFORM_ADMIN_EMAILS / PLATFORM_ADMIN_USER_IDS). Checking only the
 * SQL function silently reached nobody when the owner was env-configured.
 */
async function platformAdminSubscriptions(sql: Sql): Promise<SubscriptionRow[]> {
  const rows = await sql<SubscriptionRow & { user_id: string; email: string | null; is_admin: boolean }>`
    select ps.id, ps.endpoint, ps.p256dh, ps.auth, ps.user_id,
           u."email" as email, menu_v3.is_platform_admin(ps.user_id) as is_admin
    from push_subscriptions ps
    left join "user" u on u."id" = ps.user_id
    where ps.disabled_at is null`;
  const { isPlatformAdminConfigured } = await import("../auth/platform-admin-config.ts");
  return rows.filter((row) => row.is_admin || isPlatformAdminConfigured(row.user_id, row.email));
}

export type AdminPushStatus = {
  ready: boolean;
  publicKey: string | null;
  /** Enabled devices registered for this admin (any tenant or admin-level). */
  deviceCount: number;
  /** Whether the migration allowing tenant-less admin subscriptions is live. */
  adminSubscribeAvailable: boolean;
};

async function adminPushColumnReady(sql: Sql): Promise<boolean> {
  try {
    const rows = await sql<{ nullable: string }>`
      select is_nullable as nullable from information_schema.columns
      where table_schema = 'menu_v3' and table_name = 'push_subscriptions'
        and column_name = 'tenant_id' limit 1`;
    return rows[0]?.nullable === "YES";
  } catch { return false; }
}

export async function getAdminPushStatus(userId: string): Promise<AdminPushStatus> {
  const status = await getPushServerStatus();
  let deviceCount = 0;
  let adminSubscribeAvailable = false;
  try {
    const sql = await loadSql();
    const rows = await sql<{ count: number }>`
      select count(*)::int as count from push_subscriptions
      where user_id = ${userId} and disabled_at is null`;
    deviceCount = rows[0]?.count ?? 0;
    adminSubscribeAvailable = await adminPushColumnReady(sql);
  } catch { /* degrade */ }
  return { ready: status.ready, publicKey: status.publicKey, deviceCount, adminSubscribeAvailable };
}

/** Register this device for platform-admin push (no tenant). Caller must
 * already have verified platform-admin rights server-side. */
export async function saveAdminPushSubscription(input: {
  userId: string;
  subscription: PushSubscriptionInput;
  platform: string | null;
}): Promise<SaveSubscriptionResult> {
  try {
    const sql = await loadSql();
    if (!(await adminPushColumnReady(sql))) return { ok: false, code: "unavailable" };
    await sql`
      insert into push_subscriptions
        (id, tenant_id, user_id, endpoint, p256dh, auth, platform)
      values (
        ${newId()}, null, ${input.userId},
        ${input.subscription.endpoint},
        ${input.subscription.keys.p256dh},
        ${input.subscription.keys.auth},
        ${input.platform}
      )
      on conflict (endpoint) where tenant_id is null do update set
        user_id = excluded.user_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        platform = excluded.platform,
        failure_count = 0,
        disabled_at = null,
        last_seen_at = now(),
        updated_at = now()`;
    return { ok: true };
  } catch (error) {
    if (!isMissingPushTableError(error)) console.error("saveAdminPushSubscription failed", errorName(error));
    return { ok: false, code: "unavailable" };
  }
}

export async function removeAdminPushSubscription(input: {
  userId: string;
  endpoint: string;
}): Promise<{ ok: boolean }> {
  try {
    const sql = await loadSql();
    await sql`
      delete from push_subscriptions
      where tenant_id is null and user_id = ${input.userId} and endpoint = ${input.endpoint}`;
    return { ok: true };
  } catch { return { ok: false }; }
}

/** Test push to this admin's own devices, at most once per 30s per device. */
export async function sendAdminTestPush(input: { userId: string }): Promise<SendTestPushResult> {
  const config = vapid();
  if (!config) return { ok: false, code: "unavailable" };
  try {
    const sql = await loadSql();
    const rows = await sql<SubscriptionRow>`
      update push_subscriptions
      set last_test_at = now(), updated_at = now()
      where user_id = ${input.userId} and disabled_at is null
        and (last_test_at is null or last_test_at < now() - interval '30 seconds')
      returning id, endpoint, p256dh, auth`;
    if (!rows.length) {
      const existing = await sql<{ id: string }>`
        select id from push_subscriptions where user_id = ${input.userId} limit 1`;
      return { ok: false, code: existing[0] ? "rate_limited" : "not_subscribed" };
    }
    const summary = await deliver(sql, config, rows, JSON.stringify({
      title: "تنبيهات دعم Menuun تعمل", body: "هذا تنبيه تجريبي من إدارة المنصة",
      url: "/admin/support", tag: "menuun-support-test", orderId: null, newCount: 0,
    }), "menuun-support");
    return summary.sent > 0 ? { ok: true } : { ok: false, code: "unavailable" };
  } catch (error) {
    if (!isMissingPushTableError(error)) console.error("sendAdminTestPush failed", errorName(error));
    return { ok: false, code: "unavailable" };
  }
}
