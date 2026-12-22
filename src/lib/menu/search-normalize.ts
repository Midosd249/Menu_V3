// Arabic-aware search normalization for the public menu (Batch C audit):
// guests type «قهوه» for «قهوة», «ارز» for «أرز», «كافيه» with/without
// diacritics or tatweel. Normalizing both the query and the haystack the
// same way makes those spellings match without changing displayed text.
export function normalizeMenuSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    // Arabic diacritics (tashkeel), superscript alef, and tatweel.
    .replace(/[ً-ٰٟـ]/g, "")
    // Hamza-bearing alefs and madda/wasla forms collapse to plain alef.
    .replace(/[أإآٱ]/g, "ا")
    // Teh marbuta and alef maksura match their common typed forms.
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    // Hamza on waw/yeh seats matches the plain letters guests type.
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    // Arabic-Indic digits match Western digits.
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/\s+/g, " ")
    .trim();
}

export function menuSearchMatches(query: string, fields: readonly (string | null | undefined)[]): boolean {
  const normalizedQuery = normalizeMenuSearch(query);
  if (!normalizedQuery) return true;
  return fields.some((field) => field != null && normalizeMenuSearch(field).includes(normalizedQuery));
}
