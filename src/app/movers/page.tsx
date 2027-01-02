import { PremiumLine } from "@/components/plans/PremiumLine";
import type { Metadata } from "next";
import Link from "next/link";
import { getPriceMovers, recentMethodologyBreak, type Mover } from "@/lib/price-history";
import { cardDisplayName } from "@/lib/card-name";
import { cardHref } from "@/lib/card-url";
import { formatDayUtc, formatMoney } from "@/lib/format";
import { getTopDemand, FREE_DEMAND_ROWS } from "@/lib/demand";
import { MostSearchedStrip } from "@/components/MostSearchedStrip";
import { PriceWatch } from "@/components/PriceWatch";
import { MoversTable } from "@/components/MoversTable";
import { RisersShop } from "@/components/RisersShop";
import { COUNTRIES, DEFAULT_COUNTRY } from "@/lib/country";
import { SETS } from "@/lib/constants";
import { AnswerBox } from "@/components/AnswerBox";
import { HubFaq } from "@/components/HubFaq";
import { faqPage } from "@/lib/jsonld";
import { pageAlternates, pageOpenGraph } from "@/lib/seo";
import { SITE_URL, SITE_NAME } from "@/lib/site";
import { AdSlot } from "@/components/AdSlot";
import { MoversToolsCta } from "@/components/MoversToolsCta";
import { NewsletterSignup } from "@/components/NewsletterSignup";
import { EbayBuyCta } from "@/components/EbayBuyCta";
import { InlineAds } from "@/components/InlineAds";
import { HubIntro } from "@/components/HubIntro";
import { RelatedGuides } from "@/components/RelatedGuides";
import { guidesForTool } from "@/lib/content/tool-guides";
import { InlineSignupPrompt } from "@/components/InlineSignupPrompt";
import { ShareButton } from "@/components/ShareButton";
import { RegionLine } from "@/components/RegionLine";

// ISR: the price history gains one snapshot a day, and it reaches the site with
// each daily release (the files in data/price-history, lib/price-history-store.ts),
// which clears the page cache anyway, so a 24-hour window keeps the page fresh
// without recomputing the aggregation per request.
//
// No inner unstable_cache may declare a shorter TTL than this — see the note on
// getPriceMovers below. One used to say 600, which quietly made this page
// regenerate 144× a day instead of once, defeating the sentence above.
export const revalidate = 86400;

// Market-neutral metadata (no country in the title) so the page can rank globally;
// the body is the AU-baseline market the cached page is built from.
export const metadata: Metadata = {
  title: { absolute: "Riftbound Price Movers — Top Risers & Drops | RiftCompare" },
  description:
    "This week's biggest Riftbound card price movers — top risers, biggest drops and best-value deals — plus the cards most searched this week. Updated weekly.",
  keywords: [
    "Riftbound price movers",
    "Riftbound card prices going up",
    "Riftbound price drops",
    "Riftbound best deals",
    "Riftbound cards spiking",
    "Riftbound trending cards",
  ],
  alternates: pageAlternates("/movers"),
  openGraph: {
    title: "Riftbound Price Movers — Top Risers & Drops",
    description:
      "This week's biggest Riftbound card price movers — top risers, biggest drops and best-value deals — plus the cards most searched this week. Updated weekly.",
    url: `${SITE_URL}/movers`,
  },
};

// The free top 10 most searched this week. Demand Finder (/tools/demand,
// Premium) shows anyone below Premium exactly these rows and no more — one
// constant for both (lib/demand.ts FREE_DEMAND_ROWS).
const MOST_SEARCHED_ROWS = FREE_DEMAND_ROWS;

// What every figure on this page is. Not a market's own store prices: the
// daily price-history snapshot is the cheapest price found across AU, US, UK and
// SG that day, converted — so it says so, everywhere the page describes it.
const PRICE_BASIS = "the cheapest tracked price across AU/US/UK/SG, converted";

export default async function MoversPage() {
  // DEFAULT_COUNTRY baseline, no cookie read: a getCountry() call would force this
  // route dynamic and kill the revalidate above, so the page is genuinely static.
  const country = DEFAULT_COUNTRY;
  const info = COUNTRIES[country];

  // Deeper list than the homepage teaser. getPriceMovers caches ITSELF — one
  // week-keyed entry per market, shared with the homepage, /games and the
  // digests — so it is called directly here.
  //
  // It used to be wrapped in a second unstable_cache on this page. Two things
  // were wrong with that, one known and one not:
  //   • TTL. That wrapper once said 600, and an inner TTL is not private: Next
  //     sets `store.revalidate = options.revalidate` unless the store's is
  //     already smaller, so the SHORTEST inner TTL becomes the whole SEGMENT's.
  //     600 on an 86400 page re-ran the aggregation, and every uncached query
  //     beside it, 144× a day. Same mechanism that cost ~2 GB/day via
  //     EbayCardPanel on /card/[id] until 2026-08-14 (egress rules, lib/db.ts).
  //   • NESTING. Even at 86400 the wrapper was worse than nothing: Next.js 14.2
  //     bypasses a cache invoked from inside another unstable_cache callback,
  //     so getPriceMovers' own weekly entry was never read from here — the
  //     whole-market history scan re-ran on every regeneration of this page
  //     (egress rule #6 in lib/db.ts; tests/nested-cache.test.ts).
  //
  // getPriceMovers' own TTL (8 days) is longer than this page's, so it cannot
  // undercut the segment. Freshness comes from the price importer POSTing
  // /api/revalidate at the end of every run, which purges this path outright.
  //
  // Every row it computed (MOVERS_MAX, 50 per list), not a 20-row slice: the
  // aggregation is the same either way, and this is the page for the whole list.
  //
  // getTopDemand (the "Most searched this week" strip) is the same kind of
  // loader — self-cached, day-keyed, 172800s TTL, so it cannot undercut this
  // page's revalidate either — and is called here, at the top level, for the
  // same reason: never from inside another cache (tests/movers-most-searched.test.ts).
  // preSwitch (owner, 2026-09-27): while no card has a week on the current price
  // basis, show the last week BEFORE the switch, labelled, rather than a blank
  // page — see getPriceMovers.
  const [movers, demand] = await Promise.all([getPriceMovers(country, 50, { preSwitch: true }), getTopDemand(7, MOST_SEARCHED_ROWS)]);
  const mostSearched = demand.windowUsable ? demand.bySearch.map((p) => ({ card: p.card, searches: p.searches })) : [];
  const pricingBreak = recentMethodologyBreak();
  const preSwitch = movers.basis === "pre-switch" && movers.asOf != null;
  const asOfLabel = preSwitch
    ? new Date(movers.asOf!).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
    : null;
  // The day the week ends on, for the sentence under the title: "In the week to 22 Dec 2026".
  const weekTo = movers.asOf != null ? formatDayUtc(movers.asOf, true) : null;

  const hasAny = movers.spiking.length || movers.plummeting.length || movers.value.length;

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Price Movers", item: `${SITE_URL}/movers` },
    ],
  };
  // ItemList of the cards actually rendered (risers → drops → value), deduplicated
  // so a card appearing in two lists is listed once, ranked positionally.
  const renderedCards = [...movers.spiking, ...movers.plummeting, ...movers.value].map((m) => m.card);
  const seenIds = new Set<string>();
  const uniqueCards = renderedCards.filter((c) => (seenIds.has(c.id) ? false : (seenIds.add(c.id), true)));
  const FAQS = [
    {
      q: "Which Riftbound cards are going up in price right now?",
      a: `The risers list above is the answer, refreshed daily: it ranks Riftbound singles by how much ${PRICE_BASIS} to ${info.currency}, has moved over roughly the last seven days.`,
    },
    {
      q: "How often are Riftbound price movers updated?",
      a: "Daily. RiftCompare records one price for every tracked card each day — the cheapest across the stores it tracks in Australia, the US, the UK and Singapore, converted to one currency — and the lists update with it once a day.",
    },
    {
      q: "How does RiftCompare calculate a price move?",
      a: "Each card's latest daily price is compared with its price around a week earlier: the middle price of the days four to ten back. Cards below a minimum value are excluded so a few cents on a bulk common can't top the list, and so is a change that is only one copy selling out or turning up: when a price changes in a single jump, a rise counts only if TCGplayer's market price (what copies really sold for) rose too, and a drop only if the new price is not far below it. Extreme outliers are filtered out. Prices are only compared on one pricing basis: when the way a price is sourced changes, as it did on 23 September 2026 when the US TCGplayer price moved from market price to the cheapest English listing, a card sits out until it has two prices on the new basis.",
    },
    {
      q: "What does 'best value' mean on this page?",
      a: "The best-value list compares a card's current price against its recent high rather than against last week: a price it had, or beat, on at least three of the last 21 days. So it surfaces cards that are cheap relative to where they have actually traded, not just cards that fell today.",
    },
    {
      q: "Should I buy a card that is spiking?",
      a: "Usually not immediately. A spike often reflects a single tournament result and settles once the meta adjusts. Check whether the demand looks durable, and set a price alert at the number you would actually pay rather than chasing.",
    },
  ];

  const collection = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Riftbound Price Movers",
    url: `${SITE_URL}/movers`,
    description: "This week's biggest Riftbound card price movers — risers, drops and best-value buys — and the most searched cards.",
    isPartOf: { "@id": `${SITE_URL}/#website` },
    ...(uniqueCards.length > 0
      ? {
          mainEntity: {
            "@type": "ItemList",
            itemListElement: uniqueCards.map((c, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: c.name,
              url: `${SITE_URL}/card/${c.slug ?? c.id}`,
            })),
          },
        }
      : {}),
  };

  const liveSets = SETS.filter((s) => !s.comingSoon);

  // The week's answer in one sentence (2026-12-22): the card that rose most and the card that fell most, with their prices.
  const topUp = movers.spiking[0];
  const topDown = movers.plummeting[0];
  const moved = (m: Mover, verb: string) => (
    <>
      <Link href={cardHref(m.card)} prefetch={false} className="font-semibold text-white hover:underline">{cardDisplayName(m.card.name, m.card)}</Link>{" "}
      {verb} {Math.abs(m.pct)}% to {formatMoney(m.nowCents, info.currency)}
    </>
  );

  return (
    <div className="flex flex-col gap-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([breadcrumb, collection, faqPage(FAQS)].filter(Boolean)) }}
      />

      {/* Breadcrumb + hero. ON A PHONE THE LISTS COME FIRST (2026-12-22, DECISIONS.md): the first card used to start
          1,080px down, under a strip of the same three cards, a description and a definition. Now the title, one sentence
          with the week's answer, and the lists; how they are built moved under them, every word still in the page. */}
      <div>
        <div className="mb-3 flex items-center justify-between gap-3">
          <nav className="flex items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-slate-300">Home</Link>
            <span>/</span>
            <span className="text-slate-300">Price Movers</span>
          </nav>
          {/* At the row's right end, so its thank-you card (right-aligned under it) stays on a phone's screen. */}
          <ShareButton className="-my-2" name="Riftbound price movers this week" medium="movers" path="/movers" />
        </div>
        <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
          Riftbound price movers — this week
        </h1>
        <AnswerBox className="mt-3">
          <p>
            {topUp && topDown ? (
              <>
                {weekTo ? `In the week to ${weekTo}, ` : "In the past week "}
                {moved(topUp, "rose the most, up")}, and {moved(topDown, "fell the most, down")}. Each price is {PRICE_BASIS} to {info.currency}.
              </>
            ) : (
              <>
                Riftbound price movers are the cards whose price has changed most in the past week, ranked in three lists —
                biggest risers, biggest drops, and best value against a card&apos;s recent high — by {PRICE_BASIS} to {info.currency}.
              </>
            )}
          </p>
        </AnswerBox>
        {/* Shop the top risers (boardroom 2026-11-20), in the first screen from sm up: the week's top three risers with
            today's cheapest price in the visitor's market and a Buy button into the quick view; the cards getPriceMovers
            already loaded, nothing new read. On a phone the first list opens with the same three, Buy buttons included. */}
        {movers.spiking.length > 0 && (
          <div className="mt-4 hidden max-w-2xl sm:block">
            <RisersShop cards={movers.spiking.slice(0, 3).map((m) => m.card)} />
          </div>
        )}
        <RegionLine />
        <InlineAds at="top" pageType="movers" className="mt-4" />
      </div>

      {pricingBreak && (
        <p className="-mt-4 max-w-3xl rounded-lg border border-ink-700 bg-ink-900 px-4 py-3 text-xs leading-relaxed text-slate-400">
          {preSwitch ? (
            <strong className="text-slate-200">Showing the week to {asOfLabel}, the last before our price switch.</strong>
          ) : (
            <strong className="text-slate-200">Fewer movers than usual for a couple of weeks.</strong>
          )}{" "}
          On {new Date(pricingBreak.from).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })} the US
          TCGplayer price we track changed from TCGplayer&apos;s market price to the cheapest English listing. A change
          across that date would measure the switch, not the market, so each card rejoins these lists once it has two weekly
          prices on the new basis.
          {preSwitch &&
            " Until then these lists compare the old basis with itself, so the prices shown are from that week — open a card for today's."}
        </p>
      )}

      {hasAny ? (
        <>
          <PriceWatch movers={movers} currency={info.currency} place={info.place} showHeader={false} ebaySearch weekTo={asOfLabel} />

          {/* Straight after the lists (2026-09-26, "Pushing eBay clicks" in
              DECISIONS.md): a reader who has just seen a card drop or spike
              has a card in mind, and this is where to shop for it. A client
              component — it localises with useCountry, so the page stays
              static — carrying its own disclosure; a buy path, not an ad. */}
          <EbayBuyCta source="movers" pageType="movers" />

          {/* How the lists are built and the guide behind them (2026-09-26, "Blog and tools, joined up"):
              lib/content/hub-intros.ts. Under the lists since 2026-12-22. */}
          <HubIntro path="/movers" ad={false} className="-mt-4 max-w-3xl space-y-2.5 text-sm leading-relaxed text-slate-400" />

          {/* The panels' rows in one list with search and a % sort (visitor
              feedback, 2026-11-18). Same data, nothing new loaded. */}
          <MoversTable movers={movers} currency={info.currency} />
        </>
      ) : (
        <div className="card-surface grid place-items-center p-16 text-center text-slate-400">
          <div>
            <p className="text-lg font-semibold text-white">No notable movers yet</p>
            <p className="mt-1 text-sm">
              A move needs two prices on the same basis. Check back after the next daily update, or
              browse the full database in the meantime.
            </p>
            <Link href="/browse" className="btn-primary mt-4">Card database</Link>
          </div>
        </div>
      )}

      {/* The strip shows with or without movers — it is its own data, and old
          links to #most-searched land on it. */}
      <MostSearchedStrip rows={mostSearched} coveredDays={demand.coveredDays} />

      {/* The free account where it fits what a movers reader is doing: they
          have just watched prices move, and a watched card emails them when it
          drops (lib/price-alerts.ts, the free "all" run). Signed-out visitors
          only, a client island: the page stays static. After the lists and the
          eBay CTA pinned under them, never above them. (2026-09-30, "The
          sign-up slider is gone".) */}
      <InlineSignupPrompt
        surface="inline_movers"
        title="Get an email when a card you want gets cheaper"
        body={`With a free account you can watch as many cards as you like, and we email you when one of them drops in price. Your watchlist lives in one place, on any device.`}
      />

      {/* The guides behind the lists, after the page's data (2026-09-26, "Blog
          and tools, joined up"). The eBay CTA stays pinned straight under the
          lists by "Pushing eBay clicks", so this follows the strip instead. */}
      <RelatedGuides guides={guidesForTool("/movers")} className="card-surface p-5" />

      {hasAny ? (
        <>
          {/* Turn habitual price-checkers into the Premium funnel (client island → the
              page stays static). */}
          <MoversToolsCta />

          {/* Owned-channel capture: the page people revisit ~5×/week never offered to
              email them. Now it does. */}
          <NewsletterSignup
            siteName={SITE_NAME}
            source="movers"
            variant="card"
            heading="🔔 Get the week's biggest movers in your inbox"
            cta="Email me the movers"
            done="✓ Done — you'll get the movers digest each week."
          />
        </>
      ) : null}

      {/* Internal links (crawl + discovery) */}
      <section>
        <h2 className="mb-3 text-lg font-bold text-white">Browse Riftbound prices by set</h2>
        <div className="flex flex-wrap gap-2">
          {liveSets.map((s) => (
            <Link
              key={s.slug}
              href={`/sets/${s.slug}`}
              className="chip border border-ink-700 px-3 py-1.5 text-sm hover:border-ink-600"
            >
              {s.name}
            </Link>
          ))}
          <Link href="/market" className="chip border border-ink-700 px-3 py-1.5 text-sm hover:border-ink-600">
            RiftCompare Index →
          </Link>
          <Link href="/browse" className="chip border border-ink-700 px-3 py-1.5 text-sm hover:border-ink-600">
            All cards →
          </Link>
          <Link href="/sealed" className="chip border border-ink-700 px-3 py-1.5 text-sm hover:border-ink-600">
            Sealed products →
          </Link>
        </div>
      </section>

      <PremiumLine at="movers" />

      <AdSlot height={100} />

      <HubFaq faqs={FAQS} className="" />

      {/* Keyword-relevant copy for search */}
      <section className="card-surface p-6">
        <h2 className="text-xl font-extrabold text-white">How RiftCompare tracks price movers</h2>
        <div className="mt-2 max-w-3xl space-y-3 text-sm leading-relaxed text-slate-400">
          <p>
            Every day, RiftCompare records one price for every Riftbound card: {PRICE_BASIS} to{" "}
            {info.currency}. The movers above compare each card&apos;s latest price against its price
            about seven days earlier to surface the biggest <strong className="text-slate-200">risers</strong> and{" "}
            <strong className="text-slate-200">fallers</strong> of the week, and against its recent high to
            highlight the <strong className="text-slate-200">best-value</strong> buys.
          </p>
          <p>
            It&apos;s the quickest way to see which Riftbound singles are heating up, which have cooled off,
            and which cards players are looking up most. Click any card to compare every store&apos;s live
            price in your market, cheapest first by item price, with the delivered total shown where the store
            publishes its postage, and to see its full price-history chart.
          </p>
        </div>
      </section>
    </div>
  );
}
