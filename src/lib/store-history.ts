// STORE-ONLY PRICE HISTORY (2026-12-17, DECISIONS.md "Store-only price history for Market Insights and the data product").
//
// The card and sealed series under data/price-history/cards and /sealed take the cheapest in-stock row of ANY retailer,
// which in the US includes TCGplayer's marketplace (a real buyable store there) and, for sealed, eBay. eBay's API Licence
// forbids using its data "to suggest or model prices" (9.5) and TCGplayer's API terms forbid derivative or commercial use,
// so neither series may feed a projection (Market Insights) or be sold (the data product). This one may: per card or
// sealed group, per market, the cheapest IN-STOCK price at independent stores and how many such stores had it in stock,
// in that market's own currency, never converted.
//
//   data/price-history/store-cards/YYYY-MM-DD.json  { day, basis, prices: { cardId:   { AU: [cents, stores], ... } } }
//   data/price-history/store-sealed/YYYY-MM-DD.json { day, basis, prices: { groupKey: { AU: [cents, stores], ... } } }
//
// Built from the public snapshot the import just exported (data/public/listings/*.json, data/public/sealed-listings.json),
// by scripts/record-store-history.ts in refresh-prices.yml; backfilled from that snapshot's git history (9 Oct 2026 on) by
// scripts/backfill-store-history.ts. Raw daily minima: a one-day glitch is the reader's to smooth or flag (Market Insights
// uses a 7-day median; the data product flags 60%/167% of the 15-day median). Public data only, like the rest of the dir.
import fs from "node:fs";
import path from "node:path";
import { PRICE_HISTORY_DIR } from "./price-history-store";
import { sealedFloorCents } from "./ebay";
import { currencyOf, type Country } from "./country";

export const STORE_CARDS_SUBDIR = "store-cards";
export const STORE_SEALED_SUBDIR = "store-sealed";

export const STORE_CARDS_BASIS =
  "Per card and market: the cheapest in-stock price at independent stores and how many independent stores had it in stock, in that market's own currency (cents). Marketplaces (TCGplayer, eBay, Amazon, Cardmarket, CardTrader) and converted reference rows excluded.";
export const STORE_SEALED_BASIS =
  "Per sealed product group and market: the cheapest in-stock price at independent stores and how many independent stores had it in stock, in that market's own currency (cents). Marketplaces (TCGplayer, eBay, Amazon, Cardmarket, CardTrader) excluded.";

/** Retailer ids that are marketplaces or reference feeds, never an independent store. */
export const NOT_A_STORE = /^(?:tcgplayer|ebay|amazon|cardmarket|cardtrader|fetch(?:tcg)?)(?:[_-].*)?$/i;

export type StorePoint = [cents: number, stores: number];
export type StoreDayFile = { day: string; basis: string; prices: Record<string, Record<string, StorePoint>> };

const MARKETS = new Set(["AU", "US", "UK", "SG", "CA", "EU"]);

export type CardListingLike = {
  retailer: string;
  priceCents: number;
  inStock: boolean;
  country: string;
  currency?: string | null;
  derived?: boolean | null;
};
export type SealedListingLike = { groupKey: string; productType: string; retailer: string; priceCents: number; inStock: boolean; country: string };

function add(acc: Map<string, Map<string, { min: number; stores: Set<string> }>>, key: string, country: string, retailer: string, cents: number) {
  const byMarket = acc.get(key) ?? acc.set(key, new Map()).get(key)!;
  const cur = byMarket.get(country);
  if (!cur) byMarket.set(country, { min: cents, stores: new Set([retailer]) });
  else {
    if (cents < cur.min) cur.min = cents;
    cur.stores.add(retailer);
  }
}

function toPrices(acc: Map<string, Map<string, { min: number; stores: Set<string> }>>): Record<string, Record<string, StorePoint>> {
  const out: Record<string, Record<string, StorePoint>> = {};
  for (const key of [...acc.keys()].sort()) {
    const m = acc.get(key)!;
    const row: Record<string, StorePoint> = {};
    for (const c of [...m.keys()].sort()) row[c] = [m.get(c)!.min, m.get(c)!.stores.size];
    out[key] = row;
  }
  return out;
}

const storeRow = (r: { retailer: string; priceCents: number; inStock: boolean; country: string }) =>
  r.inStock && MARKETS.has(r.country) && !NOT_A_STORE.test(r.retailer) && Number.isInteger(r.priceCents) && r.priceCents > 0;

/** One day of the card series from each card's listings. Pure. */
export function storeCardPrices(listingsByCard: Iterable<[string, CardListingLike[]]>): Record<string, Record<string, StorePoint>> {
  const acc = new Map<string, Map<string, { min: number; stores: Set<string> }>>();
  for (const [cardId, rows] of listingsByCard) {
    for (const r of rows) {
      if (!storeRow(r) || r.derived) continue;
      if (r.currency && r.currency !== currencyOf(r.country as Country)) continue;
      add(acc, cardId, r.country, r.retailer, r.priceCents);
    }
  }
  return toPrices(acc);
}

/** One day of the sealed series from the sealed listings. The live page's per-type price floor applies. Pure. */
export function storeSealedPrices(rows: Iterable<SealedListingLike>): Record<string, Record<string, StorePoint>> {
  const acc = new Map<string, Map<string, { min: number; stores: Set<string> }>>();
  for (const r of rows) {
    if (!r.groupKey || !storeRow(r)) continue;
    if (r.priceCents < sealedFloorCents(r.productType)) continue;
    add(acc, r.groupKey, r.country, r.retailer, r.priceCents);
  }
  return toPrices(acc);
}

/** Reads the exported public snapshot in `dir` (data/public). */
export function readPublicSnapshot(dir: string): { cards: [string, CardListingLike[]][]; sealed: SealedListingLike[] } {
  const listingsDir = path.join(dir, "listings");
  const cards: [string, CardListingLike[]][] = fs
    .readdirSync(listingsDir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(listingsDir, f), "utf8")) as CardListingLike[]]);
  const sealed = JSON.parse(fs.readFileSync(path.join(dir, "sealed-listings.json"), "utf8")) as SealedListingLike[];
  return { cards, sealed };
}

/** Writes (or replaces) one Sydney day of a store series. Returns the file, or null when there was nothing to write. */
export function writeStoreDay(sub: string, iso: string, basis: string, prices: Record<string, Record<string, StorePoint>>, root = PRICE_HISTORY_DIR): string | null {
  if (!Object.keys(prices).length) return null;
  const dir = path.join(root, sub);
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, `${iso}.json`);
  const body: StoreDayFile = { day: iso, basis, prices };
  const tmp = `${target}.${process.pid}.tmp`;
  // One product per line: small diffs in git, still valid JSON.
  const lines = Object.entries(body.prices).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`);
  fs.writeFileSync(tmp, `{"day":${JSON.stringify(iso)},"basis":${JSON.stringify(basis)},"prices":{\n${lines.join(",\n")}\n}}\n`);
  fs.renameSync(tmp, target);
  return target;
}

/** Every day of a store series, oldest first, as [iso, file]. Reads the whole directory: scripts and builds only. */
export function readStoreSeries(sub: string, root = PRICE_HISTORY_DIR): StoreDayFile[] {
  const dir = path.join(root, sub);
  let names: string[] = [];
  try {
    names = fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
  } catch {
    return [];
  }
  return names.map((n) => JSON.parse(fs.readFileSync(path.join(dir, n), "utf8")) as StoreDayFile);
}

let sealedDays: { t: number; prices: StoreDayFile["prices"] }[] | null = null;

/** One sealed product's store-only series in one market, oldest first (about 10 KB a day; read once per running function). */
export function storeSealedSeries(groupKey: string, country: Country): { t: number; v: number }[] {
  sealedDays ??= readStoreSeries(STORE_SEALED_SUBDIR).map((d) => ({ t: Date.parse(`${d.day}T00:00:00Z`), prices: d.prices }));
  return sealedDays.flatMap((d) => {
    const p = d.prices[groupKey]?.[country];
    return p ? [{ t: d.t, v: p[0] }] : [];
  });
}
