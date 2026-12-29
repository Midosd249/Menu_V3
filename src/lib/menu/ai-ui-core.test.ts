import assert from "node:assert/strict";
import test from "node:test";
import { buildUpsellSeeds, buildWeeklyActions, mergeTags, parseMessyOrder, ratingReplyDraft } from "./ai-ui-core.ts";

const products = [
  { id: "p1", nameAr: "كرواسون زبدة", nameEn: "Butter Croissant", price: 14, isAvailable: true },
  { id: "p2", nameAr: "فلات وايت", nameEn: "Flat White", price: 18, isAvailable: true },
  { id: "p3", nameAr: "كنافة", nameEn: "Kunafa", price: 22, isAvailable: false },
];

test("messy order: quantities, definite article, merging, unmatched kept verbatim", () => {
  const draft = parseMessyOrder("ابغى 2 فلات وايت\nواحد الكرواسون زبدة\nفلات وايت\nشيء غير موجود عندكم\nكنافة", products);
  const flat = draft.lines.find((l) => l.productId === "p2");
  assert.equal(flat?.quantity, 3);
  assert.equal(flat?.lineTotal, 54);
  assert.equal(draft.lines.find((l) => l.productId === "p1")?.quantity, 1);
  const unmatched = draft.lines.filter((l) => !l.matched);
  assert.equal(unmatched.length, 1);
  assert.match(unmatched[0].raw, /غير موجود/);
  assert.equal(draft.lines.find((l) => l.productId === "p3")?.unavailable, true);
  assert.equal(draft.total, 54 + 14 + 22);
});

test("messy order: Arabic-Indic digits and xN", () => {
  const draft = parseMessyOrder("٢ فلات وايت، كرواسون زبدة x2", products);
  assert.equal(draft.lines.find((l) => l.productId === "p2")?.quantity, 2);
  assert.equal(draft.lines.find((l) => l.productId === "p1")?.quantity, 2);
});

test("weekly actions: evidence-bound, capped at 3, empty when nothing concrete", () => {
  const base = { imageUrl: "x", descriptionAr: "وصف", allergens: "حليب", isAvailable: true, isFeatured: true, price: 10, nameEn: "" };
  const healthy = Array.from({ length: 6 }, (_, i) => ({ ...base, id: `h${i}`, nameAr: `صنف ${i}` }));
  assert.deepEqual(buildWeeklyActions({ products: healthy, visits: 5, whatsappClicks: 2 }), []);
  const needy = healthy.map((p, i) => ({ ...p, allergens: i < 4 ? "" : p.allergens, isFeatured: i < 1, imageUrl: i < 4 ? "" : "x" }));
  const actions = buildWeeklyActions({ products: needy });
  assert.ok(actions.length >= 1 && actions.length <= 3);
  assert.equal(actions[0].key, "allergens");
  assert.match(actions[0].evidenceAr, /4 من 6/);
});

test("rating reply draft: bands, no invented facts", () => {
  assert.match(ratingReplyDraft({ rating: 5, tenantNameAr: "نَفَس", lang: "ar" }), /شكراً/);
  assert.match(ratingReplyDraft({ rating: 1, tenantNameAr: "نَفَس", lang: "ar" }), /نأسف/);
  assert.match(ratingReplyDraft({ rating: 2, tenantNameAr: "", lang: "en" }), /sorry/i);
});

test("upsell seeds: main to drink/dessert only, labelled no-evidence", () => {
  const categories = [
    { id: "c1", nameAr: "أطباق رئيسية", nameEn: "Mains" },
    { id: "c2", nameAr: "مشروبات", nameEn: "Drinks" },
    { id: "c3", nameAr: "حلويات", nameEn: "Desserts" },
  ];
  const items = [
    { id: "a", nameAr: "برجر", nameEn: "Burger", categoryId: "c1", isAvailable: true, isFeatured: true },
    { id: "b", nameAr: "ليموناضة", nameEn: "Lemonade", categoryId: "c2", isAvailable: true, isFeatured: false },
    { id: "c", nameAr: "تشيز كيك", nameEn: "Cheesecake", categoryId: "c3", isAvailable: true, isFeatured: false },
    { id: "d", nameAr: "سلطة", nameEn: "Salad", categoryId: null, isAvailable: true, isFeatured: false },
  ];
  const seeds = buildUpsellSeeds(items, categories);
  assert.equal(seeds.length, 3);
  assert.ok(seeds.some((s) => s.sourceProductId === "b" && s.recommendedProductId === "c"));
  assert.match(seeds[0].reasonAr, /بلا دليل مبيعات/);
});

test("mergeTags dedupes normalized and caps", () => {
  assert.deepEqual(mergeTags(["قهوة"], ["قهوه", "حار", "حار"]), ["قهوة", "حار"]);
});
