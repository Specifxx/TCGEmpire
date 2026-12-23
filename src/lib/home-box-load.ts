import { affiliateUrl, isPaidLink } from "./affiliate";
import { SETS, newestReleasedSet, nextUpcomingSet } from "./constants";
import type { Country } from "./country";
import { pickShelf, type ShelfTile } from "./home-box-pick";
import { boxLine } from "./sealed-answer";
import { getPreorderGroups, getSealedGroups } from "./sealed-import";

export const SHELF_MARKETS: Country[] = ["US", "AU", "UK", "CA", "EU", "SG"];

/**
 * The home page's first price (AI answers, 2026-12-22; lib/sealed-answer.ts boxLine): the newest released set's booster box, its cheapest
 * store in this market and the day it was read. The same self-caching groups as the shelf below. Never throws.
 */
export async function getHomeBoxLine(country: Country): Promise<string | null> {
  const set = newestReleasedSet();
  const groups = await getSealedGroups(country).catch(() => []);
  const box = groups.find((g) => g.setCode === set?.code && g.productType === "Booster Box");
  return set ? boxLine(`${set.name} booster box`, box?.listings, country) : null;
}

/** The same line for every market: /sealed is one CDN copy, so the browser shows the visitor's (components/MarketSlots.tsx). */
export async function getBoxLines(): Promise<Partial<Record<Country, string | null>>> {
  return Object.fromEntries(await Promise.all(SHELF_MARKETS.map(async (c) => [c, await getHomeBoxLine(c)] as const)));
}

/** An upcoming set's box on pre-order, the same line, every market: the first price on its set page until it is out (2026-12-23). */
export async function getPreorderBoxLines(set: { code: string; name: string }): Promise<Partial<Record<Country, string | null>>> {
  const line = async (c: Country) => {
    const groups = await getPreorderGroups(c).catch(() => []);
    const box = groups.find((g) => g.setCode === set.code && g.productType === "Booster Box");
    return boxLine(`${set.name} booster box pre-order`, box?.listings, c);
  };
  return Object.fromEntries(await Promise.all(SHELF_MARKETS.map(async (c) => [c, await line(c)] as const)));
}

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
