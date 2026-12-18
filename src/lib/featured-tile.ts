// THE SPONSOR "FEATURED" TILE (boxes and cases plan W11, owner 2026-12-18: "boxes and cases everywhere"). The first tile of the left
// side rail, for a store's or a brand's own box or case, labelled "Featured · Ad". It is OFF: the list is empty until a sponsor is
// placed, and its price is the owner's call (one decision card, 18 Dec). It never changes price order, never says "cheapest", never
// shows Amazon, and runs only between its dates in its markets. Placing one is a code change here (one entry), reviewed like any
// other; a sponsor's dates come from the Store Spotlight grant (lib/sister-ads/spotlight.ts) when the sale is made there.

export interface FeaturedTile {
  /** Sponsor's name, shown under the product ("Iconic Trading Cards"). */
  sponsor: string;
  /** The product's name as the sponsor sells it. */
  name: string;
  /** The sponsor's own product photo (https, hotlinked). */
  image: string;
  /** The sponsor's own product page (https). */
  href: string;
  /** Markets it shows in ("US", "UK", ...). */
  markets: readonly string[];
  /** ISO start and end (end exclusive). */
  from: string;
  to: string;
}

/** Empty = off. One entry per paid run. */
export const FEATURED_TILES: readonly FeaturedTile[] = [];

/** The tile running now in this market, or null. Pure. */
export function activeFeatured(country: string, now: Date = new Date(), tiles: readonly FeaturedTile[] = FEATURED_TILES): FeaturedTile | null {
  const t = now.getTime();
  return (
    tiles.find(
      (f) =>
        f.markets.includes(country) &&
        Date.parse(f.from) <= t &&
        t < Date.parse(f.to) &&
        /^https:\/\//.test(f.href) &&
        /^https:\/\//.test(f.image) &&
        !/amazon\./i.test(f.href),
    ) ?? null
  );
}
