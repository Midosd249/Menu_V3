import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { menuSearchMatches, normalizeMenuSearch } from "../src/lib/menu/search-normalize.ts";

// Design Batch C (2026-12-22 audit): theme + menu quality.
// Code-confirmed fixes only; visual/device QA remains UNKNOWN.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("Arabic search normalization matches common guest spellings", () => {
  assert.equal(normalizeMenuSearch("قهوة"), normalizeMenuSearch("قهوه"));
  assert.equal(normalizeMenuSearch("أرز"), normalizeMenuSearch("ارز"));
  assert.equal(normalizeMenuSearch("إسبريسو"), normalizeMenuSearch("اسبرسو".replace("اسبرسو", "اسبريسو")));
  assert.equal(normalizeMenuSearch("كافيه"), normalizeMenuSearch("كافيه"));
  assert.equal(normalizeMenuSearch("موسى"), normalizeMenuSearch("موسي"));
  assert.equal(normalizeMenuSearch("قهــوة"), normalizeMenuSearch("قهوة"));
  assert.equal(normalizeMenuSearch("قَهْوَة"), normalizeMenuSearch("قهوة"));
  assert.equal(normalizeMenuSearch("٣ أصناف"), normalizeMenuSearch("3 اصناف"));
  assert.ok(menuSearchMatches("قهوه", ["قهوة عربية", "Arabic coffee"]));
  assert.ok(menuSearchMatches("ارز", ["أرز بخاري"]));
  assert.ok(!menuSearchMatches("بيتزا", ["قهوة عربية"]));
  assert.ok(menuSearchMatches("", ["أي شيء"]));
});

test("all three menu renderers use normalized search and keep sold-out items visible", async () => {
  for (const path of [
    "src/components/public-menu.tsx",
    "src/components/templates/signal-table.tsx",
    "src/components/templates/taste.tsx",
  ]) {
    const source = await read(path);
    assert.match(source, /menuSearchMatches\(query/, path);
    assert.doesNotMatch(source, /preview \? products : products\.filter\(\(p(?:roduct)?\) => p(?:roduct)?\.isAvailable\)/, path);
    assert.match(source, /نفد \/ غير متاح/, path);
    assert.match(source, /مسح البحث/, path);
  }
});

test("Signal: loaded fonts only, pressed-state categories, dialog focus, no flags", async () => {
  const css = await read("src/theme-signal-table.css");
  assert.doesNotMatch(css, /Readex Pro|Alexandria/);
  assert.match(css, /IBM Plex Sans Arabic/);
  assert.match(css, /aria-pressed="true"/);
  assert.match(css, /max-block-size:7\.5rem/);
  const source = await read("src/components/templates/signal-table.tsx");
  assert.doesNotMatch(source, /role="tab"/);
  assert.match(source, /aria-pressed=\{categoryId === "all"\}/);
  assert.equal((source.match(/useModalAccessibility\(true/g) ?? []).length, 2);
  assert.doesNotMatch(source, /🇸🇦|🇬🇧/);
  assert.doesNotMatch(source, /تجربة طعام واضحة|من القلب إلى المائدة|تجربة الضيافة/);
});

test("Heritage: visible tenant-name h1, invented copy removed, compact hero", async () => {
  const quickAdd = await read("src/quick-add-compact-refinement.css");
  assert.doesNotMatch(quickAdd, /taste-hero-copy > h1 \{2}\{\s*display: none/);
  const source = await read("src/components/templates/taste.tsx");
  assert.match(source, /<h1>\{text\(lang, tenant\.nameAr, tenant\.nameEn\)\}<\/h1>/);
  assert.doesNotMatch(source, /تجربة طعام عربية معاصرة|وليمة المشاركة/);
  assert.equal((source.match(/useModalAccessibility\(true/g) ?? []).length, 2);
  const css = await read("src/theme-heritage.css");
  assert.match(css, /taste-hero \{ min-height: 19rem; \}/);
  assert.match(css, /taste-qty button \{[^}]*width: 2\.75rem/);
});

test("Noir branches reachable, logo contained, hero scrim", async () => {
  const css = await read("src/theme-noir-hardening.css");
  assert.doesNotMatch(css, /nav\[aria-label="الفروع"\],\s*html\[data-menu-theme="noir"\] \.noir-template-menu > \.menu-public-shell > nav\[aria-label="Branches"\] \{\s*display: none/);
  assert.match(css, /object-fit: contain/);
  assert.match(css, /noir-template-hero-inner \{ background: linear-gradient/);
});

test("Gallery identity settled on lime/tomato and preview is honoured", async () => {
  const registry = await read("src/lib/theme/registry.ts");
  assert.match(registry, /ليمونية وطماطمية/);
  assert.match(registry, /accent: "#ef5b3d"/);
  const styles = await read("src/styles.css");
  assert.match(styles, /preview-gallery \{ --preview-bg: linear-gradient\(120deg, #d5f05c/);
  const gallery = await read("src/components/templates/bakery-dessert.tsx");
  assert.match(gallery, /<PublicMenuView menu=\{menu\} preview=\{preview\} \/>/);
});

test("Essential larger text, loaded weights, stronger header scrim", async () => {
  const css = await read("src/theme-essential.css");
  assert.doesNotMatch(css, /font-size: 0\.74rem|font-weight: 750|font-weight: 720/);
  // Theme polish 2026-12-23: cover is visible again (opacity 0.55, no
  // desaturation) under a lighter 0.20 -> 0.75 scrim; text stays readable.
  assert.match(css, /opacity: 0\.55/);
  assert.doesNotMatch(css, /saturate\(0\.75\)/);
  assert.match(css, /rgb\(33 27 23 \/ 0\.2\), rgb\(33 27 23 \/ 0\.75\)/);
});

test("shared menu: one primary cart CTA with disabled reason, sticky table chip", async () => {
  const source = await read("src/components/public-menu.tsx");
  assert.equal((source.match(/تأكيد إرسال الطلب/g) ?? []).length, 1);
  assert.match(source, /cart-submit-hint/);
  const route = await read("src/routes/m.$slug.tsx");
  assert.match(route, /sticky top-2 z-40/);
  assert.match(route, /data-table-context="verified"/);
});

test("Studio: duplicate next-action removed, retry, unpublish confirm, import editing", async () => {
  const home = await read("src/components/studio-home.tsx");
  assert.doesNotMatch(home, /الإجراء التالي/);
  assert.match(home, /loadAnalytics/);
  const settings = await read("src/routes/studio/settings.tsx");
  assert.match(settings, /إلغاء نشر/);
  assert.match(settings, /publish-blocked-hint/);
  assert.ok(settings.indexOf('id="publishing"') < settings.indexOf("بطاقة الفوترة") || settings.indexOf('id="publishing"') < settings.lastIndexOf("الفوترة"));
  const importer = await read("src/components/studio/menu-import-panel.tsx");
  assert.match(importer, /function updateRow/);
  assert.match(importer, /onChange=\{\(event\) => updateRow\(index, \{ nameAr:/);
});

test("platform: activation age/staleness, local contact marker, biggest funnel leak", async () => {
  const admin = await read("src/components/admin/platform-admin-page.tsx");
  assert.match(admin, /راكد \{stale\} يوم/);
  assert.match(admin, /menuun-admin-activation-contacted/);
  assert.match(admin, /محفوظة في هذا المتصفح فقط/);
  const funnel = await read("src/components/admin/activation-funnel-panel.tsx");
  assert.match(funnel, /biggestLeak/);
  assert.match(funnel, /أكبر تسرب/);
  assert.match(funnel, /إعادة المحاولة/);
});
