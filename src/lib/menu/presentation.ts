import type { Product } from "./types";

/** «اختياراتنا» — the one featured limit, shared by Studio, server and every theme. */
export const MAX_FEATURED_ITEMS = 6;
export const MAX_FEATURED_PRESENTATION_ITEMS = MAX_FEATURED_ITEMS;

/**
 * All featured products in guest display order: explicit featuredRank first
 * (ascending), then unranked legacy rows in their incoming (menu) order.
 * Data without ranks therefore keeps exactly its current order.
 */
export function sortFeaturedProducts(products: readonly Product[]): Product[] {
  return products
    .map((product, index) => ({ product, index }))
    .filter(({ product }) => product.isFeatured)
    .sort((a, b) => {
      const rankA = a.product.featuredRank ?? null;
      const rankB = b.product.featuredRank ?? null;
      if (rankA != null && rankB != null && rankA !== rankB) return rankA - rankB;
      if (rankA != null && rankB == null) return -1;
      if (rankA == null && rankB != null) return 1;
      return a.index - b.index;
    })
    .map(({ product }) => product);
}

/**
 * The «اختياراتنا» rail exactly as the guest sees it: featured, available
 * (sold-out items never consume a slot — preview and live agree), in
 * featured order, capped at MAX_FEATURED_ITEMS. Offer items are never
 * auto-filled into this rail; only owner-chosen items appear.
 */
export function getFeaturedProducts(products: readonly Product[]): Product[] {
  return sortFeaturedProducts(products.filter((product) => product.isAvailable)).slice(
    0,
    MAX_FEATURED_ITEMS,
  );
}

/** 1-based position in the full featured order, or null when not featured. */
export function featuredPosition(products: readonly Product[], productId: string): number | null {
  const index = sortFeaturedProducts(products).findIndex((product) => product.id === productId);
  return index < 0 ? null : index + 1;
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
 * («اختياراتنا») rail in the all-items view. Callers hide only that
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
