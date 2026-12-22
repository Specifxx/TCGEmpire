import { headlineOffer, openStoreCount, type SealedOffer } from "./sealed-offers";
import { sealedSlug } from "./sealed-slug";

// The US buy-row A/B (owner's US-first strategy, 2026-11-22; US growth plan of 19 Nov, item 2). US visitors land on pages with
// no price to click (the home page, blog posts and shared Hot 40 snapshots), and US visitors clicked buy 7.5 times per 100 against
// 23 in Australia (14-21 Nov). Arm "row" shows ONE line under the page's opening: "Cheapest in the US now", the newest released
// set's booster box at the cheapest US store with stock, its price, how many US stores have it, and a Buy button to that store.
// Arm "off" shows nothing. Only US visitors are ever put in an arm (CountryProvider's market), 50/50 in the browser
// (localStorage `us-row`), and nothing runs before US_ROW_START, so it cannot touch the tests that end on 3 Dec.
//
// Measurement (Vercel; buy_click already carries 16 properties, the most Vercel keeps, so the arm rides its own events):
//   us_row_seen  {arm, page}  once per page view, both arms, US visitors only: the exposure.
//   us_row_click {arm, page}  every outbound click by an exposed visitor on that page, both arms: the outcome.
// Read: us_row_click visitors / us_row_seen visitors per arm, humans only (drop the desktop, no-referrer share as in
// ops/ab-daily/RULES.md). Keep it: make usRowArm() return "row"; drop it: "off".
//
// READ, 3 to 16 Dec 2026: no lift. 28 of 779 visitors with the row clicked out (3.6%), 36 of 766 without it (4.7%). So it left
// the Hot 40 snapshots and the blog posts on 22 Dec, where it stood above what the reader came for. The home page keeps it only
// until the box-first home test (hb1) ends on 31 Dec, because that test's "off" arm is the home with this row in it; then
// delete the row, its picker, its surface and its test.
export const US_ROW_KEY = "us-row";
export const US_ROW_START = Date.UTC(2026, 11, 3, 0, 0, 0); // 3 Dec 2026 00:00 UTC
export type UsRowArm = "row" | "off";
export type UsRowPage = "home";

export function usRowLive(now: number = Date.now()): boolean {
  return now >= US_ROW_START;
}

/** The visitor's arm, assigned on first call (browser only); "off" when storage fails. */
export function usRowArm(): UsRowArm {
  try {
    const had = localStorage.getItem(US_ROW_KEY);
    if (had === "row" || had === "off") return had;
    const arm: UsRowArm = Math.random() < 0.5 ? "row" : "off";
    localStorage.setItem(US_ROW_KEY, arm);
    return arm;
  } catch {
    return "off";
  }
}

export interface UsRowPick {
  name: string;
  slug: string;
  imageUrl: string | null;
  priceCents: number;
  retailer: string;
  retailerName: string;
  url: string;
  storeCount: number;
}

interface PickGroup {
  groupKey: string;
  name: string;
  productType: string;
  setCode: string | null;
  imageUrl: string | null;
  listings: (SealedOffer & { retailer: string; retailerName: string; url: string })[];
}

/**
 * The product the row names: the newest released set's booster box at its cheapest open US offer; when that set has none
 * open, the released booster box with the most US stores open (ties: cheaper). Null when no booster box has an open offer.
 * `groups` are the US market's released groups (getSealedGroups("US")). Pure.
 */
export function pickUsRow(groups: readonly PickGroup[], newestSetCode: string | undefined, now: number = Date.now()): UsRowPick | null {
  const boxes = groups
    .filter((g) => g.productType === "Booster Box")
    .map((g) => ({ g, best: headlineOffer(g.listings, now), stores: openStoreCount(g.listings, now) }))
    .filter((x) => x.best);
  if (!boxes.length) return null;
  const newest = boxes.find((x) => newestSetCode && x.g.setCode === newestSetCode);
  const chosen =
    newest ?? [...boxes].sort((a, b) => b.stores - a.stores || a.best!.priceCents - b.best!.priceCents)[0];
  const best = chosen.best!;
  return {
    name: chosen.g.name,
    slug: sealedSlug(chosen.g.groupKey),
    imageUrl: chosen.g.imageUrl,
    priceCents: best.priceCents,
    retailer: best.retailer,
    retailerName: best.retailerName,
    url: best.url,
    storeCount: chosen.stores,
  };
}
