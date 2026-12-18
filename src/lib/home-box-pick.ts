import { headlineOffer, openStoreCount, type SealedOffer } from "./sealed-offers";
import { sealedSlug } from "./sealed-slug";

// The box-first home's shelf (hb1, lib/home-box-boot.ts): which sealed products it shows, in which order. Pure; the page's
// loader (lib/home-box-load.ts) hands in each market's groups.
//
// HYPE FIRST (owner, 2026-12-07; 2026-12-17: "we should have the most recent ones first because that's the most popular"):
//   1. the next set's pre-orders (its case, then its box), while a store takes them;
//   2. then each released set, newest first: its booster case, then its booster box; the newest released set also its bundle
//      and bundle case. Cases first (owner, 2026-12-18: "and cases - cases are important").
// Booster packs, decks and kits are never on the shelf (packs were 5% of buy clicks or less on every site, 17 Dec). A tile needs
// an OPEN offer in the market (headlineOffer: never a sold-out or stale row). At most SHELF_MAX tiles.

export const SHELF_MAX = 8;
const TYPE_ORDER = ["Booster Case", "Booster Box", "Bundle", "Bundle Case"] as const;
/** Only the newest released set shows its bundles; older sets show box and case. */
const OLDER_TYPES = new Set<string>(["Booster Box", "Booster Case"]);

export interface ShelfGroup {
  groupKey: string;
  name: string;
  productType: string;
  setCode: string | null;
  imageUrl: string | null;
  listings: (SealedOffer & { retailer: string; retailerName: string; url: string })[];
}

export interface ShelfTile {
  slug: string;
  name: string;
  imageUrl: string | null;
  /** "Booster box", "Case", "Bundle", "Bundle case". */
  kind: string;
  preorder: boolean;
  priceCents: number;
  retailer: string;
  retailerName: string;
  /** The store's own URL (the component tags it). */
  url: string;
  storeCount: number;
  /** The cheapest open paid row (TCGplayer, eBay, Amazon), when it is not already the headline offer. */
  paid: { retailer: string; retailerName: string; priceCents: number; url: string } | null;
}

const KIND: Record<string, string> = { "Booster Box": "Booster box", "Booster Case": "Case", Bundle: "Bundle", "Bundle Case": "Bundle case" };

/**
 * The shelf for one market. `setOrder` is every set code oldest first (constants SETS order); `preorderCode` is the next
 * set's code while it takes pre-orders; `isPaid(retailer, url)` says whether a row is a paid one.
 */
export function pickShelf(
  released: readonly ShelfGroup[],
  preorders: readonly ShelfGroup[],
  setOrder: readonly string[],
  preorderCode: string | undefined,
  newestReleasedCode: string | undefined,
  isPaid: (retailer: string, url: string) => boolean,
  now: number = Date.now(),
): ShelfTile[] {
  const out: ShelfTile[] = [];
  const tile = (g: ShelfGroup, preorder: boolean): ShelfTile | null => {
    const best = headlineOffer(g.listings, now);
    if (!best) return null;
    const paidRows = g.listings.filter((l) => l !== best && isPaid(l.retailer, l.url));
    const paid = headlineOffer(paidRows, now);
    return {
      slug: sealedSlug(g.groupKey),
      name: g.name,
      imageUrl: g.imageUrl,
      kind: KIND[g.productType] ?? g.productType,
      preorder,
      priceCents: best.priceCents,
      retailer: best.retailer,
      retailerName: best.retailerName,
      url: best.url,
      storeCount: openStoreCount(g.listings, now),
      paid: paid && !isPaid(best.retailer, best.url) ? { retailer: paid.retailer, retailerName: paid.retailerName, priceCents: paid.priceCents, url: paid.url } : null,
    };
  };
  const take = (groups: readonly ShelfGroup[], code: string, types: ReadonlySet<string> | null, preorder: boolean) => {
    for (const t of TYPE_ORDER) {
      if (out.length >= SHELF_MAX) return;
      if (types && !types.has(t)) continue;
      const g = groups.find((x) => x.setCode === code && x.productType === t);
      const made = g ? tile(g, preorder) : null;
      if (made) out.push(made);
    }
  };
  if (preorderCode) take(preorders, preorderCode, OLDER_TYPES, true);
  const newestFirst = [...setOrder].reverse();
  for (const code of newestFirst) {
    if (out.length >= SHELF_MAX) break;
    if (code === preorderCode) continue;
    take(released, code, code === newestReleasedCode ? null : OLDER_TYPES, false);
  }
  return out;
}
