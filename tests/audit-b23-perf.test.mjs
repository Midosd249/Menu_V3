import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// Audit batches 2-3 (2026-12-24): performance + published-menu experience.

test("product data URLs become versioned cached media URLs in the public payload", async () => {
  const { getPublicProductMediaUrl } = await import("../src/lib/menu/image.ts");
  assert.equal(
    getPublicProductMediaUrl("data:image/webp;base64,abc", "tenant 1", "prod/2", "2026-12-24T00:00:00.000Z"),
    "/api/media/product/tenant%201/prod%2F2?v=2026-12-24T00%3A00%3A00.000Z",
  );
  // Backwards compatibility: external and empty values pass through untouched.
  assert.equal(
    getPublicProductMediaUrl("https://images.unsplash.com/photo-x?w=1200", "t", "p", "2026-12-24"),
    "https://images.unsplash.com/photo-x?w=1200",
  );
  assert.equal(getPublicProductMediaUrl("", "t", "p"), "");
  assert.equal(getPublicProductMediaUrl(undefined, "t", "p"), undefined);
  assert.equal(getPublicProductMediaUrl("data:image/png;base64,abc", "t", "p"), "/api/media/product/t/p");
});

test("mapPublicProduct rewrites only uploaded photos; mapProduct keeps stored value for Studio", async () => {
  const { mapProduct, mapPublicProduct } = await import("../src/lib/menu/map.ts");
  const row = {
    id: "p1", tenant_id: "t1", category_id: "c1", sort_order: 1,
    name_ar: "قهوة", name_en: "Coffee", price: 10, currency: "SAR",
    image_url: "data:image/webp;base64,AAAA", is_available: true, is_featured: false,
    updated_at: "2026-12-24T01:02:03.000Z",
  };
  assert.equal(mapProduct(row).imageUrl, "data:image/webp;base64,AAAA");
  const pub = mapPublicProduct(row);
  assert.equal(pub.imageUrl, "/api/media/product/t1/p1?v=2026-12-24T01%3A02%3A03.000Z");
  assert.ok(!JSON.stringify(pub).includes("data:image"));
  assert.equal(mapPublicProduct({ ...row, image_url: "https://example.com/a.jpg" }).imageUrl, "https://example.com/a.jpg");
});

test("decodeImageDataUrl accepts whitelisted bounded images only", async () => {
  const { decodeImageDataUrl, MAX_IMAGE_DATA_URL_LENGTH } = await import("../src/lib/menu/image.ts");
  const png = "data:image/png;base64," + Buffer.from([137, 80, 78, 71]).toString("base64");
  const decoded = decodeImageDataUrl(png);
  assert.equal(decoded?.mime, "image/png");
  assert.deepEqual([...decoded.bytes], [137, 80, 78, 71]);
  assert.equal(decodeImageDataUrl("data:image/svg+xml;base64,PHN2Zz4="), null);
  assert.equal(decodeImageDataUrl("data:text/html;base64,PGI+"), null);
  assert.equal(decodeImageDataUrl("https://example.com/a.png"), null);
  assert.equal(decodeImageDataUrl("data:image/png;base64," + "A".repeat(MAX_IMAGE_DATA_URL_LENGTH)), null);
  assert.equal(decodeImageDataUrl("data:image/png,notbase64"), null);
});

test("product media route is published-only, tenant-scoped and immutable-cached", async () => {
  const source = await readFile("src/routes/api/media/product/$tenantId/$productId.ts", "utf8");
  assert.match(source, /p\.tenant_id = \$\{tenantId\}/);
  assert.match(source, /t\.is_active = true/);
  assert.match(source, /t\.is_published = true/);
  assert.match(source, /Cache-Control.*max-age=31536000, immutable/);
  assert.match(source, /nosniff/);
  assert.match(source, /decodeImageDataUrl/);
  const publicSource = await readFile("src/lib/menu/public.ts", "utf8");
  assert.match(publicSource, /mapPublicProduct/);
  assert.match(publicSource, /'updated_at', p\.updated_at/);
});

test("homepage artwork is display-sized and unused oversized assets are unpublished", async () => {
  const fs = await import("node:fs");
  const budget = (path, max) => {
    const size = fs.statSync(path).size;
    assert.ok(size <= max, `${path} is ${size} bytes, budget ${max}`);
  };
  budget("public/homepage-analytics-real.webp", 120_000);
  budget("public/homepage-analytics-real-640.webp", 60_000);
  for (const theme of ["essential", "editorial", "noir", "heritage", "gallery"]) {
    budget(`public/homepage/themes/${theme}.webp`, 180_000);
    budget(`public/homepage/themes/${theme}-480.webp`, 80_000);
  }
  budget("public/homepage/menu-cover.webp", 120_000);
  budget("public/homepage/menu-dish.webp", 80_000);
  assert.equal(fs.existsSync("public/homepage/nafas-menu-cover.png"), false);
  assert.equal(fs.existsSync("public/homepage-analytics-real.png"), false);
  const home = await readFile("src/routes/index.tsx", "utf8");
  assert.match(home, /homepage-analytics-real-640\.webp 640w/);
  assert.match(home, /themes\/\$\{theme\.key\}-480\.webp 480w/);
  assert.match(home, /width=\{1200\}/);
  const fixture = await readFile("fixtures/performance/golden-public-menu-30.json", "utf8");
  assert.doesNotMatch(fixture, /nafas-menu-cover/);
});

test("menu CSS is bundled: one root + one theme stylesheet, platform CSS excluded for guests", async () => {
  const importsOf = async (path) =>
    [...(await readFile(path, "utf8")).matchAll(/@import "\.\.\/([\w-]+)\.css";/g)].map((m) => m[1]);
  assert.deepEqual(await importsOf("src/css-bundles/root-menu.css"),
    ["styles", "colors", "typography", "image-art-direction", "motion", "accessibility"]);
  assert.deepEqual(await importsOf("src/css-bundles/root-platform.css"),
    ["styles", "colors", "w8-internal-visual-scope-fix", "platform-theme", "homepage-dark-mode-fix", "typography", "image-art-direction", "motion", "accessibility"]);
  // Theme bundles keep the exact previous link order (shared layers first).
  assert.deepEqual(await importsOf("src/css-bundles/theme-noir.css"),
    ["theme-premium", "menu-preview-layer", "theme-noir", "theme-refinements", "theme-refinements-v2", "theme-noir-hardening", "theme-public-quality-recovery", "theme-price-consistency", "theme-w16-mobile-qr-hardening", "theme-final-visual-hardening", "quick-add-compact-refinement"]);
  assert.deepEqual(await importsOf("src/css-bundles/theme-gallery.css"),
    ["theme-premium", "menu-preview-layer", "theme-gallery", "theme-gallery-hardening", "theme-public-quality-recovery", "theme-price-consistency", "theme-gallery-canva-parity", "theme-w16-mobile-qr-hardening", "theme-final-visual-hardening", "quick-add-compact-refinement"]);
  assert.deepEqual(await importsOf("src/css-bundles/theme-heritage.css"),
    ["theme-premium", "menu-preview-layer", "theme-heritage", "theme-public-quality-recovery", "theme-price-consistency", "theme-qr-final-fixes", "quick-add-compact-refinement"]);
  assert.deepEqual(await importsOf("src/css-bundles/theme-essential.css"),
    ["theme-premium", "menu-preview-layer", "theme-essential", "theme-w16-mobile-qr-hardening", "quick-add-compact-refinement"]);
  assert.deepEqual(await importsOf("src/css-bundles/theme-editorial.css"),
    ["theme-premium", "menu-preview-layer", "theme-price-consistency", "theme-signal-table", "quick-add-compact-refinement"]);
  const root = await readFile("src/routes/__root.tsx", "utf8");
  assert.match(root, /routeId\.startsWith\("\/m\/"\)/);
  assert.match(root, /isPublicMenu \? rootMenuCss : rootPlatformCss/);
  assert.doesNotMatch(root, /platform-theme\.css\?url|homepage-dark-mode-fix\.css\?url/);
  const runtime = await readFile("src/lib/theme/runtime-styles.ts", "utf8");
  for (const theme of ["essential", "editorial", "noir", "heritage", "gallery"]) {
    assert.match(runtime, new RegExp(`${theme}: \\[${theme}ThemeBundleCss\\]`));
  }
});

test("duplicate best-seller category merges into featured without losing items", async () => {
  const { isBestSellerCategory, isDuplicateBestSellerSection } = await import("../src/lib/menu/presentation.ts");
  assert.equal(isBestSellerCategory({ nameAr: "الأكثر شراء", nameEn: "Best sale" }), true);
  assert.equal(isBestSellerCategory({ nameAr: "الأكثر مبيعاً", nameEn: "" }), true);
  assert.equal(isBestSellerCategory({ nameAr: "القهوة", nameEn: "Coffee" }), false);
  const featured = new Set(["a", "b"]);
  const cat = { nameAr: "الأكثر شراء", nameEn: "Best sale" };
  assert.equal(isDuplicateBestSellerSection(cat, [{ id: "a" }, { id: "b" }], featured), true);
  // Any non-featured item keeps the section visible: nothing is lost.
  assert.equal(isDuplicateBestSellerSection(cat, [{ id: "a" }, { id: "c" }], featured), false);
  assert.equal(isDuplicateBestSellerSection({ nameAr: "القهوة", nameEn: "Coffee" }, [{ id: "a" }], featured), false);
  assert.equal(isDuplicateBestSellerSection(cat, [], featured), false);
  for (const path of ["src/components/public-menu.tsx", "src/components/templates/signal-table.tsx", "src/components/templates/taste.tsx"]) {
    const source = await readFile(path, "utf8");
    assert.match(source, /isDuplicateBestSellerSection/, path);
  }
  const taste = await readFile("src/components/templates/taste.tsx", "utf8");
  assert.doesNotMatch(taste, /className="taste-offer"/);
  assert.equal((taste.match(/<PublicActionLinks/g) ?? []).length, 1);
});

test("menu header contact row is compact icon buttons with labels preserved", async () => {
  const publicMenu = await readFile("src/components/public-menu.tsx", "utf8");
  assert.match(publicMenu, /aria-label=\{label\(lang, "الموقع", "Location"\)\}/);
  assert.match(publicMenu, /aria-label=\{label\(lang, "اتصال", "Call"\)\}/);
  assert.match(publicMenu, /<ShareMenuButton variant="icon"/);
  const actions = await readFile("src/components/public-action-links.tsx", "utf8");
  assert.match(actions, /compact\?: boolean/);
  assert.match(actions, /action\.key !== "whatsapp"/);
  const signal = await readFile("src/components/templates/signal-table.tsx", "utf8");
  assert.match(signal, /<PublicActionLinks compact/);
});

test("offer struck-through price is readable on Heritage and Noir", async () => {
  const publicMenu = await readFile("src/components/public-menu.tsx", "utf8");
  // Inherits card text color (light on Noir) instead of fixed dark ink-soft.
  assert.match(publicMenu, /<del className="text-\[13px\] font-medium tabular line-through decoration-2 opacity-75 px-1" data-public-offer-original>/);
  assert.doesNotMatch(publicMenu, /<del className="[^"]*text-ink-soft/);
  const taste = await readFile("src/components/templates/taste.tsx", "utf8");
  assert.match(taste, /taste-offer-price/);
  assert.match(taste, /whitespace-nowrap text-xs font-semibold text-accent/);
  assert.doesNotMatch(taste, /opacity-60/);
  const heritageCss = await readFile("src/theme-heritage.css", "utf8");
  assert.match(heritageCss, /\.taste-offer-price \{ flex: none; min-width: max-content; \}/);
});

test("Gallery cart bar does not render at zero items", async () => {
  const publicMenu = await readFile("src/components/public-menu.tsx", "utf8");
  assert.match(publicMenu, /!preview && !\(tenant\.themeKey === "gallery" && cartCount === 0\) \? <nav[^>]*public-menu-bottom-bar/);
  assert.match(publicMenu, /tenant\.themeKey === "gallery" && cartCount === 0 \? "pb-10" : "pb-32"/);
});
