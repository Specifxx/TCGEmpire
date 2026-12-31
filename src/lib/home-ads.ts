// The home page's two ad places (owner, 2026-12-28; components/HomeAds.tsx): which products each shows. Pure, for the tests.
// TCGplayer's half is its own US listings with their US$ price. eBay's half is ONLY listings the import already holds, with the price
// that seller asks; a product with no held listing is a bare search, so it never takes a place here.
// Cases first, a box between each (owner, 2026-12-31: "Cases first … Big ticket items"; lib/case-first.ts).
import { casesFirst, isCaseName, leadCase } from "./case-first";
import type { SealedPicks } from "./sealed-picks";
import type { SealedTile } from "./takeover-sealed";

export const BROWSE_MAX = 6; // the kit reads it (HomeAdsKit.tsx)
export type Priced = SealedTile & { url: string; priceCents: number };

const priced = (rows: SealedTile[]): Priced[] => rows.filter((p): p is Priced => Boolean(p.imageUrl && p.url && p.priceCents));
const nameOf = (p: Priced) => p.name;
const centsOf = (p: Priced) => p.priceCents;

/** `hero`: one product per shop, never the same one twice. `browse`: a row per shop that opens with other products than the hero's. */
export function homeAdTiles(picks: SealedPicks): { hero: { tcg: Priced | null; ebay: Priced | null }; browse: { tcg: Priced[]; ebay: Priced[] } } {
  const tcg = casesFirst(priced(picks.tcg), nameOf, centsOf);
  const ebay = casesFirst(priced(picks.ebay), nameOf, centsOf);
  // One shop shows a case, the other a box: eBay's case where we hold a listing of one, else TCGplayer's.
  const box = (rows: Priced[], not?: Priced | null) => rows.find((p) => !isCaseName(p.name) && p.key !== not?.key) ?? rows.find((p) => p.key !== not?.key) ?? rows[0] ?? null;
  const ebayCase = leadCase(ebay, nameOf, centsOf);
  const heroTcg = ebayCase ? box(tcg, ebayCase) : (leadCase(tcg, nameOf, centsOf) ?? tcg[0] ?? null);
  const heroEbay = ebayCase ?? box(ebay, heroTcg);
  const row = (rows: Priced[], used: Priced | null) => {
    const rest = rows.filter((p) => p.key !== used?.key);
    const out = (rest.length >= 3 ? rest : rows).slice(0, BROWSE_MAX);
    return out.length >= 3 ? out : [];
  };
  return { hero: { tcg: heroTcg, ebay: heroEbay }, browse: { tcg: row(tcg, heroTcg), ebay: row(ebay, heroEbay) } };
}
