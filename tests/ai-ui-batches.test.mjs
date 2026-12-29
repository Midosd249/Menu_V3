import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("dark chrome: inverse bg-ink containers flip text to dark ink (was 1.00:1)", () => {
  const css = read("src/platform-theme.css");
  assert.match(css, /\.bg-ink:not\(a\):not\(button\)/);
  assert.match(css, /color: #0F1115 !important/);
});

test("product editor: AI failure is visible inside the sheet, tags actually save", () => {
  const page = read("src/components/studio-menu-workspace-page.tsx");
  assert.match(page, /role="alert"[^>]*>\{aiError\}/);
  assert.match(page, /لم يتغير شيء في المسودة/);
  assert.match(page, /tags: parseTagsInput\(draft\.tags\)/);
  assert.match(page, /إضافة إلى حقل الوسوم/);
  const owner = read("src/lib/menu/owner.ts");
  assert.match(owner, /tags = \$\{data\.tags \?\? \[\]\}::text\[\]/);
  assert.match(owner, /allergens, tags/);
});

test("bulk allergens: suggestion never writes, confirmation is explicit and owner-gated", () => {
  const server = read("src/lib/menu/ai-ui.ts");
  const suggest = server.slice(server.indexOf("suggestAllergensBulk"), server.indexOf("confirmAllergens"));
  assert.doesNotMatch(suggest, /update products|insert into/);
  assert.match(server, /canConfirm\(member\.role\)/);
  assert.match(server, /coalesce\(trim\(allergens\), ''\) = ''/);
  const panels = read("src/components/studio/ai-ui-panels.tsx");
  assert.match(panels, /checked: false/);
  assert.match(panels, /أؤكد وأحفظ المحدد/);
});

test("upsell approval UI calls the existing owner endpoints", () => {
  const panels = read("src/components/studio/ai-ui-panels.tsx");
  assert.match(panels, /getUpsellInsights/);
  assert.match(panels, /approveUpsell/);
  assert.match(panels, /dismissUpsell/);
  assert.match(panels, /getUpsellMeasurement/);
  assert.match(read("src/components/studio-growth-workspace.tsx"), /UpsellApprovalPanel/);
});

test("hero, weekly actions, messy order and rating drafts are mounted", () => {
  assert.match(read("src/components/studio-home.tsx"), /MenuFromPhotoHero/);
  assert.match(read("src/components/studio-home.tsx"), /WeeklyActionsPanel/);
  assert.match(read("src/components/studio/menu-import-panel.tsx"), /MenuFromPhotoHero embedded/);
  assert.match(read("src/routes/studio/orders.tsx"), /MessyOrderPanel/);
  assert.match(read("src/components/studio-customers-workspace.tsx"), /RatingReplyDraft/);
  const panels = read("src/components/studio/ai-ui-panels.tsx");
  assert.match(panels, /لا يُنشر شيء تلقائياً/);
  assert.match(panels, /الرسائل الصوتية غير مفعّلة بعد/);
});
