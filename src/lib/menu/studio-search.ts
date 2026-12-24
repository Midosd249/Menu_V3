/**
 * Global Studio search: one index over navigation destinations, products
 * and categories so a new owner can find any of the ~19 Studio surfaces
 * (or a menu item) without learning the nav tree first.
 */

export type StudioSearchEntry = {
  id: string;
  kind: "page" | "product" | "category";
  titleAr: string;
  titleEn: string;
  subtitleAr?: string;
  subtitleEn?: string;
  to: string;
  hash?: string;
  /** Menu search query to apply on arrival (products/categories). */
  query?: string;
  keywords?: string;
};

/** Arabic-aware normalization: diacritics, tatweel and letter variants. */
export function normalizeStudioSearch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[إأآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();
}

function score(entry: StudioSearchEntry, needle: string): number {
  const titles = [entry.titleAr, entry.titleEn].map(normalizeStudioSearch);
  if (titles.some((title) => title === needle)) return 0;
  if (titles.some((title) => title.startsWith(needle))) return 1;
  if (titles.some((title) => title.includes(needle))) return 2;
  const haystack = normalizeStudioSearch(
    [entry.subtitleAr ?? "", entry.subtitleEn ?? "", entry.keywords ?? ""].join(" "),
  );
  if (haystack.includes(needle)) return 3;
  return -1;
}

export function filterStudioSearch(
  entries: readonly StudioSearchEntry[],
  rawQuery: string,
  limit = 12,
): StudioSearchEntry[] {
  const needle = normalizeStudioSearch(rawQuery);
  if (!needle) {
    // Empty state: destinations first, so the dialog doubles as a sitemap.
    return entries.filter((entry) => entry.kind === "page").slice(0, limit);
  }
  return entries
    .map((entry) => ({ entry, rank: score(entry, needle) }))
    .filter(({ rank }) => rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.entry.titleAr.localeCompare(b.entry.titleAr))
    .slice(0, limit)
    .map(({ entry }) => entry);
}
