"use client";

import { useLooked } from "@/components/LastLookedBar";
import type { SealedGroup } from "@/lib/sealed-import";
import { COUNTRIES, DEFAULT_COUNTRY, type Country } from "@/lib/country";
import { formatDayUtc, formatMoney } from "@/lib/format";
import { sealedImageAlt } from "@/lib/image-alt";
import { useCountry } from "./CountryProvider";
import { CheckedAgo } from "./CheckedAgo";
import { SealedOffers, TCG_SEALED_SEARCH } from "./SealedQuickView";
import { EMPTY_SEALED_QUICK, sealedTcgUsd, type SealedQuick } from "@/lib/sealed-quick";
import { sealedPath } from "@/lib/sealed-slug";
import { CaseBuy } from "./CaseBuy";
import type { CaseBuyData } from "@/lib/case-buy";
import { ItemLayout } from "./ItemLayout";
import { AffiliateDisclosure } from "./AffiliateDisclosure";
import { QuickEbayListings, QuickTcgListings, ebaySearchTiles, type QuickEbayTile, type QuickTcgTile } from "./QuickAds";
import { QuickHistory } from "./QuickHistory";
import { StoreSpotlight } from "./advertise/StoreSpotlight";
import { SealedWatchButton } from "./SealedWatchButton";
import { SealedBuyFollowUp } from "./SealedBuyFollowUp";
import { BlackFridayStrip, type BlackFridayStripData } from "./BlackFridayStrip";
import { headlineOffer, offerStock, rankOffers, openStoreCount } from "@/lib/sealed-offers";
import { useEffect, useState, type ReactNode } from "react";
import { affiliateUrl, ebaySearchUrl, riftboundEbayQuery } from "@/lib/affiliate";
import { barTestSeen, type BarArm } from "@/lib/bar-test";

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
  slug,
  kase = {},
  children,
}: {
  slug: string;
  /** The same set's sealed case per market (lib/case-buy.ts); {} when it has none. */
  kase?: Partial<Record<Country, CaseBuyData>>;
  /** The page's server HTML for the head: chips, h1, answer line. */
  children: ReactNode;
  byMarket: Partial<Record<Country, SealedGroup>>;
  /** The Black Friday strip per market (lib/bf-strip-sealed.ts), through 1 Dec 2026; {} after. */
  bf?: Partial<Record<Country, BlackFridayStripData>>;
}) {
  const { country } = useCountry();
  // The phone buy bar test (lib/bar-test.ts): counted once a visit on a phone sealed page, from 3 Dec; null (no bar) before then.
  const [arm, setArm] = useState<BarArm | null>(null);
  useEffect(() => setArm(barTestSeen()), []);
  // The listings and the history round the price rows: the quick view's own answer (/api/sealed-quick), one CDN copy per market.
  const [extra, setExtra] = useState<SealedQuick | null>(null);
  useEffect(() => {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 8000);
    let alive = true;
    setExtra(null);
    fetch(`/api/sealed-quick/${encodeURIComponent(slug)}?country=${country}`, { signal: ac.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: SealedQuick) => alive && setExtra({ ...EMPTY_SEALED_QUICK, ...d }))
      .catch(() => alive && setExtra(EMPTY_SEALED_QUICK))
      .finally(() => clearTimeout(timer));
    return () => {
      alive = false;
      clearTimeout(timer);
      ac.abort();
    };
  }, [slug, country]);
  const own = byMarket[country] ?? null;
  const ownEbay = own ? rankOffers(own.listings).find((l) => l.retailer.startsWith("ebay") && offerStock(l) === "open") ?? null : null;
  const looked = own ?? byMarket[DEFAULT_COUNTRY] ?? null;
  useLooked(
    extra && looked && { key: slug, name: looked.name, image: looked.imageUrl, page: sealedPath(looked.groupKey), kind: "sealed", country, ebay: ownEbay, ebayQuery: riftboundEbayQuery(looked.name), tcg: extra.tcg ?? sealedTcgUsd(byMarket.US) },
  );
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

  const page = sealedPath(group.groupKey);
  const ebayTiles: QuickEbayTile[] = [
    ...(ownEbay ? [{ key: slug, title: group.name, imageUrl: group.imageUrl, priceCents: ownEbay.priceCents, currency, shippingCents: null, href: affiliateUrl(ownEbay.url, ownEbay.retailer, page) }] : []),
    ...(extra?.ebay ?? []).map((l) => ({ key: l.slug, title: l.name, imageUrl: l.imageUrl, priceCents: l.priceCents, currency: COUNTRIES[country].currency, shippingCents: null, href: affiliateUrl(l.url, "ebay", page) })),
  ];
  // No stored listing: tagged searches of this product and its set's others, with no price (owner, 2027-01-02).
  if (extra && ebayTiles.length === 0) ebayTiles.push(...ebaySearchTiles({ name: group.name, query: group.name, image: group.imageUrl, more: extra.more, country, source: "sealed-page-tile" }));
  const tcgUsd = extra?.tcg ?? sealedTcgUsd(byMarket.US);
  const tcgTiles: QuickTcgTile[] = [
    ...(tcgUsd ? [{ key: slug, name: group.name, imageUrl: group.imageUrl, priceCents: tcgUsd.priceCents, href: affiliateUrl(tcgUsd.url, "tcg_item", page), sealed: true }] : []),
    ...(extra?.more ?? []).map((p) => ({ key: p.cardId, name: p.name, imageUrl: p.imageUrl, priceCents: p.priceCents, href: affiliateUrl(p.url, "tcg_item", page), sealed: true })),
  ];

  return (
    <>
    {bf[shownMarket] && <BlackFridayStrip {...bf[shownMarket]!} />}
    {/* The quick view's order (owner, 2026-12-30; ItemLayout): no best-price box, the answer line and the rows say the price. */}
    <ItemLayout
      head={
        <div data-sealed-price="" className="flex items-start gap-4 xl:flex-col">
        <div className="pp-plate grid aspect-square w-28 shrink-0 place-items-center overflow-hidden p-3 sm:w-40 xl:mx-auto xl:w-[210px]">
          {group.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={group.imageUrl} alt={sealedImageAlt(group.name)} className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="px-2 text-center text-sm font-bold text-slate-600">{group.productType}</span>
          )}
        </div>
        <div className="min-w-0 flex-1 xl:w-full">
          {children}
          {lowest == null && <div className="mt-2 text-lg font-extrabold text-down">Currently unavailable</div>}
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
          <a href={`#${SEALED_BOARD_ID}`} className="mt-1 inline-flex min-h-8 items-center text-sm font-semibold text-slate-200 underline decoration-ink-700 underline-offset-2 hover:text-white">
            See every store&rsquo;s price <span aria-hidden="true">&nbsp;↓</span>
          </a>
        </div>
        </div>
      }
      tcg={<QuickTcgListings tiles={tcgTiles} loading={extra === null} seeAllHref={affiliateUrl(TCG_SEALED_SEARCH, "tcg_item", page)} country={country} pageType="sealed" />}
      actions={
        <>
        <SealedWatchButton groupKey={group.groupKey} name={group.name} market={shownMarket} className="w-full" />
        <SealedBuyFollowUp groupKey={group.groupKey} name={group.name} market={shownMarket} />
        </>
      }
      ebay={
        extra === null || ebayTiles.length > 0 ? (
          <>
            <QuickEbayListings tiles={ebayTiles} loading={extra === null} searchHref={ebaySearchUrl(country, riftboundEbayQuery(group.name), "sealed-page")} country={country} pageType="sealed" kind="sealed" />
            <AffiliateDisclosure partner="ebay" tight />
          </>
        ) : null
      }
      history={<QuickHistory points={extra ? extra.history : null} where={country} currency={COUNTRIES[country].currency} nowOverrideCents={own ? lowest : null} older={extra?.olderFrom ?? null} fullSrc={`/api/sealed-quick/${encodeURIComponent(slug)}/history?country=${country}`} />}
      rows={
      <>
      {kase[country] && <CaseBuy data={kase[country]!} country={country} page="item" className="mb-3" />}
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
      </>
      }
    />
    {arm === "bar" && own && <SealedStickyBuyBar group={own} fmt={fmt} />}
    </>
  );
}

/** The bar test's "bar" arm: the market's cheapest in-stock listing (the board's own cheapest row and link), pinned below lg. */
function SealedStickyBuyBar({ group, fmt }: { group: SealedGroup; fmt: (cents: number) => string }) {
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
  const n = openStoreCount(group.listings);
  return (
    <div
      aria-hidden={!show}
      className={`buybar fixed inset-x-0 z-40 border-t border-ink-700 bg-ink-950/95 px-4 py-2 backdrop-blur transition-transform duration-200 lg:hidden ${
        show ? "translate-y-0" : "invisible pointer-events-none translate-y-[120%]"
      }`}
    >
      <div className="mx-auto flex max-w-xl items-center gap-2">
        <div className="min-w-0 flex-1 text-sm">
          <span className="text-slate-400">From </span>
          <span className="num font-bold text-white">{fmt(best.priceCents)}</span>
          {n > 0 && <span className="text-slate-400"> · {n} store{n === 1 ? "" : "s"}</span>}
        </div>
        <a href={`#${SEALED_BOARD_ID}`} className="btn-primary shrink-0 justify-center">
          See all prices
        </a>
      </div>
    </div>
  );
}
