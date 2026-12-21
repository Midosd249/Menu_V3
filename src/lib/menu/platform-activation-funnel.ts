import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { requirePlatformAdmin } from "@/lib/auth/platform-admin.server";
import { getSql } from "@/lib/db";
import {
  buildActivationFunnel,
  type ActivationFunnel,
  type FunnelAccountFacts,
  type FunnelRangeDays,
} from "./activation-funnel";
import type { FnResult } from "./types";

// Platform-admin-only activation funnel. Per-account milestone facts are
// aggregated on the server and only stage counts/ratios are returned —
// no names, emails, or phone numbers reach the client from this function.
//
// Cohort exclusions: platform admins, banned accounts, and invited-only
// members (non-owner membership with no owned tenant) are not prospects.
// "Paid" = an owned tenant whose subscription is active on a priced plan;
// past_due/cancelled history is not counted because the payment moment is
// not recorded (UNKNOWN, documented in activation-funnel.ts).

async function assertPlatformAdmin(userId: string): Promise<FnResult<true>> {
  try {
    await requirePlatformAdmin(userId);
    return { ok: true, data: true };
  } catch (error) {
    if (error instanceof Error && error.message === "PLATFORM_ADMIN_REQUIRED") {
      return { ok: false, code: "forbidden", error: "هذه الصفحة مخصصة لمالك المنصة" };
    }
    console.error("platform admin authorization failed", error);
    return { ok: false, code: "unavailable", error: "تعذر التحقق من صلاحيات مالك المنصة" };
  }
}

function iso(value: unknown): string | null {
  if (!value) return null;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export const getPlatformActivationFunnel = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(z.object({ rangeDays: z.union([z.literal(30), z.literal(90), z.null()]) }))
  .handler(async ({ context, data }): Promise<FnResult<ActivationFunnel>> => {
    const permission = await assertPlatformAdmin(context.userId);
    if (!permission.ok) return permission;
    try {
      const sql = await getSql();
      const rangeDays = data.rangeDays as FunnelRangeDays;
      const rows = await sql<Record<string, unknown>>`
        select
          u."createdAt" as registered_at,
          coalesce(u."emailVerified", false) as email_verified,
          (select min(t.created_at) from tenants t where t.owner_user_id = u."id") as workspace_at,
          (
            select min(p.created_at)
            from products p
            join tenants t on t.id = p.tenant_id
            where t.owner_user_id = u."id"
          ) as first_product_at,
          exists (
            select 1 from tenants t
            where t.owner_user_id = u."id" and t.is_published
          ) as published,
          exists (
            select 1
            from tenants t
            join tenant_subscriptions ts on ts.tenant_id = t.id
            join subscription_plans sp on sp.id = ts.plan_id
            where t.owner_user_id = u."id"
              and ts.status = 'active'
              and sp.monthly_price_sar > 0
          ) as paid
        from "user" u
        where not menu_v3.is_platform_admin(u."id")
          and not coalesce(u."banned", false)
          and not (
            exists (
              select 1 from tenant_members tm
              where tm.user_id = u."id" and tm.role <> 'owner'
            )
            and not exists (
              select 1 from tenants t where t.owner_user_id = u."id"
            )
          )
          and (
            ${rangeDays}::int is null
            or u."createdAt" >= now() - make_interval(days => ${rangeDays})
          )
        order by u."createdAt" desc
        limit 5000
      `;
      const accounts: FunnelAccountFacts[] = rows.flatMap((row) => {
        const registeredAt = iso(row.registered_at);
        if (!registeredAt) return [];
        return [{
          registeredAt,
          emailVerified: Boolean(row.email_verified),
          workspaceAt: iso(row.workspace_at),
          firstProductAt: iso(row.first_product_at),
          published: Boolean(row.published),
          paid: Boolean(row.paid),
        }];
      });
      return { ok: true, data: buildActivationFunnel(accounts, rangeDays) };
    } catch (error) {
      console.error("getPlatformActivationFunnel failed", error);
      return { ok: false, code: "unavailable", error: "تعذر تحميل قمع التفعيل" };
    }
  });
