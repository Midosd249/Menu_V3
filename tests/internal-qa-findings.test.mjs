import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { arabicCount } from "../src/lib/utils.ts";

// Internal QA findings (2026-12-22, live owner account, mobile).

const read = (p) => readFile(new URL(`../${p}`, import.meta.url), "utf8");

test("arabicCount uses correct plural forms with spacing", () => {
  const branch = { one: "فرع واحد", two: "فرعان", few: "فروع", many: "فرعاً" };
  assert.equal(arabicCount(1, branch), "1 فرع واحد");
  assert.equal(arabicCount(2, branch), "2 فرعان");
  assert.equal(arabicCount(5, branch), "5 فروع");
  assert.equal(arabicCount(20, branch), "20 فرعاً");
  assert.equal(arabicCount(0, branch), "0 فرعاً");
});

test("item sheets clear stale validation error when selection changes", async () => {
  for (const file of [
    "src/components/public-menu.tsx",
    "src/components/templates/contemporary-restaurant.tsx",
    "src/components/templates/signal-table.tsx",
    "src/components/templates/specialty-cafe.tsx",
    "src/components/templates/taste.tsx",
  ]) {
    const src = await read(file);
    assert.match(src, /useEffect\(\(\) => \{ setError\(""\); \}, \[selected\]\)/, file);
    assert.match(src, /optionsIncomplete/, file);
    assert.match(src, /aria-disabled=\{optionsIncomplete/, file);
  }
});

test("login and sign-out errors/labels are localized", async () => {
  const login = await read("src/routes/login.tsx");
  assert.match(login, /البريد الإلكتروني أو كلمة المرور غير صحيحة/);
  assert.match(login, /رقم الجوال أو كلمة المرور غير صحيحة/);
  assert.doesNotMatch(login, /throw new Error\(result\.error\.message\)/);
  const gates = await read("src/lib/auth/gates.tsx");
  assert.match(gates, /تسجيل الخروج/);
});

test("owner-facing surfaces drop internal jargon and SAR in Arabic", async () => {
  const customers = await read("src/components/studio-customers-workspace.tsx");
  assert.doesNotMatch(customers, /R9|أو churn score|أو cohort|cohorts أو/);
  const growth = await read("src/lib/menu/growth-engine.ts");
  assert.doesNotMatch(growth, /(titleAr|primaryMetricAr|guardrailAr): "[^"]*(WhatsApp CTA|WhatsApp-click|product-view)/);
  const qr = await read("src/routes/studio/qr.tsx");
  assert.doesNotMatch(qr, /اشتراط Premium/);
  const orders = await read("src/routes/studio/orders.tsx");
  assert.match(orders, /ر\.س/);
});

test("studio mobile nav highlights More off primary tabs and never double-highlights", async () => {
  const shell = await read("src/components/studio-shell.tsx");
  assert.match(shell, /active: moreOpen \|\| !PRIMARY_NAV\.some/);
  assert.doesNotMatch(shell, /pathname\.startsWith\(item\.to\)/);
});

test("public header logos are decorative inside named links", async () => {
  for (const file of [
    "src/routes/index.tsx",
    "src/routes/pricing.tsx",
    "src/routes/themes/index.tsx",
    "src/routes/terms.tsx",
    "src/routes/privacy.tsx",
  ]) {
    const src = await read(file);
    assert.match(src, /<MenuunLogo lang=\{lang\} decorative|<MarketingHeader/, file);
  }
});

test("essential preview banner keeps dark background and route pending replaces stale content", async () => {
  const css = await read("src/theme-essential.css");
  assert.match(css, /owner-preview-banner \{\s+background: var\(--essential-hero\)/);
  const router = await read("src/router.tsx");
  assert.match(router, /defaultPendingComponent: RoutePending/);
});
