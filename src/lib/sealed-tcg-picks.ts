// The TCGplayer side rails' products (owner, 2026-12-08: "for the TCGplayer banner ads … all be sealed products instead of cards,
// and most popular first at the top for both sides"). Every sealed product with TCGplayer's own US listing (price, link and photo
// from the sealed import's TCGplayer row), ordered by lib/home-rank.ts: what visitors did with its page (views, buy clicks,
// data/demand.json) times what a click can earn (stores in stock, price, a new release or pre-order). Pure, client-safe types only.
import type { TcgPick } from "@/components/TcgplayerPicksLive";
import { CLICK_WEIGHT, demandOf, rankItems, type DemandFile, type RankFacts } from "./home-rank";
import { setByCode } from "./constants";
import { sealedPath, sealedSlug } from "./sealed-slug";
import { orderSealed, pinContext } from "./sealed-rank";

export interface SealedPickGroup {
  groupKey: string;
  name: string;
  setCode: string | null;
  /** "Booster Box", "Booster Case"… (the sealed import's type), when the caller has it. */
  productType?: string;
  imageUrl: string | null;
  storeCount: number;
  listings: { retailer: string; priceCents: number; url: string; inStock: boolean }[];
}

/** TCGplayer's own row of a group (in stock, priced, linked), or null. */
const tcgRow = (g: SealedPickGroup) => g.listings.find((l) => l.retailer === "tcgplayer" && l.inStock && l.priceCents > 0 && !!l.url) ?? null;

export const sealedFacts = (g: SealedPickGroup, preorder: (code: string | null) => boolean): RankFacts => ({
  paths: [sealedPath(g.groupKey)],
  clickKey: sealedSlug(g.groupKey),
  priceCents: tcgRow(g)?.priceCents ?? null,
  inStock: g.storeCount,
  marketplace: true,
  paidRows: 1,
  releaseDate: (g.setCode && setByCode(g.setCode)?.releasedOn) || null,
  preorder: preorder(g.setCode),
});

/** The rails' sealed tiles, most popular first. Pure. */
export function sealedTcgPicks(
  groups: readonly SealedPickGroup[],
  demand: DemandFile | null | undefined,
  limit: number,
  preorder: (code: string | null) => boolean = () => false,
  today?: string,
  /** The page's own set (boxes and cases plan W4): its case and box lead, the rest keep the order. */
  ctx?: string | null,
): TcgPick[] {
  const ok = groups.filter((g) => g.imageUrl && tcgRow(g));
  // Strict popularity (owner, 2026-12-08: "most popular first"): page views + buy clicks × CLICK_WEIGHT, highest first; the value
  // order (price, stock, newness) only breaks ties and orders products nobody has viewed yet. A stable sort keeps it.
  const pop = (g: SealedPickGroup) => {
    const [views, clicks] = demandOf(sealedFacts(g, preorder), demand);
    return views + clicks * CLICK_WEIGHT;
  };
  const byPop = rankItems(ok, (g) => sealedFacts(g, preorder), demand, { today, explore: false })
    .map((g) => ({ g, p: pop(g) }))
    .sort((a, b) => b.p - a.p)
    .map(({ g }) => g);
  // "Popular set first, then case, box, bundle" (owner, 2026-12-18: "boxes and cases everywhere"; lib/sealed-rank.ts), packs only to
  // fill the rails; then the page's own set's case and box first.
  const s0 = orderSealed(byPop, (g) => ({ set: g.setCode, type: g.productType ?? g.name, pop: pop(g), live: true }), { limit: limit * 2, min: limit });
  return pinContext(s0, (g) => ({ set: g.setCode, type: g.productType ?? g.name }), { set: ctx ?? null })
    .slice(0, limit)
    .map((g) => {
      const r = tcgRow(g)!;
      return { cardId: sealedSlug(g.groupKey), name: g.name, imageUrl: g.imageUrl!, priceCents: r.priceCents, url: r.url, market: false };
    });
}
