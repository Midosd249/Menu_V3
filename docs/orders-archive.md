# Order archiving (Studio)

Status: implemented locally on `feat/orders-archive`. No migration was
needed and none is included: the `orders.archived_at` column already
exists (migration `20260909001000_order_archive_operations.sql`, applied
in production long before this feature). Nothing here has been pushed,
deployed, or applied to the production Supabase project
(`ublxptcqefujkbeepylc`).

## What the owner/admin gets

- The Studio orders page has two tabs: **الطلبات** (operational list,
  the default) and **الأرشيف** (archive, with a count badge).
- A finished order (completed or cancelled) can be archived from its
  detail view, after an inline confirmation that explains the effect.
- When finished orders older than 30 days exist, a bulk action archives
  them all at once (the server also accepts a 90-day threshold; the UI
  offers 30). The count is shown before confirming.
- Archived orders appear only in the archive tab, newest-archived
  first, searchable/filterable like the main list, and each can be
  restored to the operational list from its detail view.
- Archiving/restoring is owner/admin only, enforced server-side:
  `assertOrderAccess` (tenant owner or active `owner`/`admin` member)
  plus `authorizeMutation(..., "orders.write", ...)` with tenant/branch
  derived from the persisted order row — the same gate as status
  changes. Editors/staff have no `orders.write` and cannot archive.
  Bulk archive authorizes each tenant separately and skips tenants
  where the caller is not owner/admin.

## Safety rules

- **Live orders can never be archived from Studio.** Only `completed`
  and `cancelled` are archivable; this is checked in the pure rule
  module (`src/lib/menu/order-archive.ts`), in the handler, and again
  in the `UPDATE ... WHERE status in ('completed','cancelled') and
  archived_at is null` predicate, so a concurrent transition cannot
  sneak a live order into the archive. Bulk archive has the same
  status predicate plus an age bound and a tenant scope.
- Restore is allowed for any archived order, including a live one that
  platform operations archived earlier (`archivePlatformOrder` has no
  status guard): returning it to the operational list is the recovery
  path. While archived, the detail view hides status actions.
- Archive/restore only set/clear `archived_at` (and `updated_at`).
  Order rows, item snapshots, and status events are never modified.

## Effect on numbers (analytics)

Archiving is a visibility change, not a data change:

- **Still counted:** order-value analytics
  (`src/lib/menu/order-value-analytics.ts`) and retention intelligence
  (`src/lib/menu/retention-intelligence.ts`) have no `archived_at`
  filter, so an archived completed order keeps contributing to order
  value, order count, trend, repeat rate, and average order value.
  A regression test pins the absence of that filter.
- **No longer counted/shown operationally:** the Studio KPI summary
  (total/new/active/completed), the orders list, new-order badges,
  order notifications, and Web Push new-order counts already excluded
  `archived_at is not null` before this feature; that behavior is
  unchanged and is the point of archiving. Platform-admin operational
  counts behave the same way.
- The staff receipt lookup also excludes archived orders; restore the
  order first if a receipt must be reprinted. (Known, deliberate:
  receipts are an operational action.)

## Why there is no permanent delete

Permanent deletion was considered and deliberately **not** implemented:

- `order_items` and `order_status_events` reference `orders(id) on
  delete cascade`, and guest-relationship tables reference it
  `on delete set null`. A delete would silently destroy the item
  snapshots and the full status audit trail, and detach guest history,
  with no tombstone recording who deleted what or when.
- Because analytics intentionally include archived orders, a delete is
  the only action that would rewrite historical revenue/retention
  numbers — irreversibly, and with no way to distinguish a legitimate
  cleanup from tampering after the fact.
- There is no retention/legal-erasure requirement driving deletion
  today, and archive + restore covers the operational need (a clean
  list) without any of that risk.

If permanent deletion is ever required (e.g. a data-erasure request),
it should be its own reviewed change: owner-only, typed confirmation,
an audit/tombstone row written before deletion, and an explicit
decision about analytics history. It must not ride along with
archiving.
