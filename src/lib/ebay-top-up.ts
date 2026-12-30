// A page asks for its own set's eBay listings. A set nobody has listed yet (Legacy before release) has none, and the side ads and the strip
// under the title then showed TCGplayer alone (found live 2026-12-30). So a set that is short in a market is topped up there from other sets'
// listings, just enough to fill a side rail: the page's own listings always keep their place. Pure, no eBay call. tests/ebay-attention.test.ts.
import type { PickListing } from "@/components/EbayPicksLive";
import { SETS, streetDateStartMs } from "./constants";
import { COUNTRIES } from "./country";

/** What one side rail holds (GutterAds PER_SIDE; the test pins them equal). */
export const EBAY_FULL = 5;
/** Sets read at most for one answer, the page's own included. */
export const EBAY_SETS_MAX = 4;

const drawable = (l: PickListing) => !!l.imageUrl;

/** Is any market still short of a full side? */
export function ebayShort(own: PickListing[]): boolean {
  return Object.keys(COUNTRIES).some((c) => new Set(own.filter((l) => l.country === c && drawable(l)).map((l) => l.cardId)).size < EBAY_FULL);
}

/** `own` plus, per market, only as many of `more`'s cards as that market is short. */
export function topUpEbay(own: PickListing[], more: PickListing[]): PickListing[] {
  const out = [...own];
  for (const c of Object.keys(COUNTRIES)) {
    const have = new Set(own.filter((l) => l.country === c && drawable(l)).map((l) => l.cardId));
    for (const l of more) {
      if (have.size >= EBAY_FULL) break;
      if (l.country !== c || !drawable(l) || have.has(l.cardId)) continue;
      have.add(l.cardId);
      out.push(l);
    }
  }
  return out;
}

/** The page's own set, the set the site leads with, then the released sets, newest first. */
export function ebaySetOrder(own: string, lead: string, now: Date = new Date()): string[] {
  const released = SETS.filter((s) => s.releasedOn && streetDateStartMs(s.releasedOn) <= now.getTime())
    .sort((a, b) => (a.releasedOn! < b.releasedOn! ? 1 : -1))
    .map((s) => s.code);
  return [...new Set([own, lead, ...released])].slice(0, EBAY_SETS_MAX);
}

/** Reads set after set (each from its own day-long cache) until every market is full or the sets run out. */
export async function ebayWithTopUp(codes: string[], read: (code: string) => Promise<PickListing[]>): Promise<PickListing[]> {
  let out: PickListing[] = [];
  for (const [i, code] of codes.entries()) {
    const rows = await read(code).catch(() => [] as PickListing[]);
    out = i === 0 ? rows : topUpEbay(out, rows);
    if (!ebayShort(out)) break;
  }
  return out;
}
