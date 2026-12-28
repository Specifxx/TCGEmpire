// The home page's two ad places (owner, 2026-12-28; components/HomeAds.tsx): which products each shows. Pure, for the tests.
// TCGplayer's half is its own US listings with their US$ price. eBay's half is ONLY listings the import already holds, with the price
// that seller asks; a product with no held listing is a bare search, so it never takes a place here.
import type { SealedPicks } from "./sealed-picks";
import type { SealedTile } from "./takeover-sealed";

export const BROWSE_MAX = 6; // the kit reads it (HomeAdsKit.tsx)
export type Priced = SealedTile & { url: string; priceCents: number };

const priced = (rows: SealedTile[]): Priced[] => rows.filter((p): p is Priced => Boolean(p.imageUrl && p.url && p.priceCents));
/** Boxes and bundles before cases: nobody is met by a US$900 case first. */
const boxesFirst = (rows: Priced[]) => [...rows.filter((p) => !/-case$/.test(p.key)), ...rows.filter((p) => /-case$/.test(p.key))];

/** `hero`: one product per shop, never the same one twice. `browse`: a row per shop that opens with other products than the hero's. */
export function homeAdTiles(picks: SealedPicks): { hero: { tcg: Priced | null; ebay: Priced | null }; browse: { tcg: Priced[]; ebay: Priced[] } } {
  const tcg = boxesFirst(priced(picks.tcg));
  const ebay = boxesFirst(priced(picks.ebay));
  const heroTcg = tcg[0] ?? null;
  const heroEbay = ebay.find((p) => p.key !== heroTcg?.key) ?? ebay[0] ?? null;
  const row = (rows: Priced[], used: Priced | null) => {
    const rest = rows.filter((p) => p.key !== used?.key);
    const out = (rest.length >= 3 ? rest : rows).slice(0, BROWSE_MAX);
    return out.length >= 3 ? out : [];
  };
  return { hero: { tcg: heroTcg, ebay: heroEbay }, browse: { tcg: row(tcg, heroTcg), ebay: row(ebay, heroEbay) } };
}
