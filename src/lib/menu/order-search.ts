/**
 * Orders dashboard search helpers.
 *
 * The search box promises "customer, phone, or order number". Text fields
 * match by substring; a purely numeric query (optionally "#123") also
 * matches that exact order number. LIKE wildcards in user input are escaped
 * so "%" or "_" search literally instead of matching everything.
 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

export function orderSearchPattern(query: string): string {
  return `%${escapeLikePattern(query.trim().toLowerCase())}%`;
}

/** Exact order number for "#123" / "123" queries, otherwise null. */
export function parseOrderNumberQuery(query: string): string | null {
  const match = /^#?(\d+)$/.exec(query.trim());
  return match ? match[1].replace(/^0+(?=\d)/, "") : null;
}
