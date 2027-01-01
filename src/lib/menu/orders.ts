import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { authorizeMutation, resolveMemberRow } from "@/lib/auth/authorization.server";
import { maskCustomerContact } from "./support-core";
import { getSql } from "@/lib/db";
import { recordCompletedOrderGuest } from "./guest-relationships.server";
import { newId } from "@/lib/utils";
import type { FnResult } from "./types";

import {
  ORDER_STATUSES,
  getOrderStatusTransitionError,
  isOrderStatusTransitionAllowed,
  type OrderStatus,
} from "./order-lifecycle";

export { ORDER_STATUSES, getOrderStatusTransitionError, isOrderStatusTransitionAllowed };
export type { OrderStatus };

export type SelectedOrderOption = { type: "variant" | "modifier" | "note"; id: string; groupId?: string; nameAr: string; nameEn: string; priceDelta: number };
export type OrderItemDetail = { id: string; productId: string; productNameAr: string; productNameEn: string; quantity: number; unitPrice: number; lineTotal: number; selectedOptions: SelectedOrderOption[] };
export type AdminOrder = { id: string; orderNumber: number; tenantId: string; branchId: string | null; restaurantName: string; branchName: string; tableLabel: string | null; status: OrderStatus; source: string; customerName: string; customerPhone: string; customerEmail: string; notes: string; currency: string; subtotal: number; total: number; preparationDurationMinutes: number | null; estimatedReadyAt: string | null; itemCount: number; items: OrderItemDetail[]; createdAt: string; updatedAt: string; archivedAt: string | null };
export type OrdersDashboard = { total: number; newCount: number; activeCount: number; completedCount: number; cancelledCount: number; archivedCount: number; bulkArchivableCount: number; orders: AdminOrder[] };
export type OrdersView = "active" | "archived";

export { PREPARATION_DURATION_PRESETS, CUSTOM_PREPARATION_DURATION_MINUTES, validatePreparationDurationMinutes, type PreparationDurationPreset } from "./order-preparation";
import { validatePreparationDurationMinutes } from "./order-preparation";
import { orderSearchPattern, parseOrderNumberQuery } from "./order-search";
import { BULK_ARCHIVE_OLDER_THAN_DAYS, canArchiveOrder, canRestoreOrder } from "./order-archive";
export { BULK_ARCHIVE_DAY_OPTIONS, BULK_ARCHIVE_OLDER_THAN_DAYS, canArchiveOrder, canRestoreOrder, isTerminalOrderStatus, TERMINAL_ORDER_STATUSES } from "./order-archive";

async function getClientTenantIds(userId: string): Promise<string[]> {
  const sql = await getSql();
  const member = await resolveMemberRow(sql, userId);
  if (member?.support) return [member.tenant_id];
  const { readSupportCookie } = await import("./support.server");
  if (readSupportCookie()) return []; // invalid support session: fail closed
  const rows = await sql<{ id: string }>`
    select t.id
    from tenants t
    where t.owner_user_id = ${userId}
       or exists (
         select 1 from tenant_members tm
         where tm.tenant_id = t.id and tm.user_id = ${userId}
           and tm.is_active = true
           and tm.role in ('owner', 'admin')
       )
  `;
  return rows.map((row) => String(row.id));
}

async function assertOrderAccess(userId: string, orderId: string): Promise<FnResult<true>> {
  try {
    const sql = await getSql();
    const member = await resolveMemberRow(sql, userId);
    if (member?.support) {
      const rows = await sql<{ id: string }>`select id from orders where id = ${orderId} and tenant_id = ${member.tenant_id} limit 1`;
      return rows[0] ? { ok: true, data: true } : { ok: false, code: "forbidden", error: "لا تملك صلاحية هذا الطلب" };
    }
    const { readSupportCookie } = await import("./support.server");
    if (readSupportCookie()) return { ok: false, code: "forbidden", error: "انتهت جلسة الدعم أو أُلغيت" };
    const rows = await sql<{ id: string }>`
      select o.id
      from orders o
      where o.id = ${orderId}
        and (
          o.tenant_id in (select t.id from tenants t where t.owner_user_id = ${userId})
          or exists (select 1 from tenant_members tm where tm.tenant_id = o.tenant_id and tm.user_id = ${userId} and tm.is_active = true and tm.role in ('owner','admin'))
        )
      limit 1
    `;
    return rows[0] ? { ok: true, data: true } : { ok: false, code: "forbidden", error: "لا تملك صلاحية هذا الطلب" };
  } catch (error) {
    console.error("order access check failed", error);
    return { ok: false, code: "unavailable", error: "تعذر التحقق من صلاحية الطلب" };
  }
}
function mapItem(row: Record<string, unknown>): OrderItemDetail {
  const rawOptions = Array.isArray(row.selected_options) ? row.selected_options : [];
  return {
    id: String(row.id),
    productId: String(row.product_id ?? ""),
    productNameAr: String(row.product_name_ar ?? ""),
    productNameEn: String(row.product_name_en ?? ""),
    quantity: Number(row.quantity ?? 0),
    unitPrice: Number(row.unit_price ?? 0),
    lineTotal: Number(row.line_total ?? 0),
    selectedOptions: rawOptions.flatMap((item): SelectedOrderOption[] => {
      if (!item || typeof item !== "object") return [];
      const option = item as Record<string, unknown>;
      const type = option.type === "variant" ? "variant" : option.type === "modifier" ? "modifier" : option.type === "note" ? "note" : null;
      if (!type || typeof option.id !== "string") return [];
      return [{ type, id: option.id, ...(typeof option.groupId === "string" ? { groupId: option.groupId } : {}), nameAr: String(option.nameAr ?? ""), nameEn: String(option.nameEn ?? ""), priceDelta: Number(option.priceDelta ?? 0) }];
    }),
  };
}

function mapOrder(row: Record<string, unknown>, maskContacts = false): AdminOrder {
  const rawItems = Array.isArray(row.items) ? row.items : [];
  return { id: String(row.id), orderNumber: Number(row.order_number ?? 0), tenantId: String(row.tenant_id), branchId: row.branch_id == null ? null : String(row.branch_id), restaurantName: String(row.restaurant_name ?? ""), branchName: String(row.branch_name ?? ""), tableLabel: row.table_label == null ? null : String(row.table_label), status: row.status as OrderStatus, source: String(row.source ?? "web"), customerName: String(row.customer_name ?? ""), customerPhone: maskContacts ? maskCustomerContact(String(row.customer_phone ?? "")) : String(row.customer_phone ?? ""), customerEmail: maskContacts ? maskCustomerContact(String(row.customer_email ?? "")) : String(row.customer_email ?? ""), notes: String(row.notes ?? ""), currency: String(row.currency ?? "SAR"), subtotal: Number(row.subtotal ?? 0), total: Number(row.total ?? 0), preparationDurationMinutes: row.preparation_duration_minutes == null ? null : Number(row.preparation_duration_minutes), estimatedReadyAt: row.estimated_ready_at == null ? null : new Date(String(row.estimated_ready_at)).toISOString(), itemCount: Number(row.item_count ?? rawItems.length), items: rawItems.map((item) => mapItem(item as Record<string, unknown>)), createdAt: new Date(String(row.created_at)).toISOString(), updatedAt: new Date(String(row.updated_at ?? row.created_at)).toISOString(), archivedAt: row.archived_at == null ? null : new Date(String(row.archived_at)).toISOString() };
}

type SqlClient = Awaited<ReturnType<typeof getSql>>;
async function inSupportMode(): Promise<boolean> { const { readSupportCookie } = await import("./support.server"); return Boolean(readSupportCookie()); }

/** Full admin view of one order; item_count is the sum of quantities. */
async function fetchAdminOrder(sql: SqlClient, id: string, includeArchived = false, maskContacts = false): Promise<AdminOrder | null> {
  const rows = await sql<Record<string, unknown>>`
    select o.*, t.name_ar as restaurant_name, coalesce(b.name_ar, 'كل الفروع') as branch_name, rt.label as table_label,
      (select coalesce(sum(oi.quantity), 0) from order_items oi where oi.order_id = o.id) as item_count,
      coalesce((select jsonb_agg(jsonb_build_object('id', oi.id, 'product_id', oi.product_id, 'product_name_ar', oi.product_name_ar, 'product_name_en', oi.product_name_en, 'quantity', oi.quantity, 'unit_price', oi.unit_price, 'line_total', oi.line_total, 'selected_options', oi.selected_options) order by oi.created_at) from order_items oi where oi.order_id = o.id), '[]'::jsonb) as items
    from orders o join tenants t on t.id = o.tenant_id left join branches b on b.id = o.branch_id
    left join restaurant_tables rt on rt.id = o.table_id and rt.tenant_id = o.tenant_id and rt.branch_id = o.branch_id
    where o.id = ${id} and (${includeArchived}::boolean or o.archived_at is null) limit 1
  `;
  return rows[0] ? mapOrder(rows[0], maskContacts) : null;
}

export const getOrdersDashboard = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(z.object({ status: z.enum(ORDER_STATUSES).optional(), q: z.string().trim().max(120).optional(), view: z.enum(["active", "archived"]).optional() }))
  .handler(async ({ context, data }): Promise<FnResult<OrdersDashboard>> => {
    try {
      const sql = await getSql();
      const tenantIds = await getClientTenantIds(context.userId);
      if (!tenantIds.length) return { ok: true, data: { total: 0, newCount: 0, activeCount: 0, completedCount: 0, cancelledCount: 0, archivedCount: 0, bulkArchivableCount: 0, orders: [] } };
      const archivedView = data.view === "archived";
      const maskContacts = await inSupportMode();
      const q = data.q ? orderSearchPattern(data.q) : null;
      const orderNumber = data.q ? parseOrderNumberQuery(data.q) : null;
      const rows = await sql<Record<string, unknown>>`
        with scope as (select unnest(${tenantIds}::text[]) as tenant_id),
        filtered as (
          select o.*, t.name_ar as restaurant_name, coalesce(b.name_ar, 'كل الفروع') as branch_name, rt.label as table_label
          from orders o
          join scope s on s.tenant_id = o.tenant_id
          join tenants t on t.id = o.tenant_id
          left join branches b on b.id = o.branch_id
          left join restaurant_tables rt on rt.id = o.table_id and rt.tenant_id = o.tenant_id and rt.branch_id = o.branch_id
          where ((${archivedView}::boolean and o.archived_at is not null) or (not ${archivedView}::boolean and o.archived_at is null))
            and (${data.status ?? null}::text is null or o.status = ${data.status ?? null})
            and (${q}::text is null or lower(t.name_ar) like ${q} escape '\' or lower(coalesce(t.name_en,'')) like ${q} escape '\' or lower(coalesce(b.name_ar,'')) like ${q} escape '\' or (not ${maskContacts}::boolean and o.customer_phone like ${q} escape '\') or lower(o.customer_name) like ${q} escape '\' or (${orderNumber}::text is not null and o.order_number::text = ${orderNumber}))
        ),
        page_orders as (
          select * from filtered
          order by
            case when ${archivedView}::boolean then archived_at end desc nulls last,
            case when status = 'new' then 0 when status in ('confirmed', 'preparing', 'ready') then 1 else 2 end,
            case when status = 'new' then created_at end asc,
            case when status in ('confirmed', 'preparing', 'ready') then estimated_ready_at end asc nulls last,
            case when status in ('confirmed', 'preparing', 'ready') then created_at end asc,
            case when status in ('completed', 'cancelled') then created_at end desc,
            id desc
          limit 100
        ),
        item_agg as (
          select
            oi.order_id,
            coalesce(sum(oi.quantity), 0)::int as item_count,
            coalesce(
              jsonb_agg(
                jsonb_build_object(
                  'id', oi.id,
                  'product_id', oi.product_id,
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
        ),
        summary as (
          select
            count(*) filter (where o.archived_at is null)::int as total,
            count(*) filter (where o.archived_at is null and o.status = 'new')::int as new_count,
            count(*) filter (where o.archived_at is null and o.status in ('confirmed','preparing','ready'))::int as active_count,
            count(*) filter (where o.archived_at is null and o.status = 'completed')::int as completed_count,
            count(*) filter (where o.archived_at is null and o.status = 'cancelled')::int as cancelled_count,
            count(*) filter (where o.archived_at is not null)::int as archived_count,
            count(*) filter (where o.archived_at is null and o.status in ('completed','cancelled') and o.created_at < clock_timestamp() - (${BULK_ARCHIVE_OLDER_THAN_DAYS} * interval '1 day'))::int as bulk_archivable_count
          from orders o
          join scope s on s.tenant_id = o.tenant_id
        )
        select
          summary.total,
          summary.new_count,
          summary.active_count,
          summary.completed_count,
          summary.cancelled_count,
          summary.archived_count,
          summary.bulk_archivable_count,
          coalesce(
            (
              select jsonb_agg(
                to_jsonb(p) || jsonb_build_object(
                  'item_count', coalesce(a.item_count, 0),
                  'items', coalesce(a.items, '[]'::jsonb)
                )
                order by
                  case when ${archivedView}::boolean then p.archived_at end desc nulls last,
                  case when p.status = 'new' then 0 when p.status in ('confirmed', 'preparing', 'ready') then 1 else 2 end,
                  case when p.status = 'new' then p.created_at end asc,
                  case when p.status in ('confirmed', 'preparing', 'ready') then p.estimated_ready_at end asc nulls last,
                  case when p.status in ('confirmed', 'preparing', 'ready') then p.created_at end asc,
                  case when p.status in ('completed', 'cancelled') then p.created_at end desc,
                  p.id desc
              )
              from page_orders p
              left join item_agg a on a.order_id = p.id
            ),
            '[]'::jsonb
          ) as orders
        from summary      `;
      const row = rows[0];
      const orders = Array.isArray(row?.orders) ? row.orders.map((o) => mapOrder(o as Record<string, unknown>, maskContacts)) : [];
      return { ok: true, data: { total: Number(row?.total ?? 0), newCount: Number(row?.new_count ?? 0), activeCount: Number(row?.active_count ?? 0), completedCount: Number(row?.completed_count ?? 0), cancelledCount: Number(row?.cancelled_count ?? 0), archivedCount: Number(row?.archived_count ?? 0), bulkArchivableCount: Number(row?.bulk_archivable_count ?? 0), orders } };
    } catch (err) {
      console.error("getOrdersDashboard failed", err);
      return { ok: false, code: "unavailable", error: "تعذر تحميل الطلبات" };
    }
  });

export const updateOrderStatus = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({
    id: z.string().min(1).max(100),
    status: z.enum(ORDER_STATUSES),
    preparationDurationMinutes: z.unknown().optional(),
  }))
  .handler(async ({ context, data }): Promise<FnResult<AdminOrder>> => {
    const permission = await assertOrderAccess(context.userId, data.id);
    if (!permission.ok) return permission;
    try {
      const sql = await getSql();
      const currentRows = await sql<{ tenant_id: string; branch_id: string | null; status: OrderStatus }>`
        select tenant_id, branch_id, status
        from orders
        where id = ${data.id} and archived_at is null
        limit 1
      `;
      if (!currentRows[0]) return { ok: false, code: "not_found", error: "الطلب غير موجود" };
      const fromStatus = currentRows[0].status;
      const transitionError = getOrderStatusTransitionError(fromStatus, data.status);
      if (transitionError) return transitionError;

      // A request that would not change the persisted status is a read, not a
      // write: return the current order without authorizing a mutation, without
      // issuing an UPDATE and without recording an audit event.
      if (fromStatus === data.status) {
        const current = await fetchAdminOrder(sql, data.id, false, await inSupportMode());
        return current ? { ok: true, data: current } : { ok: false, code: "not_found", error: "الطلب غير موجود" };
      }

      // Authorization is required for every permitted state-changing transition.
      // Tenant and branch context is derived from the persisted order row; the
      // client never supplies tenant or branch identifiers.
      try {
        await authorizeMutation(context.userId, "orders.write", { tenantId: currentRows[0].tenant_id, ...(currentRows[0].branch_id ? { branchId: currentRows[0].branch_id } : {}) });
      } catch {
        return { ok: false, code: "forbidden", error: "لا تملك صلاحية تحديث حالة هذا الطلب." };
      }

      const isNewConfirmation = fromStatus === "new" && data.status === "confirmed";
      let duration: number | null = null;
      if (isNewConfirmation) {
        const validation = validatePreparationDurationMinutes(data.preparationDurationMinutes);
        if (!validation.ok) return validation;
        duration = validation.data;
      }

      const rows = await sql<Record<string, unknown>>`
        with locked as (
          select status as from_status, clock_timestamp() as confirmation_timestamp
          from orders
          where id = ${data.id} and archived_at is null
          for update
        ),
        updated as (
          update orders o
          set status = ${data.status},
              preparation_duration_minutes = case
                when locked.from_status = 'new' and ${data.status} = 'confirmed' then ${duration}
                else o.preparation_duration_minutes
              end,
              estimated_ready_at = case
                when locked.from_status = 'new' and ${data.status} = 'confirmed' then locked.confirmation_timestamp + (${duration} * interval '1 minute')
                else o.estimated_ready_at
              end,
              updated_at = locked.confirmation_timestamp
          from locked
          where o.id = ${data.id} and o.archived_at is null and o.status = locked.from_status
            and locked.from_status = ${fromStatus}
          returning o.*, locked.from_status
        ),
        audit as (
          insert into order_status_events (id, order_id, from_status, to_status, actor_user_id)
          select ${newId()}, id, from_status, status, ${context.userId}
          from updated
          where from_status <> status
          returning id
        )
        select * from updated
      `;
      if (!rows[0]) return { ok: false, code: "conflict", error: "تغيّر الطلب أثناء التحديث. أعد المحاولة." };
      if (data.status === "completed") {
        // Guest profile + loyalty stamp bookkeeping is best-effort: it must
        // never fail the status update the owner just made.
        try { await recordCompletedOrderGuest(sql, data.id); } catch (error) { console.error("recordCompletedOrderGuest failed", error); }
      }
      const detail = await fetchAdminOrder(sql, data.id, false, await inSupportMode());
      return detail ? { ok: true, data: detail } : { ok: false, code: "not_found", error: "The order does not exist." };
    } catch (err) {
      if (err instanceof Error && /invalid order status transition/i.test(err.message)) return { ok: false, code: "invalid", error: "لا يمكن نقل الطلب إلى الحالة المطلوبة من حالته الحالية." };
      console.error("updateOrderStatus failed", err);
      return { ok: false, code: "unavailable", error: "تعذر تحديث الطلب" };
    }
  });

/**
 * Extends the estimated ready time by 5 minutes for an order that is already
 * confirmed or being prepared. Only estimated_ready_at moves: the stored
 * preparation duration keeps the value chosen at confirmation (its DB check
 * caps it at 120). Tenant/branch scope comes from the persisted order row,
 * the row is locked, and the status/ETA guards are re-checked in the UPDATE
 * so a concurrent transition cannot be extended after the fact.
 */
export const extendOrderPreparation = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({
    id: z.string().min(1).max(100),
    minutes: z.literal(5),
  }))
  .handler(async ({ context, data }): Promise<FnResult<AdminOrder>> => {
    const permission = await assertOrderAccess(context.userId, data.id);
    if (!permission.ok) return permission;
    try {
      const sql = await getSql();
      const currentRows = await sql<{ tenant_id: string; branch_id: string | null; status: OrderStatus; estimated_ready_at: string | null }>`
        select tenant_id, branch_id, status, estimated_ready_at
        from orders
        where id = ${data.id} and archived_at is null
        limit 1
      `;
      if (!currentRows[0]) return { ok: false, code: "not_found", error: "الطلب غير موجود" };
      if (currentRows[0].status !== "confirmed" && currentRows[0].status !== "preparing") {
        return { ok: false, code: "invalid", error: "لا يمكن تمديد وقت التحضير إلا لطلب مؤكد أو قيد التحضير." };
      }
      if (!currentRows[0].estimated_ready_at) {
        return { ok: false, code: "invalid", error: "لا يوجد وقت جهوزية متوقع لهذا الطلب لتمديده." };
      }
      try {
        await authorizeMutation(context.userId, "orders.write", { tenantId: currentRows[0].tenant_id, ...(currentRows[0].branch_id ? { branchId: currentRows[0].branch_id } : {}) });
      } catch {
        return { ok: false, code: "forbidden", error: "لا تملك صلاحية تحديث حالة هذا الطلب." };
      }
      const rows = await sql<{ id: string }>`
        with locked as (
          select id, status, estimated_ready_at
          from orders
          where id = ${data.id} and archived_at is null
          for update
        )
        update orders o
        set estimated_ready_at = o.estimated_ready_at + (5 * interval '1 minute'),
            updated_at = clock_timestamp()
        from locked
        where o.id = locked.id
          and locked.status in ('confirmed', 'preparing')
          and locked.estimated_ready_at is not null
        returning o.id
      `;
      if (!rows[0]) return { ok: false, code: "conflict", error: "تغيّر الطلب أثناء التحديث. أعد المحاولة." };
      const detail = await fetchAdminOrder(sql, data.id, false, await inSupportMode());
      return detail ? { ok: true, data: detail } : { ok: false, code: "not_found", error: "الطلب غير موجود" };
    } catch (err) {
      console.error("extendOrderPreparation failed", err);
      return { ok: false, code: "unavailable", error: "تعذر تمديد وقت التحضير" };
    }
  });

type OrderArchiveRow = { tenant_id: string; branch_id: string | null; status: OrderStatus; archived_at: string | null; order_number: number };

async function fetchOrderArchiveRow(sql: SqlClient, id: string): Promise<OrderArchiveRow | null> {
  const rows = await sql<OrderArchiveRow>`
    select tenant_id, branch_id, status, archived_at, order_number
    from orders
    where id = ${id}
    limit 1
  `;
  return rows[0] ?? null;
}

async function authorizeOrderArchive(userId: string, row: OrderArchiveRow): Promise<FnResult<true>> {
  try {
    await authorizeMutation(userId, "orders.write", { tenantId: row.tenant_id, ...(row.branch_id ? { branchId: row.branch_id } : {}) });
    return { ok: true, data: true };
  } catch {
    return { ok: false, code: "forbidden", error: "لا تملك صلاحية أرشفة هذا الطلب. الأرشفة للمالك أو المدير فقط." };
  }
}

/**
 * Archives one finished order: sets archived_at so it leaves the
 * operational list, badges and notifications. The order row, items,
 * status events and analytics totals are untouched, and restoreOrder
 * reverses it. Live orders (new/confirmed/preparing/ready) are refused
 * here and again in the UPDATE predicate.
 */
export const archiveOrder = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ id: z.string().min(1).max(100) }))
  .handler(async ({ context, data }): Promise<FnResult<{ id: string; orderNumber: number; archivedAt: string }>> => {
    const permission = await assertOrderAccess(context.userId, data.id);
    if (!permission.ok) return permission;
    try {
      const sql = await getSql();
      const row = await fetchOrderArchiveRow(sql, data.id);
      if (!row) return { ok: false, code: "not_found", error: "الطلب غير موجود" };
      if (row.archived_at != null) return { ok: false, code: "invalid", error: "هذا الطلب مؤرشف مسبقاً." };
      if (!canArchiveOrder({ status: row.status, archivedAt: row.archived_at })) {
        return { ok: false, code: "invalid", error: "لا يمكن أرشفة طلب حي. الأرشفة للطلبات المكتملة أو الملغاة فقط." };
      }
      const authorized = await authorizeOrderArchive(context.userId, row);
      if (!authorized.ok) return authorized;
      const rows = await sql<{ id: string; order_number: number; archived_at: string }>`
        update orders
        set archived_at = clock_timestamp(), updated_at = clock_timestamp()
        where id = ${data.id}
          and archived_at is null
          and status in ('completed', 'cancelled')
        returning id, order_number, archived_at
      `;
      if (!rows[0]) return { ok: false, code: "conflict", error: "تغيّر الطلب أثناء الأرشفة. أعد المحاولة." };
      return { ok: true, data: { id: String(rows[0].id), orderNumber: Number(rows[0].order_number), archivedAt: new Date(String(rows[0].archived_at)).toISOString() } };
    } catch (err) {
      console.error("archiveOrder failed", err);
      return { ok: false, code: "unavailable", error: "تعذر أرشفة الطلب" };
    }
  });

/**
 * Restores an archived order to the operational list. Allowed for any
 * archived status (including a live order archived by platform
 * operations) because returning it to view is the safe recovery path.
 */
export const restoreOrder = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ id: z.string().min(1).max(100) }))
  .handler(async ({ context, data }): Promise<FnResult<AdminOrder>> => {
    const permission = await assertOrderAccess(context.userId, data.id);
    if (!permission.ok) return permission;
    try {
      const sql = await getSql();
      const row = await fetchOrderArchiveRow(sql, data.id);
      if (!row) return { ok: false, code: "not_found", error: "الطلب غير موجود" };
      if (!canRestoreOrder({ archivedAt: row.archived_at })) {
        return { ok: false, code: "invalid", error: "هذا الطلب غير مؤرشف." };
      }
      const authorized = await authorizeOrderArchive(context.userId, row);
      if (!authorized.ok) return authorized;
      const rows = await sql<{ id: string }>`
        update orders
        set archived_at = null, updated_at = clock_timestamp()
        where id = ${data.id}
          and archived_at is not null
        returning id
      `;
      if (!rows[0]) return { ok: false, code: "conflict", error: "تغيّر الطلب أثناء الاسترجاع. أعد المحاولة." };
      const detail = await fetchAdminOrder(sql, data.id, false, await inSupportMode());
      return detail ? { ok: true, data: detail } : { ok: false, code: "not_found", error: "الطلب غير موجود" };
    } catch (err) {
      console.error("restoreOrder failed", err);
      return { ok: false, code: "unavailable", error: "تعذر استرجاع الطلب" };
    }
  });

/**
 * Bulk-archives finished orders older than the chosen age across every
 * tenant the caller owns/manages. Each tenant is authorized separately
 * (orders.write = owner/admin); tenants without permission are skipped,
 * and live orders are excluded by the status predicate.
 */
export const archiveTerminalOrders = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ olderThanDays: z.union([z.literal(30), z.literal(90)]) }))
  .handler(async ({ context, data }): Promise<FnResult<{ archivedCount: number; olderThanDays: number }>> => {
    try {
      const sql = await getSql();
      const tenantIds = await getClientTenantIds(context.userId);
      if (!tenantIds.length) return { ok: false, code: "forbidden", error: "لا تملك صلاحية أرشفة الطلبات. الأرشفة للمالك أو المدير فقط." };
      const authorizedTenantIds: string[] = [];
      for (const tenantId of tenantIds) {
        try {
          await authorizeMutation(context.userId, "orders.write", { tenantId });
          authorizedTenantIds.push(tenantId);
        } catch {
          // Skip tenants where the caller is not owner/admin.
        }
      }
      if (!authorizedTenantIds.length) return { ok: false, code: "forbidden", error: "لا تملك صلاحية أرشفة الطلبات. الأرشفة للمالك أو المدير فقط." };
      const rows = await sql<{ id: string }>`
        update orders
        set archived_at = clock_timestamp(), updated_at = clock_timestamp()
        where tenant_id = any(${authorizedTenantIds}::text[])
          and archived_at is null
          and status in ('completed', 'cancelled')
          and created_at < clock_timestamp() - (${data.olderThanDays} * interval '1 day')
        returning id
      `;
      return { ok: true, data: { archivedCount: rows.length, olderThanDays: data.olderThanDays } };
    } catch (err) {
      console.error("archiveTerminalOrders failed", err);
      return { ok: false, code: "unavailable", error: "تعذر أرشفة الطلبات المنتهية" };
    }
  });
