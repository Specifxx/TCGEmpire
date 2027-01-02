"use client";

// The two ad blocks every quick view opens with (owner, 2026-12-28: "they should be at the very, very top of the quick view"):
// eBay's live listings as a sideways row of large tiles (the right column's first block) and TCGplayer's as a list under the photo
// (one sideways row on a phone). Listings we already hold only: a block with none is not drawn. No Amazon here, ever. Browser only.
// Each tile ends in the green button (owner, 2027-01-02: "View deal", or "Check on eBay" where a tile has no price).
import { useEffect, useState } from "react";
import { formatMoney } from "@/lib/format";
import type { Country } from "@/lib/country";
import { ebayLabel, ebaySearchUrl, riftboundEbayQuery } from "@/lib/affiliate";
import { DEAL_LABEL, checkButtonLabel } from "@/lib/buy-button-class";
import type { TcgPick } from "./TcgplayerPicksLive";
import { inlinePicksUrl } from "@/lib/inline-picks-url";
import { CaseTag } from "./CaseTag";
import { OutboundLink } from "./OutboundLink";
import { PlacementSeen } from "./PlacementSeen";
import { Skeleton } from "./ui/Skeleton";

export interface QuickEbayTile {
  key: string;
  title: string;
  imageUrl: string | null;
  /** null = a tagged eBay search, not a listing: no price is drawn. */
  priceCents: number | null;
  currency: string;
  /** Stated postage: 0 = free, null = not stated. */
  shippingCents: number | null;
  /** Affiliate-tagged. */
  href: string;
}

export interface QuickTcgTile {
  key: string;
  name: string;
  imageUrl: string | null;
  /** US cents, TCGplayer's own currency. */
  priceCents: number;
  /** Affiliate-tagged. */
  href: string;
  /** TCGplayer's market price (recent sales), not its cheapest listing. */
  market?: boolean;
  /** A box, case, pack or deck, not a single card. */
  sealed?: boolean;
}

export const QUICK_EBAY_MAX = 8;
export const QUICK_TCG_MAX = 6;

const LABEL = "text-xs font-semibold text-slate-400";
const HEAD_LINK = "inline-flex min-h-8 items-center text-xs font-semibold text-slate-300 underline-offset-2 hover:text-white hover:underline";

/**
 * eBay tiles for a product we hold no listing of (owner, 2027-01-02: "EVEN IF THE PRICE IS UNDER THE EBAY BARRIER, WE SHOULD STILL HAVE SOME
 * EBAY ADS … JUST NOT USING THE API"): tagged searches of the product itself and of what goes with it. No price, no API call.
 */
export function ebaySearchTiles(o: { name: string; query: string; image: string | null; foil?: boolean; more?: readonly { name: string; imageUrl: string | null }[]; country: Country; source: string }): QuickEbayTile[] {
  const own = [{ title: o.name, query: o.query, imageUrl: o.image }, ...(o.foil ? [{ title: `${o.name}, foil`, query: `${o.query} foil`, imageUrl: o.image }] : [])];
  const more = (o.more ?? []).filter((m) => m.name !== o.name).map((m) => ({ title: m.name, query: m.name, imageUrl: m.imageUrl }));
  return [...own, ...more].slice(0, 6).map((t, i) => ({ key: `search-${i}`, title: t.title, imageUrl: t.imageUrl, priceCents: null, currency: "", shippingCents: null, href: ebaySearchUrl(o.country, riftboundEbayQuery(t.query), o.source) }));
}

export function QuickEbayListings({
  tiles,
  loading = false,
  searchHref,
  country,
  pageType,
  kind,
}: {
  tiles: readonly QuickEbayTile[];
  loading?: boolean;
  /** This product's tagged eBay search. */
  searchHref: string;
  country: Country;
  pageType: string;
  kind?: "sealed";
}) {
  if (!loading && tiles.length === 0) return null;
  return (
    <div data-ad="ebay-carousel" data-quick-ebay role="group" aria-label="Ad: eBay live listings" aria-busy={loading} className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center gap-x-2">
        <span className="text-base font-extrabold tracking-tight" aria-label="eBay">
          <span className="text-[#e53238]">e</span>
          <span className="text-[#0064d2]">b</span>
          <span className="text-[#f5af02]">a</span>
          <span className="text-[#86b817]">y</span>
        </span>
        <span className={LABEL}>{tiles.length > 0 && tiles.every((t) => t.priceCents == null) ? "Ad" : "Ad · live listings"}</span>
        <OutboundLink href={searchHref} retailer="ebay" country={country} kind={kind} pageType={pageType} surface="ebay_carousel" className={`${HEAD_LINK} ml-auto`}>
          Search {ebayLabel(country)} →
        </OutboundLink>
      </div>
      {loading && tiles.length === 0 ? (
        <div className="flex gap-2 overflow-hidden pb-1" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="qv-ebay-tile rounded-lg border border-ink-700 p-2">
              <Skeleton className="aspect-[5/4] w-full" />
              <span className="mt-1.5 block h-8" />
              <span className="mt-1 block h-5" />
              <span className="block h-4" />
              <span className="mt-1.5 block h-8" />
            </span>
          ))}
        </div>
      ) : (
        <ul className="flex snap-x gap-2 overflow-x-auto pb-1">
          {tiles.slice(0, QUICK_EBAY_MAX).map((t, i) => (
            <li key={t.key} className="qv-ebay-tile snap-start">
              <OutboundLink
                href={t.href}
                retailer="ebay"
                country={country}
                kind={kind}
                price={t.priceCents == null ? undefined : t.priceCents / 100}
                positionInList={i + 1}
                pageType={pageType}
                surface="ebay_carousel"
                className="flex h-full flex-col rounded-lg border border-ink-700 bg-ink-900 p-2 transition-colors hover:border-[#0064d2]/60 hover:bg-ink-800"
              >
                <span className="relative block aspect-[5/4] w-full overflow-hidden rounded bg-white">
                  {t.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element -- eBay's photo hosts are not a fixed list
                    <img src={t.imageUrl} alt="" aria-hidden="true" loading="lazy" decoding="async" className="h-full w-full object-contain" />
                  )}
                  <CaseTag name={t.title} />
                </span>
                <span className="mt-1.5 line-clamp-2 min-h-8 text-xs leading-4 text-slate-300">{t.title}</span>
                {t.priceCents != null ? <span className="num mt-1 text-sm font-extrabold text-white">{formatMoney(t.priceCents, t.currency)}</span> : <span className="mt-1 text-xs leading-5 text-slate-400">Live prices on eBay</span>}
                <span className="min-h-4 text-xs leading-4 text-slate-400">{t.shippingCents === 0 ? "Free postage" : ""}</span>
                <span className="mt-1.5 flex h-8 items-center justify-center whitespace-nowrap rounded-md bg-buy text-xs font-bold text-ink-950">{t.priceCents != null ? DEAL_LABEL : checkButtonLabel("ebay")}</span>
              </OutboundLink>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function QuickTcgListings({
  tiles,
  loading = false,
  seeAllHref,
  country,
  pageType,
}: {
  tiles: readonly QuickTcgTile[];
  loading?: boolean;
  seeAllHref: string;
  country: Country;
  pageType: string;
}) {
  if (!loading && tiles.length === 0) return null;
  const item = "w-60 shrink-0 lg:w-full";
  return (
    <div data-ad="quickview-tcg" data-quick-tcg role="group" aria-label="Ad: TCGplayer live listings" aria-busy={loading} className="min-w-0">
      {tiles.length > 0 && <PlacementSeen surface="tcg_quickview" pageType={pageType} />}
      <div className="mb-2 flex flex-wrap items-center gap-x-2">
        <span className="text-sm font-black tracking-tight text-white" aria-label="TCGplayer">
          TCG<span className="qv-tcg-blue">player</span>
        </span>
        <span className={LABEL}>Ad · live listings</span>
        <OutboundLink href={seeAllHref} retailer="tcgplayer" country={country} pageType={pageType} surface="tcg_quickview" className={`${HEAD_LINK} ml-auto`}>
          See all →
        </OutboundLink>
      </div>
      <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
        {tiles.slice(0, QUICK_TCG_MAX).map((t, i) => (
          <li key={t.key} className={item}>
            <OutboundLink
              href={t.href}
              retailer="tcgplayer"
              country={country}
              kind={t.sealed ? "sealed" : "single"}
              cardId={t.key}
              cardName={t.name}
              positionInList={i + 1}
              pageType={pageType}
              surface="tcg_quickview"
              className="flex h-full min-h-[3.75rem] items-center gap-2.5 rounded-lg border border-ink-700 bg-ink-900 p-1.5 pr-2.5 transition-colors hover:border-[#1f6fe5]/60 hover:bg-ink-800"
            >
              <span className="relative block h-12 w-12 shrink-0 overflow-hidden rounded bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element -- TCGplayer's own photo, hotlinked */}
                {t.imageUrl && <img src={t.imageUrl} alt="" aria-hidden="true" loading="lazy" decoding="async" className="h-full w-full object-contain" />}
                <CaseTag name={t.name} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-xs leading-tight text-slate-300">{t.name}</span>
                <span className="mt-0.5 block text-sm font-extrabold text-white">
                  <span className="num">{formatMoney(t.priceCents, "USD")}</span>
                  {t.market && <span className="ml-1 text-xs font-normal text-slate-400">market price</span>}
                </span>
              </span>
              <span className="shrink-0 rounded-md bg-buy px-2.5 py-1.5 text-xs font-bold text-ink-950" aria-hidden="true">
                View deal
              </span>
            </OutboundLink>
          </li>
        ))}
        {loading &&
          Array.from({ length: Math.max(0, QUICK_TCG_MAX - tiles.length) }, (_, i) => (
            <li key={`wait-${i}`} className={item} aria-hidden="true">
              <Skeleton className="h-[3.75rem] w-full" />
            </li>
          ))}
      </ul>
    </div>
  );
}

const setPicks = new Map<string, TcgPick[]>();

/** The set's sealed products on TCGplayer (/api/mini-picks, the CDN-held answer the ad blocks already read). null while loading. */
export function useSetTcgPicks(set: string): TcgPick[] | null {
  const [picks, setPicksState] = useState<TcgPick[] | null>(() => setPicks.get(set) ?? null);
  useEffect(() => {
    const hit = setPicks.get(set);
    if (hit) return setPicksState(hit);
    setPicksState(null);
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 8000);
    let alive = true;
    fetch(inlinePicksUrl(set), { signal: ac.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { tcg?: TcgPick[] }) => {
        const tcg = Array.isArray(d?.tcg) ? d.tcg : [];
        setPicks.set(set, tcg);
        if (alive) setPicksState(tcg);
      })
      .catch(() => alive && setPicksState([]))
      .finally(() => clearTimeout(timer));
    return () => {
      alive = false;
      clearTimeout(timer);
      ac.abort();
    };
  }, [set]);
  return picks;
}
