/** Small helpers shared across platforms. */

/** Stable de-dup by a key extractor, preserving first occurrence. */
export function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const k = key(item);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}

/** Normalises a company name so "Acme Pvt. Ltd." and "Acme" dedupe closer. */
export function normalizeCompany(name: string): string {
  return (name || '')
    .trim()
    .replace(/\b(pvt|private|ltd|limited|inc|llp|technologies|technology|labs)\b/gi, '')
    .replace(/[.,]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
