import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(ROOT, path), "utf8");

test("Studio theme cards show a real-data menu thumbnail, not abstract gradients", () => {
  const design = read("src/routes/studio/design.tsx");
  assert.match(design, /ThemeThumbnail/);
  assert.match(design, /tenant=\{snapshot\.tenant\}/);
  assert.match(design, /products=\{snapshot\.products\}/);
  assert.doesNotMatch(design, /menu-theme-preview/);
  assert.doesNotMatch(design, /preview-orb/);

  const thumb = read("src/components/theme-thumbnail.tsx");
  assert.match(thumb, /data-theme-thumbnail=\{theme\.key\}/);
  // Tenant's own cover/logo, categories and priced products drive the preview.
  assert.match(thumb, /tenant\.coverUrl/);
  assert.match(thumb, /tenant\.logoUrl/);
  assert.match(thumb, /price\(item\.price\)/);
  // Theme identity comes from registry tokens, preserving the five themes.
  assert.match(thumb, /theme\.tokens\.colors/);
  assert.match(thumb, /theme\.key === "gallery"/);
  // Broken product images degrade to an initial, not a broken-image icon.
  assert.match(thumb, /onError=\{\(\) => setBroken\(true\)\}/);
});

test("no theme is labelled Premium next to the all-designs-free promise", () => {
  const registry = read("src/lib/theme/registry.ts");
  assert.doesNotMatch(registry, /بريميوم/);
  assert.doesNotMatch(registry, /\{ ar: "[^"]*", en: "Premium" \}/);
  assert.match(registry, /تجربة ضيافة/);
  assert.match(registry, /هوية عربية/);
  const design = read("src/routes/studio/design.tsx");
  assert.match(design, /كل التصاميم متاحة مجاناً/);
});

test("publishing and billing are first-class Studio navigation entries", () => {
  const shell = read("src/components/studio-shell.tsx");
  assert.match(shell, /\{ to: "\/studio\/billing", icon: CreditCard, label: \{ ar: "الفوترة والخطة"/);
  assert.match(shell, /\{ to: "\/studio\/settings", hash: "publishing", icon: Rocket, label: \{ ar: "النشر"/);
  // Both desktop sidebar and mobile "More" render the same sections.
  assert.match(shell, /hash=\{item\.hash\}/g);
  assert.equal(shell.match(/hash=\{item\.hash\}/g).length, 2);
  // Billing stays owner/admin-only in nav, matching the server gate.
  assert.match(shell, /to: "\/studio\/billing"[^\n]*permission: "settings\.write"/);
  const settings = read("src/routes/studio/settings.tsx");
  assert.match(settings, /id="publishing"/);
});

test("billing page shows plan limits with live usage", () => {
  const billing = read("src/lib/menu/billing.ts");
  assert.match(billing, /sp\.max_branches/);
  assert.match(billing, /usage_products/);
  assert.match(billing, /usage_team_members/);
  assert.match(billing, /maxProducts: String\(row\.plan_code\) === "pro"/);
  const page = read("src/routes/studio/billing.tsx");
  assert.match(page, /data-plan-limits/);
  assert.match(page, /حدود خطتك واستهلاكك/);
  assert.match(page, /billing\.usage\.products/);
  assert.match(page, /role="progressbar"/);
});

test("team table stacks on mobile instead of clipping columns", () => {
  const team = read("src/routes/studio/team.tsx");
  assert.match(team, /data-team-member-row className="grid grid-cols-1/);
  assert.match(team, /sm:grid-cols-\[minmax\(160px,1fr\)_120px/);
  assert.match(team, /data-team-table-header className="hidden[^"]*sm:grid/);
  // No fixed minimum column widths remain on the mobile layout.
  assert.doesNotMatch(team, /grid-cols-\[minmax\(180px/);
  // Stacked fields keep visible labels on mobile.
  assert.match(team, /sm:hidden">\{lang === "ar" \? "الدور"/);
  assert.match(team, /sm:hidden">\{lang === "ar" \? "الفروع"/);
});

test("global Studio search finds pages, products and categories (Arabic-aware)", async () => {
  const { filterStudioSearch, normalizeStudioSearch } = await import(
    "../src/lib/menu/studio-search.ts"
  );
  const entries = [
    { id: "page:/studio/billing#", kind: "page", titleAr: "الفوترة والخطة", titleEn: "Billing & plan", to: "/studio/billing" },
    { id: "page:/studio/settings#publishing", kind: "page", titleAr: "النشر", titleEn: "Publishing", to: "/studio/settings", hash: "publishing" },
    { id: "product:1", kind: "product", titleAr: "قهوة عربية", titleEn: "Arabic coffee", subtitleAr: "القهوة", to: "/studio/menu", query: "قهوة عربية" },
    { id: "category:1", kind: "category", titleAr: "الحلويات", titleEn: "Sweets", to: "/studio/menu", query: "الحلويات" },
  ];
  assert.equal(filterStudioSearch(entries, "فوترة")[0].to, "/studio/billing");
  assert.equal(filterStudioSearch(entries, "النشر")[0].hash, "publishing");
  // ة/ه and diacritic-insensitive matching.
  assert.equal(normalizeStudioSearch("قَهْوَة"), "قهوه");
  assert.equal(filterStudioSearch(entries, "قهوه")[0].kind, "product");
  assert.equal(filterStudioSearch(entries, "sweets")[0].kind, "category");
  assert.equal(filterStudioSearch(entries, "لا يوجد هذا").length, 0);
  // Empty query lists destinations only (sitemap behaviour).
  assert.deepEqual(
    filterStudioSearch(entries, "").map((entry) => entry.kind),
    ["page", "page"],
  );

  const shell = read("src/components/studio-shell.tsx");
  assert.match(shell, /StudioGlobalSearch entries=\{searchEntries\}/);
  assert.match(shell, /snapshot\.products\.map/);
  const dialog = read("src/components/studio-global-search.tsx");
  assert.match(dialog, /data-studio-global-search/);
  assert.match(dialog, /event\.key\.toLowerCase\(\) === "k"/);
  assert.match(dialog, /ArrowDown/);
  const menuRoute = read("src/routes/studio/menu.tsx");
  assert.match(menuRoute, /validateSearch/);
});

test("team invitations are emailed via the existing Resend sender, link as fallback", () => {
  const invitations = read("src/lib/menu/team-invitations.ts");
  assert.match(invitations, /import \{ sendMenuunEmail \} from "@\/lib\/auth\/email"/);
  assert.match(invitations, /await sendMenuunEmail\(\{/);
  assert.match(invitations, /actionUrl: `\$\{invitationAppUrl\(\)\}\/invite\/\$\{encodeURIComponent\(token\)\}`/);
  // No new credentials: the shared sender owns RESEND_API_KEY / from address.
  assert.doesNotMatch(invitations, /RESEND_API_KEY/);
  const email = read("src/lib/auth/email.ts");
  assert.match(email, /process\.env\.RESEND_API_KEY/);
  // Delivery failure must not fail the invitation; UI reports honestly.
  assert.match(invitations, /let emailSent = false/);
  assert.match(invitations, /catch \(emailError\)/);
  assert.match(invitations, /emailSent \}/);
  const team = read("src/routes/studio/team.tsx");
  assert.match(team, /lastCreated\.emailSent/);
  assert.match(team, /تم إرسال الدعوة بالبريد إلى المدعو/);
  assert.match(team, /تعذر إرسال البريد تلقائياً/);
});
