import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const shell = read("src/components/studio-shell.tsx");

test("batch A: fake Publishing nav entry is gone from sheet and search sources", () => {
  assert.doesNotMatch(shell, /hash: "publishing"/);
  assert.doesNotMatch(shell, /label: \{ ar: "النشر"/);
  // the anchor itself stays reachable inside Settings
  assert.match(read("src/routes/studio/settings.tsx"), /id="publishing"/);
});

test("batch A: actions header is a section so the global header rule cannot blank it", () => {
  const actions = read("src/routes/studio/intelligence-actions.tsx");
  assert.match(actions, /<section className="rounded-3xl border border-line bg-ink/);
  assert.doesNotMatch(actions, /<header className="rounded-3xl border border-line bg-ink/);
});

test("batch A: team removal button has visible text and owner reason", () => {
  const team = read("src/routes/studio/team.tsx");
  assert.match(team, /إزالة العضو/);
  assert.match(team, /المالك لا يُزال من هنا/);
});

test("batch B: bottom bar is home, menu, orders with badge, preview, more", () => {
  assert.match(shell, /label: \{ ar: "الرئيسية"/);
  assert.match(shell, /to: "\/studio\/preview", icon: Eye, label: \{ ar: "المعاينة"/);
  assert.match(shell, /badge: item\.to === "\/studio\/orders" \? notificationSummary\.newCount/);
  assert.doesNotMatch(shell, /to: "\/studio\/growth", icon: Sparkles, label: \{ ar: "النمو"/);
});

test("batch B: more sheet is nine described owner-language rows", () => {
  for (const label of ["الأداء والنصائح", "العملاء والتقييمات", "الأحجام والإضافات", "استيراد قائمة جاهزة", "الشعار والروابط", "تصميم المنيو", "رمز QR والمشاركة"]) {
    assert.match(shell, new RegExp(label));
  }
  assert.doesNotMatch(shell, /الأصناف والفئات|الضيوف والاحتفاظ|نظرة عامة/);
});

test("batch B: preview is the share center", () => {
  const preview = read("src/routes/studio/preview.tsx");
  assert.match(preview, /فتح المنيو الحي/);
  assert.match(preview, /نسخ الرابط/);
  assert.match(preview, /رمز QR والمشاركة/);
  assert.match(preview, /منشور — يراه الضيوف|مسودة — لا يراها الضيوف بعد/);
});

test("batch C: performance cluster shares one tab bar and old routes stay", () => {
  const tabs = read("src/components/studio-performance-tabs.tsx");
  for (const route of ["/studio/growth", "/studio/analytics", "/studio/intelligence-actions", "/studio/reports"]) {
    assert.match(tabs, new RegExp(route.replaceAll("/", "\\/")));
  }
  for (const file of [
    "src/components/studio-growth-workspace.tsx",
    "src/routes/studio/analytics.tsx",
    "src/routes/studio/intelligence.tsx",
    "src/routes/studio/intelligence-actions.tsx",
    "src/routes/studio/reports.tsx",
  ]) {
    assert.match(read(file), /StudioPerformanceTabs/, file);
  }
});
