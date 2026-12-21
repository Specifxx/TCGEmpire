// Currency + small formatting helpers. All money is stored as integer cents.

// Distinct symbols so every price is unambiguous about its market (a plain "$"
// could be AUD, USD, SGD or CAD). A$ = Australia,
// US$ = United States, £ = United Kingdom, S$ = Singapore, C$ = Canada,
// € = the Euro reference figure shown to UK-market visitors.
// SGD was MISSING here until the CA rollout — Singapore prices were rendering as a
// bare "$" via the `?? "$"` fallback below, i.e. exactly the ambiguity this table
// exists to prevent. Added alongside CAD rather than left broken.
export const SYMBOL: Record<string, string> = { AUD: "A$", USD: "US$", GBP: "£", SGD: "S$", CAD: "C$", EUR: "€" };

// Format integer cents in the given currency (default AUD), e.g. "A$12.50".
// A negative amount takes a LEADING U+2212 minus before the symbol ("−US$190.00"),
// like every other signed figure on the site ("−68.8%"). Intl alone produced
// "US$-190.00" because the symbol was prepended to an already-signed number
// (2026-09-23). Positive and zero output is unchanged, and neither -0 nor a
// fractional amount that rounds to 0.00 (-0.4 cents) gets a sign.
export function formatMoney(cents: number, currency: string = "AUD"): string {
  const abs = Math.abs(cents);
  const n = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs / 100);
  return `${cents < 0 && abs >= 0.5 ? "−" : ""}${SYMBOL[currency] ?? "$"}${n}`;
}

export function formatAUD(cents: number): string {
  return formatMoney(cents, "AUD");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// A day as words, the same on the server and in every browser: "14 Oct", or "14 Oct 2026" with the year. For text a client
// component draws into the server's HTML and then hydrates (the price chart's axis). `toLocaleDateString(undefined, …)` there
// used the visitor's own locale and time zone, so the words differed from the server's for anyone west of UTC ("Oct 13" for a
// point stamped 14 Oct 00:00 UTC) or with a day-first locale ("14 Oct"), and React then threw away the whole card page's
// server HTML and rendered it again in the browser (measured 2026-11-13, a US visitor: "The server HTML was replaced with
// client content in <#document>"). A price point's day is its UTC date. Written out, not Intl with a fixed locale: the
// short month names still vary between ICU versions ("Sep" / "Sept"), which would be the same mismatch one month a year.
export function formatDayUtc(t: number | Date, withYear = false): string {
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${withYear ? ` ${d.getUTCFullYear()}` : ""}`;
}

// Compact money for large aggregate figures (e.g. an index's basket value), e.g.
// "A$48.2k" or "US$1.31M". Falls back to two-decimal money under $1,000.
export function formatMoneyCompact(cents: number, currency: string = "AUD"): string {
  const sym = SYMBOL[currency] ?? "$";
  const dollars = cents / 100;
  if (dollars >= 1_000_000) return `${sym}${(dollars / 1_000_000).toFixed(2)}M`;
  if (dollars >= 1_000) return `${sym}${(dollars / 1_000).toFixed(1)}k`;
  return formatMoney(cents, currency);
}

// Parse a user-entered dollar string (e.g. "12.50") into integer cents.
export function dollarsToCents(value: string | number): number {
  const n = typeof value === "number" ? value : parseFloat(value);
  if (!isFinite(n)) return 0;
  return Math.round(n * 100);
}

// Normalise text for search: lowercase, strip punctuation/spaces. Lets "kaisa"
// match "Kai'Sa" and "jinxloosecannon" match "Jinx, Loose Cannon".
export function normalizeSearch(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

// Trim text down to a length that survives a ~160-char meta description (Google's
// SERP truncation point) without cutting mid-word. Shared by every metadata
// generator that builds a description from longer prose (card pages, blog posts)
// so they can't independently drift on the truncation rule.
export function clampText(s: string, max: number): string {
  const flat = s.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  // BOTH branches must leave room for the "…" appended below, not just the
  // word-boundary one. A 2026-08-31 audit still found a description over the
  // cap: the word-boundary branch cuts at `lastSpace < max`, so its "+ 1 for
  // the ellipsis" always lands at or under `max` — but a string with no good
  // word boundary near the end (one long word spanning past `max * 0.6`) fell
  // through to the raw `cut`, which is already `max` chars on its own, and
  // appending "…" to that overshoots by exactly one character every time.
  // `max - 1` here closes that gap the same way the other branch already had.
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut.slice(0, max - 1)).replace(/[,;:.\s]+$/, "")}…`;
}

export function timeAgo(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const seconds = Math.floor((Date.now() - d.getTime()) / 1000);
  const intervals: [number, string][] = [
    [31536000, "y"],
    [2592000, "mo"],
    [86400, "d"],
    [3600, "h"],
    [60, "m"],
  ];
  for (const [secs, label] of intervals) {
    const count = Math.floor(seconds / secs);
    if (count >= 1) return `${count}${label} ago`;
  }
  return "just now";
}

/**
 * "the Origins Booster Box", but "The Reckoning Booster Box" (not "the The Reckoning Booster Box"). For prose that puts
 * a definite article before a product or set name: The Reckoning's products already start with "The" (SEO audit,
 * 2026-12-21: the sealed answer line, its meta description and FAQ JSON-LD read "the The Reckoning Booster Case").
 */
export function withThe(name: string): string {
  return /^the\s/i.test(name) ? name : `the ${name}`;
}
