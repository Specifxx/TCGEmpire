import type { SealedGroup } from "./sealed-import";
import { isMarketplaceRow, offerStock } from "./sealed-offers";
import { sealedPath } from "./sealed-slug";

type Box = Pick<SealedGroup, "groupKey" | "name" | "productType" | "setCode" | "listings">;

// The caller supplies released products in one market. A shop gets one
// observation even when several listings or finishes map to the same box.
// Stores only: eBay, TCGplayer (a market-price reference), Cardmarket and Amazon
// rows are never counted as a store or the lowest price (CLAUDE.md, every site).
const notAStore = (row: { retailer: string }) => isMarketplaceRow(row) || /^(cardmarket|amazon)/.test(row.retailer);

export function boxPrices(groups: readonly Box[], now = Date.now()) {
  return groups.flatMap((g) => {
    if (g.productType !== "Booster Box" || !g.setCode || g.groupKey !== g.setCode + "|Booster Box") return [];
    const shops = new Map<string, number>();
    for (const row of g.listings) {
      const seen = Date.parse(row.lastSeen);
      if (!Number.isFinite(seen) || seen > now || offerStock(row, now) !== "open") continue;
      if (!row.retailer || notAStore(row) || !Number.isSafeInteger(row.priceCents) || row.priceCents <= 0) continue;
      shops.set(row.retailer, Math.min(shops.get(row.retailer) ?? Infinity, row.priceCents));
    }
    const prices = Array.from(shops.values()).sort((a, b) => a - b);
    const count = prices.length;
    if (!count) return [];
    const mid = Math.floor(count / 2);
    const median = count < 3 ? null : Math.round((prices[mid] + prices[Math.floor((count - 1) / 2)]) / 2);
    return [{ name: g.name, path: sealedPath(g.groupKey), low: prices[0], count, median }];
  }).sort((a, b) => a.low - b.low || a.path.localeCompare(b.path));
}
