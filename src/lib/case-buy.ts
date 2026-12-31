// "Buy the case" (owner, 2026-12-31: "More booster boxes and cases need buy click links pls … Cases first as well"; "a big push for big
// ticket items worth $600+ like cases"): what the band above a box's or bundle's price rows needs (components/CaseBuy.tsx), on its page and
// in its quick view, for everybody. It replaces the case line that was to start on 2 January and the plain case link under the ads. The
// SAME set's case only (lib/case-link.ts), and only rows a buyer can use today. No box count is claimed: TCGplayer's case names state none.
// Pure, client-safe.
import type { Country } from "./country";
import { offerStock } from "./sealed-offers";
import { sealedSlug } from "./sealed-slug";

type Row = { retailer: string; priceCents: number; url: string; inStock: boolean; lastSeen: string };
type CaseGroup = { groupKey: string; name: string; listings: readonly Row[] };

export interface CaseBuyData {
  slug: string;
  name: string;
  /** TCGplayer's own US$ listing. */
  tcg: { url: string; priceCents: number } | null;
  /** The visitor's market's eBay listing, in that market's currency. Null: the button is a search. */
  ebay: { url: string; priceCents: number } | null;
}

export function caseBuyFor(caseByMarket: Partial<Record<Country, CaseGroup>>, country: Country, now: number = Date.now()): CaseBuyData | null {
  const any = caseByMarket[country] ?? caseByMarket.US ?? Object.values(caseByMarket)[0];
  if (!any) return null;
  const open = (g: CaseGroup | undefined, shop: string) => {
    const r = g?.listings.find((l) => l.retailer.startsWith(shop) && l.priceCents > 0 && !!l.url && offerStock(l, now) === "open");
    return r ? { url: r.url, priceCents: r.priceCents } : null;
  };
  // A case nobody sells anywhere right now is not advertised.
  if (!Object.values(caseByMarket).some((g) => g?.listings.some((l) => offerStock(l, now) === "open"))) return null;
  return { slug: sealedSlug(any.groupKey), name: any.name, tcg: open(caseByMarket.US, "tcgplayer"), ebay: open(caseByMarket[country], "ebay") };
}
