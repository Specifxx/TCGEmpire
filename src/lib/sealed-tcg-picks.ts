// The TCGplayer side rails' products (owner, 2026-12-08: "for the TCGplayer banner ads … all be sealed products instead of cards,
// and most popular first at the top for both sides"). Every sealed product with TCGplayer's own US listing (price, link and photo
// from the sealed import's TCGplayer row), ordered by lib/home-rank.ts: what visitors did with its page (views, buy clicks,
// data/demand.json) times what a click can earn (stores in stock, price, a new release or pre-order). Pure, client-safe types only.
import type { TcgPick } from "@/components/TcgplayerPicksLive";
import { rankItems, type DemandFile, type RankFacts } from "./home-rank";
import { setByCode } from "./constants";
import { sealedPath, sealedSlug } from "./sealed-slug";

export interface SealedPickGroup {
  groupKey: string;
  name: string;
  setCode: string | null;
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
): TcgPick[] {
  const ok = groups.filter((g) => g.imageUrl && tcgRow(g));
  return rankItems(ok, (g) => sealedFacts(g, preorder), demand, { today, explore: false })
    .slice(0, limit)
    .map((g) => {
      const r = tcgRow(g)!;
      return { cardId: sealedSlug(g.groupKey), name: g.name, imageUrl: g.imageUrl!, priceCents: r.priceCents, url: r.url, market: false };
    });
}
