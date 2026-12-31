// The cases every market is offered on the home page, the cases list and a set's page (owner, 2026-12-31; lib/case-buy.ts pickCases). Reads
// the self-caching sealed groups only (getSealedGroups), so no new query, and hands out the few fields the page draws. Never throws.
import { caseBuyFor, pickCases, type CaseBuyData } from "./case-buy";
import type { Country } from "./country";
import { SHELF_MARKETS } from "./home-box-load";
import type { CaseRow } from "./home-moving";
import { getSealedGroups } from "./sealed-import";
import { sealedSlug } from "./sealed-slug";

const groupsOf = async () => Promise.all(SHELF_MARKETS.map(async (c) => [c, await getSealedGroups(c).catch(() => [])] as const));

/** Each market's cases with their buy buttons: TCGplayer's row is always its US one, eBay's the market's own. */
export async function getCaseShelves(limit: number, setCode?: string): Promise<Partial<Record<Country, CaseBuyData[]>>> {
  const all = await groupsOf();
  const us = new Map(all.find(([c]) => c === "US")![1].map((g) => [g.groupKey, g]));
  const shelf = (c: Country, groups: (typeof all)[number][1]) =>
    pickCases(groups, limit, setCode).flatMap((g) => caseBuyFor({ US: us.get(g.groupKey), [c]: g }, c) ?? []);
  return Object.fromEntries(all.map(([c, groups]) => [c, shelf(c, groups)]));
}

/** The home page's "Cases" board (lib/home-moving.ts). */
export async function getCaseRows(limit = 4): Promise<Partial<Record<Country, CaseRow[]>>> {
  return Object.fromEntries((await groupsOf()).map(([c, groups]) => [c, pickCases(groups, limit).map((g) => ({ slug: sealedSlug(g.groupKey), name: g.name, img: g.imageUrl, cents: g.lowestPriceCents!, stores: g.storeCount }))]));
}
