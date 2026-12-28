import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getCookie } from "@tanstack/react-start/server";
import { getSql } from "@/lib/db";
import { newId } from "@/lib/utils";
import type { FnResult } from "./types";
import { ANONYMOUS_SESSION_COOKIE } from "./session.server";
import {
  isValidRating,
  normalizeRatingComment,
  ratingEligibility,
  RATING_COMMENT_MAX,
} from "./guest-ratings-core";

// Guest order ratings. Abuse model, by construction:
// - Only the anonymous session that placed the order can rate it (the same
//   binding the order receipt uses); knowing an order id is not enough.
// - Once per order, enforced by a unique index, not just application checks.
// - Cancelled orders and orders older than the rating window cannot be rated.
// - The owner can disable ratings entirely (tenants.ratings_enabled).
// Until migration 20261029090000 is applied, every entry point degrades to
// "not eligible" instead of erroring in the guest's success dialog.

export type OrderRatingState = {
  eligible: boolean;
  alreadyRated: boolean;
  rating: number | null;
};

const notEligible: OrderRatingState = { eligible: false, alreadyRated: false, rating: null };

type Sql = Awaited<ReturnType<typeof getSql>>;

async function loadRateableOrder(sql: Sql, orderId: string) {
  const cookie = getCookie(ANONYMOUS_SESSION_COOKIE)?.trim() ?? "";
  if (!/^[0-9a-f]{64}$/i.test(cookie)) return null;
  const rows = await sql<{
    id: string;
    tenant_id: string;
    branch_id: string | null;
    status: string;
    created_at: string;
    guest_profile_id: string | null;
    ratings_enabled: boolean;
    existing_rating: number | null;
  }>`
    select o.id, o.tenant_id, o.branch_id, o.status, o.created_at, o.guest_profile_id,
      t.ratings_enabled,
      (select f.rating from guest_feedback f where f.order_id = o.id limit 1) as existing_rating
    from orders o
    join tenants t on t.id = o.tenant_id
    join anonymous_sessions s on s.id = o.anonymous_session_id and s.tenant_id = o.tenant_id
    where o.id = ${orderId}
      and o.anonymous_session_id = ${cookie}
      and s.revoked_at is null
      and s.expires_at > now()
    limit 1
  `;
  return rows[0] ?? null;
}

function stateOf(order: NonNullable<Awaited<ReturnType<typeof loadRateableOrder>>>): OrderRatingState {
  const alreadyRated = order.existing_rating != null;
  const verdict = ratingEligibility({
    ratingsEnabled: order.ratings_enabled !== false,
    alreadyRated,
    orderStatus: order.status,
    orderCreatedAt: new Date(order.created_at),
  });
  return {
    eligible: verdict.eligible,
    alreadyRated,
    rating: alreadyRated ? Number(order.existing_rating) : null,
  };
}

export const getOrderRatingState = createServerFn({ method: "GET" })
  .validator(z.object({ orderId: z.string().min(1).max(100) }))
  .handler(async ({ data }): Promise<FnResult<OrderRatingState>> => {
    try {
      const sql = await getSql();
      const order = await loadRateableOrder(sql, data.orderId);
      if (!order) return { ok: true, data: notEligible };
      return { ok: true, data: stateOf(order) };
    } catch (error) {
      // Missing ratings_enabled column (migration pending) or any other
      // failure must never break the order-success dialog.
      console.error("getOrderRatingState failed", error);
      return { ok: true, data: notEligible };
    }
  });

export const submitOrderRating = createServerFn({ method: "POST" })
  .validator(
    z.object({
      orderId: z.string().min(1).max(100),
      rating: z.number().int().min(1).max(5),
      comment: z.string().trim().max(RATING_COMMENT_MAX).optional(),
    }),
  )
  .handler(async ({ data }): Promise<FnResult<OrderRatingState>> => {
    if (!isValidRating(data.rating)) return { ok: false, code: "invalid", error: "اختر تقييماً من نجمة إلى خمس نجوم" };
    try {
      const sql = await getSql();
      const order = await loadRateableOrder(sql, data.orderId);
      if (!order) return { ok: false, code: "forbidden", error: "لا يمكن تقييم هذا الطلب من هذا الجهاز" };
      const state = stateOf(order);
      if (state.alreadyRated) return { ok: true, data: state };
      if (!state.eligible) return { ok: false, code: "conflict", error: "التقييم غير متاح لهذا الطلب حالياً" };

      const inserted = await sql<{ rating: number }>`
        insert into guest_feedback (id, tenant_id, branch_id, guest_profile_id, order_id, rating, comment, status)
        values (${newId()}, ${order.tenant_id}, ${order.branch_id}, ${order.guest_profile_id}, ${order.id}, ${data.rating}, ${normalizeRatingComment(data.comment)}, 'new')
        on conflict (order_id) where order_id is not null do nothing
        returning rating
      `;
      if (!inserted[0]) {
        // Lost a concurrent race: the one rating for this order now exists.
        const refreshed = await loadRateableOrder(sql, data.orderId);
        return { ok: true, data: refreshed ? stateOf(refreshed) : { eligible: false, alreadyRated: true, rating: data.rating } };
      }
      return { ok: true, data: { eligible: false, alreadyRated: true, rating: data.rating } };
    } catch (error) {
      console.error("submitOrderRating failed", error);
      return { ok: false, code: "unavailable", error: "تعذر حفظ تقييمك حالياً. حاول مرة أخرى." };
    }
  });
