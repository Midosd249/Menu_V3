/**
 * Local PGlite bootstrap: make the preview database mirror production's
 * schema layout instead of skipping schema-qualified migrations.
 *
 * Production runs with `search_path = menu_v3, public`, so unqualified DDL
 * lands in `menu_v3` and `menu_v3.`-qualified DDL targets the same schema.
 * The old PGlite path kept everything in `public` and recorded every
 * `menu_v3.`-qualified migration (54 of 75) as skipped without executing it,
 * which left local Studio broken: e.g. `tenant_members.is_active`
 * (20260903008000) never existed locally while `getMyStudio` queries it.
 *
 * This module is PGlite-only. The Postgres/production path in db.ts never
 * imports or executes any of it.
 */

export interface PgliteTx {
  exec(sql: string): Promise<unknown>;
  query<T = Record<string, unknown>>(
    text: string,
    params?: unknown[],
  ): Promise<{ rows: T[] }>;
}

export interface PgliteLike extends PgliteTx {
  transaction<T>(callback: (tx: PgliteTx) => Promise<T>): Promise<T>;
}

/**
 * Migrations that genuinely cannot run on a fresh local database. Each is
 * recorded as applied (skipped) locally only; production still runs them.
 * Keep this list explicit and minimal — a new entry needs a reason here.
 */
export const PGLITE_SKIPPED_MIGRATIONS: Readonly<Record<string, string>> = {
  // Targets the legacy Menu V2 `public.tenants` table, which does not exist
  // locally. 0007 applies the same theme columns to `menu_v3.tenants`.
  "0006_theme_engine.sql": "legacy public.tenants (Menu V2); superseded locally by 0007",
  // Data migration for one specific production tenant UUID; its menu rows
  // violate FKs locally because that tenant does not exist here.
  "20260913002000_golden_demo_sura_table.sql": "production-tenant data migration",
  // Deletes from legacy `public.service_requests` (absent locally). The rest
  // only re-creates the tenant-insert guard that 20260917100000 already
  // installed, and the tables it clears are empty in a fresh local database.
  "20260917160000_retire_legacy_customer_request_flows.sql":
    "legacy public.service_requests absent locally",
};

export function isPgliteSkippedMigration(name: string): boolean {
  return Object.prototype.hasOwnProperty.call(PGLITE_SKIPPED_MIGRATIONS, name);
}

/**
 * Schema, Supabase API roles that migrations GRANT/REVOKE against, and the
 * production search_path. Roles are NOLOGIN: they exist only so grant and
 * policy DDL resolves exactly as it does on Supabase.
 */
export const PGLITE_BOOTSTRAP_SQL = `
create schema if not exists menu_v3;
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
end $$;
set search_path = menu_v3, public;
`;

/**
 * 20260903010000 (entitlements) reads menu_v3.subscription_plans /
 * tenant_subscriptions, but the migration creating them
 * (20260903025817) sorts after it — in production the tables already
 * existed. Create them, byte-equivalent to 20260903025817's
 * CREATE TABLE IF NOT EXISTS, immediately before the entitlements
 * migration runs locally; that later migration then seeds plans and
 * subscriptions as usual.
 */
const PGLITE_SUBSCRIPTION_TABLES_SQL = `
CREATE TABLE IF NOT EXISTS menu_v3.subscription_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  max_branches INTEGER NOT NULL CHECK (max_branches > 0),
  max_products INTEGER NOT NULL CHECK (max_products > 0),
  max_team_members INTEGER NOT NULL CHECK (max_team_members > 0),
  monthly_price_sar NUMERIC(10,2) NOT NULL CHECK (monthly_price_sar >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS menu_v3.tenant_subscriptions (
  tenant_id TEXT PRIMARY KEY REFERENCES menu_v3.tenants(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES menu_v3.subscription_plans(id),
  status TEXT NOT NULL DEFAULT 'trialing'
    CHECK (status IN ('trialing','active','past_due','cancelled')),
  trial_ends_at TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

const SUBSCRIPTION_ENTITLEMENTS_MIGRATION = "20260903010000_subscription_entitlements.sql";

export type PgliteMigrationEntry = { name: string; sql: string };

/**
 * Apply pending migrations (already in apply order) to a bootstrapped
 * PGlite database, recording each in public._migrations. Skipped
 * migrations are recorded without executing, exactly like applied ones,
 * so they are not retried on the next boot.
 */
export async function applyPgliteMigrations(
  pg: PgliteLike,
  entries: readonly PgliteMigrationEntry[],
): Promise<{ applied: string[]; skipped: string[] }> {
  const applied: string[] = [];
  const skipped: string[] = [];
  for (const { name, sql } of entries) {
    await pg.transaction(async (tx) => {
      if (isPgliteSkippedMigration(name)) {
        skipped.push(name);
      } else {
        // Migrations may SET search_path for themselves; start each one
        // from the production path regardless of what the previous left.
        await tx.exec("set local search_path = menu_v3, public");
        if (name === SUBSCRIPTION_ENTITLEMENTS_MIGRATION) {
          await tx.exec(PGLITE_SUBSCRIPTION_TABLES_SQL);
        }
        await tx.exec(sql);
        applied.push(name);
      }
      await tx.query("insert into public._migrations (name) values ($1)", [name]);
    });
    // A migration's session-level SET survives its transaction; restore the
    // production path so runtime queries resolve like production.
    await pg.exec("set search_path = menu_v3, public");
  }
  return { applied, skipped };
}

/**
 * Local-only demo identity repair, executed after migrations on every
 * PGlite boot (idempotent). The seed tenant's owner (`system-demo`) has no
 * row in "user", so owner-joined surfaces (billing, team list) came up
 * empty locally, and the auth-disabled dev user (`dev-user`) had no
 * membership, so a clean local Studio opened on onboarding instead of the
 * demo restaurant. Production never runs this.
 */
export const PGLITE_DEMO_SEED_SQL = `
insert into "user" ("id", "name", "email", "emailVerified")
values
  ('system-demo', 'مالك تجريبي', 'demo@menuun.local', true),
  ('dev-user', 'Dev User', 'dev@menuun.local', true)
on conflict ("id") do nothing;
insert into tenant_members (tenant_id, user_id, role, access_role)
select 'demo-nafas', 'dev-user', 'owner', 'tenant_owner'
where exists (select 1 from tenants where id = 'demo-nafas')
  and not exists (
    select 1 from tenant_members
    where tenant_id = 'demo-nafas' and user_id = 'dev-user'
  )
on conflict do nothing;
update tenant_members set role = 'owner', access_role = 'tenant_owner'
where tenant_id = 'demo-nafas' and user_id = 'dev-user'
  and (role <> 'owner' or access_role <> 'tenant_owner');
`;
