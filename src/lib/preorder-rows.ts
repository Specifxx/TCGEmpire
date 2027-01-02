import { offerStock, rankOffers, type SealedOffer } from "./sealed-offers";

// The row order of every pre-order price list: the full table (components/PreorderPriceTable.tsx) and the short one at the top of
// Legacy's articles (components/LegacyPreorderCtaView.tsx).

export const isEbayRetailer = (retailer: string) => retailer.startsWith("ebay");
// TCGplayer and eBay stand above the stores (owner, 2026-12-30: "eBay and TCG Play at the very top").
export const isTcgRetailer = (retailer: string) => retailer.startsWith("tcgplayer");

/**
 * The order a product's rows are drawn in: an OPEN TCGplayer row first (owner,
 * 2027-01-02), then every open eBay row (cheapest first), then everything else in rankOffers' order — open cheapest first,
 * then unknown, then sold out. See the 2026-10-15 note at the top of components/PreorderPriceTable.tsx.
 */
export function orderPreorderRows<T extends SealedOffer & { retailer: string }>(
  rows: readonly T[],
  now: number = Date.now(),
): T[] {
  const ranked = rankOffers(rows, now);
  const open = ranked.filter((r) => offerStock(r, now) === "open");
  const pinned = [...open.filter((r) => isTcgRetailer(r.retailer)), ...open.filter((r) => isEbayRetailer(r.retailer))];
  return [...pinned, ...ranked.filter((r) => !pinned.includes(r))];
}
