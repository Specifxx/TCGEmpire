import { GiveawayHomeBanner } from "@/components/giveaway/GiveawayHomeBanner";
import Link from "next/link";
import { getPopularCards } from "@/lib/cheapest-cards";
import { getHomeStats } from "@/lib/home-stats";
import { getCachedTopDeals, type TopDeals } from "@/lib/top-deals";
import { FEATURE_FLOOR_CENTS, featuredMovers } from "@/lib/featured-floor";
import { getRecentlyUpdated, getPriceMovers, type PriceMovers } from "@/lib/price-history";
import { COUNTRIES, COUNTRY_LIST, type Country } from "@/lib/country";
import { COUNTRY_GUIDE_SLUGS } from "@/lib/seo";
import { comparePricesPath, type CompareRegion } from "@/lib/compare-prices";
import { ebayLabel } from "@/lib/affiliate";
import { InlineAds } from "@/components/InlineAds";
import { CinematicHero } from "./CinematicHero";
import { FlagshipSisters } from "./FlagshipSisters";
import { HomeBoxShelf } from "./HomeBoxShelf";
import { getHomeBoxLine, getHomeShelves } from "@/lib/home-box-load";
import { HomeFeaturedListing } from "./HomeFeaturedListing";
import { HomeSections } from "./HomeSections";
import { EditorialHub } from "./EditorialHub";
import { HomeReads } from "./HomeReads";
import { webPage, faqPage, breadcrumb, ldJson } from "@/lib/jsonld";

// Every market, so the cross-market strips on a region page show them all.
// Derived rather than hand-listed would be better still, but this file needs a
// stable ARRAY order for the Promise.all/zip below, and COUNTRY_LIST is that
// order — see the import.
const COUNTRY_CODES: Country[] = COUNTRY_LIST.map((c) => c.code);

// Region home pages (/au, /uk, /sg, /ca — see app/au/page.tsx etc): the
// homepage's own hero/search/stat building blocks, reused rather than
// duplicated, PLUS the exact same feature set as "/" (Market Pulse, the
// popular-cards carousel, Today's Top Deals, How It Works, Explore, reviews,
// partners — see HomeSections.tsx), PLUS genuinely region-specific content
// below all of that (real counts from THIS market, a link to that market's
// own buying guide, a region-scoped FAQ).
//
// AN EARLIER VERSION OF THIS PAGE deliberately left HomeSections' entire
// feature set out, reasoning that four near-identical copies of it would be
// the near-duplicate-content problem this site's SEO work has fought
// elsewhere. In practice that made the region toggle in the hero feel
// broken: picking AU/UK/SG/CA silently dropped the site down to a stub
// page with the deals ticker, movers, popular cards and How It Works all
// gone. A visitor who picks a market must land on the SAME site, not a
// thinner one — see the region-specific block below for how the genuine
// per-market content (real counts, that market's own buying guide, a
// region-scoped FAQ) still earns the page its own query without needing to
// starve it of the features every other page on the site has.
//
// The underlying data reuses the SAME caches "/" already populates
// (getCachedTopDeals/getPriceMovers/getRecentlyUpdated are all keyed by
// market, not by route — see their own doc comments), so this costs no
// extra DB egress beyond what "/" was already computing once every six hours.
export async function RegionHome({ region }: { region: CompareRegion }) {
  const info = COUNTRIES[region];
  const [
    { totalCards, statsByCountry, freshness, freshnessAt },
    popularCards,
    topDealsArr,
    recentlyUpdated,
    moversArr,
    homeShelves,
  ] = await Promise.all([
    getHomeStats(),
    getPopularCards(12, region, undefined, FEATURE_FLOOR_CENTS[region].card),
    Promise.all(COUNTRY_CODES.map((c) => getCachedTopDeals(c))),
    getRecentlyUpdated(region, 24),
    Promise.all(COUNTRY_CODES.map((c) => getPriceMovers(c, 30).then((m) => featuredMovers(m, c, 6)))),
    // The box shelf (hb1, lib/home-box-boot.ts), from the self-caching sealed groups.
    getHomeShelves(),
  ]);
  const trendingCards = popularCards.slice(0, 6);
  const stat = statsByCountry[region];
  const storeWord = stat.stores === 1 ? "store" : "stores";
  const guideSlug = COUNTRY_GUIDE_SLUGS[region];
  const topDealsByCountry = Object.fromEntries(COUNTRY_CODES.map((c, i) => [c, topDealsArr[i]])) as Record<Country, TopDeals>;
  const moversByCountry = Object.fromEntries(COUNTRY_CODES.map((c, i) => [c, moversArr[i]])) as Record<Country, PriceMovers>;

  // Both answers corrected 2026-09-26 ("Blog and tools, joined up" in
  // DECISIONS.md). The first claimed a ranking "by total delivered cost":
  // computeMarket (lib/market-rows.ts) sorts by item price, with postage only
  // breaking ties and a delivered total only where the store publishes it. The
  // second said "no conversion" in every market, but Canada's "eBay US" rows
  // were US listings the import converted to CAD (until 2026-11-10, when Canada
  // got its own eBay Canada search).
  const faqs = [
    {
      q: `Where can I buy Riftbound cards in ${info.place}?`,
      a: `RiftCompare tracks ${stat.stores} ${info.adjective} ${storeWord} stocking Riftbound: League of Legends TCG singles and sealed product, plus ${ebayLabel(region)}, and lists every result cheapest first by item price (the one exception: on the Radiance pre-order table, open eBay listings are shown first, labelled). Where a store publishes its postage to ${info.place}, the delivered total is shown beside the price; otherwise postage is added at that store's checkout.`,
    },
    {
      q: `Are prices shown in ${info.currency}?`,
      a:
        region === "CA"
          ? `Yes — every store and eBay price on this page and across the ${info.adjective} store listings is in ${info.currency}, the currency those stores and eBay Canada sellers charge in. Figures from our weekly worldwide price history, such as the 7-day change and price drops, are converted into ${info.currency} at our reference rate.`
          : `Yes — every store price on this page and across the ${info.adjective} store listings is in ${info.currency}, the real currency those stores charge in. Figures from our weekly worldwide price history, such as the 7-day change and price drops, are converted into ${info.currency} at our reference rate.`,
    },
  ];

  return (
    <div className="flex flex-col gap-10">
      {/* Phones only: the compact TCGplayer strip at the very top, above the hero (owner, 2026-12-10: "the ad position on mobile phone
          is still at the very bottom. It needs to be at the top"). Under the hero it sat behind the giveaway card and the bottom menu. */}
      <InlineAds pageType="homepage" at="top" className="container-app -mb-6 mt-3 w-full" />
      <CinematicHero
        totalCards={totalCards}
        statsByCountry={statsByCountry}
        trendingCards={trendingCards}
        freshness={freshness}
        freshnessAt={freshnessAt}
        region={{ code: region, adjective: info.adjective }}
        answer={await getHomeBoxLine(region)}
      />
      {/* Our other flagship card sites, one thin row (owner, 2026-12-17; components/home/FlagshipSisters.tsx). */}
      <FlagshipSisters className="-mt-6 max-md:hidden" />

      {/* The giveaway, right under the hero as on "/" (owner, 2026-12-15): Australian, UK, Canadian, EU and Singapore visitors land on
          their region's home, which never had it, so the owner could not see it on his phone or computer. */}
      <GiveawayHomeBanner />

      {/* A featured eBay listing, until it ends, as on "/" (owner, 2026-11-07). */}
      <HomeFeaturedListing />

      {/* The K/DA and Worlds drawing row was removed 2026-11-12 (owner): the events are over. */}

      {/* Today's Top Deals straight under the hero, as on "/" (owner's tidy-up,
          2026-10-19): the editorial band moved to the bottom of the page and
          the price guide callout went. HomeSections gets showTopDeals={false}
          so the deals render once. */}

      {/* The full "/" feature set — Top Deals, eBay Picks, popular cards, How
          It Works, Explore, reviews, partners — see HomeSections.tsx and this
          file's own header comment for why this exists here now. */}
      {/* Cases and booster boxes where the popular cards were, the cards pushed down below them (owner, 2026-12-18, on /au: "I need
          boxes and cases to show up here instead pls - and shift the cards down"). The region homes never had the shelf before.
          This region's own shelf and currency. */}
      <HomeBoxShelf shelves={homeShelves} market={region} />

      {/* The newest guides and posts with their photos (owner, 2026-12-20). */}
      <HomeReads />

      <HomeSections
        country={region}
        totalCards={totalCards}
        storeCount={stat.stores}
        storeWord={storeWord}
        // The "Most popular" shelf carries the ItemList now the price table
        // is gone (2026-10-02, as on "/" since 2026-09-30).
        popularCards={popularCards}
        popularItemList
        showTopDeals
        topDealsByCountry={topDealsByCountry}
        moversByCountry={moversByCountry}
        recentlyUpdated={recentlyUpdated}
      />

      <section className="container-app">
        <h2 className="text-xl font-extrabold text-white">Buying Riftbound cards in {info.place}</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-400">
          RiftCompare compares live prices across {stat.stores} {info.adjective} {storeWord} for Riftbound: League of
          Legends TCG — {stat.priced.toLocaleString()} cards priced so far. Each card&apos;s stores are listed cheapest
          first by item price, with the delivered total beside any store that publishes its {info.adjective} postage,
          and store prices are imported twice a day. It&apos;s the same database and the same ranking logic used
          everywhere else on the site, scoped to what&apos;s actually available in {info.place}.
        </p>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <Link href="/browse" className="font-semibold text-brand-300 underline-offset-2 hover:underline">
            Browse the full database →
          </Link>
          <Link href="/stores/tracked" className="font-semibold text-brand-300 underline-offset-2 hover:underline">
            See every store we track →
          </Link>
          <Link href="/methodology" className="font-semibold text-brand-300 underline-offset-2 hover:underline">
            Read our methodology →
          </Link>
          <Link href="/sets" className="font-semibold text-brand-300 underline-offset-2 hover:underline">
            Browse by set →
          </Link>
          <Link href={comparePricesPath(region)} className="font-semibold text-brand-300 underline-offset-2 hover:underline">
            Compare Riftbound card prices in {info.place} →
          </Link>
          <Link href="/deck" className="font-semibold text-brand-300 underline-offset-2 hover:underline">
            Price a decklist →
          </Link>
          {guideSlug && (
            <Link href={`/blog/${guideSlug}`} className="font-semibold text-brand-300 underline-offset-2 hover:underline">
              Full {info.label} buying guide →
            </Link>
          )}
        </div>

        <div className="mt-6 divide-y divide-ink-800 border-t border-ink-800">
          {faqs.map((f) => (
            <details key={f.q} className="group py-1">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-3 font-semibold text-white [&::-webkit-details-marker]:hidden">
                <h3 className="text-base font-semibold">{f.q}</h3>
                <svg
                  className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </summary>
              <p className="pb-3 text-sm leading-relaxed text-slate-400">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Guides, news & market updates at the very bottom (owner, 2026-10-19). */}
      <EditorialHub freshness={freshness} freshnessAt={freshnessAt} market={region} />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: ldJson(
            webPage({
              name: `RiftCompare ${info.label} — Riftbound Card Prices`,
              href: `/${region.toLowerCase()}`,
              description: `Compare live Riftbound TCG card prices across ${info.adjective} stores and ${ebayLabel(region)}, in ${info.currency}: cheapest first by item price, with the delivered total where the store publishes its postage.`,
              type: "CollectionPage",
            }),
            breadcrumb([{ name: info.label, href: `/${region.toLowerCase()}` }]),
            faqPage(faqs),
          ),
        }}
      />
    </div>
  );
}
