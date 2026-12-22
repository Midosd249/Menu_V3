import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// Platform admin QA findings (2026-12-22, live owner account).

const read = (p) => readFile(new URL(`../${p}`, import.meta.url), "utf8");

test("orders tab reloads after auth resolves on direct navigation", async () => {
  const page = await read("src/components/admin/platform-admin-page.tsx");
  assert.ok(page.includes("[tab, orderStatus, orderQuery, isPending, user]"));
});

test("funnel has no email-verified stage and documents the side metric", async () => {
  const funnel = await read("src/lib/menu/activation-funnel.ts");
  assert.ok(!funnel.includes('"emailVerified",\n  "workspace"'));
  assert.match(funnel, /emailVerifiedCount/);
  assert.match(funnel, /Cumulative\/nested/);
  const panel = await read("src/components/admin/activation-funnel-panel.tsx");
  assert.match(panel, /مؤشر جانبي: وثّق الإيميل/);
});

test("expired trials derive an honest status and counts exclude them", async () => {
  const platform = await read("src/lib/menu/platform.ts");
  assert.match(platform, /deriveSubscriptionStatus/);
  assert.match(platform, /trial_expired/);
  assert.match(platform, /expired_trial_count/);
  const page = await read("src/components/admin/platform-admin-page.tsx");
  assert.match(page, /تجربة منتهية/);
  assert.match(page, /تجاوز الحد/);
  assert.match(page, /إيراد شهري متوقع/);
});

test("activation phone falls back to branch and contacted marks are server-backed with local fallback", async () => {
  const platform = await read("src/lib/menu/platform.ts");
  assert.match(platform, /select b\.phone from branches b where b\.tenant_id = t\.id/);
  assert.match(platform, /activation_contact_marks/);
  const migration = await read("migrations/20261025090000_activation_contact_marks.sql");
  assert.match(migration, /create table if not exists menu_v3\.activation_contact_marks/);
  const page = await read("src/components/admin/platform-admin-page.tsx");
  assert.match(page, /getActivationContactMarks/);
  assert.match(page, /لا توجد حسابات مطابقة لبحثك/);
});

test("activity shows Arabic statuses and actor names, projects explain themselves", async () => {
  const page = await read("src/components/admin/platform-admin-page.tsx");
  assert.ok(!page.includes("Actor:"));
  assert.match(page, /actorName/);
  assert.match(page, /مشاريع المواقع/);
  assert.ok(!page.includes('eyebrow="Platform Admin"'));
});

test("brand spec expects one accessible logo name on the homepage", async () => {
  const spec = await read("tests/menuun-brand-browser.spec.ts");
  assert.match(spec, /header a\[aria-label=\\"Menuun\\"\] img/);
  assert.ok(!spec.includes('header img[alt="Menuun — منيو رقمي'));
});
