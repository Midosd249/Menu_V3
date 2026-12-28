import { createHash } from "node:crypto";
import type { getSql } from "@/lib/db";
import { newId } from "@/lib/utils";
import {
  LOYALTY_STAMP_POINTS,
  LOYALTY_STAMP_REASON,
  normalizeGuestPhone,
} from "./guest-ratings-core";

type Sql = Awaited<ReturnType<typeof getSql>>;

// Writer for the guest-relationship layer. Before this, guest_profiles,
// guest_loyalty_accounts and guest_loyalty_ledger had schema and Studio
// aggregates but no writer anywhere, so the Customers Workspace could only
// ever show zeros. A completed order now derives the guest profile (phone
// stored only as a tenant-scoped hash) and, when the owner opted in, one
// loyalty stamp. Exactly-once per order is guarded twice: the order row is
// claimed via guest_profile_id, and the ledger has a unique order index.
//
// Best-effort by contract: callers must never fail an order-status update
// because guest bookkeeping failed (including before the migration lands).

export function guestIdentityHash(tenantId: string, normalizedPhone: string): string {
  return createHash("sha256").update(`${tenantId}:${normalizedPhone}`).digest("hex");
}

export async function recordCompletedOrderGuest(sql: Sql, orderId: string): Promise<void> {
  const rows = await sql<{
    id: string;
    tenant_id: string;
    branch_id: string | null;
    status: string;
    customer_name: string;
    customer_phone: string;
    total: number;
    created_at: string;
    guest_profile_id: string | null;
    loyalty_enabled: boolean;
  }>`
    select o.id, o.tenant_id, o.branch_id, o.status, o.customer_name, o.customer_phone,
      o.total, o.created_at, o.guest_profile_id, t.loyalty_enabled
    from orders o
    join tenants t on t.id = o.tenant_id
    where o.id = ${orderId}
    limit 1
  `;
  const order = rows[0];
  if (!order || order.status !== "completed" || order.guest_profile_id) return;
  const phone = normalizeGuestPhone(order.customer_phone);
  if (!phone) return;
  const identityHash = guestIdentityHash(String(order.tenant_id), phone);

  await sql.transaction(async (tx) => {
    const profiles = await tx<{ id: string }>`
      insert into guest_profiles (id, tenant_id, branch_id, identity_hash, display_name, source, first_order_at, last_order_at)
      values (${newId()}, ${order.tenant_id}, ${order.branch_id}, ${identityHash}, ${order.customer_name ?? ""}, 'web', ${order.created_at}, ${order.created_at})
      on conflict (tenant_id, coalesce(branch_id, ''), identity_hash)
      do update set display_name = case when excluded.display_name <> '' then excluded.display_name else guest_profiles.display_name end,
        updated_at = now()
      returning id
    `;
    const profileId = profiles[0]?.id;
    if (!profileId) return;

    // Claim the order exactly once; counters and the stamp only move when
    // this call wins the claim.
    const claimed = await tx<{ id: string }>`
      update orders set guest_profile_id = ${profileId}
      where id = ${order.id} and guest_profile_id is null
      returning id
    `;
    if (!claimed[0]) return;

    await tx`
      update guest_profiles set
        order_count = order_count + 1,
        total_spend = total_spend + ${Number(order.total ?? 0)},
        first_order_at = least(coalesce(first_order_at, ${order.created_at}::timestamptz), ${order.created_at}::timestamptz),
        last_order_at = greatest(coalesce(last_order_at, ${order.created_at}::timestamptz), ${order.created_at}::timestamptz),
        updated_at = now()
      where id = ${profileId}
    `;

    if (order.loyalty_enabled !== true) return;
    const accounts = await tx<{ id: string }>`
      insert into guest_loyalty_accounts (id, guest_profile_id, tenant_id, branch_id)
      values (${newId()}, ${profileId}, ${order.tenant_id}, ${order.branch_id})
      on conflict (guest_profile_id) do update set updated_at = now()
      returning id
    `;
    const accountId = accounts[0]?.id;
    if (!accountId) return;
    const ledger = await tx<{ id: string }>`
      insert into guest_loyalty_ledger (id, loyalty_account_id, tenant_id, branch_id, points, reason, order_id)
      values (${newId()}, ${accountId}, ${order.tenant_id}, ${order.branch_id}, ${LOYALTY_STAMP_POINTS}, ${LOYALTY_STAMP_REASON}, ${order.id})
      on conflict (order_id) where order_id is not null do nothing
      returning id
    `;
    if (!ledger[0]) return;
    await tx`
      update guest_loyalty_accounts set
        points_balance = points_balance + ${LOYALTY_STAMP_POINTS},
        lifetime_points = lifetime_points + ${LOYALTY_STAMP_POINTS},
        updated_at = now()
      where id = ${accountId}
    `;
  });
}
