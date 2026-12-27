import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const presentationSource = await readFile("src/lib/menu/presentation.ts", "utf8");
const rendererPaths = [
  "src/components/public-menu.tsx",
  "src/components/templates/fast-casual.tsx",
  "src/components/templates/specialty-cafe.tsx",
  "src/components/templates/taste.tsx",
  "src/components/templates/signal-table.tsx",
  "src/components/templates/contemporary-restaurant.tsx",
];

test("featured presentation is bounded without changing product truth", async () => {
  const { getFeaturedProducts, MAX_FEATURED_ITEMS, MAX_FEATURED_PRESENTATION_ITEMS } =
    await import("../src/lib/menu/presentation.ts");
  const products = Array.from({ length: 30 }, (_, index) => ({
    id: String(index + 1),
    isFeatured: true,
    isAvailable: true,
  }));
  const featured = getFeaturedProducts(products);
  assert.equal(MAX_FEATURED_ITEMS, 6);
  assert.equal(MAX_FEATURED_PRESENTATION_ITEMS, 6);
  assert.equal(featured.length, 6);
  assert.equal(products.length, 30);
  assert.equal(products.every((product) => product.isFeatured), true);
  assert.deepEqual(featured.map((product) => product.id), ["1", "2", "3", "4", "5", "6"]);
});

test("featured presentation helper preserves non-featured products for normal discovery", async () => {
  const { getFeaturedProducts } = await import("../src/lib/menu/presentation.ts");
  const products = [
    { id: "featured-1", isFeatured: true, isAvailable: true },
    { id: "normal-1", isFeatured: false, isAvailable: true },
    { id: "featured-2", isFeatured: true, isAvailable: true },
  ];
  assert.deepEqual(getFeaturedProducts(products).map((product) => product.id), ["featured-1", "featured-2"]);
  assert.deepEqual(products.map((product) => product.id), ["featured-1", "normal-1", "featured-2"]);
});

test("sold-out featured items never consume a slot (preview matches live)", async () => {
  const { getFeaturedProducts } = await import("../src/lib/menu/presentation.ts");
  const products = [
    { id: "sold-out", isFeatured: true, isAvailable: false, featuredRank: 1 },
    ...Array.from({ length: 6 }, (_, index) => ({
      id: `f${index + 2}`,
      isFeatured: true,
      isAvailable: true,
      featuredRank: index + 2,
    })),
  ];
  assert.deepEqual(
    getFeaturedProducts(products).map((product) => product.id),
    ["f2", "f3", "f4", "f5", "f6", "f7"],
  );
});

test("featuredRank orders the rail; unranked legacy data keeps menu order", async () => {
  const { getFeaturedProducts, sortFeaturedProducts, featuredPosition } =
    await import("../src/lib/menu/presentation.ts");
  const ranked = [
    { id: "a", isFeatured: true, isAvailable: true, featuredRank: 3 },
    { id: "b", isFeatured: true, isAvailable: true, featuredRank: 1 },
    { id: "c", isFeatured: true, isAvailable: true, featuredRank: 2 },
    { id: "legacy", isFeatured: true, isAvailable: true, featuredRank: null },
  ];
  assert.deepEqual(getFeaturedProducts(ranked).map((p) => p.id), ["b", "c", "a", "legacy"]);
  assert.equal(featuredPosition(ranked, "a"), 3);
  assert.equal(featuredPosition(ranked, "missing"), null);

  const legacyOnly = [
    { id: "x", isFeatured: true, isAvailable: true },
    { id: "y", isFeatured: true, isAvailable: true },
    { id: "z", isFeatured: false, isAvailable: true },
  ];
  assert.deepEqual(sortFeaturedProducts(legacyOnly).map((p) => p.id), ["x", "y"]);
});

test("all protected public renderer families use the bounded featured helper", async () => {
  for (const path of rendererPaths) {
    const source = await readFile(path, "utf8");
    assert.match(source, /getFeaturedProducts\(visible\)/, path);
    assert.doesNotMatch(source, /visible\.filter\(\(product\) => product\.isFeatured\)/, path);
    assert.doesNotMatch(source, /visible\.filter\(\(p\) => p\.isFeatured\)/, path);
    // No theme re-slices the rail to a different count (Signal used to show 4).
    assert.doesNotMatch(source, /featured\.slice\(0, \d\)/, path);
    // One guest-facing name everywhere.
    assert.match(source, /اختياراتنا/, path);
    assert.doesNotMatch(source, /الأكثر تميزاً/, path);
  }
});

test("public menu never auto-fills اختياراتنا with offer items", async () => {
  const source = await readFile("src/components/public-menu.tsx", "utf8");
  assert.doesNotMatch(source, /featuredBase/);
  assert.match(source, /const featured = getFeaturedProducts\(visible\);/);
});

test("presentation helper defines the six-item ceiling in one place", () => {
  assert.match(presentationSource, /MAX_FEATURED_ITEMS = 6/);
  assert.match(presentationSource, /MAX_FEATURED_PRESENTATION_ITEMS = MAX_FEATURED_ITEMS/);
});
