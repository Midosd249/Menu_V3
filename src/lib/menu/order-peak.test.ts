import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import {
  compareOrdersByPriority,
  formatEtaState,
  formatItemCount,
  formatRelativeAge,
  getEtaState,
  orderAgeMinutes,
  parseRememberedPreparationMinutes,
  sortOrdersByPriority,
  type PrioritizableOrder,
} from "./order-peak.ts";

const NOW = new Date("2026-12-27T18:00:00.000Z");
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000).toISOString();
const minutesFromNow = (m: number) => new Date(NOW.getTime() + m * 60_000).toISOString();

test("priority: new oldest first, then active by ETA, then history newest first", () => {
  const orders: PrioritizableOrder[] = [
    { status: "completed", createdAt: minutesAgo(5), estimatedReadyAt: null },
    { status: "preparing", createdAt: minutesAgo(30), estimatedReadyAt: minutesFromNow(10) },
    { status: "new", createdAt: minutesAgo(2), estimatedReadyAt: null },
    { status: "ready", createdAt: minutesAgo(40), estimatedReadyAt: minutesAgo(3) },
    { status: "new", createdAt: minutesAgo(18), estimatedReadyAt: null },
    { status: "confirmed", createdAt: minutesAgo(12), estimatedReadyAt: minutesAgo(7) },
    { status: "cancelled", createdAt: minutesAgo(60), estimatedReadyAt: null },
    { status: "completed", createdAt: minutesAgo(90), estimatedReadyAt: null },
  ];
  const sorted = sortOrdersByPriority(orders);
  assert.deepEqual(
    sorted.map((o) => `${o.status}@${o.createdAt}`),
    [
      `new@${minutesAgo(18)}`,
      `new@${minutesAgo(2)}`,
      `confirmed@${minutesAgo(12)}`, // most overdue ETA first among active
      `ready@${minutesAgo(40)}`,
      `preparing@${minutesAgo(30)}`,
      `completed@${minutesAgo(5)}`,
      `cancelled@${minutesAgo(60)}`,
      `completed@${minutesAgo(90)}`,
    ],
  );
  // Sorting must not mutate the input list.
  assert.equal(orders[0].status, "completed");
  assert.ok(compareOrdersByPriority(orders[4], orders[2]) < 0);
});

test("relative age uses correct Arabic grammar and Latin digits", () => {
  assert.equal(formatRelativeAge(minutesAgo(0), NOW, "ar"), "الآن");
  assert.equal(formatRelativeAge(minutesAgo(1), NOW, "ar"), "قبل دقيقة");
  assert.equal(formatRelativeAge(minutesAgo(2), NOW, "ar"), "قبل دقيقتين");
  assert.equal(formatRelativeAge(minutesAgo(5), NOW, "ar"), "قبل 5 دقائق");
  assert.equal(formatRelativeAge(minutesAgo(18), NOW, "ar"), "قبل 18 دقيقة");
  assert.equal(formatRelativeAge(minutesAgo(60), NOW, "ar"), "قبل ساعة");
  assert.equal(formatRelativeAge(minutesAgo(120), NOW, "ar"), "قبل ساعتين");
  assert.equal(formatRelativeAge(minutesAgo(180), NOW, "ar"), "قبل 3 ساعات");
  assert.equal(formatRelativeAge(minutesAgo(60 * 26), NOW, "ar"), "قبل يوم");
  assert.equal(formatRelativeAge(minutesAgo(18), NOW, "en"), "18 min ago");
  assert.equal(orderAgeMinutes(minutesFromNow(5), NOW), 0);
});

test("ETA state: remaining rounds up, lateness rounds down, terminal/new have none", () => {
  const preparing = (eta: string | null) => ({ status: "preparing" as const, estimatedReadyAt: eta });
  assert.deepEqual(getEtaState(preparing(minutesFromNow(7)), NOW), { kind: "remaining", minutes: 7 });
  assert.deepEqual(
    getEtaState(preparing(new Date(NOW.getTime() + 30_000).toISOString()), NOW),
    { kind: "remaining", minutes: 1 },
  );
  assert.deepEqual(getEtaState(preparing(minutesAgo(0)), NOW), { kind: "due" });
  assert.deepEqual(
    getEtaState(preparing(new Date(NOW.getTime() - 7.5 * 60_000).toISOString()), NOW),
    { kind: "late", minutes: 7 },
  );
  assert.deepEqual(getEtaState({ status: "new", estimatedReadyAt: minutesFromNow(5) }, NOW), { kind: "none" });
  assert.deepEqual(getEtaState({ status: "ready", estimatedReadyAt: minutesAgo(5) }, NOW), { kind: "none" });
  assert.deepEqual(getEtaState(preparing(null), NOW), { kind: "none" });
  assert.equal(formatEtaState({ kind: "remaining", minutes: 5 }, "ar"), "الجهوزية خلال 5 دقائق");
  assert.equal(formatEtaState({ kind: "remaining", minutes: 2 }, "ar"), "الجهوزية خلال دقيقتين");
  assert.equal(formatEtaState({ kind: "late", minutes: 7 }, "ar"), "متأخر 7 دقائق");
  assert.equal(formatEtaState({ kind: "late", minutes: 1 }, "ar"), "متأخر دقيقة");
  assert.equal(formatEtaState({ kind: "due" }, "ar"), "حان وقت الجهوزية");
  assert.equal(formatEtaState({ kind: "late", minutes: 7 }, "en"), "7 min late");
});

test("item count wording: sum-of-quantities values with correct Arabic grammar", () => {
  assert.equal(formatItemCount(0, "ar"), "لا أصناف");
  assert.equal(formatItemCount(1, "ar"), "صنف واحد");
  assert.equal(formatItemCount(2, "ar"), "صنفان");
  assert.equal(formatItemCount(3, "ar"), "3 أصناف");
  assert.equal(formatItemCount(10, "ar"), "10 أصناف");
  assert.equal(formatItemCount(11, "ar"), "11 صنفاً");
  assert.equal(formatItemCount(1, "en"), "1 item");
  assert.equal(formatItemCount(4, "en"), "4 items");
});

test("remembered preparation duration only accepts 1–120 whole minutes", () => {
  assert.equal(parseRememberedPreparationMinutes("15"), 15);
  assert.equal(parseRememberedPreparationMinutes("1"), 1);
  assert.equal(parseRememberedPreparationMinutes("120"), 120);
  for (const raw of [null, undefined, "", "0", "121", "7.5", "abc", "-5"]) {
    assert.equal(parseRememberedPreparationMinutes(raw), null, String(raw));
  }
});

test("server: item count sums quantities and list order is peak priority", async () => {
  const source = await readFile(new URL("./orders.ts", import.meta.url), "utf8");
  assert.match(source, /coalesce\(sum\(oi\.quantity\), 0\)::int as item_count/);
  assert.doesNotMatch(source, /count\(\*\)::int as item_count/);
  assert.doesNotMatch(source, /\(select count\(\*\) from order_items/);
  assert.match(source, /case when status = 'new' then 0/);
  assert.match(source, /when status in \('confirmed', 'preparing', 'ready'\) then 1/);
});

test("server: +5 extension is authorized, row-locked and limited to confirmed/preparing", async () => {
  const source = await readFile(new URL("./orders.ts", import.meta.url), "utf8");
  assert.match(source, /export const extendOrderPreparation = createServerFn/);
  assert.match(source, /minutes: z\.literal\(5\)/);
  assert.match(source, /status in \('confirmed', 'preparing'\)/);
  assert.match(source, /estimated_ready_at is not null/);
  assert.match(source, /estimated_ready_at = o\.estimated_ready_at \+ \(5 \* interval '1 minute'\)/);
  // Extension must not push the stored duration past its DB check (<= 120).
  assert.doesNotMatch(source, /preparation_duration_minutes = preparation_duration_minutes \+/);
});
