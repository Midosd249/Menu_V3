import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { canAccessBranch, getMembership } from "@/lib/auth/authorization.server";
import { getSql } from "@/lib/db";
import type { FnResult } from "./types";

export type GuestRelationshipOverview = {
  profiles: number;
  repeatGuests: number;
  activeGuests30d: number;
  lapsedGuests60d: number;
  averageOrderValue: number;
  feedbackCount: number;
  averageRating: number | null;
  loyaltyMembers: number;
  loyaltyPoints: number;
  campaignDrafts: number;
  evidence: "verified" | "insufficient";
  ratingsEnabled: boolean;
  loyaltyEnabled: boolean;
  ratingDistribution: Record<1 | 2 | 3 | 4 | 5, number>;
  recentFeedback: Array<{ rating: number | null; comment: string; orderNumber: number | null; createdAt: string }>;
};

const branchSchema = z.object({ branchId: z.string().min(1).max(80).optional() });

async function authorize(sql: Awaited<ReturnType<typeof getSql>>, userId: string, branchId?: string) {
  const membership = await getMembership(sql, userId);
  if (!membership || !["owner", "admin"].includes(membership.role)) return null;
  if (branchId && !(await canAccessBranch(sql, membership, branchId))) return null;
  return membership;
}

export const getGuestRelationshipOverview = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(branchSchema)
  .handler(async ({ context, data }): Promise<FnResult<GuestRelationshipOverview>> => {
    try {
      const sql = await getSql();
      const membership = await authorize(sql, context.userId, data.branchId);
      if (!membership) return { ok: false, code: "forbidden", error: "ليست لديك صلاحية عرض علاقات الضيوف" };
      const branchId = data.branchId ?? null;
      const [profiles, feedback, loyalty, campaigns, flags, recent] = await Promise.all([
        sql<{ profiles: number; repeat: number; active: number; lapsed: number; aov: number }>`
          select count(*)::int profiles,
            count(*) filter (where order_count > 1)::int repeat,
            count(*) filter (where last_order_at >= now() - interval '30 days')::int active,
            count(*) filter (where last_order_at < now() - interval '60 days')::int lapsed,
            coalesce(sum(total_spend) / nullif(sum(order_count), 0), 0)::numeric aov
          from guest_profiles
          where tenant_id = ${membership.tenantId}
            and (${branchId}::text is null or branch_id = ${branchId})`,
        sql<{ count: number; rating: number | null }>`select count(*)::int count, avg(rating)::numeric rating from guest_feedback where tenant_id = ${membership.tenantId} and (${branchId}::text is null or branch_id = ${branchId})`,
        sql<{ members: number; points: number }>`select count(*)::int members, coalesce(sum(points_balance),0)::int points from guest_loyalty_accounts where tenant_id = ${membership.tenantId} and (${branchId}::text is null or branch_id = ${branchId})`,
        sql<{ drafts: number }>`select count(*)::int drafts from guest_campaigns where tenant_id = ${membership.tenantId} and (${branchId}::text is null or branch_id = ${branchId}) and status = 'draft'`,
        // Owner toggles; degrade to the migration defaults until
        // 20261029090000 is applied (42703 = undefined_column).
        sql<{ ratings_enabled: boolean; loyalty_enabled: boolean }>`select ratings_enabled, loyalty_enabled from tenants where id = ${membership.tenantId} limit 1`.catch(
          (error: unknown) => {
            if ((error as { code?: string })?.code === "42703") return [{ ratings_enabled: true, loyalty_enabled: false }];
            throw error;
          },
        ),
        sql<{ rating: number | null; comment: string; order_number: number | null; created_at: string }>`
          select f.rating, f.comment, o.order_number, f.created_at
          from guest_feedback f
          left join orders o on o.id = f.order_id
          where f.tenant_id = ${membership.tenantId} and (${branchId}::text is null or f.branch_id = ${branchId})
          order by f.created_at desc limit 10`,
      ]);
      const distributionRows = await sql<{ rating: number; count: number }>`
        select rating, count(*)::int count from guest_feedback
        where tenant_id = ${membership.tenantId} and rating is not null
          and (${branchId}::text is null or branch_id = ${branchId})
        group by rating`;
      const ratingDistribution: GuestRelationshipOverview["ratingDistribution"] = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      for (const row of distributionRows) {
        const key = Number(row.rating) as 1 | 2 | 3 | 4 | 5;
        if (key >= 1 && key <= 5) ratingDistribution[key] = Number(row.count ?? 0);
      }
      const row = profiles[0];
      const count = Number(row?.profiles ?? 0);
      return { ok: true, data: {
        profiles: count,
        repeatGuests: Number(row?.repeat ?? 0),
        activeGuests30d: Number(row?.active ?? 0),
        lapsedGuests60d: Number(row?.lapsed ?? 0),
        averageOrderValue: Number(row?.aov ?? 0),
        feedbackCount: Number(feedback[0]?.count ?? 0),
        averageRating: feedback[0]?.rating == null ? null : Number(feedback[0].rating),
        loyaltyMembers: Number(loyalty[0]?.members ?? 0),
        loyaltyPoints: Number(loyalty[0]?.points ?? 0),
        campaignDrafts: Number(campaigns[0]?.drafts ?? 0),
        evidence: count >= 20 ? "verified" : "insufficient",
        ratingsEnabled: flags[0]?.ratings_enabled !== false,
        loyaltyEnabled: flags[0]?.loyalty_enabled === true,
        ratingDistribution,
        recentFeedback: recent.map((row) => ({
          rating: row.rating == null ? null : Number(row.rating),
          comment: String(row.comment ?? ""),
          orderNumber: row.order_number == null ? null : Number(row.order_number),
          createdAt: new Date(row.created_at).toISOString(),
        })),
      }};
    } catch (error) {
      console.error("getGuestRelationshipOverview failed", error);
      return { ok: false, code: "unavailable", error: "تعذر تحميل علاقات الضيوف" };
    }
  });

export type GuestRelationshipSettings = { ratingsEnabled: boolean; loyaltyEnabled: boolean };

// Owner toggles live in their own server function (not updateTenant) so a
// pending migration can only fail this toggle, never identity/settings saves.
export const updateGuestRelationshipSettings = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ ratingsEnabled: z.boolean().optional(), loyaltyEnabled: z.boolean().optional() }))
  .handler(async ({ context, data }): Promise<FnResult<GuestRelationshipSettings>> => {
    try {
      const sql = await getSql();
      const membership = await authorize(sql, context.userId);
      if (!membership) return { ok: false, code: "forbidden", error: "ليست لديك صلاحية تغيير إعدادات التقييمات والولاء" };
      const rows = await sql<{ ratings_enabled: boolean; loyalty_enabled: boolean }>`
        update tenants set
          ratings_enabled = coalesce(${data.ratingsEnabled ?? null}, ratings_enabled),
          loyalty_enabled = coalesce(${data.loyaltyEnabled ?? null}, loyalty_enabled),
          updated_at = now()
        where id = ${membership.tenantId}
        returning ratings_enabled, loyalty_enabled`;
      if (!rows[0]) return { ok: false, code: "not_found", error: "لا يوجد مطعم" };
      return { ok: true, data: { ratingsEnabled: rows[0].ratings_enabled !== false, loyaltyEnabled: rows[0].loyalty_enabled === true } };
    } catch (error) {
      if ((error as { code?: string })?.code === "42703") {
        return { ok: false, code: "unavailable", error: "إعدادات التقييمات والولاء غير مفعّلة بعد على قاعدة البيانات (هجرة معلّقة)" };
      }
      console.error("updateGuestRelationshipSettings failed", error);
      return { ok: false, code: "unavailable", error: "تعذر حفظ إعدادات التقييمات والولاء" };
    }
  });
