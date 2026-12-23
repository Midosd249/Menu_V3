import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { deleteWorkspaceCore } from "../src/lib/menu/platform-workspace-delete.server.ts";

// Safe platform workspace deletion, driven against isolated PGlite with
// FK cascades mirroring production migrations.

function toSql(pg) {
  const sql = async (strings, ...values) => {
    let text = strings[0];
    for (let i = 0; i < values.length; i += 1) text += "$" + String(i + 1) + strings[i + 1];
    return (await pg.query(text, values)).rows;
  };
  sql.transaction = async (callback) => {
    await pg.exec("begin");
    try {
      const result = await callback(sql);
      await pg.exec(result && result.ok === false ? "rollback" : "commit");
      return result;
    } catch (error) {
      await pg.exec("rollback");
      throw error;
    }
  };
  return sql;
}

async function setup() {
  const pg = new PGlite();
  await pg.waitReady;
  await pg.exec(`
    create table "user" (id text primary key, name text not null default '', email text not null default '');
    create table verification (id text primary key, identifier text not null);
    create table platform_admins (user_id text primary key);
    create table tenants (id text primary key, slug text not null unique, name_ar text not null, owner_user_id text not null);
    create table tenant_members (tenant_id text not null references tenants(id) on delete cascade, user_id text not null, primary key (tenant_id, user_id));
    create table branches (id text primary key, tenant_id text not null references tenants(id) on delete cascade);
    create table products (id text primary key, tenant_id text not null references tenants(id) on delete cascade);
    create table orders (id text primary key, tenant_id text not null references tenants(id) on delete cascade);
    create table platform_admin_subscription_audit (
      id serial primary key, admin_user_id text not null, target_user_id text,
      tenant_id text references tenants(id) on delete set null,
      action text not null check (action in ('plan_changed','workspace_deleted')),
      reason text, before_state jsonb not null default '{}', after_state jsonb not null default '{}');
    insert into "user" (id) values ('admin'),('owner'),('member'),('shared'),('outsider');
    insert into platform_admins values ('admin');
    insert into tenants values ('t1','test-cafe','مقهى تجريبي','owner'),('t2','keep-cafe','مقهى باقٍ','shared'),('t3','admin-cafe','مقهى المالك','admin');
    insert into tenant_members values ('t1','owner'),('t1','member'),('t1','shared'),('t2','shared'),('t3','admin');
    insert into branches values ('b1','t1');
    insert into products values ('p1','t1');
    insert into orders values ('o1','t1');
    insert into verification values ('v1','owner');
  `);
  return { pg, sql: toSql(pg) };
}

const count = async (pg, table, where = "") =>
  Number((await pg.query(`select count(*)::int as c from ${table} ${where}`)).rows[0].c);

test("non-admin actor is rejected and nothing is deleted", async () => {
  const { pg, sql } = await setup();
  const result = await deleteWorkspaceCore(sql, "outsider", "t1", "test-cafe");
  assert.equal(result.ok, false);
  assert.equal(result.code, "forbidden");
  assert.equal(await count(pg, "tenants", "where id='t1'"), 1);
});

test("platform owner's own workspace is protected", async () => {
  const { pg, sql } = await setup();
  const result = await deleteWorkspaceCore(sql, "admin", "t3", "admin-cafe");
  assert.equal(result.ok, false);
  assert.equal(result.code, "forbidden");
  assert.equal(await count(pg, "tenants", "where id='t3'"), 1);
});

test("wrong confirmation is rejected", async () => {
  const { pg, sql } = await setup();
  const result = await deleteWorkspaceCore(sql, "admin", "t1", "wrong-name");
  assert.equal(result.ok, false);
  assert.equal(result.code, "invalid");
  assert.equal(await count(pg, "tenants", "where id='t1'"), 1);
});

test("deletes workspace with dependencies, audits, and keeps shared member", async () => {
  const { pg, sql } = await setup();
  const result = await deleteWorkspaceCore(sql, "admin", "t1", "مقهى تجريبي");
  assert.equal(result.ok, true);
  assert.deepEqual(result.data.counts, { branches: 1, products: 1, orders: 1, members: 3 });
  assert.deepEqual(result.data.deletedUserIds.sort(), ["member", "owner"]);
  assert.deepEqual(result.data.keptUserIds, ["shared"]);
  assert.equal(await count(pg, "tenants", "where id='t1'"), 0);
  assert.equal(await count(pg, "branches"), 0);
  assert.equal(await count(pg, "products"), 0);
  assert.equal(await count(pg, "orders"), 0);
  assert.equal(await count(pg, "tenant_members", "where tenant_id='t1'"), 0);
  // Owner/member accounts gone; shared member (other workspace) and admin kept.
  assert.equal(await count(pg, '"user"', "where id in ('owner','member')"), 0);
  assert.equal(await count(pg, '"user"', "where id in ('shared','admin')"), 2);
  assert.equal(await count(pg, "verification"), 0);
  // Audit survives with tenant_id nulled by FK and details in before_state.
  const audit = (await pg.query("select tenant_id, action, before_state from platform_admin_subscription_audit")).rows;
  assert.equal(audit.length, 1);
  assert.equal(audit[0].tenant_id, null);
  assert.equal(audit[0].action, "workspace_deleted");
  assert.equal(audit[0].before_state.slug, "test-cafe");
});
