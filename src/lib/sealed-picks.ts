import type { SealedTile } from "./takeover-sealed";

export type SealedPicks = { tcg: SealedTile[]; ebay: SealedTile[] };

// One request per market per page view, shared by the home page's ads (HomeAds.tsx) and "Suggested for you" (SuggestedForYou.tsx).
const held = new Map<string, Promise<SealedPicks>>();

/** The sealed boxes TCGplayer sells and the listings the import holds on the visitor's own eBay (/api/takeover-picks, CDN-held). Browser only. */
export function loadSealedPicks(country: string): Promise<SealedPicks> {
  let p = held.get(country);
  if (!p) {
    p = fetch(`/api/takeover-picks?c=${encodeURIComponent(country)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => ({ tcg: (d?.tcg ?? []) as SealedTile[], ebay: (d?.ebay ?? []) as SealedTile[] }))
      .catch(() => ({ tcg: [], ebay: [] }));
    held.set(country, p);
  }
  return p;
}
