import type { OrderStatus } from "./order-lifecycle";

/**
 * Order archiving rules (Studio).
 *
 * Archiving is a reversible soft-hide built on the existing
 * `orders.archived_at` column (migration 20260909001000): the order row,
 * its item snapshots and its status events are never touched, so the
 * order keeps counting in value/retention analytics (those queries do
 * not filter on archived_at) while disappearing from operational lists,
 * badges, notifications and push counts.
 *
 * Only terminal orders may be archived. A live order (new / confirmed /
 * preparing / ready) must never be hidden from operations, so the rule
 * is enforced here, in the server handlers, and again in the UPDATE
 * predicates themselves.
 */
export const TERMINAL_ORDER_STATUSES = ["completed", "cancelled"] as const;
export type TerminalOrderStatus = (typeof TERMINAL_ORDER_STATUSES)[number];

export function isTerminalOrderStatus(status: string): status is TerminalOrderStatus {
  return (TERMINAL_ORDER_STATUSES as readonly string[]).includes(status);
}

/** An order can be archived only when finished and not already archived. */
export function canArchiveOrder(order: { status: OrderStatus | string; archivedAt: string | null }): boolean {
  return order.archivedAt == null && isTerminalOrderStatus(order.status);
}

/**
 * Restoring is allowed for any archived order, including a live one that
 * platform operations archived earlier: putting it back into the
 * operational list is the recovery path, never a risk to a live order.
 */
export function canRestoreOrder(order: { archivedAt: string | null }): boolean {
  return order.archivedAt != null;
}

/** Bulk archive only ever sweeps terminal orders older than this many days. */
export const BULK_ARCHIVE_OLDER_THAN_DAYS = 30;
export const BULK_ARCHIVE_DAY_OPTIONS = [30, 90] as const;
export type BulkArchiveOlderThanDays = (typeof BULK_ARCHIVE_DAY_OPTIONS)[number];

export function isBulkArchiveOlderThanDays(value: unknown): value is BulkArchiveOlderThanDays {
  return (BULK_ARCHIVE_DAY_OPTIONS as readonly unknown[]).includes(value);
}
