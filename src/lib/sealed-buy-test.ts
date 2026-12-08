// The sealed page buy button test (owner's earnings review, 2026-12-08: the sealed page's one coloured button is "Watch", where
// DexCompare puts a large buy button; RiftCompare earns A$0.55 per paid click, the network's best). Two arms, 50/50 per browser:
//   "watch" today's price card: the Watch button is its only button.
//   "buy"   a large buy button for the market's cheapest open listing that is not an eBay listing (SealedBuyHero in
//           components/SealedProductView.tsx) and, when that store pays nothing, the cheapest eBay or TCGplayer listing that pays,
//           beside it at its real price with "+N%" and a small "Ad" tag (never called the cheapest). The Watch button moves under it.
// The arm is chosen BEFORE first paint by SEALED_BUY_BOOT (an inline script in /sealed/[slug]), which sets <html data-sb="…">; CSS in
// globals.css shows or hides the block, so nothing moves. No script, no storage, or before the start: "watch".
// Counted through ONE event, `sealed_buy` {k}: "<arm>:seen" once a visit on a sealed page, then "<arm>:paid" / "<arm>:store" on that
// visit's first buy click of each kind on a sealed page (outside the quick view). Independent of the phone bar test (bar-test.ts).
// Read 22 Dec 2026: paid clickers and buy clickers per 100 seen visits, per arm; sealed watch taps as the guard.
// Keep "buy": make the boot script always set "buy". Drop it: delete this file, SealedBuyHero and the boot script.
import { trackEvent } from "./analytics";
import { affiliateUrl, isPaidLink } from "./affiliate";
import { headlineOffer, isMarketplaceRow, offerStock } from "./sealed-offers";
import type { SealedGroup } from "./sealed-import";

export const SEALED_BUY_KEY = "sealed-buy";
export const SEALED_BUY_START = Date.parse("2026-12-08T00:00:00Z");
const SEEN = "sealed-buy-seen";

export type SealedBuyArm = "watch" | "buy";

/** Runs inline before the price card paints: toss the coin once per browser, then mark <html data-sb>. */
export const SEALED_BUY_BOOT = `(function(){try{if(Date.now()<${SEALED_BUY_START})return;var k=${JSON.stringify(SEALED_BUY_KEY)},a=localStorage.getItem(k);if(a!=="watch"&&a!=="buy"){a=Math.random()<0.5?"watch":"buy";localStorage.setItem(k,a);if(localStorage.getItem(k)!==a)return;}document.documentElement.setAttribute("data-sb",a);}catch(e){}})();`;

type Listing = SealedGroup["listings"][number];
export interface HeroLink {
  listing: Listing;
  href: string;
  paid: boolean;
}

/**
 * The "buy" arm's two buttons. `best`: the cheapest open listing that is not an eBay listing (an eBay listing is an advert, never
 * the best price). `paid`: when `best` pays nothing, the cheapest open eBay or TCGplayer listing that pays, with how much more it
 * costs; never negative, never called cheaper. Null when no open non-eBay listing exists.
 */
export function sealedHeroLinks(
  listings: readonly Listing[],
  now: number = Date.now(),
  isPaid: (href: string) => boolean = isPaidLink,
): { best: HeroLink; paid: { link: HeroLink; pctMore: number } | null } | null {
  const link = (l: Listing): HeroLink => {
    const href = affiliateUrl(l.url, l.retailer, "/sealed", { checkout: false });
    return { listing: l, href, paid: isPaid(href) };
  };
  const bestListing = headlineOffer(listings.filter((l) => !l.retailer.startsWith("ebay")), now);
  if (!bestListing) return null;
  const best = link(bestListing);
  if (best.paid) return { best, paid: null };
  const paidListing = [...listings]
    .filter((l) => l !== bestListing && isMarketplaceRow(l) && offerStock(l, now) === "open")
    .sort((a, b) => a.priceCents - b.priceCents)
    .map(link)
    .find((x) => x.paid);
  if (!paidListing) return { best, paid: null };
  const pctMore = bestListing.priceCents > 0 ? Math.max(0, Math.round(((paidListing.listing.priceCents - bestListing.priceCents) / bestListing.priceCents) * 100)) : 0;
  return { best, paid: { link: paidListing, pctMore } };
}

/** This visitor's arm as the boot script set it; null before the start, with no storage, or off a browser. */
export function sealedBuyArm(): SealedBuyArm | null {
  if (typeof document === "undefined") return null;
  const a = document.documentElement.getAttribute("data-sb");
  return a === "watch" || a === "buy" ? a : null;
}

/** A sealed page was drawn: count the visit once. */
export function sealedBuySeen(): void {
  const arm = sealedBuyArm();
  if (!arm) return;
  once(SEEN, () => trackEvent("sealed_buy", { k: `${arm}:seen` }));
}

/** A buy click (OutboundLink): the visit's first paid and first store click on a sealed page, never in the quick view. */
export function sealedBuyClick(el: Element | null, paid: boolean): void {
  if (!el || el.closest('[role="dialog"]')) return;
  try {
    if (!location.pathname.startsWith("/sealed/") || !sessionStorage.getItem(SEEN)) return;
    const arm = sealedBuyArm();
    if (!arm) return;
    const kind = paid ? "paid" : "store";
    once(`${SEEN}-${kind}`, () => trackEvent("sealed_buy", { k: `${arm}:${kind}` }));
  } catch {
    return;
  }
}

function once(key: string, send: () => void): void {
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {
    return;
  }
  send();
}
