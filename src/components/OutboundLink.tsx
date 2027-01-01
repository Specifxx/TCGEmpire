"use client";

import { knownSignedIn } from "@/lib/use-me";
import { useEffect, type ReactNode } from "react";
import { trackEvent } from "@/lib/analytics";
import { isPaidLink, outboundRel } from "@/lib/affiliate";
import { markBuyClick, registerBuyLink } from "@/lib/buy-intent";
import { reportOutboundConversion } from "@/lib/google-ads";
import { readCampaign, readEntrySource } from "@/lib/entry-source";
import { earnCoin } from "@/lib/coins-client";
import { isCheckoutLink } from "@/lib/checkout-link";
import { cartArmNow } from "@/lib/cart-list";
import { dockArmNow } from "@/lib/dock-arm";
import { adLookNow } from "@/lib/ad-look";
import { topArmNow } from "@/lib/top-pair";
import { barTestClick } from "@/lib/bar-test";
import { ebayBtnNow } from "@/lib/ebay-btn";
import { ebayPopNow } from "@/lib/ebay-pop";
import { isNativeApp, openExternal } from "@/lib/native";
import { announceBuyClick } from "@/lib/buy-click-event";
import { tkoArmNow } from "@/lib/takeover-kit";
import { f1ArmNow, f1Click } from "@/lib/fold-test";
import { isTcgHref, isTg1Row, tg1Click, tg1Seen } from "@/lib/tcg-glow";
import { qv0Click } from "@/lib/qv-holdout";
import { cb1Click } from "@/lib/card-box";
import { bb1Click } from "@/lib/browse-box";
import { pb1Click } from "@/lib/pb1";
import { db1Click } from "@/lib/db1";
import { dfn1Buy } from "@/lib/deal-finder-name";
import { bxClick } from "@/lib/bx";
import { tierName } from "@/lib/sealed-rank";
import { visitStep } from "@/lib/visit-signals";

// An outbound "buy" link. It fires a click beacon to /api/click, which adds one
// to a per-day, per-network Counter row (2026-10-27, "Click counts by day" in
// DECISIONS.md; the old beacon wrote a row per eBay click to the history
// database and was switched off for egress). The
// link itself stays a normal direct <a> — keeping eBay's affiliate attribution
// clean and adding zero redirect latency.
//
// This is the single most commercially meaningful event on the site — it's
// the buy click every affiliate/marketplace dollar depends on. `trackEvent`
// (lib/analytics.ts) mirrors it to both Vercel Analytics (quick click-volume
// glances) and GA4 (funnels/segments/key-event conversion tracking) from one
// call site, so the two can't drift the way a hand-inlined pair once did.
//
// It fires under the name `buy_click`, not `store_click` — an earlier pass at
// this file (the homepage-measurement brief) built a second, differently-named
// event with richer params for the exact same click; reconciled by keeping
// the ALREADY-INSTRUMENTED, already-collecting-real-data name and folding the
// richer fields into it as pure enrichment, rather than firing two events for
// one click. This is also the fix for the homepage-rebuild brief's core
// measurement finding: GA4 defines a "bounce" as a session under 10s with no
// key event and <2 pageviews, and an outbound retailer click is NOT a
// pageview — so today, a visitor who lands, searches, and clicks straight
// through to the cheapest store in eight seconds is recorded as a bounce,
// even though that is the best possible outcome this site can produce.
// Marking buy_click as a GA4 key event (a manual admin-UI step — see
// DECISIONS.md for the exact click path) turns that session from "bounced"
// into "engaged".
//
// The five extra props below are all OPTIONAL and additive on purpose: every
// existing call site across the codebase (TodaysTopDeals, PartnersStrip,
// EbayPicksLive, card-detail buy buttons, the marketplace, etc. — 20+ files)
// keeps compiling and behaving unchanged without passing any of them. Only
// wire the richer params in a call site once you're already touching it for
// other reasons; an omitted prop just means that field is absent from the
// event, which is expected and fine — GA4 events don't require a fixed shape.
//
// `transport_type: 'beacon'` (not a hand-rolled navigator.sendBeacon call to
// GA4's collect endpoint) is gtag.js's own documented mechanism for exactly
// this situation — an event fired right as the page is about to unload via a
// real navigation. gtag.js already knows how to serialize a hit for its own
// endpoint (measurement protocol version, client/session ids, consent state,
// etc.); reimplementing that by hand to call sendBeacon directly would mean
// keeping a second, unofficial copy of that payload format in sync with
// Google's, for no benefit — the built-in param uses sendBeacon internally
// when available and a synchronous fallback otherwise. Verified that with
// transport_type set, the beacon request is visible in the network panel and
// fires before the browser navigates away.
export function OutboundLink({
  href,
  retailer,
  country,
  kind = "single",
  className,
  children,
  cardId,
  cardName,
  price,
  positionInList,
  cheapestPrice,
  pageType,
  inStock,
  variant,
  condition,
  surface,
  "aria-label": ariaLabel,
}: {
  href: string;
  retailer: string;
  country: string;
  kind?: "single" | "sealed";
  className?: string;
  children: ReactNode;
  /** Accessible name override, forwarded verbatim to the rendered <a>. TS's
   *  JSX checker exempts aria- and data- prefixed attributes from
   *  excess-property checks on ANY component regardless of whether its
   *  props type declares them, so callers could already pass this without a
   *  type error — but the prop was never destructured, so it silently never
   *  reached the DOM. Found auditing PartnersStrip's eBay/TCGplayer wordmark
   *  links, which pass this and (until now) had it dropped: their visible
   *  text ("ebay", "TCGplayer") still gave them SOME accessible name, just a
   *  less descriptive one than the caller intended. */
  "aria-label"?: string;
  /** Card's id/slug, when this link is attached to a specific priced card. */
  cardId?: string;
  /** Card's display name, when known — lets the GA4 report read card_name
   *  directly instead of joining back to card_id. */
  cardName?: string;
  /** The price (in the visitor's display currency, major units — e.g. 4.20,
   *  not cents) shown next to this specific link, when known. */
  price?: number;
  /** 1-based rank of this link within whatever list it's rendered in (a top-
   *  deals row, a store-price table, search suggestions, etc.), when known. */
  positionInList?: number;
  /** The cheapest in-stock item price of the same list, same units as `price`;
   *  with `price` it gives the click's gap above the cheapest for the click mix
   *  (lib/click-mix.ts). Omit when the list has no such notion. */
  cheapestPrice?: number;
  /** What kind of page this click happened on (e.g. "homepage", "card_detail",
   *  "deals", "sealed") — lets the GA4 report segment buy_click by origin
   *  without joining back to page_location. */
  pageType?: string;
  /** Whether this specific listing was in stock when clicked. The qualified-
   *  click-through-rate guardrail (a click on an out-of-stock "Check" link
   *  must not count toward it) depends on this being present and correct —
   *  omit it only for links with no real stock concept (e.g. a bare eBay
   *  search fallback). */
  inStock?: boolean;
  /** "foil" | "nonfoil", when this link is attached to a specific priced
   *  listing that has a known print. */
  variant?: "foil" | "nonfoil";
  /** The store's own condition label for this listing (native, not our
   *  normalised grade) — kept as free text since stores use incompatible
   *  scales; see /methodology. */
  condition?: string | null;
  /** WHICH on-page surface this click came from — the comparison table, the
   *  QuickView modal, the eBay listings strip, or the collapsed out-of-stock
   *  list — so a qualified-CTR report can be sliced by surface without
   *  re-deriving it from page_type + DOM position. The two shop_strip values
   *  are an article's "Shop this guide" eBay strip: `_inline` where the body
   *  placed it mid-article with [[shop]], `_end` at its default spot after the
   *  body — the pair that says whether moving it up earned clicks.
   *
   *  The eBay-only values (2026-09-26, "Pushing eBay clicks" in DECISIONS.md)
   *  name every eBay unit OUTSIDE a ranked table, so eBay's share of clicks can
   *  be read per placement rather than as one lump:
   *  - `ebay_panel`: an "Also on eBay" panel or strip beside a comparison;
   *  - `ebay_search`: a search link for one product, card or query (the
   *    pre-order table's per-product line, a gallery's per-card links);
   *  - `ebay_fallback`: the card page / QuickView search shown when a market
   *    has no eBay row for the card;
   *  - `ebay_last_known`: the card page's "last known" eBay listing shown
   *    when the live eBay feed has expired with no fresh listing (2026-12-02,
   *    stale-fallback work);
   *  - `ebay_cta`, `ebay_banner`, `ebay_picks`, `ebay_carousel`,
   *    `ebay_graded`: EbayBuyCta, EbayAd, EbayPicksLive, EbayAdCarouselLive and
   *    EbayGradedLive, which fired with no surface at all until then;
   *  - `preorder_cta_ebay`: the eBay line under an article's pre-order CTA;
   *  - `cheapest_ebay`: the homepage "Cheapest on eBay" row;
   *  - `search_box`: the header search's "Search eBay for …" link;
   *  - `card_top_buy`, `sticky_buy_bar`: the card page's phone buy block under
   *    the name and its sticky bottom bar (CardMobileBuy, 2026-09-26);
   *  - `price_table_ebay`: the eBay button on each row of the homepage's
   *    "Riftbound card prices today" table (PriceRowEbay, 2026-09-26);
   *  - `hot40_ebay`: the "Cheapest on eBay" link on a Hot 40 snapshot row
   *    (/rising/[token], 2026-09-28);
   *  - `sealed_pinned` / `sealed_row` / `ebay_pinned`: the sealed QuickView's
   *    pinned eBay/TCGplayer rows, its other rows and its pinned eBay search
   *    row (2026-10-27);
   *  - `sealed_stale`: the sealed QuickView's "last known price" stale row
   *    shown when the live feed has expired with no fresh listing (2026-12-02,
   *    stale-fallback work);
   *  - `deck_cart`: a published deck's "Buy all on TCGplayer" (one Mass Entry
   *    cart for the whole list, 2026-10-27);
   *  - `amazon_search`: a price board's "Check price on Amazon" search
   *    (lib/amazon.ts, 2026-10-29);
   *  - `amazon_also`: the unpriced "Check on Amazon" last row of the sealed
   *    page's price list (2026-11-16), shown only when the row has no live price;
   *  - `amazon_live`: the same row with Amazon's own price from the Creators
   *    API and a link to its item page (lib/amazon-live.ts, 2026-11-05). */
  surface?:
    | "store_listing"
    | "deck_cart"
    | "amazon_live"
    | "table"
    | "modal"
    | "ebay_strip"
    | "out_of_stock"
    | "shop_strip_inline"
    | "shop_strip_end"
    | "ebay_panel"
    | "ebay_search"
    | "ebay_fallback"
    | "ebay_last_known"
    | "tcg_fallback"
    | "ebay_cta"
    | "ebay_banner"
    | "ebay_picks"
    | "tcg_strip"
    | "tcg_quickview" // TCGplayer's list under the photo in every quick view (components/QuickAds.tsx, owner, 2026-12-28)
    | "inline_ads"
    | "phone_tcg_ads"
    | "home_hero_ad" // the home hero's display cases, a slim strip on phones (components/HomeAds.tsx, owner 2026-12-28)
    | "home_browse_ads" // "Browse on TCGplayer" and "Live on eBay" right under the hero (same file)
    | "gutter_ads"
    | "last_looked" // the "last looked at" bar (components/LastLooked.tsx, owner 2027-01-01)
    | "ad_dock"
    | "ebay_carousel"
    | "ebay_graded"
    | "preorder_cta_ebay"
    | "preorder_cta_box" // the Legacy banner's cheapest open box (components/LegacyPreorderCtaView.tsx, 2026-12-22)
    | "legacy_guide_rows" // the booster box's price rows at the top of Legacy's articles (components/BoxRows.tsx, 2026-12-31)
    | "gallery_box_rows" // the same rows inside the Legacy card gallery (2027-01-01)
    | "pack_sim_box_rows" // the same rows under the pack opener, for the set being opened (2027-01-01)
    | "cheapest_ebay"
    | "search_box"
    | "card_top_buy"
    | "card_top_alt"
    | "card_top_pair"
    | "table_pinned"
    | "sticky_buy_bar"
    | "price_table_ebay"
    | "price_guide_ebay"
    | "price_guide_tcgplayer"
    | "hot40_ebay"
    | "featured_listing"
    | "sealed_pinned"
    | "sealed_row"
    | "sealed_stale"
    | "ebay_pinned"
    | "amazon_search"
    | "amazon_also"
    | "amazon_accessory" // card-care picks under a card's or sealed product's price list (components/AmazonAccessories.tsx, 2026-12-14)
    | "amazon_accessory_qv" // the same picks in the card and sealed quick views (owner, 2026-12-16)
    | "bf_drops"
    | "bf_list" // the Black Friday / Cyber Monday pages' one deal list (components/SaleDeals.tsx, owner's review 2026-11-24)
    | "bf_strip"
    | "bf_popup" // TcgSalePopup, the TCGplayer sale card (owner, 2026-11-27)
    | "gift_popup" // TcgSalePopup, the Christmas gift ideas (owner, 2026-12-01)
    | "bf_page"
    | "cyber_banner"
    | "browse_box" // "open the set" under the card list's header (bb1, components/browse/BrowseSetBox.tsx, 2026-12-18)
    | "card_box" // "open the set" under a card's price comparison (cb1, components/card/CardSetBox.tsx, 2026-12-17)
    | "guide_box" // "open the set" after a set guide's first section (boxes and cases W6, components/GuideSetBox.tsx, 2026-12-18)
    | "preorder_shelf" // Legacy's case, box, bundle and decks on eBay and TCGplayer (components/PreorderShelf.tsx, 2027-01-01)
    | "case_buy" // "Get the sealed case" above a box's price rows, page and quick view (components/CaseBuy.tsx, owner 2026-12-31)
    | "featured_tile" // a sponsor's Featured tile, top of the left rail (boxes and cases W11, lib/featured-tile.ts; off while empty)
    | "watch_cheaper"; // a watched card's cheaper eBay or TCGplayer copy (components/CheaperFindLine.tsx, 2026-12-28)
}) {
  // Record that a buy link exists on this page (lib/buy-intent.ts). Built so
  // the signup popup (removed 2026-09-30) could stay off the buy path; kept as
  // general infrastructure. Registering here rather than listing "pages with
  // buy links" somewhere means a new buy surface is covered automatically.
  useEffect(() => registerBuyLink(), []);
  // tg1 (lib/tcg-glow.ts): a TCGplayer row of a price list. The glow is CSS on <html data-tg1="glow"> (globals.css).
  const tg1 = isTg1Row(href, surface);
  useEffect(() => {
    if (tg1) tg1Seen();
  }, [tg1]);

  function onClick(e: React.MouseEvent<HTMLAnchorElement>) {
    // Before the event, so a consumer reading the flag cannot race the beacon.
    markBuyClick();
    // The "last looked at" bar drops the product once they go to a shop (components/LastLookedBar.tsx).
    window.dispatchEvent(new Event("buyclick"));
    // Straight-to-checkout test (lib/checkout-link.ts): did this click open the
    // store's checkout with the item in it, or its product page?
    const checkout = isCheckoutLink(href);
    barTestClick(e.currentTarget, isPaidLink(href));
    f1Click(isPaidLink(href));
    tg1Click(isPaidLink(href), isTcgHref(href));
    qv0Click(isPaidLink(href), isTcgHref(href));
    cb1Click(isPaidLink(href));
    bb1Click(isPaidLink(href));
    pb1Click(isPaidLink(href), isTcgHref(href));
    db1Click(isPaidLink(href), isTcgHref(href));
    dfn1Buy();
    // The click's sealed tier (boxes and cases plan W1, 2026-12-18): "single" for a card, else case / box / bundle / other from the
    // product's name (a wrapper may name it with data-tier), so one query gives case clicks per site.
    const tierEl = e.currentTarget.closest<HTMLElement>("[data-tier]");
    const sealedTier = kind === "single" ? "single" : (tierEl?.dataset.tier ?? tierName(cardName ?? e.currentTarget.textContent ?? ""));
    const placeEl = e.currentTarget.closest<HTMLElement>("[data-place], [data-ad]");
    const placement = placeEl?.dataset.place || placeEl?.dataset.ad || undefined;
    bxClick(trackEvent, { paid: isPaidLink(href), sealed: kind === "sealed", tier: sealedTier });
    visitStep("buy");
    if (isPaidLink(href)) visitStep("paid");
    trackEvent("buy_click", { sealed_tier: sealedTier, placement, tko_arm: tkoArmNow() || undefined, f1_arm: f1ArmNow() || undefined, dock_arm: dockArmNow(), ad_look: adLookNow(), cart_arm: cartArmNow(), top_arm: topArmNow(), ebay_btn: ebayBtnNow(), ebay_pop: ebayPopNow(),
      link_type: checkout ? "checkout" : "product",
      retailer,
      country,
      kind,
      card_id: cardId,
      card_name: cardName,
      price,
      position_in_list: positionInList,
      page_type: pageType,
      in_stock: inStock,
      variant,
      condition: condition ?? undefined,
      surface,
      // How this tab's session arrived (reddit / search / email …), first
      // touch — lib/entry-source.ts. Answers "do the Reddit readers click
      // through?", which neither destination could before.
      entry: readEntrySource(),
      campaign: readCampaign(),
      transport_type: "beacon",
    });
    // Lets the card page offer a watch or a collection add after the click (BuyFollowUp, 2026-11-22).
    announceBuyClick(cardId, kind);
    // Our own daily click count per network for /admin/growth (lib/click-counter.ts).
    try {
      const q = new URLSearchParams({ r: retailer, c: country });
      if (isPaidLink(href)) q.set("paid", "1");
      if (knownSignedIn()) q.set("m", "1");
      if (pageType) q.set("pg", pageType);
      if (positionInList) q.set("p", String(positionInList));
      if (price != null && cheapestPrice != null && cheapestPrice > 0) q.set("g", String(Math.round((price / cheapestPrice - 1) * 100)));
      navigator.sendBeacon?.(`/api/click?${q}${checkout ? "&t=checkout" : ""}`);
    } catch {}
    // Paid Google Ads conversion tracking (lib/google-ads.ts) — a no-op unless a
    // conversion action is configured in env, and gated by the same Consent Mode
    // v2 state GA4 already runs under (see GoogleAnalytics.tsx). Reports the same
    // click as a conversion so paid Search campaigns can optimise toward it.
    reportOutboundConversion();
    // RiftCompare Coins: visiting a store is a task. A no-op for anyone but a
    // Premium member under today's cap (lib/coins-client.ts).
    earnCoin("visit");
    // Inside the Android app, a store opens in a browser sheet (a Chrome Custom Tab) over the app, so the visitor comes straight
    // back to us when they close it, through the app's own runtime (lib/native.ts). On the web this branch never runs.
    if (isNativeApp()) {
      e.preventDefault();
      void openExternal(href).then((ok) => {
        if (!ok) window.location.href = href;
      });
    }
  }
  return (
    <a
      href={href}
      target="_blank"
      rel={outboundRel(href)}
      className={className}
      aria-label={ariaLabel}
      data-ebay={retailer.startsWith("ebay") ? "" : undefined}
      data-tg1={tg1 ? "" : undefined}
      onClick={onClick}
    >
      {children}
    </a>
  );
}

