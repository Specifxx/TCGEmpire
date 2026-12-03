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

// ── OP Compare: its public data is the `snapshot` branch (meta.json, ebay.json.gz), not data/public ──────────────
/** OP's eBay listing panel: products with a listing, and the newest listing's age. Panels drop at 72 h, so a count that
 *  shrinks is the signal; the floor is what the panel held on 2026-12-02 (819) with room. */
export const OP_PANEL_WARN = 400;
export const OP_PANEL_CRIT = 150;
export const SNAPSHOT_WARN_H = 30;
export const SNAPSHOT_CRIT_H = 54;

export function judgeSnapshotCoverage(meta: unknown, ebay: unknown, now: Date): HqProblem[] {
  const m = meta as { generatedAt?: unknown; lastImportAt?: unknown; counts?: { offers?: unknown } } | null;
  const out: HqProblem[] = [];
  if (!m || typeof m !== "object" || typeof m.generatedAt !== "string") {
    return [{ name: "Price snapshot", severity: "unknown", detail: "Could not read its snapshot's meta.json." }];
  }
  const imp = typeof m.lastImportAt === "string" ? Date.parse(m.lastImportAt) : Date.parse(m.generatedAt);
  const ageH = (now.getTime() - imp) / H;
  const offers = typeof m.counts?.offers === "number" ? m.counts.offers : 0;
  const line = `last price import ${Math.round(ageH)}h ago, ${offers} offers (TCGplayer and store prices).`;
  if (!Number.isFinite(ageH) || offers < 1000) out.push({ name: "Price snapshot", severity: "crit", detail: `Revenue risk: ${line}` });
  else if (ageH > SNAPSHOT_CRIT_H) out.push({ name: "Price snapshot", severity: "crit", detail: `Revenue risk: ${line}` });
  else if (ageH > SNAPSHOT_WARN_H) out.push({ name: "Price snapshot", severity: "warn", detail: `Late: ${line}` });
  else out.push({ name: "Price snapshot", severity: "ok", detail: line });
  const l = (ebay as { listings?: Record<string, { u?: unknown }[]> } | null)?.listings;
  if (!l || typeof l !== "object") {
    out.push({ name: "eBay coverage", severity: "unknown", detail: "Could not read its eBay listings file." });
    return out;
  }
  const products = Object.keys(l).length;
  let newest = -Infinity;
  for (const rows of Object.values(l)) for (const r of rows ?? []) if (typeof r.u === "number" && r.u > newest) newest = r.u;
  const newestH = Number.isFinite(newest) ? (now.getTime() - newest) / H : null;
  const text = `${products} products show an eBay listing; newest ${newestH === null ? "unknown" : `${Math.round(newestH)}h`} old.`;
  if (products < OP_PANEL_CRIT) out.push({ name: "eBay coverage", severity: "crit", detail: `Revenue risk: only ${text}` });
  else if (products < OP_PANEL_WARN) out.push({ name: "eBay coverage", severity: "warn", detail: `Low: ${text}` });
  else out.push({ name: "eBay coverage", severity: "ok", detail: text });
  if (newestH !== null && newestH > NEWEST_CRIT_H) out.push({ name: "eBay freshness", severity: "crit", detail: `The newest eBay listing is ${Math.round(newestH)} hours old: the eBay pass has missed at least two runs.` });
  else if (newestH !== null && newestH > NEWEST_WARN_H) out.push({ name: "eBay freshness", severity: "warn", detail: `The newest eBay listing is ${Math.round(newestH)} hours old: a run was missed.` });
  return out;
}

// ── Lorcana, Gundam, YGO, Cyberpunk: data/state/ebay.json is { <productId>: { <MARKET>: { at, offer | null } } } ────
/** Priced US offers still inside the 72 h window, as a share of all priced US offers (the rest are shown stale or gone). */
export const STATE_FRESH_WARN = 0.6;
export const STATE_FRESH_CRIT = 0.3;

export function judgeEbayState(raw: unknown, now: Date): HqProblem[] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [{ name: "eBay coverage", severity: "unknown", detail: "Could not read its eBay state file." }];
  let priced = 0;
  let fresh = 0;
  let newest = -Infinity;
  for (const v of Object.values(raw as Record<string, { US?: { at?: unknown; offer?: unknown } }>)) {
    const u = v?.US;
    if (!u || typeof u.at !== "string") continue;
    const t = Date.parse(u.at);
    if (!Number.isFinite(t)) continue;
    if (t > newest) newest = t;
    if (u.offer) {
      priced++;
      if ((now.getTime() - t) / H <= SHOWABLE_H) fresh++;
    }
  }
  if (!Number.isFinite(newest)) return [{ name: "eBay coverage", severity: "crit", detail: "Its eBay state file holds no US check at all." }];
  const newestH = (now.getTime() - newest) / H;
  const out: HqProblem[] = [];
  const share = priced ? fresh / priced : 0;
  const line = `${fresh} of ${priced} US eBay prices are under ${SHOWABLE_H}h old (${pct(fresh, priced)}%); the newest check was ${Math.round(newestH)}h ago.`;
  if (!priced || share < STATE_FRESH_CRIT) out.push({ name: "eBay coverage", severity: "crit", detail: `Revenue risk: only ${line}` });
  else if (share < STATE_FRESH_WARN) out.push({ name: "eBay coverage", severity: "warn", detail: `Low: ${line}` });
  else out.push({ name: "eBay coverage", severity: "ok", detail: line });
  if (newestH > SNAPSHOT_CRIT_H) out.push({ name: "eBay freshness", severity: "crit", detail: `The newest eBay check is ${Math.round(newestH)} hours old: the eBay pass has missed at least two runs.` });
  else if (newestH > NEWEST_WARN_H) out.push({ name: "eBay freshness", severity: "warn", detail: `The newest eBay check is ${Math.round(newestH)} hours old: a run was missed or is late.` });
  return out;
}
