import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const ordersSource = await readFile(new URL("./orders.ts", import.meta.url), "utf8");
const routeSource = await readFile(new URL("../../routes/studio/orders.tsx", import.meta.url), "utf8");
const valueAnalytics = await readFile(new URL("./order-value-analytics.ts", import.meta.url), "utf8");
const retention = await readFile(new URL("./retention-intelligence.ts", import.meta.url), "utf8");

test("only completed/cancelled orders are archivable; live orders never are", async () => {
  const archive = await import("./order-archive.ts");
  for (const status of ["new", "confirmed", "preparing", "ready"]) {
    assert.equal(archive.canArchiveOrder({ status, archivedAt: null }), false, status);
    assert.equal(archive.isTerminalOrderStatus(status), false, status);
  }
  for (const status of ["completed", "cancelled"]) {
    assert.equal(archive.canArchiveOrder({ status, archivedAt: null }), true, status);
    // Already archived: archiving again is not a valid action.
    assert.equal(archive.canArchiveOrder({ status, archivedAt: "2026-12-01T00:00:00.000Z" }), false, status);
  }
  assert.equal(archive.canArchiveOrder({ status: "unknown", archivedAt: null }), false);
});

test("restore is the recovery path for any archived order and only archived ones", async () => {
  const archive = await import("./order-archive.ts");
  assert.equal(archive.canRestoreOrder({ archivedAt: "2026-12-01T00:00:00.000Z" }), true);
  assert.equal(archive.canRestoreOrder({ archivedAt: null }), false);
  assert.deepEqual([...archive.BULK_ARCHIVE_DAY_OPTIONS], [30, 90]);
  assert.equal(archive.isBulkArchiveOlderThanDays(30), true);
  assert.equal(archive.isBulkArchiveOlderThanDays(7), false);
  assert.equal(archive.isBulkArchiveOlderThanDays("30"), false);
});

test("archive/restore/bulk handlers are authenticated, owner-admin scoped and terminal-guarded in SQL", () => {
  for (const fn of ["archiveOrder", "restoreOrder", "archiveTerminalOrders"]) {
    assert.match(ordersSource, new RegExp(`export const ${fn} = createServerFn`), fn);
  }
  // Same access gate as status changes: tenant owner or active owner/admin member.
  assert.match(ordersSource, /tm\.role in \('owner','admin'\)/);
  assert.match(ordersSource, /authorizeMutation\(context\.userId, "orders\.write"/);
  // The UPDATE itself re-checks terminal status + not-yet-archived, so a
  // concurrent transition back to a live state cannot be archived.
  assert.match(ordersSource, /status in \('completed', 'cancelled'\)/);
  assert.match(ordersSource, /set archived_at = clock_timestamp\(\)/);
  assert.match(ordersSource, /set archived_at = null/);
  // Bulk sweep is age-bounded and tenant-scoped, never a blanket update.
  assert.match(ordersSource, /created_at < clock_timestamp\(\) - \(\$\{data\.olderThanDays\} \* interval '1 day'\)/);
  assert.match(ordersSource, /tenant_id = any\(\$\{authorizedTenantIds\}::text\[\]\)/);
  // No hard delete of orders anywhere in the Studio order surface.
  assert.doesNotMatch(ordersSource, /delete from orders/i);
});

test("dashboard defaults to the operational list and exposes the archive as an explicit view", () => {
  assert.match(ordersSource, /view: z\.enum\(\["active", "archived"\]\)\.optional\(\)/);
  assert.match(ordersSource, /archivedCount/);
  assert.match(ordersSource, /bulkArchivableCount/);
  assert.match(routeSource, /role="tablist"/);
  assert.match(routeSource, /archiveOrder/);
  assert.match(routeSource, /restoreOrder/);
  assert.match(routeSource, /archiveTerminalOrders/);
});

test("archived orders stay in value and retention analytics (no archived_at filter there)", () => {
  assert.doesNotMatch(valueAnalytics, /archived_at/);
  assert.doesNotMatch(retention, /archived_at/);
});
