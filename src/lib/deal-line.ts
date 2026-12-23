// The first sentence of the sale pages: one deal, its price, its shop and the day (2026-12-23, DECISIONS.md "Rift's lists open with a
// price"). A free ChatGPT answer reads a page's title and about 200 characters from its h1 on, and these pages spent them on how a
// deal is worked out. Pure.
//
// THE BOX PEOPLE LOOK FOR, never the widest gap: the widest gaps are a case beside one other price, or one shop's leftover deck. Booster
// boxes come first, then bundles, then cases, the newest set first in each. The shop is a real one with the lowest price on the page
// (a product TCGplayer or Cardmarket sells for less is passed over), and a second shop is within a fifth of it: a lone low price is
// the likeliest misread.
import { UNDER_MEDIAN_PCT, type SealedDeal } from "./black-friday";
import { SETS } from "./constants";
import { COUNTRIES, type Country } from "./country";
import { formatMoney } from "./format";
import { isAdMarketRow, isStoreRow, lastChecked } from "./sealed-answer";
import type { SealedGroup } from "./sealed-import";
import { offerStock, rankOffers } from "./sealed-offers";

const BACKED = 1.2;
const TYPES = ["Booster Box", "Bundle", "Booster Case"];
const RELEASED = new Map(SETS.map((s) => [s.code, s.releasedOn ?? ""]));

/** Booster boxes, then bundles, then cases, then everything else; the newest set first in each. The sale pages' list keeps this order too. */
export function boxesFirst(a: Pick<SealedGroup, "productType" | "setCode">, b: Pick<SealedGroup, "productType" | "setCode">): number {
  const type = (t: string) => (TYPES.includes(t) ? TYPES.indexOf(t) : TYPES.length);
  const released = (code: string | null) => RELEASED.get(code ?? "") ?? "";
  return type(a.productType) - type(b.productType) || released(b.setCode).localeCompare(released(a.setCode));
}

/** The deal a sale page's first sentence names, with the sentence: "Top Riftbound deal in US stores on 22 Dec 2026: Radiance Booster
 *  Box, US$84.95 at Galactic Toys, 23% under the median store." */
export function topDeal(deals: readonly SealedDeal[], country: Country, now: number = Date.now()): { groupKey: string; line: string } | null {
  const { adjective, currency } = COUNTRIES[country];
  for (const d of [...deals].sort((a, b) => boxesFirst(a.group, b.group))) {
    const open = rankOffers(d.group.listings.filter((l) => !isAdMarketRow(l.retailer) && offerStock(l, now) === "open"), now);
    const best = open[0];
    const day = best && isStoreRow(best.retailer) ? lastChecked([best], now) : null;
    if (!best || !day) continue;
    const next = open.find((l) => isStoreRow(l.retailer) && l.retailer !== best.retailer);
    if (!next || next.priceCents > best.priceCents * BACKED) continue;
    // The same words as the deal's own tile.
    const off =
      d.underMedianPct != null && d.underMedianPct >= UNDER_MEDIAN_PCT ? `${d.underMedianPct}% under the median store` : `${d.underMsrpPct}% under MSRP`;
    const line = `Top Riftbound deal in ${adjective} stores on ${day}: ${d.group.name}, ${formatMoney(best.priceCents, currency)} at ${best.retailerName}, ${off}.`;
    return { groupKey: d.group.groupKey, line };
  }
  return null;
}

export function topDealLine(deals: readonly SealedDeal[], country: Country, now: number = Date.now()): string | null {
  return topDeal(deals, country, now)?.line ?? null;
}
