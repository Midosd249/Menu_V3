// Core workspace deletion with no framework imports, so tests can drive the
// exact production logic against an isolated PGlite database.

export interface WorkspaceSql {
  <T = Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T[]>;
  transaction<T>(callback: (tx: WorkspaceSql) => Promise<T>): Promise<T>;
}

export type WorkspaceDeleteFnResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: "invalid" | "not_found" | "forbidden" | "unavailable"; error: string };

export type WorkspaceDeleteResult = {
  tenantId: string;
  tenantName: string;
  deletedUserIds: string[];
  keptUserIds: string[];
  counts: { branches: number; products: number; orders: number; members: number };
};

/**
 * Core workspace deletion, injectable for tests.
 *
 * Safety contract:
 * - Actor must be a platform admin (platform_admins table).
 * - A workspace owned by, or containing, any platform admin is never deleted
 *   (protects the platform owner's own workspace).
 * - Confirmation must exactly match the tenant slug or Arabic name.
 * - One transaction: audit row first (tenant_id becomes NULL via FK after
 *   delete, details survive in before_state), then the tenant row; every
 *   tenant-scoped table cascades via FK (branches, categories, products,
 *   orders, subscriptions, invoices, events, ...).
 * - Member accounts are deleted only when they have no other workspace
 *   membership, are not platform admins, and are not the actor. Members
 *   with another workspace keep their account untouched.
 */
export async function deleteWorkspaceCore(
  sql: WorkspaceSql,
  actorUserId: string,
  tenantId: string,
  confirmation: string,
): Promise<WorkspaceDeleteFnResult<WorkspaceDeleteResult>> {
  const admin = await sql<{ ok: boolean }>`
    select exists (select 1 from platform_admins where user_id = ${actorUserId}) as ok`;
  if (!admin[0]?.ok) return { ok: false, code: "forbidden", error: "هذه العملية مخصصة لمالك المنصة" };

  return sql.transaction(async (tx) => {
    const tenants = await tx<{ id: string; slug: string; name_ar: string; owner_user_id: string }>`
      select id, slug, name_ar, owner_user_id from tenants where id = ${tenantId} for update`;
    const tenant = tenants[0];
    if (!tenant) return { ok: false, code: "not_found", error: "مساحة العمل غير موجودة" } as WorkspaceDeleteFnResult<WorkspaceDeleteResult>;

    const typed = confirmation.trim();
    if (typed !== tenant.slug && typed !== tenant.name_ar) {
      return { ok: false, code: "invalid", error: "التأكيد غير مطابق لاسم المطعم أو معرّفه" } as WorkspaceDeleteFnResult<WorkspaceDeleteResult>;
    }

    const members = await tx<{ user_id: string }>`
      select user_id from tenant_members where tenant_id = ${tenantId}`;
    const memberIds = [...new Set([tenant.owner_user_id, ...members.map((m) => m.user_id)])];

    const adminMembers = await tx<{ user_id: string }>`
      select user_id from platform_admins where user_id = any(${memberIds})`;
    if (adminMembers.length > 0) {
      return { ok: false, code: "forbidden", error: "لا يمكن حذف مساحة عمل مرتبطة بمالك منصة" } as WorkspaceDeleteFnResult<WorkspaceDeleteResult>;
    }

    const counts = await tx<{ branches: number; products: number; orders: number }>`
      select
        (select count(*)::int from branches where tenant_id = ${tenantId}) as branches,
        (select count(*)::int from products where tenant_id = ${tenantId}) as products,
        (select count(*)::int from orders where tenant_id = ${tenantId}) as orders`;
    const summary = {
      branches: Number(counts[0]?.branches ?? 0),
      products: Number(counts[0]?.products ?? 0),
      orders: Number(counts[0]?.orders ?? 0),
      members: memberIds.length,
    };

    // Members who keep their account: another workspace membership exists.
    const others = memberIds.length
      ? await tx<{ user_id: string }>`
          select distinct user_id from tenant_members
          where user_id = any(${memberIds}) and tenant_id <> ${tenantId}`
      : [];
    const keptUserIds = [...new Set(others.map((r) => r.user_id))];
    const deletedUserIds = memberIds.filter((id) => id !== actorUserId && !keptUserIds.includes(id));

    await tx`
      insert into platform_admin_subscription_audit
        (admin_user_id, target_user_id, tenant_id, action, reason, before_state, after_state)
      values (${actorUserId}, ${tenant.owner_user_id}, ${tenantId}, 'workspace_deleted',
        'حذف مساحة عمل من مالك المنصة',
        ${JSON.stringify({ tenantId, slug: tenant.slug, nameAr: tenant.name_ar, ownerUserId: tenant.owner_user_id, counts: summary, deletedUserIds, keptUserIds })}::jsonb,
        ${JSON.stringify({ deleted: true })}::jsonb)`;

    // Tenant row delete cascades to every tenant-scoped table via FK.
    await tx`delete from tenants where id = ${tenantId}`;

    for (const userId of deletedUserIds) {
      await tx`delete from verification where identifier = ${userId}`;
      await tx`delete from "user" where id = ${userId}`;
    }

    return {
      ok: true,
      data: { tenantId, tenantName: tenant.name_ar, deletedUserIds, keptUserIds, counts: summary },
    } as WorkspaceDeleteFnResult<WorkspaceDeleteResult>;
  });
}

