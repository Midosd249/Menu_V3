import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql, type Sql } from "@/lib/db";
import { newId } from "@/lib/utils";
import type { FnResult } from "./types";
import {
  SUPPORT_HOURS, SUPPORT_MODES, SUPPORT_REASONS, SUPPORT_REASON_LABELS,
  type SupportMode, type SupportReason,
} from "./support-core";

export type SupportGrantView = {
  id: string; reason: SupportReason; reasonLabel: string; message: string;
  mode: SupportMode; expiresAt: string; enteredAt: string | null; createdAt: string;
};
export type SupportState = {
  available: boolean; isOwner: boolean;
  grant: SupportGrantView | null;
  audit: Array<{ id: string; label: string; createdAt: string }>;
};
export type SupportAdminGrant = SupportGrantView & {
  tenantId: string; restaurantName: string; ownerName: string; ownerPhone: string;
  revokedAt: string | null; active: boolean; adminSeenAt: string | null;
  messages: SupportMessageView[]; unreadClientReplies: number;
};
export type SupportMessageView = {
  id: string; grantId: string | null; sender: "admin" | "client";
  body: string; readAt: string | null; createdAt: string;
};

const iso = (v: unknown) => (v ? new Date(String(v)).toISOString() : null);

async function supportMessagesExist(sql: Sql): Promise<boolean> {
  try {
    const rows = await sql<{ reg: string | null }>`select to_regclass('menu_v3.support_messages')::text as reg`;
    return Boolean(rows[0]?.reg);
  } catch { return false; }
}

function messageView(row: Record<string, unknown>): SupportMessageView {
  return {
    id: String(row.id),
    grantId: row.grant_id ? String(row.grant_id) : null,
    sender: row.sender === "admin" ? "admin" : "client",
    body: String(row.body ?? ""),
    readAt: iso(row.read_at),
    createdAt: iso(row.created_at) ?? "",
  };
}

async function tenantMessages(sql: Sql, tenantId: string, limit = 30): Promise<SupportMessageView[]> {
  if (!(await supportMessagesExist(sql))) return [];
  const rows = await sql<Record<string, unknown>>`
    select * from support_messages where tenant_id = ${tenantId}
    order by created_at desc limit ${limit}`;
  return rows.map(messageView).reverse();
}

async function supportTablesExist(sql: Sql): Promise<boolean> {
  const rows = await sql<{ reg: string | null }>`select to_regclass('menu_v3.support_grants')::text as reg`;
  return Boolean(rows[0]?.reg);
}

/** Owner (any co-owner) of the caller's own tenant — never via support. */
async function ownOwnerTenant(sql: Sql, userId: string): Promise<string | null> {
  const { readSupportCookie } = await import("./support.server");
  if (readSupportCookie()) return null;
  const rows = await sql<{ tenant_id: string }>`
    select tenant_id from tenant_members
    where user_id = ${userId} and is_active = true and role = 'owner'
    order by created_at limit 1`;
  return rows[0]?.tenant_id ?? null;
}

function grantView(row: Record<string, unknown>): SupportGrantView {
  const reason = (SUPPORT_REASONS as readonly string[]).includes(String(row.reason))
    ? (row.reason as SupportReason) : "other";
  return {
    id: String(row.id), reason, reasonLabel: SUPPORT_REASON_LABELS[reason].ar,
    message: String(row.message ?? ""), mode: row.mode === "edit" ? "edit" : "view",
    expiresAt: iso(row.expires_at) ?? "", enteredAt: iso(row.entered_at),
    createdAt: iso(row.created_at) ?? "",
  };
}

async function notifyPlatformAdmins(sql: Sql, title: string, body: string): Promise<void> {
  try {
    const { sendSupportPush } = await import("./push.server");
    await sendSupportPush({ audience: "platform_admins", title, body, url: "/admin/support", tag: "menuun-support-request" });
  } catch { /* best effort */ }
  try {
    const admins = await sql<{ email: string }>`
      select u."email" as email from "user" u
      where menu_v3.is_platform_admin(u."id") and coalesce(u."email", '') <> ''`;
    const envEmails = (process.env.PLATFORM_ADMIN_EMAILS ?? "").split(",").map((e) => e.trim()).filter(Boolean);
    const recipients = [...new Set([...admins.map((a) => a.email), ...envEmails])];
    const { sendMenuunEmail } = await import("@/lib/auth/email");
    await Promise.all(recipients.map((to) => sendMenuunEmail({
      to, subject: title, preview: body, heading: title, body,
      actionLabel: "فتح صندوق الدعم", actionUrl: "https://www.menuun.com/admin/support",
      footer: "Menuun — طلب مساعدة من عميل",
    }).catch(() => undefined)));
  } catch { /* best effort */ }
}

export const getMySupportState = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<FnResult<SupportState>> => {
    try {
      const sql = await getSql();
      const tenantId = await ownOwnerTenant(sql, context.userId);
      if (!(await supportTablesExist(sql))) {
        return { ok: true, data: { available: false, isOwner: Boolean(tenantId), grant: null, audit: [] } };
      }
      if (!tenantId) return { ok: true, data: { available: true, isOwner: false, grant: null, audit: [] } };
      const grants = await sql<Record<string, unknown>>`
        select * from support_grants
        where tenant_id = ${tenantId} and revoked_at is null and expires_at > now()
        order by created_at desc limit 1`;
      const grant = grants[0] ? grantView(grants[0]) : null;
      const audit = grant
        ? (await sql<Record<string, unknown>>`
            select id, label, created_at from support_audit
            where grant_id = ${grant.id} order by created_at desc limit 50`)
            .map((r) => ({ id: String(r.id), label: String(r.label), createdAt: iso(r.created_at) ?? "" }))
        : [];
      return { ok: true, data: { available: true, isOwner: true, grant, audit } };
    } catch (err) {
      console.error("getMySupportState failed", err);
      return { ok: false, code: "unavailable", error: "تعذر تحميل حالة الدعم" };
    }
  });

export const requestSupport = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({
    reason: z.enum(SUPPORT_REASONS),
    mode: z.enum(SUPPORT_MODES),
    hours: z.union([z.literal(24), z.literal(48), z.literal(168)]),
    message: z.string().trim().max(1000).optional(),
  }))
  .handler(async ({ context, data }): Promise<FnResult<SupportGrantView>> => {
    try {
      const sql = await getSql();
      const tenantId = await ownOwnerTenant(sql, context.userId);
      if (!tenantId) return { ok: false, code: "forbidden", error: "طلب المساعدة متاح لمالك المطعم فقط" };
      if (!(await supportTablesExist(sql))) return { ok: false, code: "unavailable", error: "خدمة طلب المساعدة غير مفعّلة بعد" };
      const recent = await sql<{ count: number }>`
        select count(*)::int as count from support_grants
        where tenant_id = ${tenantId} and created_at > now() - interval '1 day'`;
      if ((recent[0]?.count ?? 0) >= 3) {
        return { ok: false, code: "conflict", error: "وصلت لحد طلبات المساعدة اليوم (3). تواصل واتساب إن كان الأمر عاجلاً." };
      }
      // One live grant per restaurant: a new request replaces the old.
      await sql`update support_grants set revoked_at = now()
        where tenant_id = ${tenantId} and revoked_at is null and expires_at > now()`;
      const id = newId();
      const rows = await sql<Record<string, unknown>>`
        insert into support_grants (id, tenant_id, requested_by, reason, message, mode, expires_at)
        values (${id}, ${tenantId}, ${context.userId}, ${data.reason}, ${data.message ?? ""},
                ${data.mode}, now() + (${data.hours} * interval '1 hour'))
        returning *`;
      const tenant = await sql<{ name_ar: string }>`select name_ar from tenants where id = ${tenantId} limit 1`;
      const label = SUPPORT_REASON_LABELS[data.reason].ar;
      // waitUntil: a bare fire-and-forget promise is frozen when the
      // serverless response returns, so push/email silently never sent.
      const notifyWork = notifyPlatformAdmins(sql, "طلب مساعدة جديد في Menuun",
        `${tenant[0]?.name_ar ?? "مطعم"} — ${label} (${data.mode === "edit" ? "تعديل" : "مشاهدة"}، ${data.hours === 168 ? "7 أيام" : `${data.hours} ساعة`})`);
      try {
        const { waitUntil } = await import("@vercel/functions");
        waitUntil(notifyWork);
      } catch { await notifyWork; }
      return { ok: true, data: grantView(rows[0]) };
    } catch (err) {
      console.error("requestSupport failed", err);
      return { ok: false, code: "unavailable", error: "تعذر إرسال طلب المساعدة" };
    }
  });

async function revokeGrant(sql: Sql, grantId: string, tenantId: string | null): Promise<boolean> {
  const rows = await sql<{ id: string }>`
    update support_grants set revoked_at = now()
    where id = ${grantId} and revoked_at is null
      and (${tenantId}::text is null or tenant_id = ${tenantId})
    returning id`;
  return Boolean(rows[0]);
}

export const revokeSupport = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ grantId: z.string().min(1).max(100) }))
  .handler(async ({ context, data }): Promise<FnResult<true>> => {
    try {
      const sql = await getSql();
      const tenantId = await ownOwnerTenant(sql, context.userId);
      if (!tenantId) return { ok: false, code: "forbidden", error: "الإلغاء لمالك المطعم فقط" };
      const done = await revokeGrant(sql, data.grantId, tenantId);
      return done ? { ok: true, data: true } : { ok: false, code: "not_found", error: "التصريح غير موجود أو منتهٍ" };
    } catch (err) {
      console.error("revokeSupport failed", err);
      return { ok: false, code: "unavailable", error: "تعذر إلغاء التصريح" };
    }
  });

export const extendSupport = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ grantId: z.string().min(1).max(100), hours: z.union([z.literal(24), z.literal(48), z.literal(168)]) }))
  .handler(async ({ context, data }): Promise<FnResult<SupportGrantView>> => {
    try {
      const sql = await getSql();
      const tenantId = await ownOwnerTenant(sql, context.userId);
      if (!tenantId) return { ok: false, code: "forbidden", error: "التمديد لمالك المطعم فقط" };
      const rows = await sql<Record<string, unknown>>`
        update support_grants
        set expires_at = greatest(expires_at, now()) + (${data.hours} * interval '1 hour'),
            reminded_at = null
        where id = ${data.grantId} and tenant_id = ${tenantId}
          and revoked_at is null and expires_at > now() - interval '2 hours'
        returning *`;
      if (!rows[0]) return { ok: false, code: "not_found", error: "التصريح غير موجود أو منتهٍ منذ مدة" };
      return { ok: true, data: grantView(rows[0]) };
    } catch (err) {
      console.error("extendSupport failed", err);
      return { ok: false, code: "unavailable", error: "تعذر تمديد التصريح" };
    }
  });

export const exitSupportSession = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async (): Promise<FnResult<true>> => {
    const { clearSupportCookie } = await import("./support.server");
    clearSupportCookie();
    return { ok: true, data: true };
  });

async function assertAdmin(userId: string): Promise<boolean> {
  const sql = await getSql();
  const { isPlatformAdminUser } = await import("./support.server");
  return isPlatformAdminUser(sql, userId);
}

export const listSupportGrants = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<FnResult<{ available: boolean; grants: SupportAdminGrant[] }>> => {
    try {
      if (!(await assertAdmin(context.userId))) return { ok: false, code: "forbidden", error: "لإدارة المنصة فقط" };
      const sql = await getSql();
      if (!(await supportTablesExist(sql))) return { ok: true, data: { available: false, grants: [] } };
      const rows = await sql<Record<string, unknown>>`
        select g.*, t.name_ar as restaurant_name,
               coalesce(u."name", '') as owner_name,
               coalesce(nullif(u."phoneNumber", ''), '') as owner_phone
        from support_grants g
        join tenants t on t.id = g.tenant_id
        left join "user" u on u."id" = g.requested_by
        order by (g.revoked_at is null and g.expires_at > now()) desc, g.created_at desc
        limit 100`;
      const hasMessages = await supportMessagesExist(sql);
      const grants: SupportAdminGrant[] = [];
      for (const r of rows) {
        const messages = hasMessages
          ? (await sql<Record<string, unknown>>`
              select * from support_messages
              where tenant_id = ${String(r.tenant_id)}
                and (grant_id = ${String(r.id)} or grant_id is null)
              order by created_at desc limit 20`).map(messageView).reverse()
          : [];
        grants.push({
          ...grantView(r),
          tenantId: String(r.tenant_id),
          restaurantName: String(r.restaurant_name ?? ""),
          ownerName: String(r.owner_name ?? ""),
          ownerPhone: String(r.owner_phone ?? ""),
          revokedAt: iso(r.revoked_at),
          active: !r.revoked_at && new Date(String(r.expires_at)).getTime() > Date.now(),
          adminSeenAt: iso(r.admin_seen_at),
          messages,
          unreadClientReplies: messages.filter((m) => m.sender === "client" && !m.readAt).length,
        });
      }
      return { ok: true, data: { available: true, grants } };
    } catch (err) {
      console.error("listSupportGrants failed", err);
      return { ok: false, code: "unavailable", error: "تعذر تحميل صندوق الدعم" };
    }
  });

export const enterSupport = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ grantId: z.string().min(1).max(100) }))
  .handler(async ({ context, data }): Promise<FnResult<{ tenantId: string }>> => {
    try {
      if (!(await assertAdmin(context.userId))) return { ok: false, code: "forbidden", error: "لإدارة المنصة فقط" };
      const sql = await getSql();
      const rows = await sql<Record<string, unknown>>`
        update support_grants set entered_at = coalesce(entered_at, now())
        where id = ${data.grantId} and revoked_at is null and expires_at > now()
        returning *`;
      if (!rows[0]) return { ok: false, code: "not_found", error: "التصريح منتهٍ أو ملغى" };
      const grant = rows[0];
      const { setSupportCookie, auditSupportAction } = await import("./support.server");
      setSupportCookie(String(grant.id), String(grant.tenant_id), context.userId, new Date(String(grant.expires_at)));
      await auditSupportAction(sql, { grantId: String(grant.id), tenantId: String(grant.tenant_id) },
        context.userId, "دخل فريق Menuun إلى الاستوديو");
      // Tell the owner we entered (push, best effort).
      try {
        const { sendSupportPush } = await import("./push.server");
        await sendSupportPush({
          audience: "tenant_owners", tenantId: String(grant.tenant_id),
          title: "دخل فريق Menuun لمساعدتك", body: "يمكنك متابعة التعديلات وإلغاء التصريح من الاستوديو",
          url: "/studio", tag: "menuun-support-entered",
        });
      } catch { /* best effort */ }
      return { ok: true, data: { tenantId: String(grant.tenant_id) } };
    } catch (err) {
      console.error("enterSupport failed", err);
      return { ok: false, code: "unavailable", error: "تعذر دخول جلسة الدعم" };
    }
  });

export const revokeSupportAsAdmin = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ grantId: z.string().min(1).max(100) }))
  .handler(async ({ context, data }): Promise<FnResult<true>> => {
    try {
      if (!(await assertAdmin(context.userId))) return { ok: false, code: "forbidden", error: "لإدارة المنصة فقط" };
      const sql = await getSql();
      const done = await revokeGrant(sql, data.grantId, null);
      return done ? { ok: true, data: true } : { ok: false, code: "not_found", error: "التصريح غير موجود أو منتهٍ" };
    } catch (err) {
      console.error("revokeSupportAsAdmin failed", err);
      return { ok: false, code: "unavailable", error: "تعذر إلغاء التصريح" };
    }
  });

export { SUPPORT_HOURS };

/* ---- Support session info (banner remaining time) ---- */
export const getSupportSessionInfo = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<FnResult<{
    active: boolean; mode: SupportMode | null; expiresAt: string | null; restaurantName: string;
  }>> => {
    try {
      const sql = await getSql();
      const { resolveSupportSession } = await import("./support.server");
      const support = await resolveSupportSession(sql, context.userId);
      if (!support || support === "invalid") {
        return { ok: true, data: { active: false, mode: null, expiresAt: null, restaurantName: "" } };
      }
      const tenant = await sql<{ name_ar: string }>`select name_ar from tenants where id = ${support.tenantId} limit 1`;
      return { ok: true, data: { active: true, mode: support.mode, expiresAt: support.expiresAt, restaurantName: tenant[0]?.name_ar ?? "" } };
    } catch {
      return { ok: true, data: { active: false, mode: null, expiresAt: null, restaurantName: "" } };
    }
  });

/* ---- Admin: unseen badge summary + mark seen ---- */
export const getSupportAdminSummary = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<FnResult<{ unseen: number; unreadReplies: number; latestAt: string | null }>> => {
    try {
      if (!(await assertAdmin(context.userId))) return { ok: false, code: "forbidden", error: "لإدارة المنصة فقط" };
      const sql = await getSql();
      if (!(await supportTablesExist(sql))) return { ok: true, data: { unseen: 0, unreadReplies: 0, latestAt: null } };
      let unseen = 0;
      let latestAt: string | null = null;
      try {
        const rows = await sql<{ count: number; latest: string | null }>`
          select count(*)::int as count, max(created_at)::text as latest
          from support_grants
          where revoked_at is null and expires_at > now() and admin_seen_at is null`;
        unseen = rows[0]?.count ?? 0;
        latestAt = iso(rows[0]?.latest);
      } catch {
        // Pre-migration: fall back to not-yet-entered active grants.
        const rows = await sql<{ count: number; latest: string | null }>`
          select count(*)::int as count, max(created_at)::text as latest
          from support_grants
          where revoked_at is null and expires_at > now() and entered_at is null`;
        unseen = rows[0]?.count ?? 0;
        latestAt = iso(rows[0]?.latest);
      }
      let unreadReplies = 0;
      if (await supportMessagesExist(sql)) {
        const rows = await sql<{ count: number }>`
          select count(*)::int as count from support_messages
          where sender = 'client' and read_at is null`;
        unreadReplies = rows[0]?.count ?? 0;
      }
      return { ok: true, data: { unseen, unreadReplies, latestAt } };
    } catch {
      return { ok: true, data: { unseen: 0, unreadReplies: 0, latestAt: null } };
    }
  });

export const markSupportSeen = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<FnResult<true>> => {
    try {
      if (!(await assertAdmin(context.userId))) return { ok: false, code: "forbidden", error: "لإدارة المنصة فقط" };
      const sql = await getSql();
      await sql`update support_grants set admin_seen_at = now()
        where admin_seen_at is null and revoked_at is null and expires_at > now()`.catch(() => undefined);
      return { ok: true, data: true };
    } catch {
      return { ok: true, data: true };
    }
  });

/* ---- Admin push subscription (this device) ---- */
const pushSubscriptionSchema = z.object({
  endpoint: z.string().min(1).max(2048),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
  platform: z.string().max(200).optional(),
});

export const getAdminPushState = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    if (!(await assertAdmin(context.userId))) return { ok: false as const, code: "forbidden", error: "لإدارة المنصة فقط" };
    const { getAdminPushStatus } = await import("./push.server");
    return { ok: true as const, data: await getAdminPushStatus(context.userId) };
  });

export const subscribeAdminPush = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(pushSubscriptionSchema)
  .handler(async ({ context, data }): Promise<FnResult<{ subscribed: true }>> => {
    if (!(await assertAdmin(context.userId))) return { ok: false, code: "forbidden", error: "لإدارة المنصة فقط" };
    const { validatePushSubscription } = await import("./push-core");
    const subscription = validatePushSubscription(data);
    if (!subscription) return { ok: false, code: "invalid", error: "اشتراك تنبيهات غير صالح" };
    const { saveAdminPushSubscription } = await import("./push.server");
    const result = await saveAdminPushSubscription({
      userId: context.userId, subscription, platform: data.platform?.slice(0, 200) ?? null,
    });
    return result.ok
      ? { ok: true, data: { subscribed: true } }
      : { ok: false, code: "unavailable", error: "اشتراك تنبيهات الإدارة غير مفعّل على قاعدة البيانات بعد" };
  });

export const unsubscribeAdminPush = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ endpoint: z.string().min(1).max(2048) }))
  .handler(async ({ context, data }): Promise<FnResult<{ subscribed: false }>> => {
    if (!(await assertAdmin(context.userId))) return { ok: false, code: "forbidden", error: "لإدارة المنصة فقط" };
    const { removeAdminPushSubscription } = await import("./push.server");
    await removeAdminPushSubscription({ userId: context.userId, endpoint: data.endpoint });
    return { ok: true, data: { subscribed: false } };
  });

export const testAdminPush = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<FnResult<{ sent: true }>> => {
    if (!(await assertAdmin(context.userId))) return { ok: false, code: "forbidden", error: "لإدارة المنصة فقط" };
    const { sendAdminTestPush } = await import("./push.server");
    const result = await sendAdminTestPush({ userId: context.userId });
    if (result.ok) return { ok: true, data: { sent: true } };
    const errors = {
      forbidden: "لإدارة المنصة فقط",
      unavailable: "تعذر إرسال التنبيه التجريبي الآن",
      rate_limited: "انتظر قليلاً قبل إرسال تنبيه تجريبي آخر",
      not_subscribed: "لا يوجد جهاز مشترك بعد — فعّل التنبيهات على هذا الجهاز أولاً",
    } as const;
    return { ok: false, code: "unavailable", error: errors[result.code] };
  });

/* ---- Two-way support messages ---- */
async function scheduleNotify(work: Promise<unknown>): Promise<void> {
  try {
    const { waitUntil } = await import("@vercel/functions");
    waitUntil(work);
  } catch { await work; }
}

export const sendSupportMessageAsAdmin = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ grantId: z.string().min(1).max(100), body: z.string().trim().min(1).max(1000) }))
  .handler(async ({ context, data }): Promise<FnResult<SupportMessageView>> => {
    try {
      if (!(await assertAdmin(context.userId))) return { ok: false, code: "forbidden", error: "لإدارة المنصة فقط" };
      const sql = await getSql();
      if (!(await supportMessagesExist(sql))) return { ok: false, code: "unavailable", error: "رسائل الدعم غير مفعّلة على قاعدة البيانات بعد" };
      const grants = await sql<Record<string, unknown>>`select * from support_grants where id = ${data.grantId} limit 1`;
      if (!grants[0]) return { ok: false, code: "not_found", error: "طلب الدعم غير موجود" };
      const tenantId = String(grants[0].tenant_id);
      const rows = await sql<Record<string, unknown>>`
        insert into support_messages (id, grant_id, tenant_id, sender, author_user_id, body)
        values (${newId()}, ${data.grantId}, ${tenantId}, 'admin', ${context.userId}, ${data.body})
        returning *`;
      // Sending a reply implies the thread was read.
      await sql`update support_messages set read_at = now()
        where tenant_id = ${tenantId} and sender = 'client' and read_at is null`.catch(() => undefined);
      await scheduleNotify((async () => {
        try {
          const { sendSupportPush } = await import("./push.server");
          await sendSupportPush({
            audience: "tenant_owners", tenantId,
            title: "رسالة من فريق Menuun",
            body: data.body.slice(0, 140),
            url: "/studio", tag: "menuun-support-message",
          });
        } catch { /* best effort */ }
      })());
      return { ok: true, data: messageView(rows[0]) };
    } catch (err) {
      console.error("sendSupportMessageAsAdmin failed", err);
      return { ok: false, code: "unavailable", error: "تعذر إرسال الرسالة" };
    }
  });

export const getMySupportMessages = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<FnResult<{ messages: SupportMessageView[]; unread: number }>> => {
    try {
      const sql = await getSql();
      const tenantId = await ownOwnerTenant(sql, context.userId);
      if (!tenantId) return { ok: true, data: { messages: [], unread: 0 } };
      const messages = await tenantMessages(sql, tenantId);
      return { ok: true, data: { messages, unread: messages.filter((m) => m.sender === "admin" && !m.readAt).length } };
    } catch {
      return { ok: true, data: { messages: [], unread: 0 } };
    }
  });

export const markMySupportMessagesRead = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<FnResult<true>> => {
    try {
      const sql = await getSql();
      const tenantId = await ownOwnerTenant(sql, context.userId);
      if (tenantId && (await supportMessagesExist(sql))) {
        await sql`update support_messages set read_at = now()
          where tenant_id = ${tenantId} and sender = 'admin' and read_at is null`;
      }
      return { ok: true, data: true };
    } catch {
      return { ok: true, data: true };
    }
  });

export const replySupportMessage = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ body: z.string().trim().min(1).max(1000) }))
  .handler(async ({ context, data }): Promise<FnResult<SupportMessageView>> => {
    try {
      const sql = await getSql();
      const tenantId = await ownOwnerTenant(sql, context.userId);
      if (!tenantId) return { ok: false, code: "forbidden", error: "الرد لمالك المطعم فقط" };
      if (!(await supportMessagesExist(sql))) return { ok: false, code: "unavailable", error: "رسائل الدعم غير مفعّلة بعد" };
      const recent = await sql<{ count: number }>`
        select count(*)::int as count from support_messages
        where tenant_id = ${tenantId} and sender = 'client' and created_at > now() - interval '1 day'`;
      if ((recent[0]?.count ?? 0) >= 20) return { ok: false, code: "conflict", error: "وصلت لحد الردود اليوم" };
      const grants = await sql<{ id: string }>`
        select id from support_grants where tenant_id = ${tenantId}
        order by created_at desc limit 1`;
      const rows = await sql<Record<string, unknown>>`
        insert into support_messages (id, grant_id, tenant_id, sender, author_user_id, body)
        values (${newId()}, ${grants[0]?.id ?? null}, ${tenantId}, 'client', ${context.userId}, ${data.body})
        returning *`;
      const tenant = await sql<{ name_ar: string }>`select name_ar from tenants where id = ${tenantId} limit 1`;
      await scheduleNotify(notifyPlatformAdmins(sql, "رد جديد من عميل في Menuun",
        `${tenant[0]?.name_ar ?? "مطعم"}: ${data.body.slice(0, 140)}`));
      return { ok: true, data: messageView(rows[0]) };
    } catch (err) {
      console.error("replySupportMessage failed", err);
      return { ok: false, code: "unavailable", error: "تعذر إرسال الرد" };
    }
  });
