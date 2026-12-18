// The takeover pop-up's tiles are SEALED product only (owner, 2026-12-18: "the pop up ads should show boxes and not cards …
// and cases - cases are important"). Cases first, then booster boxes and displays, then bundles and box sets, each most popular
// first; packs and decks only fill up to the kit's minimum of four tiles, and a single card never appears (the old eBay arm drew
// the chase-card listings). Pure: the route /api/takeover-picks feeds it the sealed loader's groups.
import { CLICK_WEIGHT, demandOf, type DemandFile } from "./home-rank";
import { sealedFacts, type SealedPickGroup } from "./sealed-tcg-picks";
import { sealedSlug } from "./sealed-slug";

/** 0 case, 1 booster box / display, 2 bundle / box set / collection / kit, 3 the rest (packs, decks, runes, promos). Pure. */
export function sealedTier(productType: string): number {
  const t = productType.toLowerCase();
  if (/\bbulk runes\b/.test(t)) return 3;
  if (/\bcase\b/.test(t)) return 0;
  if (/\bbooster box\b|\bdisplay\b/.test(t)) return 1;
  if (/\bbundle\b|\bbox set\b|\bcollection\b|\bkit\b|\bproving grounds\b|\bstarter set\b|\bedition\b/.test(t)) return 2;
  return 3;
}

/** Fewer than this many boxes, cases and bundles and the rest of the sealed range fills in (the kit shows nothing under 4). */
export const MIN_TILES = 4;

export interface TakeoverSealedGroup extends SealedPickGroup {
  productType: string;
}

export interface SealedTile {
  key: string;
  name: string;
  imageUrl: string;
  /** Link to the product on the marketplace (TCGplayer / eBay listing), or null for a tagged eBay search. */
  url: string | null;
  priceCents: number | null;
}

/** Cases, then boxes, then bundles, each most popular first; the rest only to reach MIN_TILES. Pure. */
export function orderSealed<G extends TakeoverSealedGroup>(groups: readonly G[], demand: DemandFile | null | undefined, limit: number): G[] {
  const pop = (g: G) => {
    const [views, clicks] = demandOf(sealedFacts(g, () => false), demand);
    return views + clicks * CLICK_WEIGHT;
  };
  const ranked = groups
    .filter((g) => g.imageUrl)
    .map((g, i) => ({ g, tier: sealedTier(g.productType), p: pop(g), i }))
    .sort((a, b) => a.tier - b.tier || b.p - a.p || b.g.storeCount - a.g.storeCount || a.i - b.i);
  const main = ranked.filter((r) => r.tier < 3);
  const out = main.length >= MIN_TILES ? main : ranked;
  return out.slice(0, limit).map((r) => r.g);
}

const tcgRow = (g: SealedPickGroup) => g.listings.find((l) => l.retailer === "tcgplayer" && l.inStock && l.priceCents > 0 && !!l.url) ?? null;
const ebayRow = (g: SealedPickGroup) =>
  g.listings.filter((l) => l.retailer.startsWith("ebay") && l.inStock && l.priceCents > 0 && !!l.url).sort((a, b) => a.priceCents - b.priceCents)[0] ?? null;

/** TCGplayer arm: products with TCGplayer's own US listing (US groups). Pure. */
export function tcgSealedTiles(usGroups: readonly TakeoverSealedGroup[], demand: DemandFile | null | undefined, limit: number): SealedTile[] {
  return orderSealed(usGroups.filter((g) => tcgRow(g)), demand, limit).map((g) => {
    const r = tcgRow(g)!;
    return { key: sealedSlug(g.groupKey), name: g.name, imageUrl: g.imageUrl!, url: r.url, priceCents: r.priceCents };
  });
}

/** eBay arm: the market's own sealed products; the eBay listing we hold when there is one, else a tagged search. Pure. */
export function ebaySealedTiles(groups: readonly TakeoverSealedGroup[], demand: DemandFile | null | undefined, limit: number): SealedTile[] {
  return orderSealed(groups, demand, limit).map((g) => {
    const r = ebayRow(g);
    return { key: sealedSlug(g.groupKey), name: g.name, imageUrl: g.imageUrl!, url: r?.url ?? null, priceCents: r?.priceCents ?? null };
  });
}
