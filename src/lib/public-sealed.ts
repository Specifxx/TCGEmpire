import type { SealedGroup } from "./sealed-import";
import { sealedPath } from "./sealed-slug";
import { SITE_URL } from "./site";

/**
 * The public face of a sealed group (/api/v1/sealed.json), for AI shopping agents and other tools
 * (AI shopping agents thread, 19 Dec 2026).
 *
 * The API used to hand out each store's own product URL: an agent that passed it on sent the shopper to the store
 * untagged, and the site earned nothing. Now every listing's `url` (and the group's `page`) is OUR product page,
 * where the buy buttons carry our tags; agents that open it hand those on. A tagged store link is never put in a
 * machine feed: links other people pass on open our page (the 18 Dec shared-link rule, EPN Network Agreement 3.C).
 * Pure.
 */
export function publicSealedGroups(groups: SealedGroup[]) {
  return groups.map((g) => {
    const page = `${SITE_URL}${sealedPath(g.groupKey)}`;
    return {
      ...g,
      page,
      listings: g.listings.map((l) => ({
        retailer: l.retailer,
        retailerName: l.retailerName,
        priceCents: l.priceCents,
        inStock: l.inStock,
        lastSeen: l.lastSeen,
        url: page,
      })),
    };
  });
}
