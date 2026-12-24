import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import {
  applyPgliteMigrations,
  isPgliteSkippedMigration,
  PGLITE_BOOTSTRAP_SQL,
  PGLITE_DEMO_SEED_SQL,
  PGLITE_SKIPPED_MIGRATIONS,
} from "../src/lib/pglite-bootstrap.ts";
import { pendingMigrations } from "../scripts/migration-plan.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// Regression: a clean local PGlite boot used to skip every menu_v3-qualified
// migration, so Studio could not load at all before deploy (missing
// tenant_members.is_active). The bootstrap now mirrors production's
// menu_v3-first search_path and executes the real migration set.
test("PGlite bootstrap executes the real migrations and Studio's schema exists", async () => {
  const pg = new PGlite();
  await pg.waitReady;
  await pg.exec(PGLITE_BOOTSTRAP_SQL);
  await pg.exec(
    "create table if not exists public._migrations (name text primary key, applied_at timestamptz not null default now())",
  );

  const files = readdirSync(join(ROOT, "migrations")).filter((name) =>
    name.endsWith(".sql"),
  );
  const entries = pendingMigrations(files, []).map(({ name }) => ({
    name,
    sql: readFileSync(join(ROOT, "migrations", name), "utf8"),
  }));
  const { applied, skipped } = await applyPgliteMigrations(pg, entries);

  assert.ok(entries.length >= 75, "all real migrations are present");
  assert.deepEqual(
    [...skipped].sort(),
    Object.keys(PGLITE_SKIPPED_MIGRATIONS).sort(),
    "only the documented local-only skips may be skipped",
  );
  assert.equal(applied.length, entries.length - skipped.length);
  assert.ok(applied.includes("20260903008000_roles_permissions_foundation.sql"));
  assert.ok(applied.includes("20260930020000_product_offers.sql"));

  const recorded = await pg.query("select count(*)::int as c from public._migrations");
  assert.equal(recorded.rows[0].c, entries.length);

  // The exact column whose absence broke local Studio (getMyStudio).
  const member = await pg.query(
    "select is_active from tenant_members where tenant_id = 'demo-nafas'",
  );
  assert.equal(member.rows.length, 1);
  assert.equal(member.rows[0].is_active, true);

  // Qualified and unqualified runtime queries resolve to the same schema.
  const qualified = await pg.query(
    "select count(*)::int as c from menu_v3.products where tenant_id = 'demo-nafas'",
  );
  const unqualified = await pg.query(
    "select count(*)::int as c from products where tenant_id = 'demo-nafas'",
  );
  assert.ok(qualified.rows[0].c > 0);
  assert.equal(unqualified.rows[0].c, qualified.rows[0].c);

  // Subscription foundation the billing page joins against.
  const plans = await pg.query(
    "select code from subscription_plans order by monthly_price_sar",
  );
  assert.deepEqual(
    plans.rows.map((row) => row.code),
    ["free", "starter", "pro"],
  );
  const subscription = await pg.query(
    "select status from tenant_subscriptions where tenant_id = 'demo-nafas'",
  );
  assert.equal(subscription.rows.length, 1);

  // Demo identity seed: billing's owner join and the dev user's
  // membership both resolve locally.
  await pg.exec(PGLITE_DEMO_SEED_SQL);
  await pg.exec(PGLITE_DEMO_SEED_SQL); // idempotent
  const billingJoin = await pg.query(
    `select sp.code from tenants t
     join "user" u on u.id = t.owner_user_id
     join tenant_subscriptions ts on ts.tenant_id = t.id
     join subscription_plans sp on sp.id = ts.plan_id
     where t.id = 'demo-nafas'`,
  );
  assert.equal(billingJoin.rows.length, 1);
  const devMember = await pg.query(
    "select role from tenant_members where tenant_id = 'demo-nafas' and user_id = 'dev-user' and is_active = true",
  );
  assert.equal(devMember.rows[0].role, "owner");

  // Theme columns from 0007 (the menu_v3 repair of skipped 0006).
  const tenant = await pg.query(
    "select theme_key, is_published from tenants where id = 'demo-nafas'",
  );
  assert.ok(tenant.rows[0].theme_key);
  await pg.close();
});

test("PGlite skip list stays explicit and production path is untouched", () => {
  for (const [name, reason] of Object.entries(PGLITE_SKIPPED_MIGRATIONS)) {
    assert.ok(isPgliteSkippedMigration(name));
    assert.ok(reason.length > 10, `${name} needs a documented reason`);
  }
  assert.equal(isPgliteSkippedMigration("20260903008000_roles_permissions_foundation.sql"), false);
  const db = readFileSync(join(ROOT, "src/lib/db.ts"), "utf8");
  assert.doesNotMatch(db, /isPgliteIncompatibleMigration/);
  // Postgres still pins the production search_path and never bootstraps.
  assert.match(db, /options: `-c search_path=\$\{POSTGRES_SCHEMA\},public`/);
  assert.match(db, /dbSource === "postgres" \? createPostgresSql\(\) : createPgliteSql\(\)/);
});
