import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { requirePlatformAdmin } from "@/lib/auth/platform-admin.server";
import { getSql } from "@/lib/db";
import type { FnResult } from "./types";
import { getOrderStatusTransitionError, type OrderStatus } from "./order-lifecycle";
import { deriveActivationStage, type ActivationStage } from "./activation-follow-up.ts";

export type PlatformTenant = { id: string; ownerUserId: string; ownerName: string; ownerEmail: string; slug: string; nameAr: string; nameEn: string; city: string; country: string; isPublished: boolean; isActive: boolean; createdAt: string; branchCount: number; productCount: number; orderCount: number; memberCount: number; planCode: string };
export type PlatformBranch = { id: string; tenantId: string; tenantName: string; nameAr: string; nameEn: string; city: string; phone: string; isActive: boolean };
export type PlatformMember = { tenantId: string; tenantName: string; userId: string; name: string; email: string; role: string; createdAt: string };
export type PlatformProject = { id: string; tenantId: string; businessName: string; status: string; contactName: string; contactPhone: string; city: string; createdAt: string };
export type PlatformActivity = { id: string; orderId: string; orderNumber: number; tenantName: string; fromStatus: string; toStatus: string; actorUserId: string; actorName: string; createdAt: string };
export type PlatformSubscriptionRow = { tenantId: string; tenantName: string; planCode: string; planNameAr: string; status: string; derivedStatus: string; trialEndsAt: string | null; currentPeriodEnd: string | null; monthlyPriceSar: number; productCount: number; maxProducts: number };
/** Honest derived status: an expired trial still stored as trialing is shown expired, never punished. */
export function deriveSubscriptionStatus(status: string, trialEndsAt: string | null, now = Date.now()): string { if (status === "trialing" && trialEndsAt && new Date(trialEndsAt).getTime() <= now) return "trial_expired"; return status; }
export type PlatformOrderItem = { id: string; productNameAr: string; productNameEn: string; quantity: number; unitPrice: number; lineTotal: number; selectedOptions: Array<{ type: "variant" | "modifier" | "note"; nameAr: string; nameEn: string; priceDelta: number }> };
export type PlatformOrder = { id: string; orderNumber: number; tenantId: string; restaurantName: string; branchName: string; status: OrderStatus; source: string; customerName: string; customerPhone: string; customerEmail: string; notes: string; currency: string; subtotal: number; total: number; itemCount: number; items: PlatformOrderItem[]; createdAt: string; updatedAt: string };
export type PlatformAnalytics = { visits: number; productViews: number; qrScans: number; whatsappClicks: number; orders: number; completedOrders: number };
export type PlatformCustomerNotification = { tenantId: string; tenantName: string; customerName: string; email: string; createdAt: string };
export type PlatformDashboard = { tenants: PlatformTenant[]; branches: PlatformBranch[]; members: PlatformMember[]; projects: PlatformProject[]; activity: PlatformActivity[]; subscriptions: PlatformSubscriptionRow[]; analytics: PlatformAnalytics; tenantCount: number; activeTenantCount: number; publishedTenantCount: number; branchCount: number; productCount: number; orderCount: number; openOrderCount: number; menuEventCount: number; activeSubscriptionCount: number; trialSubscriptionCount: number; expiredTrialCount: number };

async function assertPlatformAdmin(userId: string): Promise<FnResult<true>> { try { await requirePlatformAdmin(userId); return { ok: true, data: true }; } catch (error) { if (error instanceof Error && error.message === "PLATFORM_ADMIN_REQUIRED") return { ok: false, code: "forbidden", error: "هذه الصفحة مخصصة لمالك المنصة" }; console.error("platform admin authorization failed", error); return { ok: false, code: "unavailable", error: "تعذر التحقق من صلاحيات مالك المنصة" }; } }
function iso(value: unknown): string { const date = new Date(String(value ?? "")); return Number.isNaN(date.getTime()) ? new Date(0).toISOString() : date.toISOString(); }
function num(value: unknown): number { return Number(value ?? 0); }
function mapPlatformOrder(row: Record<string, unknown>): PlatformOrder { const rawItems = Array.isArray(row.items) ? row.items : []; return { id: String(row.id), orderNumber: num(row.order_number), tenantId: String(row.tenant_id), restaurantName: String(row.restaurant_name ?? ""), branchName: String(row.branch_name ?? "كل الفروع"), status: row.status as OrderStatus, source: String(row.source ?? "web"), customerName: String(row.customer_name ?? ""), customerPhone: String(row.customer_phone ?? ""), customerEmail: String(row.customer_email ?? ""), notes: String(row.notes ?? ""), currency: String(row.currency ?? "SAR"), subtotal: num(row.subtotal), total: num(row.total), itemCount: num(row.item_count), items: rawItems.map((item) => { const value = item as Record<string, unknown>; const selectedOptions = Array.isArray(value.selected_options) ? value.selected_options : []; return { id: String(value.id), productNameAr: String(value.product_name_ar ?? ""), productNameEn: String(value.product_name_en ?? ""), quantity: num(value.quantity), unitPrice: num(value.unit_price), lineTotal: num(value.line_total), selectedOptions: selectedOptions.flatMap((option): PlatformOrderItem["selectedOptions"] => { if (!option || typeof option !== "object") return []; const x = option as Record<string, unknown>; const type = x.type === "variant" || x.type === "modifier" || x.type === "note" ? x.type : null; return type ? [{ type, nameAr: String(x.nameAr ?? ""), nameEn: String(x.nameEn ?? ""), priceDelta: num(x.priceDelta) }] : []; }) }; }), createdAt: iso(row.created_at), updatedAt: iso(row.updated_at ?? row.created_at) }; }
async function getPlatformOrderDetail(sql: Awaited<ReturnType<typeof getSql>>, orderId: string) { const rows = await sql<Record<string, unknown>>`select o.*, t.name_ar as restaurant_name, coalesce(b.name_ar, 'كل الفروع') as branch_name, (select count(*) from order_items oi where oi.order_id = o.id) as item_count, coalesce((select jsonb_agg(jsonb_build_object('id', oi.id, 'product_name_ar', oi.product_name_ar, 'product_name_en', oi.product_name_en, 'quantity', oi.quantity, 'unit_price', oi.unit_price, 'line_total', oi.line_total, 'selected_options', oi.selected_options) order by oi.created_at) from order_items oi where oi.order_id = o.id), '[]'::jsonb) as items from orders o join tenants t on t.id = o.tenant_id left join branches b on b.id = o.branch_id where o.id = ${orderId} and o.archived_at is null limit 1`; return rows[0] ? mapPlatformOrder(rows[0]) : null; }

export const getPlatformDashboard = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(async ({ context }): Promise<FnResult<PlatformDashboard>> => {
  const permission = await assertPlatformAdmin(context.userId); if (!permission.ok) return permission;
  try {
    const sql = await getSql();
    const [tenants, branches, members, projects, activity, counts, analytics, subscriptions] = await Promise.all([
      sql<Record<string, unknown>>`with
        branch_counts as (
          select tenant_id, count(*)::int as branch_count
          from branches
          group by tenant_id
        ),
        product_counts as (
          select tenant_id, count(*)::int as product_count
          from products
          group by tenant_id
        ),
        order_counts as (
          select tenant_id, count(*)::int as order_count
          from orders
          where archived_at is null
          group by tenant_id
        ),
        member_counts as (
          select tenant_id, count(*)::int as member_count
          from tenant_members
          group by tenant_id
        ),
        plan_codes as (
          select ts.tenant_id, sp.code
          from tenant_subscriptions ts
          join subscription_plans sp on sp.id = ts.plan_id
        )
        select
          t.id,
          t.owner_user_id,
          coalesce(u.name, '') as owner_name,
          coalesce(u.email, '') as owner_email,
          t.slug,
          t.name_ar,
          t.name_en,
          t.city,
          t.country,
          t.is_published,
          t.is_active,
          t.created_at,
          coalesce(bc.branch_count, 0) as branch_count,
          coalesce(pc.product_count, 0) as product_count,
          coalesce(oc.order_count, 0) as order_count,
          coalesce(mc.member_count, 0) as member_count,
          coalesce(pl.code, 'free') as plan_code
        from tenants t
        left join "user" u on u.id = t.owner_user_id
        left join branch_counts bc on bc.tenant_id = t.id
        left join product_counts pc on pc.tenant_id = t.id
        left join order_counts oc on oc.tenant_id = t.id
        left join member_counts mc on mc.tenant_id = t.id
        left join plan_codes pl on pl.tenant_id = t.id
        order by t.created_at desc
        limit 500`,
      sql<Record<string, unknown>>`select b.id, b.tenant_id, t.name_ar as tenant_name, b.name_ar, b.name_en, coalesce(t.city, '') as city, coalesce(b.phone, '') as phone, b.is_active from branches b join tenants t on t.id = b.tenant_id order by t.created_at desc, b.created_at desc limit 1000`,
      sql<Record<string, unknown>>`select tm.tenant_id, t.name_ar as tenant_name, tm.user_id, coalesce(u.name, '') as name, coalesce(u.email, '') as email, tm.role, tm.created_at from tenant_members tm join tenants t on t.id = tm.tenant_id left join "user" u on u.id = tm.user_id order by tm.created_at desc limit 1000`,
      sql<Record<string, unknown>>`select id, coalesce(tenant_id::text, '') as tenant_id, coalesce(name_ar, '') as business_name, status, coalesce(contact_name, '') as contact_name, coalesce(contact_phone, '') as contact_phone, coalesce(city, '') as city, created_at from public.website_projects order by created_at desc limit 100`.catch(() => [] as Record<string, unknown>[]),
      sql<Record<string, unknown>>`select e.id, e.order_id, o.order_number, t.name_ar as tenant_name, coalesce(e.from_status, '') as from_status, e.to_status, coalesce(e.actor_user_id, '') as actor_user_id, coalesce(au.name, '') as actor_name, e.created_at from order_status_events e join orders o on o.id = e.order_id join tenants t on t.id = o.tenant_id left join "user" au on au.id = e.actor_user_id where o.archived_at is null order by e.created_at desc limit 100`,
      sql<Record<string, number>>`select (select count(*)::int from tenants) as tenant_count, (select count(*)::int from tenants where is_active) as active_tenant_count, (select count(*)::int from tenants where is_published) as published_tenant_count, (select count(*)::int from branches) as branch_count, (select count(*)::int from products) as product_count, (select count(*)::int from orders where archived_at is null) as order_count, (select count(*)::int from orders where archived_at is null and status in ('new','confirmed','preparing','ready')) as open_order_count, (select count(*)::int from menu_events) as menu_event_count, (select count(*)::int from tenant_subscriptions where status = 'active') as active_subscription_count, (select count(*)::int from tenant_subscriptions where status = 'trialing' and (trial_ends_at is null or trial_ends_at > now())) as trial_subscription_count, (select count(*)::int from tenant_subscriptions where status = 'trialing' and trial_ends_at is not null and trial_ends_at <= now()) as expired_trial_count`,
      sql<Record<string, number>>`select (select count(*)::int from menu_events where event_type = 'visit') as visits, (select count(*)::int from menu_events where event_type = 'product_view') as product_views, (select count(*)::int from menu_events where event_type = 'qr_scan') as qr_scans, (select count(*)::int from menu_events where event_type = 'whatsapp') as whatsapp_clicks, (select count(*)::int from orders where archived_at is null) as orders, (select count(*)::int from orders where archived_at is null and status = 'completed') as completed_orders`,
      sql<Record<string, unknown>>`select t.id as tenant_id, coalesce(t.name_ar, t.name_en, '') as tenant_name, coalesce(sp.code, 'free') as plan_code, coalesce(sp.name_ar, 'مجاني') as plan_name_ar, coalesce(ts.status, 'active') as status, ts.trial_ends_at, ts.current_period_end, coalesce(sp.monthly_price_sar, 0) as monthly_price_sar, coalesce(sp.max_products, 0) as max_products, coalesce(pc.product_count, 0) as product_count from tenants t left join tenant_subscriptions ts on ts.tenant_id = t.id left join subscription_plans sp on sp.id = ts.plan_id left join (select tenant_id, count(*)::int as product_count from products group by tenant_id) pc on pc.tenant_id = t.id order by t.created_at desc limit 500`,
    ]);
    const c = counts[0] ?? {}; const a = analytics[0] ?? {};
    return { ok: true, data: { tenants: tenants.map((t) => ({ id: String(t.id), ownerUserId: String(t.owner_user_id), ownerName: String(t.owner_name ?? ''), ownerEmail: String(t.owner_email ?? ''), slug: String(t.slug), nameAr: String(t.name_ar ?? ''), nameEn: String(t.name_en ?? ''), city: String(t.city ?? ''), country: String(t.country ?? ''), isPublished: Boolean(t.is_published), isActive: Boolean(t.is_active), createdAt: iso(t.created_at), branchCount: num(t.branch_count), productCount: num(t.product_count), orderCount: num(t.order_count), memberCount: num(t.member_count), planCode: String(t.plan_code ?? 'free') })), branches: branches.map((b) => ({ id: String(b.id), tenantId: String(b.tenant_id), tenantName: String(b.tenant_name ?? ''), nameAr: String(b.name_ar ?? ''), nameEn: String(b.name_en ?? ''), city: String(b.city ?? ''), phone: String(b.phone ?? ''), isActive: Boolean(b.is_active) })), members: members.map((m) => ({ tenantId: String(m.tenant_id), tenantName: String(m.tenant_name ?? ''), userId: String(m.user_id), name: String(m.name ?? ''), email: String(m.email ?? ''), role: String(m.role ?? ''), createdAt: iso(m.created_at) })), projects: projects.map((p) => ({ id: String(p.id), tenantId: String(p.tenant_id ?? ''), businessName: String(p.business_name ?? ''), status: String(p.status ?? ''), contactName: String(p.contact_name ?? ''), contactPhone: String(p.contact_phone ?? ''), city: String(p.city ?? ''), createdAt: iso(p.created_at) })), activity: activity.map((e) => ({ id: String(e.id), orderId: String(e.order_id), orderNumber: num(e.order_number), tenantName: String(e.tenant_name ?? ''), fromStatus: String(e.from_status ?? ''), toStatus: String(e.to_status ?? ''), actorUserId: String(e.actor_user_id ?? ''), actorName: String(e.actor_name ?? ''), createdAt: iso(e.created_at) })), analytics: { visits: num(a.visits), productViews: num(a.product_views), qrScans: num(a.qr_scans), whatsappClicks: num(a.whatsapp_clicks), orders: num(a.orders), completedOrders: num(a.completed_orders) }, tenantCount: num(c.tenant_count), activeTenantCount: num(c.active_tenant_count), publishedTenantCount: num(c.published_tenant_count), branchCount: num(c.branch_count), productCount: num(c.product_count), orderCount: num(c.order_count), openOrderCount: num(c.open_order_count), menuEventCount: num(c.menu_event_count), activeSubscriptionCount: num(c.active_subscription_count), trialSubscriptionCount: num(c.trial_subscription_count), expiredTrialCount: num(c.expired_trial_count), subscriptions: subscriptions.map((r) => { const trialEndsAt = r.trial_ends_at ? iso(r.trial_ends_at) : null; const status = String(r.status ?? 'active'); return { tenantId: String(r.tenant_id), tenantName: String(r.tenant_name ?? ''), planCode: String(r.plan_code ?? 'free'), planNameAr: String(r.plan_name_ar ?? ''), status, derivedStatus: deriveSubscriptionStatus(status, trialEndsAt), trialEndsAt, currentPeriodEnd: r.current_period_end ? iso(r.current_period_end) : null, monthlyPriceSar: num(r.monthly_price_sar), productCount: num(r.product_count), maxProducts: num(r.max_products) }; }) } };
  } catch (error) { console.error("getPlatformDashboard failed", error); return { ok: false, code: "unavailable", error: "تعذر تحميل بيانات منصة Menuun" }; }
});

export const getPlatformCustomerNotifications = createServerFn({ method: "GET" }).middleware([authMiddleware]).validator(z.object({ since: z.string().datetime().optional() })).handler(async ({ context, data }): Promise<FnResult<{ recent: PlatformCustomerNotification[]; newCustomers: PlatformCustomerNotification[] }>> => {
  const permission = await assertPlatformAdmin(context.userId); if (!permission.ok) return permission;
  try {
    const sql = await getSql();
    const recentRows = await sql<Record<string, unknown>>`select t.id as tenant_id, t.name_ar as tenant_name, coalesce(u.name, '') as customer_name, coalesce(u.email, '') as email, t.created_at from tenants t left join "user" u on u.id = t.owner_user_id order by t.created_at desc limit 20`;
    const newRows = data.since
      ? await sql<Record<string, unknown>>`select t.id as tenant_id, t.name_ar as tenant_name, coalesce(u.name, '') as customer_name, coalesce(u.email, '') as email, t.created_at from tenants t left join "user" u on u.id = t.owner_user_id where t.created_at > ${data.since} order by t.created_at desc limit 100`
      : [];
    const recent = recentRows.map((row) => ({ tenantId: String(row.tenant_id), tenantName: String(row.tenant_name ?? ""), customerName: String(row.customer_name ?? ""), email: String(row.email ?? ""), createdAt: iso(row.created_at) }));
    const newCustomers = newRows.map((row) => ({ tenantId: String(row.tenant_id), tenantName: String(row.tenant_name ?? ""), customerName: String(row.customer_name ?? ""), email: String(row.email ?? ""), createdAt: iso(row.created_at) }));

    return { ok: true, data: { recent, newCustomers } };
  } catch (error) {
    console.error("getPlatformCustomerNotifications failed", error);
    return { ok: false, code: "unavailable", error: "تعذر تحميل إشعارات العملاء الجدد" };
  }
});

const orderStatusSchema = z.enum(["new", "confirmed", "preparing", "ready", "completed", "cancelled"] as const);
export const getPlatformOrders = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(z.object({ status: orderStatusSchema.optional(), q: z.string().trim().max(120).optional() }))
  .handler(async ({ context, data }): Promise<FnResult<PlatformOrder[]>> => {
    const permission = await assertPlatformAdmin(context.userId);
    if (!permission.ok) return permission;
    try {
      const sql = await getSql();
      const q = data.q ? `%${data.q.toLowerCase()}%` : null;
      const rows = await sql<Record<string, unknown>>`
        with filtered as (
          select
            o.*,
            t.name_ar as restaurant_name,
            coalesce(b.name_ar, 'كل الفروع') as branch_name
          from orders o
          join tenants t on t.id = o.tenant_id
          left join branches b on b.id = o.branch_id
          where o.archived_at is null
            and (${data.status ?? null}::text is null or o.status = ${data.status ?? null})
            and (
              ${q}::text is null
              or lower(t.name_ar) like ${q}
              or lower(coalesce(t.name_en,'')) like ${q}
              or lower(coalesce(b.name_ar,'')) like ${q}
              or o.customer_phone like ${q}
              or lower(o.customer_name) like ${q}
              or cast(o.order_number as text) like ${q}
            )
        ),
        page_orders as (
          select *
          from filtered
          order by created_at desc, id desc
          limit 200
        ),
        item_agg as (
          select
            oi.order_id,
            count(*)::int as item_count,
            coalesce(
              jsonb_agg(
                jsonb_build_object(
                  'id', oi.id,
                  'product_name_ar', oi.product_name_ar,
                  'product_name_en', oi.product_name_en,
                  'quantity', oi.quantity,
                  'unit_price', oi.unit_price,
                  'line_total', oi.line_total,
                  'selected_options', oi.selected_options
                ) order by oi.created_at
              ),
              '[]'::jsonb
            ) as items
          from order_items oi
          join page_orders p on p.id = oi.order_id
          group by oi.order_id
        )
        select
          to_jsonb(p) || jsonb_build_object(
            'item_count', coalesce(a.item_count, 0),
            'items', coalesce(a.items, '[]'::jsonb)
          ) as row
        from page_orders p
        left join item_agg a on a.order_id = p.id
        order by p.created_at desc, p.id desc
      `;
      return { ok: true, data: rows.map((row) => mapPlatformOrder(row.row as Record<string, unknown>)) };
    } catch (error) {
      console.error("getPlatformOrders failed", error);
      return { ok: false, code: "unavailable", error: "تعذر تحميل طلبات المنصة" };
    }
  });
export const updatePlatformOrderStatus = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator(z.object({ id: z.string().min(1).max(100), status: orderStatusSchema })).handler(async ({ context, data }): Promise<FnResult<PlatformOrder>> => { const permission = await assertPlatformAdmin(context.userId); if (!permission.ok) return permission; try { const sql = await getSql(); const current = await sql<{ status: OrderStatus }>`select status from orders where id = ${data.id} and archived_at is null limit 1`; if (!current[0]) return { ok: false, code: "not_found", error: "الطلب غير موجود" }; const fromStatus = current[0].status; const transitionError = getOrderStatusTransitionError(fromStatus, data.status); if (transitionError) return transitionError; const rows = await sql<Record<string, unknown>>`
      with locked as (
        select status as from_status
        from orders
        where id = ${data.id} and archived_at is null
        for update
      ),
      updated as (
        update orders o
        set status = ${data.status}, updated_at = now()
        from locked
        where o.id = ${data.id}
          and o.archived_at is null
          and o.status = locked.from_status
        returning o.*, locked.from_status
      ),
      audit as (
        insert into order_status_events (id, order_id, from_status, to_status, actor_user_id)
        select ${crypto.randomUUID()}, id, from_status, status, ${context.userId}
        from updated
        where from_status <> status
        returning id
      )
      select * from updated
    `; if (!rows[0]) return { ok: false, code: "conflict", error: "تغيّرت حالة الطلب أثناء التحديث. أعد المحاولة." }; const detail = await getPlatformOrderDetail(sql, data.id); return detail ? { ok: true, data: detail } : { ok: false, code: "not_found", error: "الطلب غير موجود" }; } catch (error) { if (error instanceof Error && /invalid order status transition/i.test(error.message)) return { ok: false, code: "invalid", error: "لا يمكن نقل الطلب إلى الحالة المطلوبة من حالته الحالية." }; console.error("updatePlatformOrderStatus failed", error); return { ok: false, code: "unavailable", error: "تعذر تحديث حالة الطلب" }; } });
export const archivePlatformOrder = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator(z.object({ id: z.string().min(1).max(100) })).handler(async ({ context, data }): Promise<FnResult<{ id: string; archivedAt: string }>> => { const permission = await assertPlatformAdmin(context.userId); if (!permission.ok) return permission; try { const sql = await getSql(); const rows = await sql<{ id: string; archived_at: string }>`update orders set archived_at = now(), updated_at = now() where id = ${data.id} and archived_at is null returning id, archived_at`; if (!rows[0]) return { ok: false, code: "not_found", error: "الطلب غير موجود أو تمت أرشفته مسبقًا" }; return { ok: true, data: { id: String(rows[0].id), archivedAt: iso(rows[0].archived_at) } }; } catch (error) { console.error("archivePlatformOrder failed", error); return { ok: false, code: "unavailable", error: "تعذر إزالة الطلب من لوحة التشغيل" }; } });
export const updatePlatformTenantStatus = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator(z.object({ tenantId: z.string().min(1).max(128), isActive: z.boolean() })).handler(async ({ context, data }): Promise<FnResult<{ id: string; isActive: boolean }>> => { const permission = await assertPlatformAdmin(context.userId); if (!permission.ok) return permission; try { const sql = await getSql(); const rows = await sql<{ id: string; is_active: boolean }>`update tenants set is_active = ${data.isActive}, updated_at = now() where id = ${data.tenantId} returning id, is_active`; if (!rows[0]) return { ok: false, code: "not_found", error: "المطعم غير موجود" }; return { ok: true, data: { id: String(rows[0].id), isActive: Boolean(rows[0].is_active) } }; } catch (error) { console.error("updatePlatformTenantStatus failed", error); return { ok: false, code: "unavailable", error: "تعذر تحديث حالة المطعم" }; } });

export type PlatformActivationRow = {
  userId: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  tenantId: string | null;
  restaurantName: string;
  slug: string;
  stage: ActivationStage;
  productCount: number;
  isPublished: boolean;
  registeredAt: string;
  lastActivityAt: string;
};

/**
 * Activation follow-up inbox: every account that has not reached a
 * published menu, including registrants with no tenant yet (invisible
 * in the tenant list). Platform-admin gated like the rest of this
 * module; contact details never leave this surface and are not logged.
 * Last activity is the greatest of user/tenant/product/session
 * updated timestamps — an approximation, not a login audit trail.
 */
export const getPlatformActivationInbox = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(async ({ context }): Promise<FnResult<PlatformActivationRow[]>> => {
  const permission = await assertPlatformAdmin(context.userId); if (!permission.ok) return permission;
  try {
    const sql = await getSql();
    const rows = await sql<Record<string, unknown>>`
      select
        u."id" as user_id,
        coalesce(u."name", '') as owner_name,
        coalesce(u."email", '') as owner_email,
        coalesce(nullif(u."phoneNumber", ''), (select b.phone from branches b where b.tenant_id = t.id and coalesce(b.phone, '') <> '' order by b.created_at asc limit 1), '') as owner_phone,
        u."createdAt" as registered_at,
        t.id as tenant_id,
        coalesce(t.name_ar, '') as restaurant_name,
        coalesce(t.slug, '') as slug,
        coalesce(t.is_published, false) as is_published,
        coalesce(pc.product_count, 0) as product_count,
        greatest(
          u."updatedAt",
          coalesce(t.updated_at, u."updatedAt"),
          coalesce(pc.last_product_at, u."updatedAt"),
          coalesce(sess.last_session_at, u."updatedAt")
        ) as last_activity_at
      from "user" u
      left join tenants t on t.owner_user_id = u."id"
      left join (
        select tenant_id, count(*)::int as product_count, max(updated_at) as last_product_at
        from products group by tenant_id
      ) pc on pc.tenant_id = t.id
      left join (
        select "userId" as user_id, max("updatedAt") as last_session_at
        from "session" group by "userId"
      ) sess on sess.user_id = u."id"
      where coalesce(u."banned", false) = false
        and not menu_v3.is_platform_admin(u."id")
        and (
          t.id is not null
          or not exists (select 1 from tenant_members tm where tm.user_id = u."id")
        )
      order by last_activity_at asc
      limit 1000`;
    return {
      ok: true,
      data: rows.map((row) => {
        const productCount = num(row.product_count);
        const isPublished = Boolean(row.is_published);
        return {
          userId: String(row.user_id),
          ownerName: String(row.owner_name ?? ""),
          ownerEmail: String(row.owner_email ?? ""),
          ownerPhone: String(row.owner_phone ?? ""),
          tenantId: row.tenant_id ? String(row.tenant_id) : null,
          restaurantName: String(row.restaurant_name ?? ""),
          slug: String(row.slug ?? ""),
          stage: deriveActivationStage({ hasTenant: Boolean(row.tenant_id), productCount, isPublished }),
          productCount,
          isPublished,
          registeredAt: iso(row.registered_at),
          lastActivityAt: iso(row.last_activity_at),
        };
      }),
    };
  } catch (error) { console.error("getPlatformActivationInbox failed", error); return { ok: false, code: "unavailable", error: "تعذر تحميل صندوق متابعة التفعيل" }; }
});

/**
 * Server-side "contacted" marks for the activation inbox. Backed by
 * menu_v3.activation_contact_marks (additive migration, owner-applied).
 * Until that migration is applied these return ok:false and the UI
 * keeps its localStorage fallback — the surface never breaks.
 */
export const getActivationContactMarks = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(async ({ context }): Promise<FnResult<Record<string, string>>> => {
  const permission = await assertPlatformAdmin(context.userId); if (!permission.ok) return permission;
  try {
    const sql = await getSql();
    const rows = await sql<Record<string, unknown>>`select target_user_id, contacted_at from menu_v3.activation_contact_marks`;
    return { ok: true, data: Object.fromEntries(rows.map((r) => [String(r.target_user_id), iso(r.contacted_at)])) };
  } catch { return { ok: false, code: "unavailable", error: "علامات التواصل الخادمية غير مفعّلة بعد" }; }
});
export const setActivationContactMark = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator(z.object({ userId: z.string().min(1).max(128), contacted: z.boolean() })).handler(async ({ context, data }): Promise<FnResult<{ userId: string; contacted: boolean }>> => {
  const permission = await assertPlatformAdmin(context.userId); if (!permission.ok) return permission;
  try {
    const sql = await getSql();
    if (data.contacted) {
      await sql`insert into menu_v3.activation_contact_marks (target_user_id, contacted_by, contacted_at) values (${data.userId}, ${context.userId}, now()) on conflict (target_user_id) do update set contacted_by = excluded.contacted_by, contacted_at = now()`;
    } else {
      await sql`delete from menu_v3.activation_contact_marks where target_user_id = ${data.userId}`;
    }
    return { ok: true, data: { userId: data.userId, contacted: data.contacted } };
  } catch { return { ok: false, code: "unavailable", error: "علامات التواصل الخادمية غير مفعّلة بعد" }; }
});
