// The price the Radiance pre-order CTA quotes: the cheapest OPEN Booster Box
// pre-order in each market. DECISIONS.md, "Routing Radiance search traffic to
// /radiance-preorders", 2026-09-24.
//
// Every market at once, because the pages carrying the CTA are ISR pages with
// no per-visitor market on the server (blog posts); the client picks the
// visitor's. Six reads of getPreorderGroups(), each already cached per market
// by getAllSealedGroups — and deliberately NOT wrapped in another
// unstable_cache (CLAUDE.md: never nest a self-caching loader).
//
// From release day the boxes are no longer pre-orders, so the same read comes
// from getSealedGroups() (the shipped side, same per-market cache): the pull
// tracker's box cost keeps working for Radiance after 23 Oct 2026.
import { getPreorderGroups, getSealedGroups } from "./sealed-import";
import { COUNTRY_LIST, type Country } from "./country";
import { isPreorderSetCode } from "./constants";
import { affiliateUrl, isPaidLink } from "./affiliate";
import { headlineOffer, isMarketplaceRow, offerStock, openStoreCount } from "./sealed-offers";
import { orderPreorderRows } from "./preorder-rows";

export type RadianceBoxPrices = Partial<Record<Country, number>>;

export async function getRadianceBoxPrices(): Promise<RadianceBoxPrices> {
  return getSetBoxPrices("RAD");
}

/**
 * The same read for any set: the cheapest OPEN Booster Box per market, from the
 * pre-order side while the set is still a pre-order, the shipped side after.
 * Legacy's pre-order banner (components/LegacyPreorderCta.tsx, 2026-11-01)
 * reads it for LGC.
 */
export async function getSetBoxPrices(setCode: string): Promise<RadianceBoxPrices> {
  const out: RadianceBoxPrices = {};
  const preorder = isPreorderSetCode(setCode);
  await Promise.all(
    COUNTRY_LIST.map(async ({ code }) => {
      const groups = await (preorder ? getPreorderGroups(code) : getSealedGroups(code)).catch(() => []);
      // lowestPriceCents is already the cheapest OPEN offer (lib/sealed-offers.ts):
      // a sold-out store can never be the number this CTA advertises.
      const box = groups.find((g) => g.setCode === setCode && g.productType === "Booster Box");
      if (box?.lowestPriceCents != null) out[code] = box.lowestPriceCents;
    }),
  );
  return out;
}

/** One market's cheapest open booster box offer, ready to draw: the link is tagged here, on the server. */
export interface SetBoxOffer {
  priceCents: number;
  retailer: string;
  retailerName: string;
  href: string;
  paid: boolean;
  /** Real stores with an open offer (marketplaces are not stores). */
  stores: number;
}
export type SetBoxOffers = Partial<Record<Country, SetBoxOffer>>;

/**
 * getSetBoxPrices with the store behind the number (2026-12-22), so the Legacy banner can name the store and link it.
 * `page` is the path the link is drawn on (the affiliate sub-id). Same self-caching loaders, never wrapped.
 */
export async function getSetBoxOffers(setCode: string, page: string): Promise<SetBoxOffers> {
  const out: SetBoxOffers = {};
  const preorder = isPreorderSetCode(setCode);
  await Promise.all(
    COUNTRY_LIST.map(async ({ code }) => {
      const groups = await (preorder ? getPreorderGroups(code) : getSealedGroups(code)).catch(() => []);
      const box = groups.find((g) => g.setCode === setCode && g.productType === "Booster Box");
      const best = box ? headlineOffer(box.listings) : null;
      if (!box || !best) return;
      const href = affiliateUrl(best.url, best.retailer, page);
      out[code] = {
        priceCents: best.priceCents,
        retailer: best.retailer,
        retailerName: best.retailerName,
        href,
        paid: isPaidLink(href),
        stores: openStoreCount(box.listings),
      };
    }),
  );
  return out;
}

/** One buyable row of a set's booster box: the store, its price and its tagged link. */
export interface SetBoxRow {
  retailer: string;
  retailerName: string;
  priceCents: number;
  href: string;
  paid: boolean;
}
export type SetBoxRows = Partial<Record<Country, { rows: SetBoxRow[]; offers: number }>>;

/** How many stores a compact block draws under TCGplayer and eBay. */
export const COMPACT_STORES = 3;

/**
 * The first rows of the pre-order table's booster box, per market, for a block inside an article (2026-12-31): open TCGplayer, open
 * eBay, then the cheapest open stores, in the table's own order. `offers` counts every open one, for the link to the rest.
 * Same self-caching loaders, never wrapped.
 */
export async function getSetBoxRows(setCode: string, page: string): Promise<SetBoxRows> {
  const out: SetBoxRows = {};
  const preorder = isPreorderSetCode(setCode);
  await Promise.all(
    COUNTRY_LIST.map(async ({ code }) => {
      const groups = await (preorder ? getPreorderGroups(code) : getSealedGroups(code)).catch(() => []);
      const box = groups.find((g) => g.setCode === setCode && g.productType === "Booster Box");
      const open = box ? orderPreorderRows(box.listings).filter((l) => offerStock(l) === "open") : [];
      if (!open.length) return;
      const rows = [...open.filter(isMarketplaceRow), ...open.filter((l) => !isMarketplaceRow(l)).slice(0, COMPACT_STORES)];
      out[code] = {
        offers: open.length,
        rows: rows.map((l) => {
          const href = affiliateUrl(l.url, l.retailer, page);
          return { retailer: l.retailer, retailerName: l.retailerName, priceCents: l.priceCents, href, paid: isPaidLink(href) };
        }),
      };
    }),
  );
  return out;
}
