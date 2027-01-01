"use client";
// THE POP-UP ADVERTISER TEST (owner, 2026-12-03: "change the pop up ad from TCGplayer to eBay listings across all sites and see if
// that gives us more revenue"; an explicit one-off override of the standing "no eBay in pop-ups" rule, for this test only).
//
// Only a split can show whether eBay earns more than TCGplayer in the corner card, so the card (components/TcgSalePopup.tsx) is a
// clean 50/50 by visitor, sticky in localStorage `pop-arm`, assigned the first time a visitor is due the card:
//   "tcg"  today's card: TCGplayer's offer and gift ideas, links tagged as before (surfaces bf_popup / gift_popup).
//   "ebay" the same slot, the same rules (once a visit, never while typing, the visit's one prompt), but live eBay listings from the
//          site's own day-old eBay data (no new eBay call: the same cached answer the dock and the inline block read). Labelled Ad,
//          rel sponsored, EPN customid placement `popup_<market>`, surface `ebay_popup`. Never Amazon.
// A visitor assigned "ebay" while the site has fewer than MIN_TILES listings for their market sees the TCGplayer card and is
// recorded as "ebay_empty", so the arms stay comparable and nobody gets an empty card.
//
// Events (3 properties each, Vercel drops events with 17+): `popup_shown` {arm, site, market} when the card opens, `popup_click`
// {arm, site, kind: ebay|tcgplayer|store|other} on any click inside it. EPN / Impact earnings per arm come from the customid /
// sharedid placement: `popup_*` is the eBay arm, `bf-popup` / `gift-popup` the TCGplayer arm (EPN Performance by Custom ID).
// Window: START to END in code, so it ends without a deploy; after END everyone gets the TCGplayer card. First read 6 Dec, full
// read 10 Dec. Keep eBay: make popupArm() return "ebay"; drop it: "tcg".
import { knownSignedIn } from "./use-me";
import { trackEvent } from "@/lib/analytics";
import { useCountryMaybe } from "@/components/CountryProvider";
import { affiliateUrl } from "@/lib/affiliate";
import { ebayImg } from "@/lib/ebay";
import { formatMoney } from "@/lib/format";
import { selectPicks, type PickListing } from "@/components/EbayPicksLive";
import { MAX_TILES, POPUP_SITE, type PopupTile } from "@/lib/popup-arm";

export { MIN_TILES, POPUP_ARM_KEY, POPUP_TEST, popupArm, popupTestOn, type PopupArm, type PopupTile } from "@/lib/popup-arm";

export function usePopupMarket(): string {
  return useCountryMaybe()?.country ?? "US";
}

/** The site's live eBay listings for a market (the dock's own /api/mini-picks answer), tagged for the pop-up arm. */
export async function loadPopupEbay(market: string): Promise<PopupTile[]> {
  try {
    const r = await fetch("/api/mini-picks");
    if (!r.ok) return [];
    const d = (await r.json()) as { ebay?: PickListing[] };
    return selectPicks(d.ebay ?? [], market, 12)
      .filter((l) => l.imageUrl)
      .slice(0, MAX_TILES)
      .map((l) => ({
        key: l.cardId,
        href: affiliateUrl(l.url, `popup_${l.country.toLowerCase()}`, "/ebay-popup"),
        image: ebayImg(l.imageUrl!, 225),
        name: l.cardName,
        price: formatMoney(l.priceCents, l.currency),
        cents: l.priceCents,
      }));
  } catch {
    return [];
  }
}

export function popupShown(arm: string, market: string): void {
  trackEvent("popup_shown", { arm, site: POPUP_SITE, market });
}

/** A click anywhere in the card, either arm (the card's own links keep their buy_click / surface as before). */
export function popupClick(arm: string, a: HTMLAnchorElement | null, market: string): void {
  const href = a?.href ?? "";
  const kind = /ebay\./i.test(href) ? "ebay" : /tcgplayer|impact|out\/tcgplayer/i.test(href) ? "tcgplayer" : a?.closest("[data-tcg-sale-popup]") && href.startsWith(location.origin) ? "store" : "other";
  trackEvent("popup_click", { arm, site: POPUP_SITE, kind });
  if (kind === "ebay" && arm === "ebay") {
    trackEvent("buy_click", { retailer: "ebay_popup", country: market, kind: "sealed", surface: "ebay_popup", page_type: "sale_bar" });
    try {
      navigator.sendBeacon?.(`/api/click?${new URLSearchParams({ r: "ebay_popup", c: market, paid: "1", pg: "sale_bar", ...(knownSignedIn() ? { m: "1" } : {}) })}`);
    } catch {
      /* best effort */
    }
  }
}
