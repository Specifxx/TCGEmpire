import { cardArtThumb } from "@/lib/card-image-url";
import type { Metadata } from "next";
import { ADSENSE_SERVING } from "@/lib/adsense";
import Link from "next/link";
import { getPopularCards } from "@/lib/cheapest-cards";
import { DEFAULT_COUNTRY, type Country } from "@/lib/country";
import { getCachedTopDeals, topDealsForGrid, type TopDeals } from "@/lib/top-deals";
import { getRecentlyUpdated, getPriceMovers, type PriceMovers } from "@/lib/price-history";
import { FEATURE_FLOOR_CENTS, featuredMovers } from "@/lib/featured-floor";
import { getHomeStats } from "@/lib/home-stats";
import { InlineAds } from "@/components/InlineAds";
import { BoxingDayBand } from "@/components/BoxingDayBand";
import { boxingPush } from "@/lib/boxing-push";
import { CinematicHero } from "@/components/home/CinematicHero";
import { FlagshipSisters } from "@/components/home/FlagshipSisters";
import { HomeSections } from "@/components/home/HomeSections";
import { HomeFeaturedListing } from "@/components/home/HomeFeaturedListing";
import { GiveawayHomeBanner } from "@/components/giveaway/GiveawayHomeBanner";
import { UsCheapestRow } from "@/components/UsCheapestRow";
import { getUsRowPick } from "@/lib/us-row-pick";
import { HomeBoxShelf } from "@/components/home/HomeBoxShelf";
import { getHomeBoxLine, getHomeShelves } from "@/lib/home-box-load";
import { RIOT_DRAWINGS } from "@/lib/riot-drawings";
import { HomeReads } from "@/components/home/HomeReads";
import { HomePremiumBand } from "@/components/home/HomePremiumBand";
import { PREMIUM_TRIAL_DAYS, PREMIUM_TRIAL_FEE_CENTS } from "@/lib/trial-config";
import { COUNTRIES } from "@/lib/country";
import { homeMetadata } from "@/lib/home-metadata";
import { webPage, faqPage, webApplication } from "@/lib/jsonld";
import { getSiteRating } from "@/lib/site-rating";
import { rankItems, type RankFacts } from "@/lib/home-rank";
import { HOME_DEMAND } from "@/lib/home-demand";
import type { CardTileData } from "@/components/CardTile";

// RESTORED (2026-08-17), overriding a same-day "one job" redesign that had
// briefly replaced this body with ProofStrip + DealsRow: direct owner
// feedback on the live redesign was that it looked worse, not better — too
// unfamiliar a layout, and specifically missed Market Pulse and Today's Top
// Deals' full grid. Rather than re-litigate the redesign's own reasoning
// (still valid, still preserved as HomeSections' full feature set below,
// still what the 4 region pages render), this reverts "/" to the same body
// the region pages already use, restoring feature parity across all five
// markets. CinematicHero, SearchBar and every sitewide fix landed alongside
// the redesign (accessibility, the search-dropdown stacking bug, etc.) are
// untouched by this revert — only which body mounts below the hero changed.
// ProofStrip/DealsRow/proof-strip.ts are left in the tree, unmounted, rather
// than deleted, in case a future pass wants to revisit them deliberately.

// REMOVED: everything that ever fed the two slots either side of the hero —
// first FEATURED_CARD_SLUGS + its prisma.card.findMany (hard-picked floating
// chase cards), then getHeroRailData() + its cached listings query (the
// affiliate rails that replaced them, removed 2026-08-16 because a pair of ad
// panes framing the search box is the wrong first impression for a price
// comparison). Both reads went with their component, and that is the point: a
// decorative or revenue read on an ISR-cached page is exactly the shape of the
// egress leak the 2026-08-14 work existed to remove, and keeping one alive
// after nothing consumed it would be a regression with no upside. The hero now
// needs NO data beyond the stats it already renders.

// No homepage-only titling face any more: Archivo and the `.rb-display-sans`
// override went with the 2026-10-16 rebrand (DECISIONS.md, "The Riftbound
// rebrand"). The official site sets its headings in its titling serif and
// keeps a sans for the logo alone, so this page's headings follow the rest of
// the site (Cinzel, layout.tsx).

// REAL ISR: renders a market-NEUTRAL baseline (no cookie/header reads — the
// indexed copy names all four markets, data is fetched for the AU baseline) so
// Google gets one coherent global page and every visitor gets cached HTML.
// Client components localise prices after hydration via CountryProvider.
//
// 6h (since 2026-10-14; it was 1h). The hourly fallback existed because
// on-demand revalidation via /api/revalidate only fires when CRON_SECRET is
// set; it is set (refresh-prices.yml's purge answers 200 after every import),
// so new prices reach this page when they land, and the TTL only bounds how
// stale it can get if a purge is missed (DECISIONS.md, "Cached pages refresh
// every 6 to 24 hours", 2026-10-14). getHomeStats' own TTL moved with it: an
// inner cache shorter than the page would drag the page back down (egress rule
// 5, lib/db.ts).
export const revalidate = 21600;

// Market-neutral metadata (no country in the title) so search results aren't biased
// to one country — the visible page below is still tailored to the visitor's market.
//
// Title/description rewritten 2026-08-20: an SEO audit (prompted by "riftbound
// prices" ranking ~13th on Google) found the exact phrase "Riftbound prices"
// appeared NOWHERE in the title, description, H1 or JSON-LD — every instance
// was split by "Card"/"TCG" ("Riftbound Card Prices", "Riftbound TCG card
// prices"). Title/description/H1 (CinematicHero.tsx)/JSON-LD name below are
// now front-loaded with the literal, consecutive phrase — the single highest-
// leverage on-page signal for an exact-match query the homepage is built to
// answer. "Riftbound card prices" (the closest variant query) still gets
// verbatim coverage via the description's second sentence and the hero
// subhead, without diluting the title's own exact match.
  // "(US)" ADDED 2026-08-30, REMOVED 2026-09-17. The removal is the owner's
  // explicit call ("it doesn't need to say US on the Chrome tab header"), and
  // the 08-30 reasoning is kept below in full rather than deleted, because it
  // is the case for putting it back if the failure it fixed recurs:
  //
  // "(US)" ADDED 2026-08-30 — this title used to carry NO market at all, while
  // every region page (/au, /uk, /sg, /ca) explicitly names its own in the exact
  // same slot ("Compare Riftbound Card Prices Across Every Australian Store").
  // That asymmetry is a real, found cause of a real, reported failure: this page
  // IS the site's US page (DEFAULT_COUNTRY="US" — see country.ts — is the only
  // market Googlebot's single cached render ever shows), but nothing in its own
  // <title> told Google that, while /au's title screamed "Australian" — so for a
  // query as literal as "riftbound card prices US", root had zero keyword match
  // in its title and /au (the site's original default market, before the switch
  // documented on card/[id]/page.tsx, and so its most-established page) won by
  // default. "(US)" restores that keyword match without breaking the "Riftbound"
  // + "prices" adjacency the 2026-08-20 audit fixed (see CinematicHero.tsx's H1
  // comment) — it sits after the phrase, not inside it.
  //
  // WHY IT GOES ANYWAY, and what protects the thing it was protecting: the
  // /au-outranks-root failure above was a TITLE-vs-TITLE loss, but hreflang is
  // the mechanism actually built for it, and it exists now — alternates below
  // declare root as the x-default/en-US member of the region-home set
  // (lib/seo.ts's regionHomeHreflang()), which is the signal Google is
  // documented to use for exactly this "same page, different market" case. The
  // description still names US FIRST, and the hero's H1 now names no market at
  // all on root while each region page's H1 names its own (CinematicHero.tsx),
  // so the geo split is clearer on the page than it was when "(US)" was added,
  // not weaker. If Search Console shows /au reclaiming "riftbound card prices
  // US" impressions from root, put the marker back — that is a measurable
  // trigger, and this comment is here so a later pass doesn't have to
  // rediscover the reason from scratch.
  //
  // This does NOT make the page's actual content US-only or US-flavored in any
  // way visitors would notice — the description below still names every market,
  // client-side re-localization is untouched, and the FAQ below still explicitly
  // covers "wherever you are". It only makes the crawled render name the one
  // market it has always actually rendered as, in the one field carrying the
  // most ranking weight.
  //
  // "Card" ADDED 2026-09-10. A live SERP check for "riftbound card prices" —
  // the head term, and the phrasing every competing tracker uses — had this
  // page at #10, the only page-one result whose <title> did not contain the
  // words "card prices" (TCGFish, riftbound.gg, Collectr, PriceCharting,
  // riftDecks, Magical Meta, TCGIndex, TCGplayer and Riftbound Stats all do).
  // The four region-home titles (lib/seo.ts regionHomeMetadata) already read
  // "Compare Riftbound Card Prices Across Every … Store"; root was the odd one
  // out. The exact phrase "Riftbound prices" that the 2026-08-20 audit
  // front-loaded is kept verbatim in the H1 (CinematicHero), the description
  // and the JSON-LD name below, so that query keeps its on-page match — the
  // title now covers the higher-volume variant instead of both fields
  // repeating the same one. 62 chars total, inside Bing's 65-char warning
  // threshold (see card/[id]/page.tsx for why that number).
  // 56 chars (was 62 with the marker), well inside Bing's 65-char threshold.
  //
  // "Compare Every Store" BECAME "Cheapest Store & eBay" 2026-09-22, and the
  // head term above is untouched — this changes only the half that was not
  // earning anything. Search Console, 28 days to 2026-09-21: `riftbound card
  // prices` 924 impressions at position 7.5 with 0.8% CTR, `riftbound prices`
  // 651 at 7.2 with 1.1%, `riftbound card price` 194 at 7.3 with 1.0%. Page one
  // on all of them, at roughly a quarter of the click-through typical for those
  // positions. The problem was never the match — three audits settled that —
  // it was that "Compare Every Store" is the same unfalsifiable claim every
  // competing tracker makes, so a searcher had nothing to weigh one result
  // against another with. "Cheapest" is the job the query is asking to have
  // done, and eBay is a source most trackers do not carry, named concretely.
  //
  // A STORE COUNT WAS THE OBVIOUS ALTERNATIVE AND IS DELIBERATELY NOT USED.
  // "Compare 168 Stores" was written, gated and nearly shipped before the
  // 2026-09-21 decision "No store count goes in a page title" (DECISIONS.md)
  // surfaced: "stores we track" and "stores with a live listing right now" are
  // different numbers and a title cannot say which it means. Computing it from
  // RETAILER_LIST.length answers the staleness half of that objection but not
  // the ambiguity half, and the live-listing figure is not measurable from
  // here — so the bar that decision sets (independent sources agreeing, as with
  // Singapore's 11) is not met. Both halves of the title below are claims the
  // site already publishes elsewhere and that no crawl can falsify.
  // Kept to 25–160 chars (Bing/Google snippet limit) while staying market-neutral
  // in substance — every market is still named, just reordered (see the areaServed
  // fix in layout.tsx for the same AU-first leftover, same reasoning: COUNTRY_LIST
  // is US-first because DEFAULT_COUNTRY is "US", and this had never been updated
  // to match). EU added — missing entirely since its 2026-08-23 launch.
  // "price check" ADDED 2026-09-17, in place of "see every card price" — same
  // length, so the 25–160 char budget above is unchanged, and the front-loaded
  // "Riftbound prices" the 2026-08-20 audit fixed is untouched.
  //
  // This page is now the declared owner of `riftbound price check`
  // (docs/seo-keyword-map.md), which had NO owner at all: the only page on the
  // site whose <title> contained that phrase was /games/price-check — a guess-
  // the-price MINI-GAME. A searcher wanting to check what a card is worth was
  // being pointed at a game, which is the exact "whose title already targets
  // that phrase" cannibalization signal the keyword map's rule 4 describes. The
  // game's title is differentiated in the same commit; the phrase now lives
  // here, on the page that actually answers it, plus the hero subhead and a
  // dedicated FAQ (which is real FAQPage JSON-LD — see faqPage(FAQS) below).
  //
  // The TITLE's HEAD TERM is deliberately NOT changed: "Riftbound Card Prices"
  // is what three separate documented audits (2026-08-20, 08-30, 09-10)
  // converged on, the last on live SERP evidence. Only the market marker was
  // dropped on 2026-09-17. Trading the head-term match itself for an adjacent
  // long-tail — "price check", or the "Buy Riftbound Cards" phrasing the H1
  // took on the same day — would be a bad swap, and the H1/subhead/FAQ carry
  // those phrases instead precisely so the title doesn't have to.
  // NO keywords meta — removed 2026-08-20. Google has ignored this tag since 2009
  // (see layout.tsx's own sitewide policy comment, which this page had quietly
  // re-added and contradicted); it carried the exact phrase "Riftbound prices"
  // but that's invisible to ranking. The real fix is the title/description above.
  //
  // Page-specific OpenGraph/Twitter: without this, Next's metadata merge fell
  // through to layout.tsx's site-wide default ("RiftCompare — Riftbound Card
  // Database & Price Comparison"), so every social-share unfurl (Facebook/X/
  // Discord/Slack) showed a different, less specific tagline than the actual
  // <title> — found by the same audit.
  // The homepage is the US/x-default member of the region-home alternate set
  // (see /au, /uk, /sg, /ca — lib/seo.ts's regionHomeHreflang()). hreflang
  // is reciprocal by spec: every page in the group must declare the full set,
  // not just the other pages pointing back at this one.
//
// LIVE COUNTS 2026-09-24 (growth pass): the title is now built by
// lib/seo.ts homeTitle() — "Riftbound Card Prices: Live Price Guide, {N}
// Stores + eBay", N = stores with an in-stock listing right now across every
// market — and the description by homeDescription(). Query first, as every
// competing price list's title is. See DECISIONS.md, 2026-09-24.
export function generateMetadata(): Promise<Metadata> {
  return homeMetadata();
}

// MARKET-NEUTRAL FAQs: this page is cached (real ISR) and Googlebot crawls
// from US IPs, so exactly one version is ever indexed — copy that names every
// market ranks in all of them, and the country names double as keywords.
//
// 2026-09-27: the first, shipping and trade-calculator questions give answer
// engines a one-paragraph definition of what the site IS and does, in the
// words people search with ("riftbound price comparison", "compare riftbound
// card prices"). Every claim is one the product makes elsewhere: the shipping
// answer mirrors lib/market-rows.ts (ranked by item price, postage beside it)
// and lib/shipping.ts (measured checkout rates, Best Basket), and the trade
// answer mirrors components/TradeCalculator.tsx.
const FAQS: { q: string; a: string }[] = [
  {
    q: "What is RiftCompare?",
    a: "RiftCompare is a free Riftbound price comparison engine. It compares live prices for Riftbound: League of Legends TCG single cards and sealed products across local stores in the US, Australia, the UK, Singapore, Canada and the EU, plus eBay, in your own currency — so you can compare Riftbound card prices in one search instead of checking every store.",
  },
  {
    q: "Where can I buy Riftbound cards?",
    a: "RiftCompare compares live Riftbound prices across a wide range of local stores in Australia, the US, the UK, Singapore, Canada and the EU, plus eBay (AU, US, UK, SG, CA and EU), so you can buy Riftbound cards from whichever shop is cheapest. Search any card to see every store's price and click straight through to buy.",
  },
  {
    q: "How do I find the cheapest Riftbound prices?",
    a: "Search or browse the card database — every card shows the lowest live price across the stores in your market, ranked by price, with delivered cost shown where a store publishes its shipping. It's the fastest way to find the cheapest Riftbound cards wherever you are.",
  },
  // Carries the `riftbound price check` phrase in real FAQPage JSON-LD (see
  // faqPage(FAQS) below), not just body copy. Every claim here is one this page
  // and the card template already make elsewhere — store-by-store ranking,
  // delivered cost, the six markets, and the price-history chart on each card
  // page — so nothing new is being asserted to fit a keyword.
  {
    q: "How do I price check a Riftbound card?",
    a: "Search the card by name and open it: RiftCompare lists every store that stocks that exact printing with its live price, cheapest first, and shows delivered cost where the store publishes shipping. The same price check runs across US, AU, UK, Singapore, Canada and EU stores plus eBay, and each card page charts its price history so you can see whether today's number is high or low for that card.",
  },
  {
    q: "Does RiftCompare include shipping costs?",
    a: "Yes, in two ways. Card pages show each listing's delivered cost — item price plus postage — wherever the listing carries a shipping figure, while stores stay ranked by item price so a store without a published rate isn't pushed down unfairly. For a whole deck or card list, Best Basket finds the cheapest delivered order across stores using postage measured at each store's own checkout for your region, free-shipping thresholds included.",
  },
  {
    q: "Is there a Riftbound trade calculator?",
    a: "Yes. RiftCompare's free Trade Calculator values both sides of a trade at the cheapest in-stock store price for each card in your market and currency, totals each side, and lets you type your own value or pick a specific store's price for any card — so you can check a trade is fair before you swap.",
  },
  {
    q: "Does RiftCompare cover Riftbound singles and sealed products?",
    a: "Yes — compare prices on individual Riftbound singles as well as sealed products like booster boxes, booster packs, Proving Grounds and Nexus Night packs, all priced across local retailers.",
  },
  // The conversion sentence (2026-09-26; Canada's converted "eBay US" rows
  // left it 2026-11-10, when Canada got its own eBay Canada search): the 7-day
  // change and price-drop deals read the weekly USD history, converted
  // (lib/price-history.ts), so "no conversions" was untrue.
  {
    q: "Are the Riftbound prices shown in my local currency?",
    a: "Yes. Prices are shown in the local currency of your selected market — AUD in Australia, USD in the US, GBP in the UK, SGD in Singapore, CAD in Canada and EUR in the EU — and store prices are shown as the stores themselves charge them. Figures from our weekly worldwide price history, such as the 7-day change and the price-drop deals, are converted at our reference rate.",
  },
];

/** What the home ranking reads of a card tile (the AU baseline the page renders on). */
const cardFacts = (c: CardTileData & { storeCounts?: Partial<Record<Country, number>> }): RankFacts => ({
  paths: [`/card/${c.slug}`, `/card/${c.id}`],
  clickKey: c.slug ?? undefined,
  priceCents: c.lowestPriceCents,
  inStock: c.storeCounts?.[DEFAULT_COUNTRY] ?? 0,
});

export default async function HomePage() {
  // AU-baseline data on the cached render (deal sections are honestly labelled
  // "Australia"); CardTile re-prices to the visitor's market after hydration.
  // The copy Google indexes (hero, FAQs, about) is market-neutral.
  const country = DEFAULT_COUNTRY;
  const COUNTRY_CODES: Country[] = ["US", "AU", "UK", "SG", "CA", "EU"];
  const [
    { totalCards, statsByCountry, freshness, freshnessAt },
    popularPool,
    topDealsArr,
    recentlyUpdated,
    moversArr,
  ] = await Promise.all([
    // Per-market stat tiles + the "Prices updated Xh ago" freshness signal —
    // shared with the 4 region home pages (see lib/home-stats.ts) so they read
    // the exact same cached figures instead of a second, potentially-drifting copy.
    getHomeStats(),
    // Most-searched singles (ties → more expensive card) — the cards people most want.
    getPopularCards(24, country, undefined, FEATURE_FLOOR_CENTS[country].card),
    // Today's Top Deals blends four signals; cache per-market. We serialize ALL four
    // markets so the section localises to the visitor's chosen market client-side —
    // the page is ISR-cached with DEFAULT_COUNTRY baked in, so a single-market render
    // would show the wrong currency/prices to anyone who switches markets.
    // Tagged so the daily import refreshes it on-demand (the page itself is cached 24h).
    // These per-datum caches use a 1h TTL, not 24h: the CONTENT_TAG bust only fires
    // when CRON_SECRET is configured, so a shorter TTL guarantees daily-import data
    // reaches the homepage even if the on-demand ping is skipped. (v4 index key busts
    // the stale entry that had frozen the market index at an old date.)
    Promise.all(COUNTRY_CODES.map((c) => getCachedTopDeals(c))),
    // "Recently updated" feed — cards whose price genuinely changed in the most
    // recent snapshot (see lib/price-history.ts). Single-market (the baseline),
    // same as popularCards above: it's a real internal-linking/freshness feed,
    // not a per-market data section like Top Deals, so there's no reason to
    // serialize all five markets for client-side localisation. Rendered as a
    // tab in PopularCardsCarousel (see below), not its own section.
    getRecentlyUpdated(country, 24),
    // Biggest movers (up + down), PER MARKET — unlike the single-baseline reads
    // above, the "Market pulse" strip shows a real per-visitor-market % (not
    // just a re-priced card with a baseline-market % caption), so this needs all
    // six markets, same Promise.all-of-getX pattern as topDealsArr. Each call is
    // day-cached (see price-history.ts), so this is six cheap cache reads, not
    // six fresh DB scans. moversByCountry[country] (the baseline) also feeds the
    // popular-cards carousel's "Movers" tab below, unchanged from before.
    Promise.all(COUNTRY_CODES.map((c) => getPriceMovers(c, 30).then((m) => featuredMovers(m, c, 6)))),
  ]);
  // HOME RANKING (owner, 2026-11-18; lib/home-rank.ts, DECISIONS.md "Home pages rank items by demand"): the most-searched 24
  // are ordered by what visitors did with each card (page views and buy clicks, data/demand.json) times what a click can earn
  // (stores in stock, price), and the first 12 shown; the hero's six trending cards are the head of that list.
  const popularCards = rankItems(popularPool, cardFacts, HOME_DEMAND).slice(0, 12);
  // One memoised aggregate; null (hidden) until 100 real ratings exist.
  const rating = await getSiteRating();
  // The US buy-row A/B (lib/us-row.ts): its product, read from the self-caching US sealed groups.
  const usRowPick = await getUsRowPick();
  // The box-first home A/B (hb1, lib/home-box-boot.ts): every market's shelf, from the self-caching sealed groups.
  const homeShelves = await getHomeShelves();
  const storeCount = statsByCountry[country].stores;
  const storeWord = storeCount === 1 ? "store" : "stores";
  // Per-market Top Deals/movers, so HomeSections' sections can localise
  // client-side to whichever market the VISITOR is actually in (see its own
  // doc comment) — not just the AU baseline this page's ISR render bakes in.
  const topDealsByCountry = Object.fromEntries(COUNTRY_CODES.map((c, i) => [c, topDealsArr[i]])) as Record<Country, TopDeals>;
  // Boxing Day and Boxing Week (24-31 Dec; owner, 2026-12-25: "more fancy and more ads"): the red band's real numbers per market.
  const push = boxingPush();
  const boxingStats = Object.fromEntries(
    COUNTRY_CODES.map((c, i) => {
      const pcts = topDealsArr[i].savingsVsMarket.map((d) => d.pctLabel ?? 0).filter((n) => n > 0);
      return [c, { total: topDealsArr[i].savingsVsMarketTotal ?? 0, best: pcts.length ? Math.max(...pcts) : null, photos: topDealsArr[i].savingsVsMarket.flatMap((d) => (d.imageUrl ? [{ src: cardArtThumb(d.imageUrl, 320), alt: d.title }] : [])).slice(0, 3) }];
    }),
  ) as Record<Country, { total: number; best: number | null; photos: { src: string; alt: string }[] }>;
  const moversByCountry = Object.fromEntries(COUNTRY_CODES.map((c, i) => [c, moversArr[i]])) as Record<Country, PriceMovers>;

  return (
    <div className="home-flow flex flex-col gap-10">
      {/* Phones only: the compact TCGplayer strip at the very top, above the hero (owner, 2026-12-10: "the ad position on mobile phone
          is still at the very bottom. It needs to be at the top"). Under the hero it sat behind the giveaway card and the bottom menu. */}
      <InlineAds pageType="homepage" at="top" className="container-app -mb-6 mt-3 w-full" />
      {/* Boxing Day at the very top (owner, 2026-12-25: "the Boxing Day stuff, it should go at the top"); its ad tiles stay lower. */}
      {push && (
        <div className="container-app mt-3 w-full">
          <BoxingDayBand part="band" push={push} stats={boxingStats} />
        </div>
      )}
      {/* Cinematic full-bleed hero — search-first (see CinematicHero + Task 3). */}
      <CinematicHero
        totalCards={totalCards}
        statsByCountry={statsByCountry}
        trendingCards={popularCards}
        freshness={freshness}
        freshnessAt={freshnessAt}
        rating={rating}
        answer={await getHomeBoxLine(country)}
      />
      {/* Our other flagship card sites, one thin row (owner, 2026-12-17; components/home/FlagshipSisters.tsx). */}
      <FlagshipSisters className="-mt-6 max-md:hidden" />

      {/* hb1, the box-first home A/B (owner, 2026-12-17; lib/home-box-boot.ts): booster boxes and cases right under the hero in
          the "box" arm; nothing in the "off" arm. Browser only, its height reserved before the first paint. */}
      <HomeBoxShelf shelves={homeShelves} />

      {/* The giveaway, after the first product row while it is open (owner, 2026-11-22: "we got to feature it on our homepage"). */}
      <GiveawayHomeBanner />

      {/* "Cheapest in the US now" (US buy-row A/B from 3 Dec, lib/us-row.ts): US visitors only, browser only, half of them. */}
      <UsCheapestRow pick={usRowPick} page="home" />

      {/* Premium, above the guides (owner, 2026-12-25: "make sure that people are using premium"). */}
      <HomePremiumBand trialDays={PREMIUM_TRIAL_DAYS} trialFeeCents={PREMIUM_TRIAL_FEE_CENTS} />

      {/* The newest guides and posts with their photos, high on the page again (owner, 2026-12-20: "very easily accessible"). */}
      <HomeReads />

      {/* The reviews section, the sealed shelf and Welcome back left the front page 2026-11-13 (owner). */}

      {/* A featured eBay listing, until it ends (owner, 2026-11-07). */}
      <HomeFeaturedListing />

      {/* The sale's own ad tiles; HomeSections' eBay and TCGplayer pair stands down while they run (adPair). */}
      {push && (
        <div className="container-app w-full">
          <BoxingDayBand part="rest" push={push} stats={boxingStats} />
        </div>
      )}

      {/* The K/DA and Worlds drawing row was removed 2026-11-12 (owner): the events are over. */}

      {/* Today's Top Deals, straight under the hero since 2026-10-19 (owner's
          tidy-up: the editorial band moved to the bottom of the page and the
          price guide callout went). HomeSections gets showTopDeals={false} so
          it appears once. */}
      {/* No <Reveal> wrapper: it is in or near the first screen, where a
          scroll-in fade would hide real content until hydration. The .rb-sd
          wrapper is different: pure CSS, tied to the scroll position, so it
          needs no hydration and anything already on screen is already in
          place (globals.css, "Scroll motion"). */}

      {/* REMOVED 2026-09-30: "Riftbound card prices today", the price table
          (PriceTodayTable, lib/price-table.ts), on the owner's instruction ("get
          rid of the riftbound card prices today on the home page"). The region
          homes still carry it. Its ItemList moved to the popular-cards carousel
          (popularItemList below). */}

      {/* REMOVED: the "Vendetta — the new set, priced" launch band (cheapest
          booster box, price-since-release, chase cards). It was a launch-window
          spotlight and Vendetta released on 31 Jul 2026, so by mid-August it was
          giving the top of the homepage to a set that is no longer new. Its
          content still exists, better placed: cheapest sealed on /sealed, price
          movement on /movers and /market, chase cards on /sets/vendetta.
          UPDATE: the "date-windowed off SetInfo.releasedOn rather than hard-
          coded to one set" version predicted here now exists as
          NextSetCountdownCard (sourced from lib/constants.ts's
          nextUpcomingSet()) — inside HomeSections below, after Explore — not a
          revival of this band. */}

      {/* Everything below the price table — Today's Top Deals, eBay Picks,
          the popular-cards carousel, How It Works, Explore, reviews, partners —
          shared with the 5 region home pages (/au, /uk, /sg, /ca, /eu) via
          HomeSections, so a visitor who picks a market in the hero toggle gets
          the SAME feature set, not a stripped-down page. See HomeSections.tsx. */}
      <HomeSections
        showReviews={false}
        adPair={!push}
        country={country}
        totalCards={totalCards}
        storeCount={storeCount}
        storeWord={storeWord}
        // The "Most popular" shelf is back (owner, 2026-09-26) and carries the
        // ItemList for these cards now the price table is gone (2026-09-30).
        popularCards={popularCards}
        popularItemList
        showTopDeals
        topDealsByCountry={topDealsByCountry}
        moversByCountry={moversByCountry}
        recentlyUpdated={recentlyUpdated}
      />

      {/* The "Guides, news & market updates" band that closed the page went 2026-12-25 (owner: "why do we have 2 guide sections …
          get rid of the guides at the bottom"). HomeReads, high on the page, is the one guides section. */}

      {/* About + FAQ: the page's reference text, FOLDED since 2026-11-13 (owner: "cull the features that we show";
          DECISIONS.md "Minimal redesign"). Two native <details>, closed: every word is still in the server HTML for
          search and for anyone who opens them, and the page ends two short rows after the products. */}
      <section className="card-surface divide-y divide-ink-800 px-5 sm:px-6">
        <details className="group/about py-1">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-3 [&::-webkit-details-marker]:hidden">
            <h2 className="text-base font-bold text-white sm:text-lg">Riftbound prices in Australia, the US, the UK, Singapore, Canada and the EU — all in one place</h2>
            <svg className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open/about:rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </summary>
          <div className="pb-4">
        {/* Full width, matching the heading above — a capped/centred measure
            here just shifted the paragraph out of alignment with the heading
            (text starting a third of the way across the card reads as broken,
            not "intentional whitespace"). This card is meant to fill its row. */}
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          RiftCompare is a free, independent price comparison engine for Riftbound: League of Legends
          TCG. We track live prices for Riftbound cards across local stores in Australia,
          the US, the UK, Singapore, Canada and the EU, plus eBay (AU, US, UK, SG, CA and EU), so you
          can buy Riftbound cards for less — whether you&apos;re chasing singles for a deck or
          sealed booster boxes.
        </p>
        {/* Who runs it, where the numbers come from and how it earns, on the
            page a reviewer reads first (2026-09-26, "Blog and tools, joined up"
            in DECISIONS.md). Every clause is the owner's own statement on
            /about: one person, two imports a day, the full revenue list, and no
            revenue source that buys a position. Worded for this page, not
            copied, so neither page reads as the other's boilerplate. */}
        <p className="mt-3 text-sm leading-relaxed text-slate-400">
          The site is built and run by one person, Bill, its founder. Store prices come from each
          store&apos;s own listings, imported twice a day and matched to the exact printing, and each
          card&apos;s comparison lists them cheapest first by item price, after eBay and TCGplayer —{" "}
          <Link href="/methodology" className="text-brand-300 underline-offset-2 hover:underline">
            how prices are collected
          </Link>{" "}
          and{" "}
          <Link href="/stores/tracked" className="text-brand-300 underline-offset-2 hover:underline">
            which stores we track
          </Link>{" "}
          each have a page of their own. RiftCompare is paid for by affiliate commission (the eBay Partner
          Network, TCGplayer and Amazon Associates), {ADSENSE_SERVING ? "display ads" : "ads on our articles"} and Plus and Premium subscriptions, and none of them can buy a store a better place in a comparison — the one
          labelled exception is that eBay and TCGplayer, our affiliate partners, are shown first. More on{" "}
          <Link href="/about" className="text-brand-300 underline-offset-2 hover:underline">
            who runs RiftCompare
          </Link>{" "}
          and in our{" "}
          <Link href="/editorial-policy" className="text-brand-300 underline-offset-2 hover:underline">
            editorial policy
          </Link>
          .
        </p>
        <p className="mt-3 text-sm leading-relaxed text-slate-400">
          Two tools go further than a single card:{" "}
          <Link href="/tools/best-basket" className="text-brand-300 underline-offset-2 hover:underline">
            Best Basket
          </Link>{" "}
          prices a whole deck or card list at the cheapest delivered total, using shipping measured at each
          store&apos;s own checkout, and the{" "}
          <Link href="/trade" className="text-brand-300 underline-offset-2 hover:underline">
            Trade Calculator
          </Link>{" "}
          values both sides of a trade at the cheapest in-stock store price before you swap.
        </p>
          </div>
        </details>
        {/* The FAQ: one row that opens the list; each answer is its own <details> inside. Answers stay in the DOM. */}
        <details className="group/faq py-1">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-3 [&::-webkit-details-marker]:hidden">
            <span className="text-base font-bold text-white sm:text-lg">Questions and answers</span>
            <svg className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open/faq:rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </summary>
        <div className="divide-y divide-ink-800 border-t border-ink-800 pb-2">
          {FAQS.map((f) => (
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
        </details>
      </section>

      {/* The homepage is the site's canonical entity landing page and carried
          no node describing itself — only an FAQPage, unlinked to the
          Organization/WebSite graph in app/layout.tsx. The two ItemLists
          (most popular / recently updated) live in HomeSections' own script
          now, next to the sections and data they actually describe. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            webPage({
              name: "RiftCompare — Riftbound Price Comparison Engine",
              href: "/",
              // Market list matches the <meta name="description"> above and the
              // hreflang set (lib/seo.ts's regionHomeHreflang()) exactly — this
              // used to say "US, UK, Australia, Canada and Singapore", dropping
              // the EU market added 2026-08-23. Structured data disagreeing with
              // the visible/meta copy about something as checkable as "which
              // markets does this page cover" is exactly the kind of drift a
              // crawler (or an AI answer engine) can catch and penalise.
              // The ranking half said "total cost including shipping, no hidden
              // fees" until 2026-09-26; comparisons sort by item price and show a
              // delivered total only where the store publishes postage
              // (lib/market-rows.ts computeMarket, tests/site-claims.test.ts).
              description:
                "Riftbound prices compared across stores and eBay in the US, UK, Australia, Canada, Singapore and the EU — cheapest first by item price, with the delivered total shown where the store publishes its postage.",
            }),
            // What the page's TOOL does — the node answer engines read as the
            // product's capabilities. Each feature is live on the site today.
            webApplication({
              id: "#app",
              name: "RiftCompare — Riftbound price comparison engine",
              href: "/",
              applicationCategory: "ShoppingApplication",
              description:
                "Compare Riftbound card prices across stores and eBay in six markets: live prices for every Riftbound single card and sealed product, cheapest first by item price, with the delivered total shown where the store publishes its postage.",
              featureList: [
                "Compare live Riftbound single-card prices across stores in the US, Australia, the UK, Singapore, Canada and the EU, plus eBay",
                "Delivered cost (item price plus postage) shown beside each listing that carries a shipping figure",
                "Best Basket: the cheapest delivered order for a deck or card list across stores, using shipping measured at each store's checkout",
                "Sealed product price comparison: booster boxes, packs and bundles",
                "Trade Calculator: value both sides of a card trade at the cheapest in-stock store price",
                "Prices in local currency: USD, AUD, GBP, SGD, CAD and EUR",
                "Price history charts and price-drop alerts for every card",
              ],
            }),
            // Matches the visible FAQ accordion in the About+FAQ section above
            // exactly (same FAQS array) — faqPage() is the shared builder every
            // other FAQ-bearing page uses; the homepage used to hand-duplicate
            // this shape inline.
            faqPage(FAQS),
          ]),
        }}
      />
    </div>
  );
}

const DRAWING_KEYS = new Set(RIOT_DRAWINGS.map((d) => d.groupKey));
