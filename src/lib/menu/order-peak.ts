import type { OrderStatus } from "./order-lifecycle";

/**
 * Peak-hour helpers for the studio orders page: priority ordering, relative
 * age, ETA countdown/lateness, item-count wording and the remembered
 * preparation duration. Pure functions so they can be unit-tested without a
 * browser or a database.
 */

export type OrderLang = "ar" | "en";

/** How often the orders list silently re-fetches while the page is visible. */
export const ORDERS_POLL_INTERVAL_MS = 15_000;

/** localStorage key holding the last preparation duration actually used. */
export const LAST_PREPARATION_MINUTES_KEY = "menuun:orders:last-preparation-minutes";

/** A "new" order waiting at least this long gets a warning age chip. */
export const NEW_ORDER_WAIT_WARNING_MINUTES = 10;

export type PrioritizableOrder = {
  status: OrderStatus;
  createdAt: string;
  estimatedReadyAt: string | null;
};

const ACTIVE_STATUSES: readonly OrderStatus[] = ["confirmed", "preparing", "ready"];

function priorityRank(status: OrderStatus): number {
  if (status === "new") return 0;
  if (ACTIVE_STATUSES.includes(status)) return 1;
  return 2; // completed / cancelled: history, newest first
}

function time(value: string | null): number {
  if (!value) return Number.POSITIVE_INFINITY;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? Number.POSITIVE_INFINITY : parsed;
}

/**
 * Peak priority: new orders first, oldest waiting first; then active orders
 * by nearest (or most overdue) ETA, oldest first as a tiebreak; then
 * completed/cancelled newest first.
 */
export function compareOrdersByPriority(a: PrioritizableOrder, b: PrioritizableOrder): number {
  const rankDiff = priorityRank(a.status) - priorityRank(b.status);
  if (rankDiff !== 0) return rankDiff;
  if (a.status === "new") return time(a.createdAt) - time(b.createdAt);
  if (ACTIVE_STATUSES.includes(a.status)) {
    const etaDiff = time(a.estimatedReadyAt) - time(b.estimatedReadyAt);
    if (etaDiff !== 0) return etaDiff;
    return time(a.createdAt) - time(b.createdAt);
  }
  return time(b.createdAt) - time(a.createdAt);
}

export function sortOrdersByPriority<T extends PrioritizableOrder>(orders: readonly T[]): T[] {
  return [...orders].sort(compareOrdersByPriority);
}

/** Whole minutes elapsed since creation (never negative). */
export function orderAgeMinutes(createdAt: string, now: Date): number {
  const created = Date.parse(createdAt);
  if (Number.isNaN(created)) return 0;
  return Math.max(0, Math.floor((now.getTime() - created) / 60_000));
}

/** Arabic counted phrase: دقيقة / دقيقتين / 3 دقائق / 11 دقيقة. */
function arabicMinutesPhrase(minutes: number): string {
  if (minutes === 1) return "دقيقة";
  if (minutes === 2) return "دقيقتين";
  if (minutes >= 3 && minutes <= 10) return `${minutes} دقائق`;
  return `${minutes} دقيقة`;
}

function arabicHoursPhrase(hours: number): string {
  if (hours === 1) return "ساعة";
  if (hours === 2) return "ساعتين";
  if (hours >= 3 && hours <= 10) return `${hours} ساعات`;
  return `${hours} ساعة`;
}

function arabicDaysPhrase(days: number): string {
  if (days === 1) return "يوم";
  if (days === 2) return "يومين";
  if (days >= 3 && days <= 10) return `${days} أيام`;
  return `${days} يوماً`;
}

/** Relative age such as «قبل 18 دقيقة» / "18 min ago". */
export function formatRelativeAge(createdAt: string, now: Date, lang: OrderLang): string {
  const minutes = orderAgeMinutes(createdAt, now);
  if (minutes < 1) return lang === "ar" ? "الآن" : "just now";
  if (minutes < 60) {
    return lang === "ar" ? `قبل ${arabicMinutesPhrase(minutes)}` : `${minutes} min ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return lang === "ar" ? `قبل ${arabicHoursPhrase(hours)}` : `${hours} h ago`;
  }
  const days = Math.floor(hours / 24);
  return lang === "ar" ? `قبل ${arabicDaysPhrase(days)}` : `${days} d ago`;
}

export type EtaState =
  | { kind: "none" }
  | { kind: "remaining"; minutes: number }
  | { kind: "due" }
  | { kind: "late"; minutes: number };

/**
 * Countdown state for orders still being prepared. Remaining time rounds up
 * (never understates the wait); lateness rounds down (never overstates it).
 */
export function getEtaState(
  order: { status: OrderStatus; estimatedReadyAt: string | null },
  now: Date,
): EtaState {
  if (order.status !== "confirmed" && order.status !== "preparing") return { kind: "none" };
  if (!order.estimatedReadyAt) return { kind: "none" };
  const eta = Date.parse(order.estimatedReadyAt);
  if (Number.isNaN(eta)) return { kind: "none" };
  const diffMs = eta - now.getTime();
  if (diffMs > 0) return { kind: "remaining", minutes: Math.ceil(diffMs / 60_000) };
  const lateMinutes = Math.floor(-diffMs / 60_000);
  return lateMinutes < 1 ? { kind: "due" } : { kind: "late", minutes: lateMinutes };
}

export function formatEtaState(state: EtaState, lang: OrderLang): string {
  switch (state.kind) {
    case "remaining":
      return lang === "ar"
        ? `الجهوزية خلال ${arabicMinutesPhrase(state.minutes)}`
        : `Ready in ${state.minutes} min`;
    case "due":
      return lang === "ar" ? "حان وقت الجهوزية" : "Due now";
    case "late":
      return lang === "ar"
        ? `متأخر ${arabicMinutesPhrase(state.minutes)}`
        : `${state.minutes} min late`;
    default:
      return "";
  }
}

/**
 * Item count is the sum of quantities (a ×2 line is two items), worded with
 * correct Arabic number grammar: صنف واحد / صنفان / 3 أصناف / 11 صنفاً.
 */
export function formatItemCount(count: number, lang: OrderLang): string {
  const n = Math.max(0, Math.trunc(count));
  if (lang === "en") return n === 1 ? "1 item" : `${n} items`;
  if (n === 0) return "لا أصناف";
  if (n === 1) return "صنف واحد";
  if (n === 2) return "صنفان";
  if (n >= 3 && n <= 10) return `${n} أصناف`;
  return `${n} صنفاً`;
}

/** Validates a stored remembered duration (1–120 whole minutes). */
export function parseRememberedPreparationMinutes(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 120) return null;
  return value;
}
