import type { Product } from "./types";

export const MAX_FEATURED_PRESENTATION_ITEMS = 6;

export function getFeaturedProducts(products: readonly Product[]): Product[] {
  return products.filter((product) => product.isFeatured).slice(0, MAX_FEATURED_PRESENTATION_ITEMS);
}

const BEST_SELLER_CATEGORY_PATTERNS = [
  /الأكثر\s*(شراء|مبيع|طلب|شعبية)/,
  /الاكثر\s*(شراء|مبيعا|طلبا|شعبيه)/,
  /\b(best\s*(sale|sales|seller|sellers)|most\s*(popular|wanted|ordered|sold)|top\s*sellers?)\b/i,
];

function normalizeCategoryName(value: string): string {
  return value
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/ـ/g, "")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim()
    .toLowerCase();
}

/** A category the owner named as a best-seller rail (e.g. «الأكثر شراء»). */
export function isBestSellerCategory(category: { nameAr: string; nameEn: string }): boolean {
  const names = [normalizeCategoryName(category.nameAr), normalizeCategoryName(category.nameEn)];
  return names.some((name) => BEST_SELLER_CATEGORY_PATTERNS.some((pattern) => pattern.test(name)));
}

/**
 * True when a best-seller category section would exactly repeat the featured
 * («الأكثر تميزاً») rail in the all-items view. Callers hide only that
 * duplicate section; the category chip still opens the full category, and a
 * category containing any non-featured item is never hidden.
 */
export function isDuplicateBestSellerSection(
  category: { nameAr: string; nameEn: string },
  items: readonly { id: string }[],
  featuredIds: ReadonlySet<string>,
): boolean {
  return (
    items.length > 0 &&
    featuredIds.size > 0 &&
    isBestSellerCategory(category) &&
    items.every((item) => featuredIds.has(item.id))
  );
}
