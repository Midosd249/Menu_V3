import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(ROOT, path), "utf8");

test("Studio has an always-available WhatsApp support link on desktop and mobile", () => {
  const shell = read("src/components/studio-shell.tsx");
  assert.match(shell, /SUPPORT_WHATSAPP_NUMBER/);
  assert.match(shell, /data-studio-support-link/);
  assert.match(shell, /الدعم عبر واتساب/);
  assert.match(shell, /WhatsApp support/);
  // Same published number as the marketing footer, single source of truth.
  assert.match(read("src/lib/menu/managed-setup.ts"), /SUPPORT_WHATSAPP_NUMBER = "966549598318"/);
  assert.match(read("src/components/marketing-footer.tsx"), /966549598318/);
});

test("Studio items list shows price, sold-out state and offer, with the existing toggle", () => {
  const workspace = read("src/components/studio-menu-workspace.tsx");
  assert.match(workspace, /PriceCell/);
  assert.match(workspace, /OfferBadge/);
  assert.match(workspace, /نفد \/ غير متاح/);
  assert.match(workspace, /تعليم كنافد/);
  assert.match(workspace, /md:hidden/); // mobile cards, no horizontal table scroll
  const page = read("src/components/studio-menu-workspace-page.tsx");
  assert.match(page, /toggleProduct\(\{ data: \{ id: product\.id, field: "isAvailable"/);
  const owner = read("src/lib/menu/owner.ts");
  assert.match(owner, /from product_offers where tenant_id = \$\{tenantId\}/);
  assert.match(owner, /canWriteMenu\(member\.role\)/);
});

test("share button covers all five themes and the Studio publish surface", () => {
  // Essential/Noir/Gallery share the public renderer; Signal and Heritage
  // have their own templates.
  assert.match(read("src/components/public-menu.tsx"), /ShareMenuButton/);
  assert.match(read("src/components/templates/signal-table.tsx"), /ShareMenuButton/);
  assert.match(read("src/components/templates/taste.tsx"), /ShareMenuButton/);
  const settings = read("src/routes/studio/settings.tsx");
  assert.match(settings, /ShareMenuButton/);
  assert.match(settings, /justPublished/);
  const button = read("src/components/share-menu-button.tsx");
  assert.match(button, /shareOrCopy/);
  assert.match(button, /data-share-menu-button/);
});

test("pricing page answers VAT, post-trial fate and jargon honestly", () => {
  const pricing = read("src/routes/pricing.tsx");
  assert.match(pricing, /ضريبة القيمة المضافة/);
  assert.match(pricing, /يُؤكَّد معك المبلغ النهائي/);
  assert.match(pricing, /لا يُحذف شيء ولا يُخفى/);
  assert.match(pricing, /20 صنفاً وفرع واحد وعضوين/);
  assert.match(pricing, /ذكاء القائمة/);
  assert.match(pricing, /إدارة علاقات الضيوف \(CRM\)/);
  // No invented VAT claim: the code has no VAT field on plans/invoices and
  // upgrades are manual, so the copy must not assert inclusive/exclusive.
  assert.match(pricing, /لا تدفع مبلغاً لم يُتفق عليه مسبقاً/);
  const catalog = read("src/lib/menu/commercial-catalog.ts");
  assert.match(catalog, /maxProducts: 20/);
  assert.match(catalog, /ذكاء القائمة/);
});

test("menu routes use hrefLang and restaurant site name in share meta", () => {
  for (const route of ["src/routes/m.$slug.tsx", "src/routes/m.$slug.$branch.tsx"]) {
    const source = read(route);
    assert.match(source, /hrefLang: alternate\.hreflang/);
    assert.doesNotMatch(source, /\{ rel: "alternate", hreflang:/);
    assert.match(source, /og:site_name", content: seo\.siteName/);
  }
  assert.match(read("src/routes/themes/index.tsx"), /تصاميم المنيو \| Menuun/);
});
