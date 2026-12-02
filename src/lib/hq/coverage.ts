// EMPIRE HQ: PRICE COVERAGE per source (owner, 2026-12-02). DexCompare showed no eBay prices for most of a day and
// this dashboard said "healthy", because it only asked whether the import WORKFLOW ran. The workflow had run; its
// rows had simply aged past the site's bound. So HQ now reads the site's published data and counts what a visitor
// would see: how many products have an eBay listing a page can still show, how old the newest one is, and how fresh
// TCGplayer's price file is. Red mails the owner (hqChecks). PURE: collect.ts fetches, this judges.
//
// Only sites whose public data is committed (data/public/ebay-listings.json, one row per listing:
// { feed: "EBAY_US|item:<productId>", fetchedAt }) can be read this way: DexCompare and MTG Compare.
import type { HqProblem } from "./status";

const H = 3_600_000;

/** A listing is shown fresh inside this many hours (EBAY_LISTING_MAX_AGE_HOURS default), stale-labelled until SHOWABLE_H. */
export const FRESH_H = 26;
export const SHOWABLE_H = 72;
/** The newest eBay row is older than this: an import was missed (amber); over CRIT, two were (red). */
export const NEWEST_WARN_H = 30;
export const NEWEST_CRIT_H = 48;
/** Share of the catalogue with a showable US item feed. DexCompare ran 85% and MTG Compare 91% on 2026-12-02. */
export const US_ITEM_WARN = 0.6;
export const US_ITEM_CRIT = 0.35;
/** TCGplayer's price file: its day is this many days old (amber / red), or it holds fewer prices than the floor. */
export const TCG_WARN_DAYS = 2;
export const TCG_CRIT_DAYS = 4;
export const TCG_MIN_PRICES = 500;

export interface EbayRowLite {
  feed: string;
  fetchedAt: string;
}

export interface EbayCoverage {
  /** Distinct US item feeds with at least one row a page can still show (72 h). */
  usShowable: number;
  /** Of those, how many are fresh (inside the fresh bound). */
  usFresh: number;
  products: number;
  /** Hours since the newest row was fetched, or null when there are no rows. */
  newestH: number | null;
}

export function measureEbay(rows: readonly EbayRowLite[], products: number, now: Date): EbayCoverage {
  const newest = new Map<string, number>();
  let newestMs = -Infinity;
  for (const r of rows) {
    const t = Date.parse(r.fetchedAt);
    if (!Number.isFinite(t)) continue;
    if (t > newestMs) newestMs = t;
    if (typeof r.feed !== "string" || !r.feed.startsWith("EBAY_US|item:")) continue;
    if (t > (newest.get(r.feed) ?? -Infinity)) newest.set(r.feed, t);
  }
  let usShowable = 0;
  let usFresh = 0;
  for (const t of newest.values()) {
    const age = (now.getTime() - t) / H;
    if (age <= SHOWABLE_H) usShowable++;
    if (age <= FRESH_H) usFresh++;
  }
  return { usShowable, usFresh, products, newestH: Number.isFinite(newestMs) ? (now.getTime() - newestMs) / H : null };
}

const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);

/** eBay: the newest row's age, then how much of the catalogue a visitor could see a listing for. */
export function judgeEbayCoverage(c: EbayCoverage | null): HqProblem[] {
  if (!c) return [{ name: "eBay coverage", severity: "unknown", detail: "Could not read its eBay listings file." }];
  if (c.newestH === null || c.products <= 0) {
    return [{ name: "eBay coverage", severity: "crit", detail: "Its published eBay listings file is empty: no product shows an eBay price." }];
  }
  const out: HqProblem[] = [];
  const share = c.usShowable / c.products;
  const line = `${c.usShowable} of ${c.products} US products (${pct(c.usShowable, c.products)}%) have an eBay listing a page can show; ${c.usFresh} fresh (under ${FRESH_H}h). Newest listing ${Math.round(c.newestH)}h old.`;
  if (share < US_ITEM_CRIT) out.push({ name: "eBay coverage", severity: "crit", detail: `Revenue risk: only ${line}` });
  else if (share < US_ITEM_WARN) out.push({ name: "eBay coverage", severity: "warn", detail: `Low: ${line}` });
  else out.push({ name: "eBay coverage", severity: "ok", detail: line });
  if (c.newestH > NEWEST_CRIT_H) out.push({ name: "eBay freshness", severity: "crit", detail: `The newest eBay listing is ${Math.round(c.newestH)} hours old: the import has missed at least two runs.` });
  else if (c.newestH > NEWEST_WARN_H) out.push({ name: "eBay freshness", severity: "warn", detail: `The newest eBay listing is ${Math.round(c.newestH)} hours old: a run was missed.` });
  return out;
}

/** TCGplayer: tcg-market.json is { day: days since 1970, prices: { <tcgplayerId>: cents } }. */
export function judgeTcgFile(raw: unknown, now: Date): HqProblem[] {
  const j = raw as { day?: unknown; prices?: unknown } | null;
  if (!j || typeof j !== "object" || typeof j.day !== "number" || !j.prices || typeof j.prices !== "object") {
    return [{ name: "TCGplayer prices", severity: "unknown", detail: "Could not read its TCGplayer price file." }];
  }
  const n = Object.keys(j.prices as object).length;
  const ageDays = Math.floor(now.getTime() / 86_400_000) - j.day;
  if (n < TCG_MIN_PRICES) return [{ name: "TCGplayer prices", severity: "crit", detail: `Revenue risk: its TCGplayer price file holds only ${n} prices (floor ${TCG_MIN_PRICES}).` }];
  if (ageDays > TCG_CRIT_DAYS) return [{ name: "TCGplayer prices", severity: "crit", detail: `Its TCGplayer prices are ${ageDays} days old (${n} prices).` }];
  if (ageDays > TCG_WARN_DAYS) return [{ name: "TCGplayer prices", severity: "warn", detail: `Its TCGplayer prices are ${ageDays} days old (${n} prices).` }];
  return [{ name: "TCGplayer prices", severity: "ok", detail: `${n} prices, ${Math.max(0, ageDays)} day${ageDays === 1 ? "" : "s"} old.` }];
}
