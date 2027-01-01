// The coming set's main products with an eBay and a TCGplayer pre-order button each (owner, 2027-01-01: "drive those legacy viewers into the
// preorders and get them to buy preorder stuff on tcgplayer and ebay"). Every market at once, because the pages that draw it are one
// cached copy. Reads the self-caching pre-order loader only, never wrapped in another cache, and never a row that is sold out or stale.
import { caseBuyFor, type CaseBuyData } from "./case-buy";
import { COUNTRY_LIST, type Country } from "./country";
import { getPreorderGroups } from "./sealed-import";

/** Cases first, then a box (owner, 2026-12-31). The decks are one row: the first of these shapes that is on sale. */
export const SHELF_TYPES: readonly (readonly string[])[] = [["Booster Case"], ["Booster Box"], ["Bundle"], ["Champion Deck Display", "Champion Deck Set (4)", "Champion Deck"]];

export interface ShelfItem extends CaseBuyData {
  groupKey: string;
  productType: string;
}
export type PreorderShelves = Partial<Record<Country, ShelfItem[]>>;

type Groups = Awaited<ReturnType<typeof getPreorderGroups>>;

/** Pure: one market's rows. TCGplayer's listing is always its US one, in US$; eBay's is the market's own, or a search. */
export function shelfFor(byMarket: Partial<Record<Country, Groups>>, country: Country, setCode: string, now: number = Date.now()): ShelfItem[] {
  const find = (c: Country, type: string) => byMarket[c]?.find((g) => g.setCode === setCode && g.productType === type);
  return SHELF_TYPES.flatMap((types) => {
    const all = types.flatMap((productType) => {
      const us = find("US", productType);
      const own = find(country, productType);
      const item = us || own ? caseBuyFor({ ...(us ? { US: us } : {}), ...(own ? { [country]: own } : {}) }, country, now) : null;
      return item ? [{ ...item, groupKey: (own ?? us)!.groupKey, productType }] : [];
    });
    // A shape someone sells on eBay or TCGplayer beats one that would be a bare search.
    const best = all.find((i) => i.tcg || i.ebay) ?? all[0];
    return best ? [best] : [];
  });
}

export async function getPreorderShelves(setCode: string): Promise<PreorderShelves> {
  const entries = await Promise.all(COUNTRY_LIST.map(async ({ code }) => [code, await getPreorderGroups(code).catch(() => [] as Groups)] as const));
  const byMarket = Object.fromEntries(entries) as Partial<Record<Country, Groups>>;
  return Object.fromEntries(COUNTRY_LIST.map(({ code }) => [code, shelfFor(byMarket, code, setCode)]));
}
