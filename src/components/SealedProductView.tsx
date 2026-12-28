"use client";

import type { SealedGroup } from "@/lib/sealed-import";
import { COUNTRIES, DEFAULT_COUNTRY, type Country } from "@/lib/country";
import { formatDayUtc, formatMoney } from "@/lib/format";
import { sealedImageAlt } from "@/lib/image-alt";
import { useCountry } from "./CountryProvider";
import { CheckedAgo } from "./CheckedAgo";
import { SealedOffers } from "./SealedQuickView";
import { sealedTcgUsd } from "@/lib/sealed-quick";
import { StoreSpotlight } from "./advertise/StoreSpotlight";
import { SealedWatchButton } from "./SealedWatchButton";
import { SealedBuyFollowUp } from "./SealedBuyFollowUp";
import { BlackFridayStrip, type BlackFridayStripData } from "./BlackFridayStrip";
import { headlineOffer } from "@/lib/sealed-offers";
import { useEffect, useState } from "react";
import { OutboundLink } from "./OutboundLink";
import { affiliateUrl } from "@/lib/affiliate";
import { isCheckoutLink } from "@/lib/checkout-link";
import { buyButtonClass } from "./CardMarketSection";
import { barTestSeen, type BarArm } from "@/lib/bar-test";
import { sealedBuySeen, sealedHeroLinks } from "@/lib/sealed-buy-test";

/** Where the sealed page's phone buy bar hides: the board and the price card. */
const SEALED_BOARD_ID = "sealed-prices";
const SEALED_TOP_ATTR = "data-sealed-price";

// The market-dependent half of a sealed product's page, /sealed/<slug> (2026-11-03). The page is one CDN copy for every
// visitor (no cookie or header read on the server, like /card/[id]), so it hands this island the product's group in
// EVERY market and the island picks the visitor's (CountryProvider: the US baseline on the server, their market after
// hydration). A market that does not list the product shows the US board, in US$, and says so. The board is the quick
// view's (SealedOffers) plus Amazon as the third pinned row, after eBay and TCGplayer (owner, 2026-11-03).
export function SealedProductView({
  byMarket,
  bf = {},
}: {
  byMarket: Partial<Record<Country, SealedGroup>>;
  /** The Black Friday strip per market (lib/bf-strip-sealed.ts), through 1 Dec 2026; {} after. */
  bf?: Partial<Record<Country, BlackFridayStripData>>;
}) {
  const { country } = useCountry();
  // The phone buy bar test (lib/bar-test.ts): counted once a visit on a phone sealed page, from 3 Dec; null (no bar) before then.
  const [arm, setArm] = useState<BarArm | null>(null);
  useEffect(() => setArm(barTestSeen()), []);
  // The sealed buy test (lib/sealed-buy-test.ts): counted once a visit; the arm itself is set before paint.
  useEffect(() => sealedBuySeen(), []);
  const own = byMarket[country] ?? null;
  const shownMarket: Country | null = own ? country : byMarket[DEFAULT_COUNTRY] ? DEFAULT_COUNTRY : ((Object.keys(byMarket)[0] as Country | undefined) ?? null);
  const group = shownMarket ? byMarket[shownMarket]! : null;
  if (!group || !shownMarket) return null;
  const currency = COUNTRIES[shownMarket].currency;
  const fmt = (cents: number) => formatMoney(cents, currency);
  const lowest = group.lowestPriceCents;
  // The newest time any of this product's listings was read: "Prices checked 3h ago" (2026-11-17).
  const checkedAt = group.listings.reduce<string | null>((nw, l) => (l.lastSeen && (!nw || l.lastSeen > nw) ? l.lastSeen : nw), null);
  const checkedMs = checkedAt ? Date.parse(checkedAt) : NaN;
  const checkedDay = Number.isNaN(checkedMs) ? null : formatDayUtc(checkedMs, true);

  return (
    <>
    {bf[shownMarket] && <BlackFridayStrip {...bf[shownMarket]!} />}
    {/* grid-cols-1 below lg (2026-12-22): with no column given the one track was as wide as its widest unbreakable row, and
        the buy button's store name does not wrap, so "Buy at Galactic Toys & Collectibles" made both cards 414px on a
        390px phone: the price card's right edge, the button's price and every "View" button were cut off. */}
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
      {/* flex-wrap, and the alert form on a row of its own (2026-11-14): beside the 112px photo on a phone the form had
          a 190px column, its label ran to four lines and its field read "you@e". From lg the card is one column as before. */}
      <div data-sealed-price="" className="flex flex-wrap gap-4 lg:sticky lg:top-36 lg:flex-col lg:flex-nowrap lg:self-start xl:top-20">
        <div className="pp-plate grid aspect-square w-32 shrink-0 self-start place-items-center overflow-hidden p-3 sm:w-40 lg:w-full">
          {group.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={group.imageUrl} alt={sealedImageAlt(group.name)} className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="px-2 text-center text-sm font-bold text-slate-600">{group.productType}</span>
          )}
        </div>
        <div className="min-w-0 flex-1 lg:flex-none">
          {lowest != null ? (
            <>
              <div className="text-xs uppercase tracking-wide text-slate-500">Cheapest price in {COUNTRIES[shownMarket].place}</div>
              <div className="pp-price num font-extrabold text-accent">{fmt(lowest)}</div>
            </>
          ) : (
            <div className="text-lg font-extrabold text-down">Currently unavailable</div>
          )}
          <p className="mt-1 text-xs text-slate-500">
            {group.storeCount} {group.storeCount === 1 ? "store" : "stores"} in stock
            {checkedAt && (
              <>
                {/* AEO (2026-12-08): the absolute day the newest listing was read, in the server HTML, so a crawler that runs no
                    script can quote it (CheckedAgo's relative text is drawn only in the browser). formatDayUtc gives the same
                    words on the server and in every browser, so hydration never differs. */}
                {checkedDay ? <>{" · Prices checked "}<span data-checked-date="">{checkedDay}</span>{" · "}</> : " · Prices "}
                <CheckedAgo iso={checkedAt} />
              </>
            )}
          </p>
          {lowest != null && group.msrpCents != null && (
            <div className="mt-2">
              {group.atMsrp ? (
                <span className="chip bg-emerald-500/15 font-semibold text-emerald-400">✓ In stock at MSRP ({fmt(group.msrpCents)})</span>
              ) : group.overMsrpPct != null && group.overMsrpPct > 0 ? (
                <span className="chip bg-amber-500/15 font-semibold text-amber-300">
                  {Math.round(group.overMsrpPct)}% over MSRP ({fmt(group.msrpCents)})
                </span>
              ) : null}
            </div>
          )}
        </div>
        {own && <SealedBuyHero group={own} fmt={fmt} country={shownMarket} />}
        <SealedWatchButton groupKey={group.groupKey} name={group.name} market={shownMarket} className="w-full" />
        <SealedBuyFollowUp groupKey={group.groupKey} name={group.name} market={shownMarket} />
      </div>
      <div id={SEALED_BOARD_ID} className="card-surface min-w-0 p-4 sm:p-5">
        {!own && (
          <p className="mb-3 rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-slate-400">
            No store we track in {COUNTRIES[country].place} lists this right now. These are {COUNTRIES[shownMarket].place} prices, in {currency}.
          </p>
        )}
        <SealedOffers key={`${group.groupKey}-${shownMarket}`} group={group} currency={currency} amazon source="sealed-page" tcgUsd={own && country === "AU" ? sealedTcgUsd(byMarket.US) : null} />
        {/* A store's paid spotlight (owner, 2026-12-09; on Rift from 2026-12-11): under the table, never in it; only for a
            visitor in the store's own market, where that store has this in stock. Same-origin feed, CDN-held six hours. */}
        {own && (
          <StoreSpotlight site="rift" api="" market={country} rows={own.listings.filter((l) => !l.retailer.startsWith("ebay")).map((l) => ({ url: l.url, inStock: l.inStock }))} />
        )}
        {/* Fiverr usability review, 2026-11-25: "is this looking at all the pricing, or only the sites you get a commission from?" */}
        <p className="mt-3 text-xs text-slate-400">
          Every store we track is listed, whether it pays us or not, in price order. <a href="/methodology" className="underline underline-offset-2 hover:text-slate-100">How we compare</a>
        </p>
      </div>
    </div>
    {arm === "bar" && own && <SealedStickyBuyBar group={own} fmt={fmt} country={shownMarket} />}
    </>
  );
}

/** The bar test's "bar" arm: the market's cheapest in-stock listing (the board's own cheapest row and link), pinned below lg. */
function SealedStickyBuyBar({ group, fmt, country }: { group: SealedGroup; fmt: (cents: number) => string; country: Country }) {
  const best = headlineOffer(group.listings);
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!best) return;
    const board = document.getElementById(SEALED_BOARD_ID);
    const top = document.querySelector(`[${SEALED_TOP_ATTR}]`);
    const seen = new Map<Element, boolean>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) seen.set(e.target, e.isIntersecting);
      // Hidden while the board or the price card is on screen (so on first paint).
      setShow(seen.size > 0 && ![...seen.values()].some(Boolean));
    });
    for (const el of [board, top]) if (el) io.observe(el);
    return () => io.disconnect();
  }, [best]);
  // Lift the corner launchers (.above-bottombar) clear of the bar while it shows, as the card page's bar does.
  useEffect(() => {
    if (!show) return;
    document.body.setAttribute("data-rc-buybar", "");
    return () => document.body.removeAttribute("data-rc-buybar");
  }, [show]);
  if (!best) return null;
  const store = best.retailerName.length > 22 ? `${best.retailerName.slice(0, 21)}…` : best.retailerName;
  // Product page, not checkout (mobile test BUG-01, 2026-12-02): same as the
  // board rows. If the URL still IS a checkout URL, the button says so.
  const href = affiliateUrl(best.url, best.retailer, "/sealed", { checkout: false });
  const checkout = isCheckoutLink(href);
  return (
    <div
      aria-hidden={!show}
      className={`buybar fixed inset-x-0 z-40 border-t border-ink-700 bg-ink-950/95 px-4 py-2 backdrop-blur transition-transform duration-200 lg:hidden ${
        show ? "translate-y-0" : "invisible pointer-events-none translate-y-[120%]"
      }`}
    >
      <div className="mx-auto flex max-w-xl items-center gap-2">
        <div className="min-w-0 flex-1 text-sm">
          <span className="num font-bold text-white">{fmt(best.priceCents)}</span>
          <span className="text-slate-400"> at {store}</span>
        </div>
        <OutboundLink
          href={href}
          retailer={best.retailer}
          country={country}
          kind="sealed"
          pageType="sealed"
          surface="sticky_buy_bar"
          inStock
          className={`${buyButtonClass(best.retailer)} shrink-0 justify-center`}
        >
          {checkout ? "Go to checkout" : "Buy →"}
        </OutboundLink>
      </div>
    </div>
  );
}

/**
 * The sealed buy test's "buy" arm (lib/sealed-buy-test.ts): DexCompare's large buy button for the market's best price and, when that
 * store pays nothing, the paid option beside it (a real listing at its real price, "+N%", a small "Ad" tag; never called the
 * cheapest). Always in the HTML; globals.css shows it only under html[data-sb="buy"], set before paint, so nothing moves.
 */
function SealedBuyHero({ group, fmt, country }: { group: SealedGroup; fmt: (cents: number) => string; country: Country }) {
  const hero = sealedHeroLinks(group.listings);
  if (!hero) return null;
  const { best, paid } = hero;
  const bestTcg = best.listing.retailer.startsWith("tcgplayer");
  const paidName = paid ? (paid.link.listing.retailer.startsWith("ebay") ? "eBay" : "TCGplayer") : "";
  return (
    <div className="sb-buy w-full flex-col gap-2">
      <OutboundLink
        href={best.href}
        retailer={best.listing.retailer}
        country={country}
        kind="sealed"
        pageType="sealed"
        surface="sealed_hero_buy"
        price={best.listing.priceCents / 100}
        inStock
        className={`${bestTcg ? "btn-tcg" : "btn-primary"} w-full justify-between px-4 py-3 text-sm sm:text-base`}
      >
        <span className="min-w-0 truncate">
          Buy {bestTcg ? "on" : "at"} {best.listing.retailerName}
        </span>
        <span className="num shrink-0">{fmt(best.listing.priceCents)} ↗</span>
      </OutboundLink>
      {paid && (
        <OutboundLink
          href={paid.link.href}
          retailer={paid.link.listing.retailer}
          country={country}
          kind="sealed"
          pageType="sealed"
          surface="sealed_hero_paid"
          price={paid.link.listing.priceCents / 100}
          inStock
          className={`${paidName === "eBay" ? "btn-ebay" : "btn-tcg"} w-full justify-between px-4 py-2.5 text-sm`}
        >
          <span className="min-w-0 truncate">
            {paidName}
            {paid.pctMore > 0 ? ` (+${paid.pctMore}%)` : ""}
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            <span className="num">{fmt(paid.link.listing.priceCents)}</span>
            <span className="rounded bg-black/20 px-1 text-[10px] font-medium uppercase">Ad</span>
          </span>
        </OutboundLink>
      )}
    </div>
  );
}
