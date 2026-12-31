// "Buy the case" (owner, 2026-12-31: "More booster boxes and cases need buy click links pls … Cases first as well"; "a big push for big
// ticket items worth $600+ like cases"): what the band above a box's or bundle's price rows needs (components/CaseBuy.tsx), on its page and
// in its quick view, for everybody. It replaces the case line that was to start on 2 January and the plain case link under the ads. The
// SAME set's case only (lib/case-link.ts), and only rows a buyer can use today. No box count is claimed: TCGplayer's case names state none.
// Pure, client-safe.
import type { Country } from "./country";
import { BIG_TICKET_CENTS, CASE_AD_MAX_CENTS } from "./case-first";
import { offerStock } from "./sealed-offers";
import { sealedSlug } from "./sealed-slug";

type Row = { retailer: string; priceCents: number; url: string; inStock: boolean; lastSeen: string };
type CaseGroup = { groupKey: string; name: string; imageUrl?: string | null; listings: readonly Row[] };

/** Where a case is offered: a box's page or quick view, the cases list's own shelf, its set's page. */
export type CasePage = "item" | "quickview" | "cases" | "set";

export interface CaseBuyData {
  slug: string;
  name: string;
  img: string | null;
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
  return { slug: sealedSlug(any.groupKey), name: any.name, img: any.imageUrl ?? null, tcg: open(caseByMarket.US, "tcgplayer"), ebay: open(caseByMarket[country], "ebay") };
}

type ListedCase = CaseGroup & { productType: string; setCode: string | null; lowestPriceCents: number | null; storeCount: number };

/**
 * The cases to push (owner, 2026-12-31: "a big push for big ticket items worth $600+ like cases"): in stock in this market, those at the
 * big-ticket price first, then what the most stores have. A case past CASE_AD_MAX_CENTS is left to the list.
 */
export function pickCases<T extends ListedCase>(groups: readonly T[], limit: number, setCode?: string): T[] {
  const big = (g: T) => Number(g.lowestPriceCents! >= BIG_TICKET_CENTS);
  return groups
    .filter((g) => g.productType === "Booster Case" && g.lowestPriceCents != null && g.lowestPriceCents > 0 && g.lowestPriceCents <= CASE_AD_MAX_CENTS && (setCode == null || g.setCode === setCode))
    .sort((a, b) => big(b) - big(a) || b.storeCount - a.storeCount || a.lowestPriceCents! - b.lowestPriceCents! || a.groupKey.localeCompare(b.groupKey))
    .slice(0, limit);
}
