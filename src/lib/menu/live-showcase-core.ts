// Pure allowlist parsing for the live-menu showcase (see live-showcase.ts).

export const DEFAULT_SHOWCASE_SLUGS = [
  "nafas",
  "sura-table",
  "nouvo-caf",
  "shosho-cafe",
  "mndy-alwtnya",
  "saudi-shopping-world",
] as const;

export function parseShowcaseSlugs(raw: string | undefined): string[] {
  if (!raw?.trim()) return [...DEFAULT_SHOWCASE_SLUGS];
  const slugs = raw
    .split(",")
    .map((slug) => slug.trim().toLowerCase())
    .filter((slug) => /^[a-z0-9][a-z0-9-]{0,62}$/.test(slug));
  return slugs.length ? [...new Set(slugs)].slice(0, 12) : [...DEFAULT_SHOWCASE_SLUGS];
}

