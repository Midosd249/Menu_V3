import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// Design Batch A (2026-12-22 audit): conversion/trust fixes confirmed in code.

function luminance(hex) {
  const value = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((offset) => {
    const channel = Number.parseInt(value.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

test("Signal cart trigger centers with physical left so RTL does not push it off-screen", async () => {
  const css = await readFile("src/theme-signal-table.css", "utf8");
  const rule = css.match(/\.signal-cart-trigger\{[^}]+\}/)?.[0] ?? "";
  assert.match(rule, /left:50%/);
  assert.doesNotMatch(rule, /inset-inline-start:50%/);
});

test("Heritage order success shows the order number, not the success object", async () => {
  const source = await readFile("src/components/templates/taste.tsx", "utf8");
  assert.match(source, /رقم الطلب #\$\{success\.number\}/);
  assert.doesNotMatch(source, /#\$\{success\}/);
});

test("Signal cards, dialog, and quick-add honor active offer prices", async () => {
  const source = await readFile("src/components/templates/signal-table.tsx", "utf8");
  assert.match(source, /function SignalPrice/);
  assert.match(source, /<SignalPrice lang=\{lang\} product=\{p\} offer=\{menu\.productOffers\?\.\[p\.id\]\} className="signal-card-price"/);
  assert.match(source, /<SignalPrice lang=\{lang\} product=\{p\} offer=\{menu\.productOffers\?\.\[p\.id\]\} className="signal-product-price"/);
  assert.match(source, /calculateOffer\(product\.price, 0, 1, offer\)\.discountedBaseUnitPrice/);
  assert.match(source, /offer=\{menu\.productOffers\?\.\[selected\.id\]\}/);
});

test("Gallery price colors pass AA on paper, lime, and tomato cards", async () => {
  // Theme polish 2026-12-23: three-way paper/lime/soft-tomato rotation,
  // always with dark ink text so name, description, and price stay readable.
  const css = await readFile("src/theme-gallery-canva-parity.css", "utf8");
  assert.match(css, />span bdi\{color:#a93218!important\}/);
  assert.match(css, /nth-child\(3n\+2\)[^}]*>span bdi,[^}]*nth-child\(3n\)[^}]*>span bdi\{color:var\(--gallery-ink\)!important\}/);
  assert.ok(contrast("#a93218", "#fffaf2") >= 4.5);
  assert.ok(contrast("#17140f", "#d5f05c") >= 4.5);
  assert.ok(contrast("#17140f", "#f7b09c") >= 4.5);
});

test("Heritage gold text passes AA on cream and behind white button text", async () => {
  const css = await readFile("src/theme-heritage.css", "utf8");
  const gold = css.match(/--taste-gold: (#[0-9a-f]{6});/)?.[1];
  assert.ok(gold);
  assert.ok(contrast(gold, "#f6f0e5") >= 4.5, gold);
  assert.ok(contrast("#ffffff", gold) >= 4.5, gold);
});

test("public menu shells render the guarded tenant accent, not the raw pick", async () => {
  for (const file of [
    "src/components/public-menu.tsx",
    "src/components/templates/signal-table.tsx",
    "src/components/templates/contemporary-restaurant.tsx",
  ]) {
    const source = await readFile(file, "utf8");
    assert.match(source, /tenantAccentStyle\(tenant\.accentColor\)/, file);
    assert.doesNotMatch(source, /"--menu-accent": tenant\.accentColor/, file);
  }
});

test("theme preview CTA goes to signup carrying the theme; signup preserves it", async () => {
  const preview = await readFile("src/routes/themes/preview.tsx", "utf8");
  assert.match(preview, /\/login\?mode=signup&theme=\$\{encodeURIComponent\(effectiveTheme\)\}/);
  assert.doesNotMatch(preview, /#request-service/);
  const login = await readFile("src/routes/login.tsx", "utf8");
  // Batch B moved intent persistence into signup-intent.ts, keeping the
  // same storage key so Batch A intent still survives.
  assert.match(login, /saveSignupIntent\(window\.localStorage, merged\)/);
  const intent = await readFile("src/lib/menu/signup-intent.ts", "utf8");
  assert.match(intent, /THEME_INTENT_STORAGE_KEY = "menuun-selected-theme"/);
  assert.match(intent, /normalizeThemeKey/);
});

test("pricing header shows the logo and a mobile-visible signup CTA", async () => {
  const pricing = await readFile("src/routes/pricing.tsx", "utf8");
  const header = await readFile("src/components/marketing-header.tsx", "utf8");
  assert.match(pricing, /<MarketingHeader \/>/);
  assert.match(header, /<MenuunLogo lang=\{lang\} decorative className="h-11/);
  assert.doesNotMatch(pricing, /hidden h-10 items-center rounded-xl bg-ink/);
});

test("signup links the existing terms and privacy pages", async () => {
  const login = await readFile("src/routes/login.tsx", "utf8");
  assert.match(login, /<Link to="\/terms"/);
  assert.match(login, /<Link to="\/privacy"/);
});

test("QR page warns before printing codes for an unpublished menu", async () => {
  const qr = await readFile("src/routes/studio/qr.tsx", "utf8");
  assert.match(qr, /!snapshot\.tenant\.isPublished/);
  assert.match(qr, /المنيو غير منشور بعد/);
  assert.match(qr, /role="alert"/);
});

test("small failing text contrasts are fixed and Arabic tracking is neutralized in RTL", async () => {
  const styles = await readFile("src/styles.css", "utf8");
  const muted = styles.match(/--color-muted: (#[0-9a-f]{6});/)?.[1];
  assert.ok(muted && contrast(muted, "#f3eee6") >= 4.5, muted);
  assert.match(styles, /html\[dir="rtl"\][^{]*\{ letter-spacing: normal !important; \}/);
  const home = await readFile("src/routes/index.css", "utf8");
  const eyebrow = home.match(/\.menuq-eyebrow \{\s+color: (#[0-9a-f]{6});/)?.[1];
  assert.ok(eyebrow && contrast(eyebrow, "#fffdf8") >= 4.5, eyebrow);
});

test("import success message keeps the skipped-row count after rows reset", async () => {
  const panel = await readFile("src/components/studio/menu-import-panel.tsx", "utf8");
  assert.match(panel, /setSkippedOnSave\(skipped\)/);
  assert.match(panel, /تم تخطي \$\{skippedOnSave\}/);
});

test("platform admin search only appears on tabs it actually filters", async () => {
  const admin = await readFile("src/components/admin/platform-admin-page.tsx", "utf8");
  assert.match(admin, /tab === "activation" \|\| tab === "tenants" \|\| tab === "clients" \|\| tab === "branches" \|\| tab === "projects" \? <Toolbar/);
});

test("managed-setup 48h comment reflects owner approval", async () => {
  const source = await readFile("src/lib/menu/managed-setup.ts", "utf8");
  assert.match(source, /Owner-approved 2026-12-22/);
  assert.doesNotMatch(source, /not yet an approved promise/);
});
