import { headlineOffer, openStoreCount } from "./sealed-offers";
import { sealedSlug } from "./sealed-slug";
import type { ShelfGroup } from "./home-box-pick";

// cb1, "open the set" on card pages (lib/card-box-boot.ts): the card's own set's booster box (and case) in one market. Pure; the
// page's loader (lib/card-box-load.ts) hands in each market's groups. A box needs an OPEN offer (headlineOffer: never a sold-out
// or stale row). The button is the cheapest open PAID row (TCGplayer, eBay, Amazon: owner's standing rule, paid rows first);
// without one, the cheapest store. The cheapest store is always named beside it, so the block never hides a cheaper price.

export interface SetBoxRow {
  retailer: string;
  retailerName: string;
  priceCents: number;
  /** The store's own URL (the component tags it). */
  url: string;
}

export interface SetBox {
  slug: string;
  name: string;
  imageUrl: string | null;
  preorder: boolean;
  /** The button: the cheapest open paid row, else the cheapest open store. */
  button: SetBoxRow;
  /** The cheapest open row of all (may be the button's own row). */
  cheapest: SetBoxRow;
  storeCount: number;
  /** The same set's case, when one is open: its page and cheapest price. */
  caseLink: { slug: string; name: string; priceCents: number } | null;
}

const row = (o: { retailer: string; retailerName: string; priceCents: number; url: string }): SetBoxRow => ({
  retailer: o.retailer,
  retailerName: o.retailerName,
  priceCents: o.priceCents,
  url: o.url,
});

export function pickSetBox(
  groups: readonly ShelfGroup[],
  setCode: string,
  preorder: boolean,
  isPaid: (retailer: string, url: string) => boolean,
  now: number = Date.now(),
): SetBox | null {
  const box = groups.find((g) => g.setCode === setCode && g.productType === "Booster Box");
  if (!box) return null;
  const cheapest = headlineOffer(box.listings, now);
  if (!cheapest) return null;
  const paid = headlineOffer(
    box.listings.filter((l) => isPaid(l.retailer, l.url)),
    now,
  );
  const kase = groups.find((g) => g.setCode === setCode && g.productType === "Booster Case");
  const caseBest = kase ? headlineOffer(kase.listings, now) : null;
  return {
    slug: sealedSlug(box.groupKey),
    name: box.name,
    imageUrl: box.imageUrl,
    preorder,
    button: row(paid ?? cheapest),
    cheapest: row(cheapest),
    storeCount: openStoreCount(box.listings, now),
    caseLink: kase && caseBest ? { slug: sealedSlug(kase.groupKey), name: kase.name, priceCents: caseBest.priceCents } : null,
  };
}
