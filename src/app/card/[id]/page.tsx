import { metalKindOf } from "@/lib/metal-cards";
import { InlineAds } from "@/components/InlineAds";
import { CardSpotlight } from "@/components/CardSpotlight";
import { CardSetBox } from "@/components/card/CardSetBox";
import { getSetBoxes } from "@/lib/card-box-load";
import { AmazonAccessories } from "@/components/AmazonAccessories";
import { publicRead, routeRaw } from "@/lib/public-data/route";
import { BanNotice } from "@/components/BanNotice";
import type { Metadata } from "next";
import { notFoundMetadata } from "@/lib/not-found-metadata";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { CardImage } from "@/components/CardImage";
import { DomainBadge, RarityBadge, VariantBadge, OvernumberedBadge, PromoBadge, SignatureBadge, CrystalRoseBadge } from "@/components/Badge";
import { domainInfo, displayRarity, isUltimate, isOvernumbered, isSignature, isCrystalRose, normaliseCondition, isFallbackRetailer } from "@/lib/constants";
import { PriceWatchButton } from "@/components/PriceWatchButton";
import { BuyFollowUp } from "@/components/BuyFollowUp";
import { PriceDropAlertCta } from "@/components/PriceDropAlertCta";
import { cardHref } from "@/lib/card-url";
import { enabledProviders } from "@/lib/oauth";
import { ShareButton } from "@/components/ShareButton";
import { CardViewBeacon } from "@/components/CardViewBeacon";
import { clampText, formatMoney, normalizeSearch } from "@/lib/format";
import { effectiveShippingCents, shippingPolicyUrl } from "@/lib/retailers";
import { affiliateUrl, ebayLabel, ebaySearchUrl, riftboundEbayQuery } from "@/lib/affiliate";
import { cardCredentials, cardDisplayName, cardSearchName, shortCardName, isOversizedPromo } from "@/lib/card-name";
import { singleCardTotal, cardTitle, cardMetaDescription } from "@/lib/card-seo";
import { aliasesForSlug } from "@/lib/content/card-aliases";
import { CardTile } from "@/components/CardTile";
import { cardTileSelect, trimTileArtFallback } from "@/lib/cards";
import { PageStage } from "@/components/PageStage";
import { cardImageSrc } from "@/lib/card-image-url";
import { AdSlot } from "@/components/AdSlot";
import { COUNTRIES, COUNTRY_LIST, DEFAULT_COUNTRY, priceField, type Country } from "@/lib/country";
import { cardAnswer } from "@/lib/card-answer";
import { setByCode, hasSetHub, isPreorderSetCode } from "@/lib/constants";
import { preordersHrefForSet, releaseDateLabel, spoilersHrefForSet } from "@/lib/release-calendar";
import { REVEAL_KIND_LABEL, isOfficialKind, legacyRevealFor, revealDayLabel } from "@/lib/reveals/legacy";
import { domainSlug } from "@/lib/domains";
import { SITE_URL } from "@/lib/site";
import { PriceHistoryChart } from "@/components/PriceHistoryChart";
import { getPriceHistory } from "@/lib/price-history";
import { CardConversionCta } from "@/components/CardConversionCta";
import { RecentlyViewedRail } from "@/components/home/RecentlyViewedRail";
import { fetchRowsFor } from "@/lib/fetchtcg";
import { CardPriceMetrics, CardPriceComparison, type EbaySearchMap } from "@/components/CardMarketSection";
import { CardMarketsTable } from "@/components/CardMarketsTable";
import { EbayCardPanel } from "@/components/EbayCardPanel";
import { CardStickyBuyBar, CardTopBuy } from "@/components/CardMobileBuy";
import { ReleaseAlertSignup } from "@/components/ReleaseAlertSignup";
import { decksUsingCard } from "@/lib/published-decks-server";
import { RADIANCE_SET_CODE } from "@/lib/sets/radiance";
import { EbayPanelIntro } from "@/components/EbayPanelIntro";
import { EbayBuyCta } from "@/components/EbayBuyCta";
import { computeMarket, packedStoreUrl, type MarketRow } from "@/lib/market-rows";
import { compareMarkets, marketPriceListSentence, marketSpreadSentence } from "@/lib/market-comparison";
import { KeywordText } from "@/components/KeywordTooltip";
import { championForCardName, championCardWhere } from "@/lib/champions";
import { getCanonicalTwin } from "@/lib/card-duplicates";
import { getCardPriceState } from "@/lib/card-price-state";
import { typeFacetBySlug, rarityFacetBySlug } from "@/lib/facets";
import { pageAlternates, pageOpenGraph } from "@/lib/seo";
import {
  buildCardNarrative,
  cheapestDelivered,
  confirmedFoilPair,
  editionLabel,
  printingKind,
  printingFieldsFrom,
  printingLabel,
  tidy,
  PRINTING_DISPLAY,
  type NarrativeMarket,
} from "@/lib/content/card-narrative";
import { guidesForCard } from "@/lib/content/related-guides";
import { RelatedGuides } from "@/components/RelatedGuides";
import { cardWhereParam } from "@/lib/card-slug-renames";
import { featuredListingFor } from "@/lib/featured-listings";
import { CardSignupPrompt } from "@/components/CardSignupPrompt";
import { FeaturedListingBox } from "@/components/FeaturedListingBox";
import { getRiftboundStocksLinks, rbsCardUrl } from "@/lib/riftboundstocks";
import { regionalPrinting } from "@/lib/regional-printings";
import { cardHeadlineLastKnown, lastKnownDayLabel } from "@/lib/last-known-price";

// The comparison's ordering in one line, beside the link to /methodology#ordering
// that explains it: item price first, postage only where the store states it
// (lib/market-rows.ts computeMarket).
const HOW_WE_COMPARE = "eBay and TCGplayer first (paid links), then stores cheapest first by item price, with the delivered total where the store publishes its postage.";

// ONE COPY PER CARD, KEPT BY VERCEL'S CDN (2026-10-17, DECISIONS.md "Card pages
// leave ISR for the CDN"). No cookie/header reads anywhere in this route's tree
// (tests/card-cdn.test.ts walks it): the page is rendered on the AU baseline and
// one CDN copy serves every visitor and crawler. The market-dependent UI
// (metrics, store list, eBay fallback) ships ALL markets' rows to a client
// component that localises after hydration, so switching country never needs a
// server render. Googlebot still gets fast cached 200s, which is what fixed GSC's
// "Discovered – currently not indexed" backlog.
//
// Rendered per request (force-dynamic) and kept by the CDN for a day plus a day
// of stale-while-revalidate (next.config.js, CARD_CDN_CACHE), never ISR: a card
// page is ~550 KB of HTML + RSC, ~70 ISR write units (billed per 8 KB) every
// time it was written, and every release emptied the ISR cache, so each visited
// card was written again every day. A CDN copy costs nothing to keep and a
// render about a twentieth of a write. In PUBLIC_DATA_MODE=files the data only
// changes with a release, and a release empties the CDN too.
//
// NOTHING IS PRERENDERED AT BUILD (it used to prewarm the 200 most-searched
// cards: ~200 full renders against both Neon projects on every deploy, thrown
// away by the same deploy's cache clear; DECISIONS.md, 2026-09-11).
export const dynamic = "force-dynamic";

// Accept either the slug ("vayne-hunter-sfd-223-221") or the legacy cuid.
// Renamed slugs resolve too (lib/card-slug-renames.ts).
const whereParam = cardWhereParam;

// The market the cached page is rendered on. Metadata MUST agree with it: the
// snippet previously quoted the AU column + AU store count while the page body
// rendered DEFAULT_COUNTRY, so the promised price and the visible price could be
// from two different countries.
const BASELINE_CURRENCY = COUNTRIES[DEFAULT_COUNTRY].currency;
const fmtBaselineMoney = (cents: number) => formatMoney(cents, BASELINE_CURRENCY);

// clampText (trim printed card text down to something that survives a ~160-char
// meta description without cutting mid-word) now lives in lib/format.ts — shared
// with the blog post metadata template, which needed the identical rule.

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const card = await prisma.card.findFirst({
    where: whereParam(params.id),
    select: {
      id: true,
      slug: true, name: true, setName: true, setCode: true, collectorNumber: true,
      variant: true, isPromo: true, rarity: true, type: true, domain: true,
      description: true,
      // Read only to name a metal card's printing (lib/metal-cards.ts).
      tags: true,
      [priceField(DEFAULT_COUNTRY)]: true,
      // Live in-stock retailer keys FOR THE BASELINE MARKET — a real number in the
      // snippet is the CTR lever this vertical runs on. Rows are unique per
      // [retailer, condition, isFoil], so count DISTINCT retailers or one store's
      // NM + foil listings would read as "2 stores".
      retailerPrices: { where: { country: DEFAULT_COUNTRY, inStock: true }, select: { retailer: true, priceCents: true, shippingCents: true } },
    } as Record<string, unknown>,
  }) as (Record<string, unknown> & {
    id: string;
    slug: string | null; name: string; setName: string; setCode: string; collectorNumber: string;
    variant: string | null; isPromo: boolean; rarity: string; type: string; domain: string;
    description: string | null;
    tags: string | null;
    retailerPrices: { retailer: string; priceCents: number; shippingCents: number | null }[];
  }) | null;
  if (!card) return notFoundMetadata("Card");

  const lowestCents = card[priceField(DEFAULT_COUNTRY)] as number | null;

  // The display name carries the printing credentials (Promo/Alt Art/Signature…)
  // so variant printings that share a name + number stop emitting byte-identical
  // titles — duplicate-looking clusters are exactly what Google leaves unindexed.
  const displayName = cardDisplayName(card.name, card);
  // Reference rows are not stores. This became reachable on 2026-09-23 when the
  // US — the baseline market this counts — gained its first one
  // (TCGPLAYER_MARKET_RETAILER); without the filter every TCGplayer-priced card's
  // snippet would have claimed one more store than it has.
  const stores = new Set(card.retailerPrices.filter((r) => !isFallbackRetailer(r.retailer)).map((r) => r.retailer)).size;
  const hasPrice = lowestCents != null && stores > 0;

  // TITLE — card name FIRST (the actual query is "<card name> riftbound"), then
  // "Price" right after the name ONLY when we genuinely have one to show, then
  // the identifiers that disambiguate printings — set NAME *and* CODE, not code
  // alone, so "riftbound origins jinx price" (a set-name-shaped query) has a
  // literal match to land on, not just "riftbound OGN jinx".
  //
  // "Price" still never leads when hasPrice is false: promising a price on a
  // page that renders "—" is what earns a pogo-stick back to the SERP and
  // suppresses the whole cluster's CTR (see the no-price branch below, which
  // keeps the same "Card Text" framing the site already validated).
  //
  // Built longest-first and stepped down so the card name + "Riftbound" + set id
  // always survive Google's ~60-char truncation on even the longest legend names.
  //
  // Candidates are checked WITH " | RiftCompare" appended (matching
  // sets/[set]/page.tsx's pattern exactly) and the result is wrapped in
  // `{ absolute }` below, so the root layout's title.template never appends its
  // own " — RiftCompare" on top. The previous version checked each candidate's
  // bare length against 62 and returned a plain string — the template silently
  // added 14 more characters afterward, so the guard was sizing every candidate
  // 14 characters short of what actually rendered. Bing flagged 397 pages as
  // "Title too long" for exactly this: simulated against the real card corpus,
  // 87.5% of rendered titles landed over 65 chars, and this template alone (the
  // site's highest-volume, ~1,400 pages) was more than enough to explain it.
  const identCode = `${card.setCode} ${card.collectorNumber}`;
  // Every candidate keeps `identCode` (which carries collectorNumber) — the ONLY
  // field that disambiguates two distinct printings sharing the same
  // displayName + setCode (e.g. an NN1 promo vs. a 042b/298 promo of the same
  // card). A prior version's final fallback dropped it down to bare setCode,
  // so two such printings could render byte-identical <title>s — a real
  // duplicate-title collision Google flagged on two Calm Rune (Promo) pages.
  // Longest candidate carries the set NAME too (Origins, not just OGN); the
  // shorter steps drop the name before ever dropping identCode.
  //
  // THE LADDER ITSELF NOW LIVES IN lib/card-seo.ts, unchanged for base cards but
  // with extra rungs for special printings — every candidate here overflowed for
  // a Signature, so the `??` fallthrough shipped an 82-character title and the
  // word Google truncated was "Riftbound". See cardTitle()'s own comment.
  const metaPrintingKind = printingKind(printingFieldsFrom(card));
  const aliases = aliasesForSlug(card.slug);
  const title = cardTitle({
    name: card.name,
    displayName,
    setName: card.setName,
    identCode,
    hasPrice,
    kind: metaPrintingKind,
    type: card.type,
    // The same credentials cardDisplayName() baked into the parenthetical. The
    // shortened title rungs re-add them space-joined rather than dropping them —
    // see CardTitleInput.credentials for why that is not optional.
    credentials: cardCredentials(card),
    // "Teemo Metal Prize Wall", not "Teemo Promo": the metal printings' own word.
    printingWord: metalKindOf(card.tags) ? `Metal ${metalKindOf(card.tags)}` : card.isPromo && isOversizedPromo(card.tags) ? "Oversized Promo" : undefined,
  });

  // DESCRIPTION — lead with what the card DOES (the informational half of the
  // intent), then the commercial half. Degrades in three steps so a card with no
  // printed text and no price still gets a unique, non-boilerplate sentence.
  // 70, not 90. The description now leads with statBit ("Calm legend · Rare"),
  // which costs about twenty characters, and Google renders roughly 155-160
  // before it truncates. Paying for the new words out of the rules-text tail
  // keeps the snippet the same length: what the card IS survives the cut, and
  // what gets clipped is the back half of a sentence that is printed in full,
  // twice, further down the page.
  const textBit = card.description ? clampText(card.description, 70) : null;
  const statBit = `${card.domain} ${card.type.toLowerCase()} · ${card.rarity}`;
  // Unpriced: a revealed-but-unreleased card has nothing to compare YET, and
  // "compare live prices" on it was a promise the page could not keep — say
  // what it is and when prices arrive. Otherwise all six markets, not the four
  // this listed before CA and EU launched.
  const unreleasedOn = isPreorderSetCode(card.setCode) ? releaseDateLabel(setByCode(card.setCode)?.releasedOn) : null;
  const priceBit = hasPrice
    ? `Live prices from ${fmtBaselineMoney(lowestCents!)} across ${stores} ${stores === 1 ? "store" : "stores"}, updated daily.`
    : unreleasedOn
      ? `Revealed for Riftbound ${card.setName}; live prices from ${unreleasedOn}.`
      : `Compare live prices across US, UK, EU, AU, CA & SG stores, updated daily.`;
  // WHICH PRINTING THIS IS, in words rather than only in a collector number.
  //
  // 234 card pages — 17% of the template — were flagged as near-duplicate
  // descriptions of each other (GROWTH-AUDIT.md § 4). They are different
  // printings of the SAME card, and in the no-rules-text branch the only things
  // separating them were the collector number and the price. Both are digits,
  // and a near-duplicate detector — like Google's own clustering — discounts
  // digits, so two printings read as one sentence:
  //
  //   Lee Sin, Centered (Showcase) — Body unit · Showcase from Riftbound Origins (151a/298). Live prices from …
  //   Lee Sin, Centered (Showcase, Promo) — Body unit · Showcase from Riftbound Origins (151/298). Live prices from …
  //
  // PRINTING_PROSE is the same source the page's own "Printing" cell and its
  // About narrative read, so the description cannot claim a printing the body
  // contradicts. Base printings get nothing added — there is no distinguishing
  // fact to state, and padding one in would be the fabrication this avoids.
  //
  // TWO BUGS FIXED HERE (see cardMetaDescription): the printing phrase used to
  // be emitted ONLY in the no-rules-text branch, so every card with stored
  // rules text never named its printing in words (Vendetta alone until
  // scripts/backfill-card-text.ts, which fills Origins, Proving Grounds,
  // Spiritforged and Unleashed; nearly every card after it); and `printingKind`
  // was handed the raw `card`, whose metadata query selects nothing that
  // Signature/Overnumbered/Crystal Rose are derived from, so it answered "base"
  // for all three. printingFieldsFrom() is now the single derivation.
  // Use only real, in-stock US offers already selected above. No extra query.
  const total = hasPrice && DEFAULT_COUNTRY === "US" && lowestCents! < 100
    ? singleCardTotal(lowestCents!, card.retailerPrices.filter((r) => !isFallbackRetailer(r.retailer))
        .map((r) => ({ priceCents: r.priceCents, shippingCents: effectiveShippingCents(r.shippingCents) })))
    : null;
  const description = cardMetaDescription({
    displayName,
    identCode,
    setName: card.setName,
    collectorNumber: card.collectorNumber,
    kind: metaPrintingKind,
    textBit,
    statBit,
    priceBit,
    aliases,
    ...(hasPrice
      ? { priceLead: { from: fmtBaselineMoney(lowestCents!), ...(total != null ? { withPostage: fmtBaselineMoney(total) } : {}), stores, facts: `${card.domain} ${card.rarity} ${card.type.toLowerCase()}` } }
      : {}),
  });

  // ── Index only what's worth indexing ─────────────────────────────────────
  // A card with no in-stock listing in ANY market and under a week of recorded
  // history has nothing to compare — the page is a name, a badge and an empty
  // table. About a tenth of the catalogue is in that state at any time, so a
  // reviewer sampling /card/* URLs lands on one roughly one visit in ten. That
  // is the "low-value content" finding, and de-indexing is the honest fix:
  // follow:true keeps the link graph intact, and the page stays fully crawlable
  // (never a robots.txt Disallow — Google has to be able to READ the noindex,
  // and the AdSense crawler has to be able to fetch every page regardless).
  //
  // Reversible without human intervention: the same query drives the sitemap,
  // so gaining one listing — or a seventh day of history — puts the page back
  // in the index on the next regeneration. See lib/card-price-state.ts.
  // ── …and index only ONE URL per printing ─────────────────────────────────
  // A past import left duplicate rows for three promo printings, each with a
  // numeric slug suffix. They are the same card in every field the title is
  // built from, so they emit byte-identical titles. The extras keep working and
  // stay crawlable; they just point their canonical at the original and drop out
  // of the index. Nothing is deleted or renamed. See lib/card-duplicates.ts.
  //
  // A DUPLICATE ROW IS NOW THE ONLY REASON A CARD PAGE EVER CARRIES NOINDEX.
  // This used to also await getCardPriceState() and noindex any card with no
  // live listing — see lib/card-price-state.ts's header for why that is gone.
  // Dropping it takes two database round-trips off every metadata render of the
  // site's highest-volume template, one of them against the history project.
  const twin = await getCanonicalTwin(card);
  const canonicalPath = `/card/${twin ? twin.slug ?? twin.id : card.slug ?? params.id}`;
  const noindex = twin != null;

  return {
    title: { absolute: title },
    description,
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
    // pageAlternates(), not a bare object: a hand-rolled `alternates` here
    // shallow-replaces the root's, which was silently dropping this route's
    // RSS/JSON-Feed auto-discovery links on every one of its ~1,000+ pages —
    // the site's single highest-volume template was hit by exactly the bug
    // this helper exists to fix (see lib/seo.ts's header comment), just
    // never migrated to use it. Machine-readable markdown for AI agents
    // (rel=alternate type=text/markdown) is preserved via `types`.
    alternates: pageAlternates(canonicalPath, {
      // Single cookie-switched URL is the global default for all four markets.
      languages: { "x-default": `${SITE_URL}${canonicalPath}` },
      types: { "text/markdown": `${SITE_URL}/llm${canonicalPath}` },
    }),
    // og:image + twitter:image are provided by the co-located opengraph-image.tsx
    // (a branded price card: art + name + lowest live price).
    // pageOpenGraph(), not a bare object: Next SHALLOW-merges metadata, so an
    // inline openGraph REPLACES the root's and silently drops whatever it does
    // not restate — here og:url, on all ~1,400 card pages. lib/seo.ts exists for
    // exactly this and already carries siteName and type. See GROWTH-AUDIT.md § 5.
    openGraph: pageOpenGraph({ title: `${title} | RiftCompare`, description, url: canonicalPath }),
    twitter: {
      card: "summary_large_image",
      title: `${title} | RiftCompare`,
      description,
    },
  };
}

export default async function CardPage({ params }: { params: { id: string } }) {
  const card = await prisma.card.findFirst({
    where: whereParam(params.id),
    // Explicit column list, not `include`: `include` returns EVERY scalar on Card,
    // and this page never reads most of them — externalId, nameNormalized,
    // imageHash, marketPriceCents, the six lowestPrice* columns, the view/search
    // counters or the timestamps. Select only what the page and its helpers
    // (CardImage, buildFaqs, printingKind/Label, cardDisplayName/SearchName,
    // getCardPriceState) actually render. description/flavorText/tags and the image
    // columns ARE used, so they stay.
    select: {
      id: true, slug: true, name: true,
      setCode: true, setName: true, collectorNumber: true,
      domain: true, type: true, rarity: true,
      variant: true, isOvernumbered: true, isPromo: true,
      // lib/regional-printings.ts keys on it: the "Korea exclusive" chip.
      externalId: true,
      orientation: true, energyCost: true, might: true, power: true,
      tags: true, description: true, flavorText: true,
      imageUrl: true, imageThumbUrl: true, blurDataUrl: true, artSeed: true,
      // ALL markets' listings — the client market section filters to the visitor's
      // country, so a market switch is instant and never re-renders the server page.
      // Select ONLY the columns MarketRow needs: this query returns the most rows
      // (every listing × all markets), so trimming columns is the biggest per-render
      // egress cut on the site's highest-volume page.
      retailerPrices: {
        orderBy: { priceCents: "asc" },
        select: {
          id: true, country: true, retailer: true, retailerName: true, priceCents: true,
          shippingCents: true, condition: true, isFoil: true, inStock: true, lastSeen: true, url: true,
        },
      },
    },
  });

  if (!card) notFound();
  // Consolidate to the canonical slug URL: a legacy/raw-cuid URL 308s to the slug so
  // link equity, analytics and the ISR cache aren't split across two live URLs for
  // the same card. (Only when a slug exists — un-backfilled cards still serve on id.)
  if (card.slug && params.id !== card.slug) permanentRedirect(`/card/${card.slug}`);

  const displayName = cardDisplayName(card.name, card);
  const regional = regionalPrinting(card.externalId);

  // Serialize + enrich rows for the client market section. Affiliate URLs and
  // shipping-policy lookups are server-only tables, so they're resolved here once
  // rather than shipping those libs to the browser.
  const rows: MarketRow[] = card.retailerPrices.map((p) => ({
    id: p.id,
    country: p.country,
    retailer: p.retailer,
    retailerName: p.retailerName,
    priceCents: p.priceCents,
    ship: effectiveShippingCents(p.shippingCents),
    condition: p.condition,
    isFoil: p.isFoil,
    inStock: p.inStock,
    lastSeen: p.lastSeen.toISOString(),
    buyHref: affiliateUrl(p.url, p.retailer, `${SITE_URL}/card/${card.slug ?? params.id}`),
    policyUrl: shippingPolicyUrl(p.retailer),
    storeUrl: p.url,
  })).map(({ storeUrl, ...r }) => {
    // Key left out (not undefined, which serializes as "$undefined") when rowStoreUrl() rebuilds it.
    const packed = packedStoreUrl(storeUrl as string, r.buyHref);
    return packed === undefined ? r : { ...r, storeUrl: packed };
  });

  // BASELINE view for the cached HTML — structured data, prose and FAQ. This is
  // the same market the SSR'd client components render before hydration, i.e.
  // DEFAULT_COUNTRY, whatever that currently is.
  //
  // It used to be called `au` and everything downstream assumed Australia:
  // figures were formatted with a hardcoded AUD formatter, the prose said "in
  // Australia" / "Australian stores", and the Product JSON-LD emitted
  // priceCurrency:"AUD". DEFAULT_COUNTRY was later changed to "US" and none of
  // that followed, so every card page was publishing US prices labelled as AUD —
  // including in structured data, where a figure that contradicts the visible
  // page is exactly what makes Google drop a Product rich result.
  //
  // `baseline` now carries its own market + currency (see MarketView), and every
  // consumer below reads them from it instead of assuming.
  const baseline = computeMarket(rows, DEFAULT_COUNTRY);
  const baselinePlace = COUNTRIES[baseline.market].place;
  const fmtBaseline = (cents: number) => formatMoney(cents, baseline.currency);
  // The answer line under the h1 (lib/card-answer.ts): store rows only, never eBay or Amazon, with the day it was read.
  const answerLine = cardAnswer(baseline, { name: `${displayName} (${card.setCode} ${card.collectorNumber})` });

  // Every market's cheapest local price, on one scale. `rows` already carries all
  // six markets (no country filter server-side), so this is free — the same
  // computeMarket() calls the client re-runs after hydration, just done once here
  // at the baseline currency for the ISR-cached HTML.
  //
  // Computed SERVER-side purely so it can reach the FAQPage JSON-LD below. The
  // visible table (CardMarketsTable) does its own client-side pass against the
  // visitor's real currency; this one exists because structured data is emitted
  // from the server render, and a card's price in five named currencies is
  // exactly the fact an AI answer engine should be able to lift from this page.
  const marketCmp = compareMarkets(rows, baseline.currency);

  // eBay fallback search per market, precomputed (affiliate tagging is server-side).
  // Built for EVERY market and shown by the client section whenever that market has
  // no live eBay row — whether we couldn't check eBay this cycle (quota) or eBay
  // genuinely had nothing at last check, a zero-listing market must never be a dead
  // end.
  //
  // Domain/label come from lib/affiliate.ts, not a local copy — this map used to
  // hand-list AU/US/UK/SG only, silently omitting CA from this fallback (a
  // Canadian visitor got no eBay search offer at all here, unlike every other
  // market). Iterating COUNTRY_LIST instead of a hand-kept object literal means
  // a future market can't be missed the same way twice.
  // Special printings (Signature/Overnumbered/Alt Art/Showcase/Promo) need their
  // credentials IN the search query — searching just the base name only ever
  // surfaces the base card's listings, which is useless for the printing this
  // page is actually about.
  //
  // Except before release (2026-09-26, "Pushing eBay clicks" in DECISIONS.md):
  // a card from an unreleased set searches its plain name, as QuickView and the
  // eBay panel below do — eBay ANDs every keyword, so our printing words would
  // otherwise have to appear in a pre-order seller's title too. The shared
  // riftboundEbayQuery puts "Riftbound" in exactly once and drops the comma
  // champion names carry.
  const ebaySearchTerm = riftboundEbayQuery(
    isPreorderSetCode(card.setCode) ? card.name : cardSearchName(card.name, card),
  );
  const ebaySearch: EbaySearchMap = Object.fromEntries(
    COUNTRY_LIST.map((c) => [
      c.code,
      {
        url: ebaySearchUrl(c.code, ebaySearchTerm, "card-fallback"),
        label: ebayLabel(c.code),
      },
    ])
  );

  // Fetch TCG's own listing of this printing (AU only, lib/fetchtcg.ts): null without the build-time file.
  const fetchRows = fetchRowsFor(card);

  // Structured data so Google can show a rich price snippet ("$X, N stores").
  // Google requires a Product to carry "offers", "review", or "aggregateRating";
  // a Product without any of these is a critical Search Console error. So we only
  // emit the Product markup when we actually have priced, in-stock offers to back
  // it — unpriced cards simply omit it rather than emit an invalid empty Product.
  //
  // priceValidUntil = now + 1 day: store prices refresh on the daily import, so
  // each snapshot is honest until the next pass overwrites it.
  const priceValidUntil = new Date(Date.now() + 86400e3).toISOString().slice(0, 10);
  const hasStoreOffers = baseline.prices.length > 0 && baseline.lowest != null;
  // Hoisted above the JSON-LD: the AggregateOffer needs a landing URL
  // (offers.url is recommended).
  const setInfoForLd = setByCode(card.setCode);
  const cardUrl = `/card/${card.slug ?? params.id}`;
  const cardAbsUrl = `${SITE_URL}${cardUrl}`;

  const offersLd = [
    ...(hasStoreOffers
      ? [{
          "@type": "AggregateOffer",
          // From the view itself — NEVER hardcoded. This line said "AUD" while
          // the figures below were DEFAULT_COUNTRY's (US/USD), publishing a
          // currency that contradicted the visible page on every card.
          priceCurrency: baseline.currency,
          lowPrice: (baseline.lowest! / 100).toFixed(2),
          highPrice: (baseline.prices[baseline.prices.length - 1].priceCents / 100).toFixed(2),
          offerCount: baseline.prices.length,
          availability: "https://schema.org/InStock",
          url: cardAbsUrl,
          priceValidUntil,
        }]
      : []),
    // No per-store Offer nodes (2026-11-04, "Rift card pages are Product
    // snippets, not Merchant listings" in DECISIONS.md): one Offer per retailer
    // with a seller and a price made Google read every priced card page as a
    // merchant listing, which this site is not, and then reject the
    // AggregateOffer beside them ("Invalid object type for field offers", 431
    // pages) and warn about return policy, shipping and delivery time for
    // stores we don't speak for. The visible table still carries every
    // delivered price; the markup now says only what a comparison page can:
    // the range, the count and the currency.
  ];
  // THE printing this page is, resolved once and shared by the "Printing" cell,
  // the About narrative, the FAQ, the structured data and — since
  // printingFieldsFrom() replaced the hand-built object here — generateMetadata,
  // so all of them name it identically. See that helper's own comment for the
  // bug this closes.
  //
  // Resolved HERE, above the JSON-LD, rather than beside the "other printings"
  // query further down: it depends on nothing but `card`, and the Product and
  // BreadcrumbList blocks below now state the printing too. Computing it after
  // them was why the markup couldn't.
  const thisPrinting = printingFieldsFrom(card);
  const thisIsSignature = thisPrinting.isSignature!;
  const thisIsOvernumbered = thisPrinting.isOvernumbered!;
  const thisIsCrystalRose = thisPrinting.isCrystalRose!;
  const thisPrintingKind = printingKind(thisPrinting);
  const thisEdition = editionLabel({ ...thisPrinting, rarity: card.rarity });
  // Community nicknames for this exact printing. Almost always empty.
  const cardAliases = aliasesForSlug(card.slug);
  // The other names this one product is genuinely called: the space-joined
  // credential form people paste into a marketplace search ("Shen, Eye of
  // Twilight Showcase Signature"), the short query form ("Shen Signature"), and
  // any community nickname. All three are real references to THIS printing, which
  // is exactly what schema.org/alternateName is for — it is not a keyword slot,
  // so nothing is added that a person would not use to mean this card.
  const productAlternateNames = Array.from(
    new Set(
      [
        cardSearchName(card.name, card),
        ...(thisPrintingKind !== "base" && shortCardName(card.name) !== card.name
          ? [`${shortCardName(card.name)} ${PRINTING_DISPLAY[thisPrintingKind]}`]
          : []),
        ...cardAliases,
      ].filter((n) => n && n !== displayName)
    )
  );

  // Product is emitted ONLY when real offers exist. That is deliberate and stays:
  // Google treats a Product carrying none of offers/review/aggregateRating as a
  // critical error, so a card with no live listing is better off with no Product
  // markup than with an invalid one or a zero-filled price.
  //
  // (This is also why only a minority of the catalogue currently validates as
  // Product in Search Console — it tracks how many cards have an in-stock listing
  // in the BASELINE market, not how many pages carry correct markup. The fix for
  // that number is price coverage, not more schema.)
  //
  // Fields below are the ones Google reads for a Product snippet (never a
  // merchant listing: see offersLd above): sku/productID make the printing uniquely addressable (collector number is
  // stable per printing), brand identifies the game, and description now carries
  // the card's REAL printed text rather than a templated sentence — matching the
  // visible page, which is what validation cross-checks.
  const jsonLd = offersLd.length
    ? {
        "@context": "https://schema.org",
        "@type": "Product",
        // Addressable node + edges back to the site-level graph declared once in
        // app/layout.tsx. Without them the site's highest-value page type is an
        // island and the Organization/WebSite entity signals don't reach it.
        "@id": `${cardAbsUrl}#product`,
        mainEntityOfPage: cardAbsUrl,
        name: displayName,
        ...(productAlternateNames.length ? { alternateName: productAlternateNames } : {}),
        category: "Trading Card",
        sku: `${card.setCode}-${card.collectorNumber}`,
        productID: `${card.setCode}-${card.collectorNumber}`,
        brand: { "@type": "Brand", name: "Riftbound" },
        // TWO memberships, both true: the printing belongs to its set, and the
        // page belongs to the site graph declared in app/layout.tsx. schema.org
        // allows isPartOf to take a list, so neither edge has to be dropped.
        isPartOf: [
          { "@type": "CreativeWorkSeries", name: `Riftbound ${card.setName}` },
          { "@id": `${SITE_URL}/#website` },
        ],
        description: card.description
          ? `${clampText(card.description, 300)} — ${displayName}, Riftbound ${card.setName} (${card.setCode}) ${card.collectorNumber}.`
          : `${displayName} — ${card.domain} ${card.type.toLowerCase()}, ${card.rarity}. Riftbound ${card.setName} (${card.setCode}) ${card.collectorNumber}.`,
        ...(cardImageSrc(card, { full: true, absolute: true }) ? { image: cardImageSrc(card, { full: true, absolute: true }) } : {}),
        additionalProperty: [
          { "@type": "PropertyValue", name: "Set", value: card.setName },
          { "@type": "PropertyValue", name: "Collector number", value: card.collectorNumber },
          { "@type": "PropertyValue", name: "Rarity", value: card.rarity },
          // Always emitted, "Base" included: rarity and printing are independent
          // (a Showcase card at a base collector number is a base printing), so
          // stating the printing is the only way the markup distinguishes two
          // rows that share a name, a set and a rarity.
          { "@type": "PropertyValue", name: "Printing", value: PRINTING_DISPLAY[thisPrintingKind] },
          { "@type": "PropertyValue", name: "Domain", value: card.domain },
          { "@type": "PropertyValue", name: "Type", value: card.type },
          ...(card.energyCost != null ? [{ "@type": "PropertyValue", name: "Energy", value: String(card.energyCost) }] : []),
          ...(card.might != null ? [{ "@type": "PropertyValue", name: "Might", value: String(card.might) }] : []),
          // Power is Might's counterpart on the card types that have no Might, and
          // it was the one attribute the visible page rendered (CardPriceMetrics)
          // while the markup did not.
          ...(card.power != null ? [{ "@type": "PropertyValue", name: "Power", value: String(card.power) }] : []),
        ],
        offers: offersLd.length === 1 ? offersLd[0] : offersLd,
      }
    : null;

  const tags = (card.tags ?? "").split(",").map((t) => t.trim()).filter(Boolean);

  // Breadcrumbs: real internal links (Home → Cards → Set → Card) plus matching
  // structured data. This deepens internal linking — the single biggest lever for
  // getting the long-tail card pages crawled and indexed — and earns breadcrumb
  // rich results in Google.
  const setInfo = setInfoForLd;
  // hasSetHub, not !comingSoon: a pre-release set with a real hub (Radiance)
  // gets its set crumb and set links like a released one.
  const setUrl = setInfo && hasSetHub(setInfo) ? `/sets/${setInfo.slug}` : "/browse";
  // The set crumb is DROPPED when the set has no page of its own — a collector
  // product like T1S is not in SETS, so `setUrl` falls back to /browse and the
  // trail would list the same URL twice under two different names. Two crumbs
  // pointing at one URL is a malformed trail; three honest levels beat four with
  // a duplicate in them. (Only visible now that these pages are indexed — while
  // they carried noindex nothing was reading this.)
  const hasSetPage = setUrl !== "/browse";
  // Pre-release links, each null once it retires on its own date rule (the
  // tracker on the street date, pre-orders on the pre-order rule) — so nothing
  // here names a set, and a released set's page renders exactly as before.
  const preview = isPreorderSetCode(card.setCode);
  const spoilersHref = spoilersHrefForSet(card.setCode);
  const revealEntry = legacyRevealFor(card.setCode, card.collectorNumber);
  const preordersHref = preordersHrefForSet(card.setCode);
  // cb1, "open the set" (lib/card-box-boot.ts, 2026-12-17): the card's set's booster box in every market, from the self-caching
  // sealed groups (no new query, no cookie or header).
  const setBoxes = await getSetBoxes(card.setCode);
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Cards", item: `${SITE_URL}/browse` },
      ...(hasSetPage
        ? [{ "@type": "ListItem", position: 3, name: card.setName, item: `${SITE_URL}${setUrl}` }]
        : []),
      // displayName, not card.name: every printing of a card shares `name`, so the
      // bare form gave four different URLs the same final crumb — a trail that
      // cannot tell the reader (or Google) which printing they are on.
      { "@type": "ListItem", position: hasSetPage ? 4 : 3, name: displayName, item: `${SITE_URL}${cardUrl}` },
    ],
  };

  // Other printings of this exact card (promo / alt-art / Signature share the
  // name). Cross-links the variant cluster so each printing has distinct inbound
  // anchors + copy — near-duplicate clusters with no differentiation are a classic
  // "Discovered/Crawled – currently not indexed" cause.
  const printings = await prisma.card.findMany({
    where: { name: card.name, id: { not: card.id } },
    orderBy: [{ setCode: "asc" }, { collectorNumber: "asc" }],
    select: cardTileSelect(DEFAULT_COUNTRY),
  });

  // If this IS a special printing, the real tracked price of its plain base
  // sibling — used ONLY for the "is the premium printing worth it?" FAQ below.
  // Never asserted without both a real base sibling AND a real price on both
  // sides to compare. (The printing flags themselves moved up to the JSON-LD.)
  const basePrinting = printings.find(
    (p) => p.variant == null && !p.isPromo && p.rarity !== "Showcase" && !isOvernumbered(p.collectorNumber) && !isSignature(p.collectorNumber)
  );
  const basePriceCents = basePrinting ? (basePrinting[priceField(DEFAULT_COUNTRY)] as number | null) : null;

  // Similar cards — more from the same set, same domain first. This is the single
  // biggest internal-linking lever: every long-tail card page links out to ~6
  // sibling card pages, which is what gets them crawled and indexed. Priced cards
  // first (more useful, and they're the ones people search). Falls back to other
  // cards in the set when a domain is thin, so the row is never near-empty.
  // 6, not 12 (2026-09-25): each tile is ~2.6 KB of HTML plus its props in the
  // RSC payload, and every one is re-written on each ISR regeneration. Six
  // siblings plus the cheaper/champion/printing rails still link out to ~20 cards.
  const SIMILAR_TAKE = 6;
  const similarSelect = cardTileSelect(DEFAULT_COUNTRY);
  const similarOrder = [
    { lowestPriceCents: { sort: "desc" as const, nulls: "last" as const } },
    { collectorNumber: "asc" as const },
  ];
  const sameDomain = await prisma.card.findMany({
    where: { setCode: card.setCode, domain: card.domain, id: { not: card.id } },
    orderBy: similarOrder,
    take: SIMILAR_TAKE,
    select: similarSelect,
  });
  let similar = sameDomain;
  if (similar.length < SIMILAR_TAKE) {
    const seen = new Set(similar.map((c) => c.id));
    const fill = await prisma.card.findMany({
      where: { setCode: card.setCode, id: { notIn: [card.id, ...seen] } },
      orderBy: similarOrder,
      take: SIMILAR_TAKE - similar.length,
      select: similarSelect,
    });
    similar = [...similar, ...fill];
  }
  const similarHeading =
    card.domain === "Colorless"
      ? `More cards from ${card.setName}`
      : `More ${card.domain} cards from ${card.setName}`;

  // Cheaper alternatives — same set, same domain AND same type (so a unit is
  // never offered as an "alternative" to a spell), strictly priced below this
  // card's own baseline. Gated on `baseline.lowest != null` below so the section
  // never renders for an unpriced card — it would otherwise have to compare
  // against nothing. Deliberately NOT worded as "functional alternative": rules
  // similarity is a claim about gameplay this data cannot support (see
  // lib/content/card-narrative.ts's convention of asserting only what a figure
  // actually proves), so the heading says exactly what the query guarantees —
  // cheaper, same set, same domain, same card type.
  const cheaperAlternatives =
    baseline.lowest != null
      ? await prisma.card.findMany({
          where: {
            setCode: card.setCode,
            domain: card.domain,
            type: card.type,
            id: { not: card.id },
            [priceField(DEFAULT_COUNTRY)]: { lt: baseline.lowest, not: null },
          },
          orderBy: [{ [priceField(DEFAULT_COUNTRY)]: { sort: "desc" as const, nulls: "last" as const } }],
          take: 6,
          select: cardTileSelect(DEFAULT_COUNTRY),
        })
      : [];

  // "More {Champion} cards" — cross-SET topical cluster (e.g. every Jinx card across
  // Origins/Unleashed/Spiritforged). The champion is the name before the comma
  // ("Jinx, Loose Cannon" → "Jinx"); only Legend/unit cards are named that way, so
  // spells/runes (no comma) simply skip this module. One extra query, champion cards
  // only. Excludes this card's own other printings (same full name).
  // Resolved through the curated champion allowlist rather than the raw
  // split(","), so "Allay, Eager Admirer" (a creature, not a champion) links
  // nowhere instead of to a fabricated hub, and the Yi / Master Yi / Master
  // three-way name split collapses to one champion — see lib/champions.ts.
  const championEntry = championForCardName(card.name);
  const champion = championEntry?.name ?? null;
  // Sister-site link map (lib/riftboundstocks.ts) — started here so its
  // once-a-day fetch overlaps the queries below; never rejects.
  const rbsLinks = getRiftboundStocksLinks();
  // "Decks using this card" (2026-09-26): up to six published decks, one small
  // indexed query at ISR render time.
  const decksWithCard = await decksUsingCard(card.id);

  const championCards = championEntry
    ? await prisma.card.findMany({
        where: {
          AND: [championCardWhere(championEntry), { name: { not: card.name } }, { id: { not: card.id } }],
        },
        orderBy: [{ lowestPriceCents: { sort: "desc", nulls: "last" } }, { setCode: "asc" }],
        take: 6,
        select: cardTileSelect(DEFAULT_COUNTRY),
      })
    : [];

  // "Played in these decks" and "Often played with" used to be derived right
  // here from prisma/meta-decks.json. That file, and every page built on it,
  // were removed on 2026-09-12 (DECISIONS.md, "Meta decks: removed"): the lists
  // were hand-typed, stale and partly unresolvable, so both rails asserted
  // things the data could not back. Nothing on this page reads a decklist now.

  // AU price history (week-cached — see lib/price-history) reused here for the
  // genuine price-trend paragraph below. Same cache key as the chart's own fetch
  // (default take=60), so this never doubles the week's history read.
  const history = await getPriceHistory(card.id, DEFAULT_COUNTRY);
  // LAST KNOWN PRICE (2026-10-18, lib/last-known-price.ts): the newest day of
  // this same series, for the headline tile ONLY, and only while that tile would
  // read "—" and no market has the card in stock. Display-only by rule: it never
  // reaches the JSON-LD, the metadata, the FAQ, the narrative, the similar /
  // cheaper rails or anything that ranks (tests/last-known-price.test.ts).
  const lastKnown = cardHeadlineLastKnown(rows, DEFAULT_COUNTRY, history);
  const rbsHref = rbsCardUrl(await rbsLinks, card.slug);
  // The Radiance release alert (lib/release-alerts.ts) runs while the set is
  // still "coming soon" in SETS; the signup route refuses any other set.
  const featured = featuredListingFor(card.slug);
  const isRadianceCard = card.setCode === RADIANCE_SET_CODE && !!setByCode(card.setCode)?.comingSoon;

  // ── Editorial narrative ────────────────────────────────────────────────────
  // Built by lib/content/card-narrative.ts from this card's OWN market data:
  // cross-market spread, trajectory, stock depth, condition/foil economics,
  // variant premium, set position, playability. Every observation is emitted
  // only when the data supports it, and the sentence FORMS branch on data
  // conditions — so a single-seller card and a nine-seller card get genuinely
  // different paragraphs, not the same one with numbers swapped.
  //
  // This replaces a fixed sentence skeleton ("X is a common unit card from
  // Origins (OGN)… It belongs to the Fury domain") that produced ~1,400
  // near-identical pages, which is the scaled-content-abuse shape.
  const marketFor = (country: Country): NarrativeMarket => {
    const view = computeMarket(rows, country);
    const inStock = view.prices;
    // normaliseCondition is the ONE mapping from four incompatible marketplace
    // condition vocabularies (Shopify variant titles, eBay's raw-card scale,
    // TCGplayer/Cardmarket's blanket "NM") onto our five grades — used here
    // instead of a page-local regex so this split can't silently drift from
    // what the price table itself labels as NM (see CardMarketSection.tsx).
    // A row whose condition genuinely can't be classified lands in NEITHER
    // bucket, same as before — the narrative should not guess.
    const nm = inStock.filter((p) => normaliseCondition(p.condition) === "NM");
    const played = inStock.filter((p) => {
      const g = normaliseCondition(p.condition);
      return g != null && g !== "NM";
    });
    const min = (xs: { priceCents: number }[]) =>
      xs.length ? Math.min(...xs.map((x) => x.priceCents)) : null;
    return {
      country,
      place: COUNTRIES[country].place,
      currency: view.currency,
      lowestCents: view.lowest,
      // Delivered only when the cheapest listing's postage is known, and the
      // foil comparison only across listings confirmed to be this printing —
      // see cheapestDelivered / confirmedFoilPair.
      lowestDeliveredCents: cheapestDelivered(inStock),
      secondCents: inStock[1]?.priceCents ?? null,
      storeCount: view.storeCount,
      listingCount: inStock.length,
      ...confirmedFoilPair(inStock),
      cheapestNearMintCents: min(nm),
      cheapestPlayedCents: min(played),
    };
  };

  // Where this card sits in its set's price distribution — THREE NUMBERS, so
  // three numbers is what crosses the wire.
  //
  // It was a findMany over every priced card in the set, sorted and reduced HERE,
  // to produce a count, a count-below and a median. Measured on RM8 over a
  // 15-minute delta (scripts/audit-egress.ts --sample=15) it was the #1 shape by
  // rows returned, six times clear of the next:
  //
  //   SELECT "Card"."id", "Card"."lowestPriceCentsUs" FROM "Card"
  //   WHERE "setCode" = $1 AND "lowestPriceCentsUs" IS NOT NULL
  //   820 calls · 267,596 rows · 326.3 rows/call
  //
  // 326 rows to produce three numbers, and Prisma adds the `id` to the projection,
  // so both columns fetched were discarded immediately.
  //
  // ON THE CALL VOLUME, HONESTLY: 820 calls in 15 minutes was first extrapolated
  // to ~79,000 renders a day. That was wrong. A deploy was pushed two minutes
  // before that sample opened, and a Vercel build PRERENDERS 200 card pages via
  // generateStaticParams — against this same database, and invisible to Vercel's
  // function-invocation metrics. The window measured a build, not a day of
  // traffic. Vercel Observability for the same 24h: 1.8K function invocations,
  // ~3.5K ISR writes over 982 unique paths.
  //
  // The rewrite stands regardless — 326 rows to one row is right at any volume,
  // and a build pays it 200 times per deploy — but the "most expensive query on
  // the site" framing did not survive checking. See the sampling note in
  // scripts/audit-egress.ts.
  //
  // array_agg(...)[floor(n/2) + 1] is the EXACT equivalent of the old
  // `sorted[Math.floor(sorted.length / 2)]` — deliberately not percentile_cont,
  // which interpolates between the two middle values, or percentile_disc, which
  // takes the lower one on an even count. The published number must not shift
  // because the reduction moved.
  //
  // Fails OPEN (null → no set context → the narrative omits that sentence), the
  // same as the .catch(() => []) it replaces.
  // Prisma.raw does no escaping, so the identifier is re-checked against the
  // closed set priceField() can return before it is spliced in. It is typed
  // PriceField and cannot be user input today; this is here so that stays true
  // if the column ever becomes a parameter.
  const priceCol = priceField(DEFAULT_COUNTRY);
  if (!/^lowestPriceCents(Us|Uk|Sg|Ca)?$/.test(priceCol)) throw new Error(`bad price column: ${priceCol}`);
  // From the public data files when PUBLIC_DATA_MODE says so (routeRaw): the
  // same three numbers, computed from the set's priced cards in memory.
  const setStats = await routeRaw(
    () => {
      const prices = publicRead<Record<string, number>[]>("Card", "findMany", {
        where: { setCode: card.setCode, [priceCol]: { not: null } },
        orderBy: { [priceCol]: "asc" },
        select: { [priceCol]: true },
      }).map((r) => r[priceCol]);
      if (!prices.length) return null;
      return {
        priced: BigInt(prices.length),
        cheaper: BigInt(prices.filter((p) => p < (baseline.lowest ?? -1)).length),
        median: prices[Math.floor(prices.length / 2)],
      };
    },
    () =>
      prisma.$queryRaw<{ priced: bigint; cheaper: bigint; median: number | null }[]>`
          SELECT COUNT(*) AS priced,
                 COUNT(*) FILTER (WHERE ${Prisma.raw(`"${priceCol}"`)} < ${baseline.lowest ?? -1}) AS cheaper,
                 (array_agg(${Prisma.raw(`"${priceCol}"`)} ORDER BY ${Prisma.raw(`"${priceCol}"`)}))[
                   (COUNT(*) / 2)::int + 1
                 ] AS median
          FROM "Card"
          WHERE "setCode" = ${card.setCode} AND ${Prisma.raw(`"${priceCol}"`)} IS NOT NULL
        `
        .then((rows) => rows[0] ?? null),
  ).catch(() => null);
  const setContext =
    setStats && Number(setStats.priced) > 0 && setStats.median != null && baseline.lowest != null
      ? {
          pricedInSet: Number(setStats.priced),
          cheaperThan: Number(setStats.cheaper),
          setMedianCents: setStats.median,
        }
      : null;

  const about = buildCardNarrative({
    name: card.name,
    displayName,
    setName: card.setName,
    setCode: card.setCode,
    collectorNumber: card.collectorNumber,
    rarity: card.rarity,
    type: card.type,
    domain: card.domain,
    variant: card.variant,
    isPromo: card.isPromo,
    energyCost: card.energyCost,
    might: card.might,
    power: card.power,
    isSignature: thisIsSignature,
    isOvernumbered: thisIsOvernumbered,
    isCrystalRose: thisIsCrystalRose,
    baseline: marketFor(DEFAULT_COUNTRY),
    markets: COUNTRY_LIST.map((c) => marketFor(c.code)).filter((m) => m.storeCount > 0),
    history: { points: history.map((p) => ({ t: p.t, v: p.v })) },
    printings: printings.map((p) => ({
      // cardCredentials() is the canonical code→label mapping (lib/card-name.ts).
      // Deriving this by subtracting the name out of cardDisplayName() left the
      // parentheses behind, so the narrative read "The (Alt Art) print carries…".
      label: cardCredentials(p).join(" ").toLowerCase() || "base",
      priceCents: (p[priceField(DEFAULT_COUNTRY)] as number | null) ?? null,
      isBase:
        p.variant == null && !p.isPromo && p.rarity !== "Showcase" &&
        !isOvernumbered(p.collectorNumber) && !isSignature(p.collectorNumber),
    })),
    setContext,
  });

  // The same price-data test that drives the sitemap and the robots tag, so the
  // page can explain its own state honestly when it has nothing to compare.
  const priceState = await getCardPriceState(card);

  // Contextual links from this programmatic page into our real editorial work.
  const relatedGuides = guidesForCard({
    setName: card.setName,
    setCode: card.setCode,
    rarity: card.rarity,
    type: card.type,
    domain: card.domain,
    isPromo: card.isPromo,
    variant: card.variant,
    isSignature: thisIsSignature,
    priceCents: baseline.lowest,
    // The printed rules text, so a card that prints a keyword we hold verified
    // rules for links to THAT mechanic's guide. Matched on the bracket marker
    // only — nothing is inferred about what the keyword does.
    description: card.description,
  });
  const faqs = buildFaqs(card, {
    lowest: baseline.lowest,
    stores: baseline.storeCount,
    printingCount: printings.length,
    place: baselinePlace,
    currency: baseline.currency,
    displayName,
    // editionLabel() is null exactly when this is the plain version, so it
    // answers "is this a special printing?" and "what do we call it?" with one
    // decision. Same helper the About narrative uses, so the two can't disagree
    // — and it prefers the PRINTING over the rarity, which is what previously
    // made an alternate-art card call itself "the Showcase printing".
    isSpecialPrinting: thisEdition != null,
    specialPrintingLabel: thisEdition ?? "",
    basePriceCents,
    noRetailChannel: priceState.noRetailChannel,
    // Multi-currency answer, or null when only one market stocks the card (see
    // FaqContext.currencyAnswer for why it must not be faked in that case).
    currencyAnswer:
      marketCmp.quotes.length > 1
        ? `${marketPriceListSentence(marketCmp)}. ${marketSpreadSentence(marketCmp, card.name)}`
        : null,
  });
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };

  return (
    <div>
      <PageStage card={card} />
      {jsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      <CardViewBeacon
        idOrSlug={card.slug ?? card.id}
        cardId={card.id}
        cardName={displayName}
        rarity={card.rarity}
        slug={card.slug}
        setCode={card.setCode}
        collectorNumber={card.collectorNumber}
        imageSrc={cardImageSrc(card, { absolute: true })}
      />
      <nav aria-label="Breadcrumb" className="mb-2 text-sm text-slate-400 sm:mb-4">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li><Link href="/" className="hover:text-white">Home</Link></li>
          <li className="text-ink-700">/</li>
          <li><Link href="/browse" className="hover:text-white">Cards</Link></li>
          <li className="text-ink-700">/</li>
          <li><Link href={setUrl} className="hover:text-white">{card.setName}</Link></li>
          <li className="text-ink-700">/</li>
          <li className="text-slate-300" aria-current="page">{card.name}</li>
        </ol>
      </nav>


      <div className="grid grid-cols-1 gap-4 lg:gap-6 lg:grid-cols-[160px_1fr] xl:grid-cols-[320px_1fr]">
        {/* Card visual. Capped much smaller on phones than desktop (was a flat
            max-w-[320px] at every breakpoint) — at 390px wide, a 320px-wide
            5:7 card image ran ~450px tall and, combined with the header stat
            card below it, pushed the price comparison table's #1 row well
            past a full mobile viewport before this pass. The image is still
            the same picture at the same aspect ratio, just smaller until the
            desktop two-column layout has room to spare.

            160px from lg to xl, 320px from xl (2026-09-23). From lg the
            permanent 17rem rail leaves main about 704px wide, and a 320px art
            column left the details column 360px: the cheapest-price tile
            clipped, comparison rows wrapped a word per line, and
            CardConversionCta pushed the document to 1093px at 1024. At 160px
            the details column is ≈520px at 1024. NOT stacked below xl: under
            the header's search row (121–125px tall below xl) a stacked image
            pushes the #1 retailer row below a 768px fold, which breaks the
            above-the-fold rule further down. A 180px or 200px column clips
            "US$19.65" again. The sticky top is 36 below xl for the same taller
            header, 20 under the one-row header from xl. */}
        <div className="lg:sticky lg:top-36 lg:self-start xl:top-20">
          {/* Phones (owner, 2026-12-10: ads "should appear without having to scroll"): the compact TCGplayer strip sits in the empty
              space beside the small card art, so it is on the first screen without pushing the price down. md:block undoes it. */}
          <div className="flex items-start gap-3 md:block">
            <div className="pp-art card-surface mx-auto w-[124px] max-w-[124px] shrink-0 p-0 sm:w-[220px] sm:max-w-[220px] md:w-auto lg:max-w-[160px] xl:max-w-[320px]" style={{ "--dc": domainInfo(card.domain).color } as React.CSSProperties}>
              <CardImage card={card} full priority className="aspect-[5/7] w-full" />
            </div>
            <InlineAds at="top" pageType="card_detail" className="min-w-0 flex-1" />
          </div>
        </div>

        {/* Details + price comparison */}
        <div className="min-w-0">
          {/* p-4 on phones (was a flat p-5) — one more small contributor to the
              same above-the-fold budget as the smaller image above. */}
          <div className="pp-info">
            <div className="flex flex-wrap items-center gap-2">
              <DomainBadge domain={card.domain} href={`/domains/${domainSlug(card.domain)}`} />
              <RarityBadge rarity={displayRarity(card)} />
              <span className="chip bg-ink-800 text-slate-300">{card.type}</span>
              <VariantBadge variant={card.variant} />
              <SignatureBadge show={isSignature(card.collectorNumber)} />
              <OvernumberedBadge show={isOvernumbered(card.collectorNumber) && !isUltimate(card.setCode, card.collectorNumber)} />
              <CrystalRoseBadge show={isCrystalRose(card.setCode, card.collectorNumber)} />
              <PromoBadge show={card.isPromo} />
              {regional && (
                <span className="chip bg-rose-500/15 font-semibold text-rose-300" title="Printed only in one language and region">
                  {regional.label}
                </span>
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-start justify-between gap-3 sm:mt-3">
              <div className="min-w-0 flex-[1_1_12rem]">
                <h1 className="text-xl font-extrabold text-white sm:text-2xl">{displayName}</h1>
                {/* The subtitle names the PRINTING first for anything that is not
                    the base card. The badges above already say "Signature", but
                    a badge is a word floating on its own — this is the line that
                    reads as a fact about the card, and it is what makes the page
                    legible to someone who arrived on it from a query naming the
                    printing. Base cards keep exactly the line they had. */}
                <p className="mt-1 font-mono text-xs text-slate-500">
                  {thisPrintingKind !== "base" ? `${PRINTING_DISPLAY[thisPrintingKind]} printing · ` : ""}
                  {card.setName} ({card.setCode}) · {card.collectorNumber}
                </p>
                <BanNotice name={card.name} />
                {cardAliases.length > 0 && (
                  <p className="mt-1 text-xs text-slate-400">Also known as: {cardAliases.join(", ")}</p>
                )}
              </div>
              {/* The row wraps, and the title's basis is 12rem (2026-09-23). The
                  two buttons are ONE flex item so they wrap together: as loose
                  siblings they split (at 430 Watch sat beside the title and
                  Share alone on a second line), and without a wrap at all
                  Share was pushed out to 347px on a 320 viewport. Below sm both
                  are 48px icon squares; from sm they carry their labels. */}
              <div className="flex shrink-0 items-start gap-2">
                <PriceWatchButton cardId={card.id} variant="responsive" />
                <ShareButton responsive name={displayName} rows={rows} medium="card" />
              </div>
            </div>
            {/* Under the row, the full width of the card: beside the Watch and Share buttons it ran to eight short lines on a phone. */}
            {answerLine && <p data-answer className="mt-2 text-sm text-slate-300">{answerLine}</p>}

            {/* The cheapest listing in the visitor's market and its Buy button
                directly under the name: phones from 2026-09-26, desktop too from
                2026-12-11 — see CardMobileBuy. */}
            <CardTopBuy rows={rows} displayName={displayName} />
            {/* After a buy click on this card: watch it or add it to the collection (inline, 2026-11-22). */}
            <BuyFollowUp cardId={card.id} cardName={displayName} />

            {/* Market-localised metrics (SSR = AU baseline; client reconciles). */}
            <CardPriceMetrics rows={rows} energyCost={card.energyCost} might={card.might} power={card.power} lastKnown={lastKnown} />

            {/* The page's primary conversion, next to the cheapest price
                (2026-09-24 growth pass): one-click OAuth that creates the
                account and the alert together; email-only stays secondary.
                `unpriced` swaps "gets cheaper" for "in stock" on a card
                no store has in stock — not for a never-at-retail printing, which
                never will be. */}
            <PriceDropAlertCta
              cardId={card.id}
              cardPath={cardHref(card)}
              providers={enabledProviders()}
              unpriced={priceState.isEmpty && !priceState.noRetailChannel}
              preorder={isPreorderSetCode(card.setCode)}
            />

            {/* A revealed card from an unreleased set has no price to compare
                yet; what its visitor came for is the rest of the reveal
                season. The tracker owns "<set> spoilers" and no card page
                linked to it (2026-09-25 growth pass). */}
            {/* Where this spoiler came from (2026-12-17, Legacy spoiler gallery): the day it was
                shown, who showed it, Official vs a stream/event capture, and the source link. */}
            {preview && revealEntry && (
              <p className="mt-3 text-xs text-slate-400">
                <span
                  className={`mr-1.5 inline-block rounded px-1.5 py-0.5 font-semibold ${
                    isOfficialKind(revealEntry.kind) ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"
                  }`}
                >
                  {REVEAL_KIND_LABEL[revealEntry.kind]}
                </span>
                Revealed {revealDayLabel(revealEntry.revealedAt.slice(0, 10))} by {revealEntry.shownBy} (
                <a href={revealEntry.source.url} rel="nofollow noopener" target="_blank" className="underline-offset-2 hover:underline">
                  {revealEntry.source.name}
                </a>
                ){revealEntry.imageVia && (
                  <>
                    ; image via{" "}
                    <a href={revealEntry.imageVia.url} rel="nofollow noopener" target="_blank" className="underline-offset-2 hover:underline">
                      {revealEntry.imageVia.name}
                    </a>
                  </>
                )}
                . {isOfficialKind(revealEntry.kind) ? "" : "Text and art can change before Riot lists it."}
              </p>
            )}
            {preview && (spoilersHref || hasSetPage || preordersHref) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {spoilersHref && (
                  <Link href={spoilersHref} className="chip border border-ink-700 hover:border-brand-500 hover:bg-ink-800">
                    {card.setName} spoiler tracker →
                  </Link>
                )}
                {hasSetPage && (
                  <Link href={setUrl} className="chip border border-ink-700 hover:border-brand-500 hover:bg-ink-800">
                    {card.setName} set guide →
                  </Link>
                )}
                {preordersHref && (
                  <Link href={preordersHref} className="chip border border-ink-700 hover:border-brand-500 hover:bg-ink-800">
                    {card.setName} pre-orders →
                  </Link>
                )}
              </div>
            )}
          </div>

          {/* ── PRICE COMPARISON LEADS, ABOVE THE FOLD ─────────────────────────
              Reordered 2026-08 (UX audit: qualified retailer click-through
              rate). The #1 in-stock retailer row must be visible without
              scrolling — that's the whole point of a price-comparison site,
              and it used to sit below an entire "About" essay + empty-state
              fallback. Moving it up front is a REORDER, not
              a content deletion: About/FAQ/prices-by-market/the affiliate eBay
              block are all still in the DOM a little further down (rankings
              depend on content EXISTING in the DOM, not on where — see
              docs/adsense-remediation.md § Phase 8 for the original reasoning
              behind writing this page's own analysis instead of leading with
              an affiliate carousel, which still holds: our own writing is
              still well ahead of the affiliate eBay block at the very
              bottom, just after — not before — the thing most visitors
              actually came for. */}

          {/* No live market anywhere: say so plainly, then be genuinely useful —
              the other printings that ARE priced, the set and domain to browse
              instead, and a price watch. This page is noindexed while it stays in
              this state (see generateMetadata), but people still reach it from
              internal links and bookmarks, and an empty shell serves none of them. */}
          {priceState.isEmpty && (
            <section className="mt-6 rounded-xl border border-gold/25 bg-gold/[0.04] p-5">
              <h2 className="font-bold text-white">
                {priceState.noRetailChannel
                  ? `Why there's no price for ${displayName}`
                  : `No live listings for ${displayName} yet`}
              </h2>
              {/* A printing with no retail channel needs a different explanation.
                  The generic copy below promises the page "fills in the moment a
                  store lists it" — true for a card shops actually stock, and
                  misleading for one that is only ever distributed by lottery.
                  Saying so plainly is both more useful and more honest. */}
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                {priceState.noRetailChannel ? (
                  <>
                    {card.setName} is distributed by drawing on the Riot Merch Store, not through
                    shops — so none of the retailers we track in Australia, the United
                    States, the United Kingdom, Singapore, Canada or the EU will ever stock it at retail, and
                    there is no launch price to compare. The only market this printing can have is
                    resale. We track that too: a price appears here as soon as a copy changes hands
                    somewhere we can see it.
                    {lastKnown &&
                      ` The last price we recorded for it, on ${lastKnownDayLabel(lastKnown.day)}, is shown above as a guide only.`}
                  </>
                ) : (
                  <>
                    {/* "fewer than seven days" was here and had been wrong for months:
                        MIN_HISTORY_DAYS has been 2 since snapshots went weekly. Rather
                        than correct the number, the sentence now states the fact a
                        reader can act on — nothing is in stock — without quoting an
                        internal threshold at them that means nothing outside this
                        codebase, and that a future change would falsify again. */}
                    None of the stores we track in Australia, the United States, the
                    United Kingdom, Singapore, Canada or the EU has this printing in stock today
                    {/* One recorded day is not a history to compare (MIN_HISTORY_DAYS),
                        but it is a price we recorded, and the headline shows it as
                        the last known price — so this must not say "no recorded
                        price" above a figure that is one. */}
                    {lastKnown
                      ? `, so there is nothing to compare. The last price we recorded for it, on ${lastKnownDayLabel(lastKnown.day)}, is shown above as a guide only, not a price you can pay today.`
                      : ", and we have no recorded price history for it yet — so there is nothing honest to compare."}{" "}
                    We check every store twice a day; this page fills in on its own
                    the moment one lists it.
                  </>
                )}
              </p>
              {/* An eBay route out of the empty state (2026-09-26, "Pushing eBay
                  clicks" in DECISIONS.md), for the two cases where "no store
                  has it" is the expected state rather than a gap: a card from
                  an unreleased set — the spoiler traffic, whose visitors are
                  already looking for a way to buy — and a printing that is
                  only ever sold by resale. A search, never a price: the
                  pre-release copy says the set has not released and that
                  sellers set their own dispatch dates. EbayBuyCta is a client
                  component, so the label follows the visitor's market on this
                  cookie-free ISR page, and it carries its own disclosure. It
                  adds the "Riftbound" keyword itself (riftboundEbayQuery).
                  The query follows the rule of the search further down: a
                  pre-release card's plain name (eBay ANDs every keyword), a
                  resale-only printing's cardSearchName — those share their
                  names with ordinary set printings, and a plain-name search
                  would find the wrong card (review, 2026-09-26). The heading
                  names the printing in full rather than truncating the query.
                  Deliberately here, after our own explanation, and NOT in the
                  details card above: the title, the metrics and the alert stay
                  free of affiliate blocks. */}
              {(preview || priceState.noRetailChannel) && (
                <EbayBuyCta
                  query={preview ? card.name : cardSearchName(card.name, card)}
                  heading={preview ? undefined : `Search eBay for ${displayName}`}
                  preRelease={preview}
                  source={preview ? "card-prerelease" : "card-resale"}
                  pageType="card_detail"
                  className="mt-4"
                />
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {printings.some((p) => (p[priceField(DEFAULT_COUNTRY)] as number | null) != null) && (
                  <Link href="#other-printings" className="btn-ghost text-xs">
                    See the printings that are in stock ↓
                  </Link>
                )}
                <Link href={setUrl} className="btn-ghost text-xs">
                  {setInfo?.comingSoon && hasSetPage ? `Every ${card.setName} card revealed so far →` : `Browse priced ${card.setName} cards →`}
                </Link>
                <Link href={`/domains/${domainSlug(card.domain)}`} className="btn-ghost text-xs">
                  Priced {card.domain} cards →
                </Link>
              </div>
              <div className="mt-4">
                <PriceWatchButton cardId={card.id} variant="full" />
              </div>
            </section>
          )}

          {/* Price comparison + eBay fallback + contextual affiliate banners —
              everything that varies with the visitor's market lives in the client
              section so the route itself stays cookie-free and ISR-cacheable. An
              explicit H2 here (rather than just the component's own internal
              heading) gives this block its own crawlable section signal. */}
          {/* A featured eBay listing, owner-chosen (lib/featured-listings.ts,
              2026-10-19): labelled, and above and apart from the comparison
              so it never reads as one of its rows. */}
          {featured && <FeaturedListingBox listing={featured} imageUrl={cardImageSrc(card, { absolute: true })} />}

          {/* Jump links (owner's UX review, 2026-11-24, P1 13: "add anchors (Prices, History, Facts, FAQ)"). Plain anchors in the
              server HTML: no script, no cookie, and the URL never changes. */}
          <nav aria-label="On this page" className="mt-5 hidden flex-wrap gap-x-1 gap-y-1 text-xs sm:flex">
            {[
              ["#price-comparison", "Prices"],
              ["#price-history", "History"],
              ["#about-card", "About"],
              ["#card-faq", "FAQ"],
              ["#card-details", "Details"],
            ].map(([href, label]) => (
              <a key={href} href={href} className="chip min-h-9 border border-ink-700 bg-ink-900 px-3 text-slate-300 hover:border-ink-600 hover:text-white focus-visible:ring-2 focus-visible:ring-brand-400">
                {label}
              </a>
            ))}
          </nav>

          <section className="mt-4 sm:mt-6">
            <h2 className="sr-only">Price history &amp; where to buy {card.name}</h2>
            {/* How the list below is ordered, and where that is explained in
                full (2026-09-26, "Blog and tools, joined up" in DECISIONS.md):
                the comparison's only note was "prices may change". From sm it
                sits right above the panel's top edge; below sm nothing may push
                the first row down (Phase 8a, CardTopBuy's placement), so the
                phone copy follows the comparison instead. */}
            <p className="hidden text-right text-xs text-slate-500 sm:-mb-4 sm:block">
              {HOW_WE_COMPARE}{" "}
              <Link href="/methodology#ordering" className="tap-link text-brand-400 hover:underline">How we compare prices →</Link>
            </p>
            <CardPriceComparison
              rows={rows}
              cardId={card.id}
              displayName={displayName}
              image={cardImageSrc(card, { absolute: true }) ?? null}
              ebaySearch={ebaySearch}
              fetchRows={fetchRows}
              preRelease={preview}
              emptyState={
                isRadianceCard ? (
                  <ReleaseAlertSignup
                    setCode={card.setCode}
                    setName={card.setName}
                    source="card_unlisted"
                    cardId={card.id}
                    cardName={displayName}
                    heading="No store has listed this yet — get told when one does"
                  />
                ) : undefined
              }
            />

            {/* A store's paid spotlight (2026-12-11): under the comparison, never in it (components/CardSpotlight.tsx). */}
            <CardSpotlight rows={rows} />
            {/* cb1 (owner, 2026-12-17: TCGplayer earnings; lib/card-box-boot.ts): the card's set's booster box, paid row first, in the
                "box" arm; nothing in the "off" arm. Browser only, its height reserved before the first paint. */}
            <CardSetBox boxes={setBoxes} setName={card.setName} />
            {/* Amazon card-care picks (2026-12-14, lib/amazon-accessories.ts): under the comparison, US/UK/CA, from 16 Dec. */}
            <AmazonAccessories pageType="card_detail" className="mt-4" />
            <p className="mt-4 text-xs text-slate-500 sm:hidden">
              {HOW_WE_COMPARE}{" "}
              <Link href="/methodology#ordering" className="tap-link text-brand-400 hover:underline">How we compare prices →</Link>
            </p>

            <CardStickyBuyBar rows={rows} displayName={displayName} cardId={card.id} />

            {/* Price-history chart — free for everyone (AU history; the series is
                collected on the AU baseline market). */}
            <div id="price-history" className="scroll-mt-header">
              <PriceHistoryChart cardId={card.id} rows={rows} />
            </div>

            {/* The same card on RiftboundStocks, our sister site: US (TCGplayer)
                price history, foil prices and daily movers — the chart above is
                AU store history. Absent when the card has no match there or the
                link map is unreachable (2026-09-28, DECISIONS.md). rel keeps the
                referrer (no noreferrer) so the visit is attributed on that side. */}
            {rbsHref && (
              <p className="mt-3 text-xs text-slate-500">
                US price history from TCGplayer, with foil prices and daily movers:{" "}
                <a href={rbsHref} target="_blank" rel="noopener" className="tap-link font-semibold text-brand-400 hover:underline">
                  {displayName} on RiftboundStocks ↗
                </a>
              </p>
            )}

            {/* Every Radiance card page carries the release alert (2026-09-26);
                with no listing in the visitor's market it replaces the empty
                comparison above instead. */}
            {isRadianceCard && rows.length > 0 && (
              <ReleaseAlertSignup
                setCode={card.setCode}
                setName={card.setName}
                source="card"
                cardId={card.id}
                cardName={displayName}
                className="mt-4"
              />
            )}
          </section>

          {/* The page's one ad block, after the prices and their history and before the reading matter (owner, 2026-12-27: "smarter ad
              placements"), this card's set first. It sat at the very end of the page until then. Never above a price. */}
          <InlineAds setCode={card.setCode} pageType="card_detail" className="mt-6" at="bottom" />

          {/* ── OUR OWN ANALYSIS ────────────────────────────────────────────
              Still leads over the FAQ, the prices-by-market table and — most
              importantly — the affiliate eBay block at the very bottom of the
              column, so an AdSense reviewer (or a reader) hits real, original
              writing well before any affiliate content. See docs/adsense-
              remediation.md § Phase 8. */}
          <section id="about-card" className="pp-read scroll-mt-header">
            <h2 className="font-bold text-white">About {card.name}</h2>
            {/* max-w-3xl (2026-09-23): a measure cap, left-aligned, so the
                card-surface still fills its row. At 1920 the paragraphs ran
                ~966px wide, well past a readable line length. */}
            <div className="mt-3 max-w-3xl space-y-3 text-sm leading-relaxed text-slate-300">
              {about.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
              {card.description && (
                <p className="text-slate-400">
                  <KeywordText text={card.description} />
                </p>
              )}
              {card.flavorText && <p className="italic text-slate-500">&ldquo;{card.flavorText}&rdquo;</p>}
            </div>
            {tags.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {tags.map((t) => (
                  // Real crawlable links to a tag-filtered browse view — internal-link
                  // distribution + a "same keyword/archetype" hub (was a dead <span>).
                  <Link
                    key={t}
                    href={`/browse?tag=${encodeURIComponent(t)}`}
                    className="chip bg-ink-800 text-slate-400 transition-colors hover:bg-ink-700 hover:text-slate-200"
                  >
                    {t}
                  </Link>
                ))}
              </div>
            )}
            {/* Facet cross-links — internal-linking fix for the crawled-not-indexed
                backlog: every card page now links out to its type, rarity and domain
                hub, not just its own set/champion clusters. */}
            {/* Each chip renders ONLY where the facet page it points at actually
                exists. The type and rarity routes are generated from TYPE_FACETS
                and RARITY_FACETS, which are built from CARD_TYPES / RARITY_KEYS —
                so a card carrying a value outside those lists (a Token, today)
                linked straight to a 404. Found by scripts/content-quality.ts.
                Resolving through the same lookup the route uses means a new card
                type can never mint a dead link again, and gains its chip
                automatically the day a facet is added for it. */}
            <div className="mt-4 flex flex-wrap gap-2 border-t border-ink-800 pt-4">
              {typeFacetBySlug(card.type.toLowerCase()) && (
                <Link href={`/cards/type/${card.type.toLowerCase()}`} className="chip bg-ink-800 text-slate-400 transition-colors hover:bg-ink-700 hover:text-slate-200">
                  More {card.type} cards →
                </Link>
              )}
              {rarityFacetBySlug(card.rarity.toLowerCase()) && (
                <Link href={`/cards/rarity/${card.rarity.toLowerCase()}`} className="chip bg-ink-800 text-slate-400 transition-colors hover:bg-ink-700 hover:text-slate-200">
                  More {card.rarity} cards →
                </Link>
              )}
              <Link href={`/domains/${domainSlug(card.domain)}`} className="chip bg-ink-800 text-slate-400 transition-colors hover:bg-ink-700 hover:text-slate-200">
                More {card.domain} cards →
              </Link>
            </div>
          </section>

          <section id="card-faq" className="pp-read scroll-mt-header">
            <h2 className="font-bold text-white">Frequently asked questions</h2>
            <dl className="mt-3 space-y-4">
              {faqs.map((f) => (
                <div key={f.q}>
                  <dt className="font-semibold text-white">{f.q}</dt>
                  {/* Same left-aligned max-w-3xl measure cap as the About prose. */}
                  <dd className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-400">{f.a}</dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Cross-market prices — every market's listings are ALREADY on this
              page (rows carries all six, no country filter server-side; see the
              `rows` comment above), so this costs zero extra queries.
              Previously this data only ever reached the reader as prose inside
              the "About" narrative above — never a navigable, at-a-glance table.

              UPGRADED from a flat per-currency list to a real comparison. That
              list printed A$14.00, £6.50, US$8.20, S$12.90 and stopped: correct
              figures nobody can rank by eye, so the site's most distinctive data
              read as four unrelated numbers. CardMarketsTable puts them on one
              scale (converted into the visitor's own currency, cheapest marked)
              and states the spread in prose — which is also the part a crawler
              and an AI answer engine can use for "how much is <card> in GBP".
              Still zero extra queries: it consumes the same `rows`. */}
          <CardMarketsTable rows={rows} cardName={card.name} />

          {/* Conversion island (client → route stays ISR): watch-this-price email
              capture + a Deal Finder pointer for non-members. */}
          <div className="mt-6">
            <CardConversionCta cardId={card.id} />
          </div>

          {/* Client-only, renders nothing on the server or for a first-ever
              visitor — see RecentlyViewedRail's own comment. */}
          <RecentlyViewedRail exclude={card.id} className="mt-6" />

          {/* AI Tips is suppressed on this page — not just while the AdSense
              review is open (see docs/adsense-remediation.md § Phase 9), but
              permanently: this template's whole point is the buy button in
              the price table above, and quasi-financial "AI thinks the price
              will drop" copy sitting next to a purchase CTA undercuts the
              action we want. AiInsight itself was deleted on 2026-10-16 with
              its paid model call. */}

          {/* In-content ad — below the price table the visitor came for, so it never
              gets between them and the prices. Suppressed entirely on a page with
              no price data (see AdSlot: no units on noindex/thin pages). */}
          <CardSignupPrompt cardName={card.name} className="mt-6" />
          <AdSlot className="mt-6" height={120} pageIsThin={priceState.isEmpty} />

          {/* Rarity/variant summary as its own labelled section — the facts (Showcase,
              Signature, Overnumbered, Crystal Rose, Promo) already exist in the badge
              row and the About prose above; this just gives them one crawlable,
              explicitly-headed answer for "is this printing rare/special" queries. */}
          <section id="card-details" className="pp-read scroll-mt-header">
            <h2 className="font-bold text-white">Card details</h2>
            {/* WHAT THIS CARD IS, as data rather than as prose.
                This list used to carry four cells — Rarity, Printing, Set and a
                count — while the Product JSON-LD a few hundred lines up was
                already publishing the type, the domain, the collector number and
                the stats. The structured data being richer than the visible page
                is backwards: a person reads the page, and a search engine
                cross-checks its markup AGAINST the page. Every value here is one
                the markup already asserts, so nothing new is being claimed.

                It is also the only place the card TYPE and DOMAIN appear as data
                on a special printing — the badge chips show them as bare words
                with no label, which reads as decoration rather than as fact. */}
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-500">Type</dt>
                <dd className="text-slate-200">{card.type}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-500">Domain</dt>
                <dd className="text-slate-200">{card.domain}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-500">Rarity</dt>
                <dd className="text-slate-200">{card.rarity}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-500">Printing</dt>
                {/* Same decision as the About prose above — see printingKind().
                    This cell used to be an independent ladder of ternaries, and
                    when the generator's ladder drifted (it consulted rarity),
                    the two disagreed in public: "Printing: Alternate art" here,
                    "the Showcase printing" three paragraphs up. */}
                <dd className="text-slate-200">{PRINTING_DISPLAY[thisPrintingKind]}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-500">Set</dt>
                <dd className="text-slate-200">{card.setName} ({card.setCode})</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-500">Collector number</dt>
                <dd className="font-mono text-slate-200">{card.collectorNumber}</dd>
              </div>
              {/* Stats are nullable and genuinely absent on Battlefields, Runes and
                  most Spells — an omitted cell is honest, a zero would not be. */}
              {card.energyCost != null && (
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Energy</dt>
                  <dd className="text-slate-200">{card.energyCost}</dd>
                </div>
              )}
              {card.might != null && (
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Might</dt>
                  <dd className="text-slate-200">{card.might}</dd>
                </div>
              )}
              {card.might == null && card.power != null && (
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Power</dt>
                  <dd className="text-slate-200">{card.power}</dd>
                </div>
              )}
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-500">Other tracked printings</dt>
                <dd className="text-slate-200">{printings.length}</dd>
              </div>
            </dl>
          </section>

          {/* Tool strip — the actual "what do I do with this price" next step.
              Every one of these tools already existed; none was linked from a
              card page before. This is the highest-traffic template on the
              site (~1,400 renders), so it's also the highest-leverage place to
              route a reader toward the tools rather than dead-ending on one
              card's price. */}
          <section className="pp-read">
            <h2 className="font-bold text-white">Do more with this price</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/deck" className="chip border border-ink-700 hover:border-brand-500 hover:bg-ink-800">
                Price a deck or list →
              </Link>
              <Link href="/tools/best-basket" className="chip border border-ink-700 hover:border-brand-500 hover:bg-ink-800">
                Cheapest multi-card cart →
              </Link>
              {/* NOT hasSetHub: /sealed?set=<code> is empty for a pre-order set
                  (getSealedGroups leaves pre-orders out), so an unreleased set
                  links its pre-order comparison instead — and nothing once that
                  retires, until release flips comingSoon off. */}
              {setInfo && !setInfo.comingSoon && (
                <Link href={`/sealed?set=${card.setCode}`} className="chip border border-ink-700 hover:border-brand-500 hover:bg-ink-800">
                  Sealed {card.setName} products →
                </Link>
              )}
              {setInfo?.comingSoon && preordersHref && (
                <Link href={preordersHref} className="chip border border-ink-700 hover:border-brand-500 hover:bg-ink-800">
                  {card.setName} pre-orders →
                </Link>
              )}
            </div>
          </section>

          {/* Into our real editorial work. On a programmatic page this is the
              shortest path a reader — or a reviewer — has to something a person
              actually wrote, and it's chosen from this card's own attributes
              rather than being the same three links on all 1,400 pages. */}
          <RelatedGuides guides={relatedGuides} className="pp-read" />

          {/* ── AFFILIATE BLOCK — deliberately LAST of the in-column sections ──
              eBay carries this card in every market and pays a commission, so it
              stays; it just no longer greets the reader before anything we wrote.
              The disclosure sits with it rather than being repeated in prime
              real estate — same compliance, honest placement. */}
          <section className="card-surface mt-6 p-5">
            <h2 className="font-bold text-white">Also available on eBay</h2>
            {/* This line used to read "including used, graded and international
                sellers", which stopped being true when graded moved to its own
                tab: searchEbayLowest partitions slabs out BEFORE the price sort,
                the outlier prune and the carousel capture, so nothing under
                Listings is a graded copy. Describing the panel as mixing them
                was the one place the site still implied a slab could be sitting
                in the price comparison. */}
            <EbayPanelIntro />
            {/* Listings / Graded. The Graded tab appears only when this card
                has slabs in the visitor's market, so an ordinary card still
                shows exactly the single carousel it always did, with no tab
                chrome at all.

                Both sit BELOW the price comparison and outside it. A slab is
                real but is not a price you can compare against a store — see
                the EbayGradedListing model comment for what letting one into
                RetailerPrice would break. */}
            {/* A pre-release card searches its plain name (2026-09-26), the
                same query QuickView uses: eBay ANDs every keyword, so our
                printing words (Showcase, Overnumbered…) would otherwise have
                to appear in a pre-order seller's title too. */}
            <EbayCardPanel
              cardId={card.id}
              query={preview ? card.name : cardSearchName(card.name, card)}
              preRelease={preview}
              className="mt-3"
            />
          </section>
        </div>
      </div>

      {decksWithCard.length > 0 && (
        <section aria-labelledby="decks-using-h" className="mt-10">
          <h2 id="decks-using-h" className="text-lg font-bold text-white">Decks using {card.name}</h2>
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {decksWithCard.map((d) => (
              <li key={d.slug}>
                <Link href={`/decks/${d.slug}`} className="card-surface block p-3 hover:border-brand-500/60">
                  <span className="block font-semibold text-white">{d.title}</span>
                  <span className="block text-xs text-slate-500">{d.legendName}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Other printings — promo/alt-art/Signature versions of this exact card.
          Cross-links the variant cluster (each printing is its own product with its
          own price) so no printing is an unreferenced near-duplicate.
          scroll-mt-header, not scroll-mt-24 (2026-09-23): the empty state's
          "See the printings that are in stock ↓" jumps here, and 96px landed
          the heading under the two-row header (~125px) below xl. The shared
          utility in globals.css follows the header's own height. */}
      {printings.length > 0 && (
        <section id="other-printings" className="mt-10 scroll-mt-header">
          <h2 className="mb-1 text-xl font-extrabold text-white">Other printings of {card.name}</h2>
          <p className="mb-4 text-xs text-slate-500">
            Same card, different printing — promos, alternate arts and premium prints each trade at their own price.
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {printings.map((c) => (
              <CardTile key={c.id} card={trimTileArtFallback(c)} />
            ))}
          </div>
        </section>
      )}

      {/* Cheaper alternatives — same set, domain and card type, strictly priced
          below this card. Gated on the query itself (empty when unpriced), so
          this never asserts a comparison the data can't back. */}
      {cheaperAlternatives.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-1 text-xl font-extrabold text-white">
            Cheaper {card.domain === "Colorless" ? "" : `${card.domain} `}{card.type ? `${card.type.toLowerCase()}s` : "cards"} in {card.setName}
          </h2>
          <p className="mb-4 text-xs text-slate-500">
            Same set, same domain, same card type — priced below {fmtBaseline(baseline.lowest!)} in {baselinePlace}.
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {cheaperAlternatives.map((c) => (
              <CardTile key={c.id} card={trimTileArtFallback(c)} />
            ))}
          </div>
        </section>
      )}

      {/* Similar cards — internal links to sibling card pages (same set/domain).
          Server-rendered so the links are in the crawlable HTML. */}
      {similar.length > 0 && (
        <section className="mt-10">
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-white">{similarHeading}</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Compare prices on similar Riftbound {card.setName} singles, or{" "}
                {/* Also the card catalogue's main internal link INTO the gallery:
                    ~1,000 card pages each pointing at it is the strongest crawl
                    signal available to a brand-new landing page. */}
                {setInfo && hasSetHub(setInfo) ? (
                  <Link href={`/sets/${setInfo.slug}/gallery`} className="text-brand-300 underline-offset-2 hover:underline">
                    browse the full {card.setName} card gallery
                  </Link>
                ) : (
                  <Link href="/browse" className="text-brand-300 underline-offset-2 hover:underline">
                    browse the card database
                  </Link>
                )}
                .
              </p>
            </div>
            <Link href={setUrl} className="btn-ghost text-xs shrink-0">
              View all {card.setName} →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {similar.map((c) => (
              <CardTile key={c.id} card={trimTileArtFallback(c)} />
            ))}
          </div>
        </section>
      )}

      {/* Cross-set champion cluster — internal links that build the topical hub this
          vertical ranks on ("Jinx cards", "Ahri cards", …). */}
      {championCards.length > 0 && championEntry && (
        <section className="mt-10">
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 className="text-xl font-extrabold text-white">More {championEntry.name} cards</h2>
            {/* Points at the champion HUB, not a /browse?q= search: the hub is
                server-rendered, self-canonical and indexable, where the search
                view is noindexed (Google discourages indexing site-search). */}
            <Link href={`/champions/${championEntry.slug}`} className="btn-ghost text-xs shrink-0">
              All {championEntry.name} cards →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {championCards.map((c) => (
              <CardTile key={c.id} card={trimTileArtFallback(c)} />
            ))}
          </div>
        </section>
      )}

      {/* The "Embed this live price" widget button was here — removed with the rest
          of the widget feature. /embed/card/[id] still serves so existing third-party
          embeds don't break; we simply no longer offer new ones. */}

      {/* Partner link promised to Rift Atlas (2026-10-28, owner): one quiet,
          static line at the foot of the page, the same on every card, so it
          never competes with the price comparison. */}
      <p className="mt-10 text-xs text-slate-500">
        Want to try this card in a deck first?{" "}
        <a href="https://play.riftatlas.com" target="_blank" rel="noopener" className="text-brand-400 hover:underline">
          Play online on Rift Atlas
        </a>
      </p>
    </div>
  );
}

type CardForCopy = {
  name: string;
  setName: string;
  setCode: string;
  collectorNumber: string;
  domain: string;
  type: string;
  rarity: string;
  variant: string | null;
  isPromo: boolean;
  energyCost: number | null;
  might: number | null;
  power: number | null;
};

type FaqContext = {
  /**
   * cardDisplayName(card.name, card) — the printing-specific name.
   *
   * The price question uses it because `card.name` is shared by every printing,
   * so four pages published the same FAQ question and answer-opening as
   * structured data while quoting four different prices. The "worth it?"
   * question below deliberately keeps the bare name: "…of Shen, Eye of Twilight
   * (Showcase, Signature)" would be asking whether the Signature is worth it
   * over itself.
   */
  displayName: string;
  lowest: number | null;
  stores: number;
  printingCount: number;
  place: string;
  currency: string;
  // Only used for the "is the premium printing worth it?" FAQ, and only when
  // this printing genuinely IS a special one — never asserted for a base card.
  isSpecialPrinting: boolean;
  specialPrintingLabel: string;
  basePriceCents: number | null;
  /**
   * This printing has no retail channel (see lib/card-price-state.ts). These
   * answers are published as FAQPage JSON-LD, so the two price/where-to-buy
   * answers below MUST branch on it: the defaults promise that stores stock the
   * card and that a price will appear, and both are false for a product Riot
   * only ever distributes by drawing. Getting this wrong is worse than the
   * noindex it replaces — it is a structured-data claim that contradicts the
   * page it sits on.
   */
  noRetailChannel: boolean;
  /**
   * The card's price in every market that stocks it, as prose — or null when
   * fewer than two markets do.
   *
   * NULL IS LOAD-BEARING, and this is published as FAQPage JSON-LD, which is why.
   * "What does it cost in other currencies?" answered for a card that exists in
   * one market can only be padded out with a converted figure — and lib/fx.ts is
   * a hand-set, unrefreshed rate table (see the honesty rules on
   * lib/market-comparison.ts). Emitting that as a structured-data answer would be
   * publishing an indicative number as a fact. So the question is omitted
   * entirely rather than answered thinly.
   */
  currencyAnswer: string | null;
};

function buildFaqs(card: CardForCopy, ctx: FaqContext): { q: string; a: string }[] {
  // Every question and answer leaves through tidy() at the end of this function
  // — same reasoning as the narrative's exit point.
  const { displayName, lowest, stores, printingCount, place, currency, isSpecialPrinting, specialPrintingLabel, basePriceCents, noRetailChannel, currencyAnswer } = ctx;
  const faqs = [
    {
      q: `How much does ${displayName} cost?`,
      a: lowest != null && stores > 0
        ? `The cheapest live price for ${card.name} (${card.setCode} ${card.collectorNumber}) is currently ${formatMoney(lowest, currency)} across ${stores} ${stores === 1 ? "store" : "stores"} in ${place}; every other market we cover is compared on this page too. Prices update daily.`
        : noRetailChannel
        ? `There is no retail price for ${card.name} (${card.setCode} ${card.collectorNumber}). ${card.setName} is distributed by drawing rather than sold through shops, so no store we track lists it — the only price it can have is a resale price, and this page shows one as soon as a copy changes hands somewhere we can see it.`
        : `We don't have a live price for ${card.name} right now. Prices refresh daily across US, UK, EU, AU, CA and SG stores — check back soon for the cheapest place to buy it.`,
    },
    // Sits directly under "How much does it cost?" because it is the same
    // question asked by someone who does not live in the market that answer was
    // computed for — which, on a site whose distinguishing feature is six
    // natively-priced markets, is most people. Filtered out below when
    // currencyAnswer is null.
    {
      q: `How much is ${card.name} in other currencies?`,
      a: currencyAnswer ?? "",
    },
    {
      q: `What set is ${card.name} from?`,
      a: `${card.name} is card ${card.collectorNumber} from ${card.setName} (${card.setCode}) in the Riftbound TCG. It is a ${card.rarity.toLowerCase()} ${card.type.toLowerCase()}${card.domain === "Colorless" ? "" : ` in the ${card.domain} domain`}.`,
    },
    {
      q: `Where can I buy ${card.name}?`,
      a: noRetailChannel
        ? `Not from a shop. ${card.name} comes only in ${card.setName}, which Riot distributes through a Riot Merch Store drawing rather than retail, so there is no storefront to compare. Copies reach the open market only when someone who won the drawing resells one — this page tracks that market and will show a price when it appears.`
        : `Compare every store selling ${card.name} across Australia, the US, the UK, Singapore, Canada and the EU on this page, then buy from whichever retailer offers the lowest total price including postage. RiftCompare links straight through to each store.`,
    },
  ];

  if (printingCount > 0) {
    faqs.push({
      q: `Are there other printings of ${card.name}?`,
      a: `Yes — RiftCompare tracks ${printingCount} other printing${printingCount === 1 ? "" : "s"} of ${card.name} (promo, alternate-art and/or Signature versions), each a distinct product trading at its own price. See them all further down this page.`,
    });
  }

  // "Is the premium printing worth it?" — only asked when this page genuinely IS
  // a special printing, and only answered with a real number when a real,
  // currently-priced base sibling exists to compare against. Never a made-up
  // "yes it's worth it" — the answer is the honest price gap, or an admission
  // that there isn't enough data yet.
  if (isSpecialPrinting) {
    const a =
      lowest != null && basePriceCents != null
        ? `The ${specialPrintingLabel} printing of ${card.name} is currently ${formatMoney(lowest, currency)} in ${place}, versus ${formatMoney(basePriceCents, currency)} for the base printing — a ${
            lowest > basePriceCents
              ? `${formatMoney(lowest - basePriceCents, currency)} premium`
              : lowest < basePriceCents
              ? `${formatMoney(basePriceCents - lowest, currency)} discount`
              : "no premium right now"
          }. Whether that gap is "worth it" comes down to whether you want the base card to play with or the ${specialPrintingLabel.toLowerCase()} print to collect — both are tracked separately on RiftCompare.`
        : `We don't have live prices for both the ${specialPrintingLabel} printing and the base printing of ${card.name} right now, so there's no honest price gap to compare yet — check back once both are tracked.`;
    faqs.push({ q: `Is the ${specialPrintingLabel} printing of ${card.name} worth it?`, a });
  }

  // An entry with no answer must never reach the page — these are published as
  // FAQPage JSON-LD, and a Question whose acceptedAnswer is an empty string is a
  // structured-data error as well as a nonsense thing to render. Entries that
  // cannot be answered honestly for this card set their answer to "" above (see
  // FaqContext.currencyAnswer) and are dropped here, in one place, rather than
  // each call site remembering to guard its own push.
  return faqs.map((f) => ({ q: tidy(f.q), a: tidy(f.a) })).filter((f) => f.a.length > 0);
}
