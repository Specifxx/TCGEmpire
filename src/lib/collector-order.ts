// The order a set's cards are printed in, for a gallery: the numbered cards, the overnumbered ones running on from them, then the
// specials (SP1), the runes (R01) and the tokens (T1). Reading only the digits, as the galleries did until 2026-12-22, put
// "Fury Rune R01" and "Ahri SP1" between cards 001 and 002, and opened Legacy's gallery on six runes.
const PREFIXES = ["", "SP", "R", "T"];

function parts(collectorNumber: string): { group: number; n: number; mark: number; suffix: string } {
  const m = /^([a-z]*)(\d+)([^/]*)/i.exec(collectorNumber.trim());
  if (!m) return { group: PREFIXES.length, n: 9999, mark: 0, suffix: collectorNumber };
  const group = PREFIXES.indexOf(m[1].toUpperCase());
  const suffix = m[3].toLowerCase();
  // The plain card, then its alternate arts (042a), then the signed one (172*).
  return { group: group < 0 ? PREFIXES.length : group, n: parseInt(m[2], 10), mark: suffix === "" ? 0 : suffix.includes("*") ? 2 : 1, suffix };
}

export function compareCollectorNumber(a: string, b: string): number {
  const x = parts(a);
  const y = parts(b);
  return x.group - y.group || x.n - y.n || x.mark - y.mark || (x.suffix < y.suffix ? -1 : x.suffix > y.suffix ? 1 : 0);
}

/** The newest day's cards first, and inside a day the set's own order: one import writes its cards milliseconds apart. */
export function compareNewestDay(
  a: { createdAt?: string | null; collectorNumber: string },
  b: { createdAt?: string | null; collectorNumber: string },
): number {
  const day = (c: { createdAt?: string | null }) => (c.createdAt ?? "").slice(0, 10);
  return day(b).localeCompare(day(a)) || compareCollectorNumber(a.collectorNumber, b.collectorNumber);
}
