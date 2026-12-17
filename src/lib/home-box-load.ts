import { affiliateUrl, isPaidLink } from "./affiliate";
import { SETS, newestReleasedSet, nextUpcomingSet } from "./constants";
import type { Country } from "./country";
import { pickShelf, type ShelfTile } from "./home-box-pick";
import { getPreorderGroups, getSealedGroups } from "./sealed-import";

export const SHELF_MARKETS: Country[] = ["US", "AU", "UK", "CA", "EU", "SG"];

/**
 * The box-first home's shelf in every market (hb1). Reads the self-caching sealed groups (two days, busted by every import),
 * so it adds no query and never lowers the home page's revalidate. Never throws: a market that fails has no shelf.
 */
export async function getHomeShelves(): Promise<Partial<Record<Country, ShelfTile[]>>> {
  const setOrder = SETS.map((s) => s.code);
  const pre = nextUpcomingSet()?.code;
  const newest = newestReleasedSet()?.code;
  const isPaid = (retailer: string, url: string) => isPaidLink(affiliateUrl(url, retailer, "/"));
  const entries = await Promise.all(
    SHELF_MARKETS.map(async (c) => {
      try {
        const [released, preorders] = await Promise.all([getSealedGroups(c), getPreorderGroups(c)]);
        return [c, pickShelf(released, preorders, setOrder, pre, newest, isPaid)] as const;
      } catch {
        return [c, [] as ShelfTile[]] as const;
      }
    }),
  );
  return Object.fromEntries(entries.filter(([, t]) => t.length));
}
