import type { Metadata } from "next";
import Link from "next/link";
import { getAllTimeRecords, RECORDS_LIST_SIZE, type RecordRow } from "@/lib/market-records";
import { getCrossRegionGaps, type CrossRegionGap } from "@/lib/arbitrage";
import { MarketSwitcher } from "@/components/MarketSwitcher";
import { MarketSectionNav } from "@/components/MarketSectionNav";
import { AnswerBox } from "@/components/AnswerBox";
import { HubFaq } from "@/components/HubFaq";
import { AdSlot } from "@/components/AdSlot";
import { Reveal } from "@/components/Reveal";
import { faqPage } from "@/lib/jsonld";
import { pageAlternates, siteOpenGraph } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import { COUNTRIES, DEFAULT_COUNTRY, normalizeCountry, currencyOf, type Country } from "@/lib/country";
import { formatMoney } from "@/lib/format";
import { cardHref } from "@/lib/card-url";
import { cardDisplayName } from "@/lib/card-name";
import { cardThumbProps } from "@/lib/card-image-url";
import { HubIntro } from "@/components/HubIntro";
import { RelatedGuides } from "@/components/RelatedGuides";
import { guidesForTool } from "@/lib/content/tool-guides";
import { DealFinderName } from "@/components/DealFinderName";

// searchParams-driven (?market=), so dynamic for exactly the reason the /market
// page documents at length: an ISR window on a route that reads searchParams,
// with a loading.tsx above it, served the SPINNER as the complete response for
// the first request to each unseen ?market= value. The real caching lives one
// layer down — getAllTimeRecords is day-cached per market, and getCrossRegionGaps
// reads only Card columns — so this page still touches Postgres at most once per
// market per Sydney day regardless of traffic.
export const dynamic = "force-dynamic";

/**
 * How many gap rows the board shows. This free board IS the cross-market view
 * since 2026-09-25: the Deal Finder's Cross-region tab, which ranked the same
 * rows worse (by percentage, no links), was cut and points here instead.
 */
const GAPS_SHOWN = 10;
/**
 * Candidates to consider before re-ranking — effectively "all of them".
 *
 * Costs nothing extra. computeCrossRegionRows memoizes the built row list per
 * market for 15 minutes and getCrossRegionGaps just slices it, so page size only
 * changes how much of an already-in-memory array comes back. The eligible set is
 * already narrowed to cards at least XREGION_MIN_GAP_PCT (20%) cheaper
 * elsewhere, so 500 covers it with room to spare.
 *
 * It has to be this generous BECAUSE the underlying list is sorted by
 * percentage: a $300 card 22% cheaper abroad is a ~$66 saving and belongs at the
 * top of this board, but it can sit deep in a percentage ranking behind dozens
 * of commons. A small pool would never fetch it to re-rank.
 */
const GAPS_CANDIDATES = 500;
/**
 * Minimum absolute saving, in the home market's cents, for a row to appear.
 *
 * WHY THIS EXISTS — it was added after watching the live board. getCrossRegionGaps
 * ranks by PERCENTAGE, which was the Deal Finder tab's order (since cut) and is
 * wrong for a public top-10. Percentage systematically promotes the cheapest cards: the first
 * board we shipped led with a common at S$0.50 vs US$3.99 and called it "−90.7%",
 * while a Showcase Signature with a genuine US$44 gap sat at #8. Every one of
 * those headline rows was a saving of two or three dollars — less than the
 * postage, on a card nobody ships internationally.
 *
 * $5 is deliberately a blunt instrument applied to whichever currency the
 * visitor's market uses (the five are within ~1.6× of each other, so a
 * per-currency table would be false precision). It is not "this is worth
 * doing" — international postage on a single card is realistically $5-15, and
 * the caveat below says so. It is the floor below which a row is certainly
 * noise.
 */
const GAP_MIN_SAVING_CENTS = 500;

const TITLE = "Riftbound All-Time Price Records & Cross-Market Gaps";
// The records come from the daily price history and the gaps from prices read
// twice a day, and a row links to the card's store-by-store comparison, not to
// a store (2026-09-26: it said "Updated daily" and "linked to a store").
const DESCRIPTION =
  "Riftbound all-time high and low card prices with the date each record was set, plus the biggest price gaps between markets — every card linked to its store-by-store price comparison.";

export const metadata: Metadata = {
  title: { absolute: `${TITLE} | RiftCompare` },
  description: DESCRIPTION,
  keywords: [
    "Riftbound all-time high",
    "Riftbound record card prices",
    "Riftbound price records",
    "Riftbound price gap",
    "Riftbound cheapest market",
    "Riftbound card price history",
  ],
  alternates: pageAlternates("/market/records"),
  openGraph: siteOpenGraph({ title: TITLE, description: DESCRIPTION, url: "/market/records" }),
};

function parseMarket(v: string | undefined): Country {
  return v ? normalizeCountry(v) : DEFAULT_COUNTRY;
}

/** "12 Jun 2026" — records are historical, so the year is never redundant. */
function prettyDay(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}

function CardCell({ card }: { card: RecordRow["card"] }) {
  return (
    <Link href={cardHref(card)} className="flex min-w-0 items-center gap-2 hover:text-brand-300">
      {card.imageThumbUrl && (
        // Empty alt + aria-hidden: the card name/set/collector text right beside it
        // already describes this thumbnail — same convention as /c/[token]'s
        // holdings list and UserMenu.tsx's avatar.
        // eslint-disable-next-line @next/next/no-img-element
        <img {...cardThumbProps({ imageThumbUrl: card.imageThumbUrl }, "28px")} alt={card.name} aria-hidden="true" loading="lazy" decoding="async" className="h-10 w-7 shrink-0 rounded object-cover" />
      )}
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-white">{cardDisplayName(card.name, card)}</span>
        <span className="block text-[11px] text-slate-500">
          {card.setCode} · {card.collectorNumber}
        </span>
      </span>
    </Link>
  );
}

/**
 * One records board.
 *
 * `metric` is what the board is RANKED by and is always the right-hand column
 * (from sm; on phones it drops under the card name, left-aligned, so a long
 * metric line can't squeeze the name to 0px), so the reader can see why a row
 * is where it is. Bilgewater's equivalent page ranks without showing the
 * ranking figure, which makes the order look arbitrary.
 *
 * Why phones stack (2026-09-23): the metric column is `shrink-0` and holds a
 * nowrap line of up to ~230px ('🇬🇧 £125.50 vs US$1,526.25 · −89.6%'), so in
 * one flex row the `min-w-0` name column took whatever was left — 0px at 320,
 * ~50px at 390. The rows are a two-column grid below sm instead (rank, then
 * name over metric) and flex again from sm, where the single row fits.
 */
function RecordsBoard({
  id,
  heading,
  blurb,
  rows,
  currency,
  metric,
}: {
  id: string;
  heading: string;
  blurb: string;
  rows: RecordRow[];
  currency: string;
  metric: (r: RecordRow) => { value: string; sub: string | null; tone?: "up" | "down" };
}) {
  if (rows.length === 0) return null;
  return (
    <section id={id} className="scroll-mt-40 xl:scroll-mt-36">
      <h2 className="text-xl font-extrabold text-white">{heading}</h2>
      <p className="mt-1 text-sm text-slate-400">{blurb}</p>
      <ol className="mt-3 divide-y divide-ink-800 overflow-hidden rounded-xl border border-ink-800 bg-ink-950/60">
        {rows.map((r, i) => {
          const m = metric(r);
          return (
            <li key={r.card.id} className="grid grid-cols-[1.25rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 px-3 py-2.5 sm:flex">
              <span className="num w-5 shrink-0 text-center text-xs font-bold text-slate-600">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <CardCell card={r.card} />
              </div>
              <div className="col-start-2 text-left sm:shrink-0 sm:text-right">
                <div
                  className={`num text-sm font-extrabold ${
                    m.tone === "up" ? "text-brand-400" : m.tone === "down" ? "text-rose-400" : "text-white"
                  }`}
                >
                  {m.value}
                </div>
                {m.sub && <div className="text-[11px] text-slate-500">{m.sub}</div>}
              </div>
            </li>
          );
        })}
      </ol>
      {/* The series is lib/price-history.ts's GLOBAL one (historySource):
          the cheapest price across AU/US/UK/SG, written daily (weekly from
          2026-08-31 to 2026-10-03), converted on read. It once said "across
          every tracked store in this market" — never true of the market. */}
      <p className="mt-2 text-[11px] text-slate-600">
        Each price comes from the history we record for the card every day: its cheapest in-stock listing across
        Australia, the US, the UK and Singapore, converted into this market&apos;s currency.
      </p>
    </section>
  );
}

function GapsBoard({
  gaps,
  homeCountry,
}: {
  gaps: { gap: CrossRegionGap; savingCents: number }[];
  homeCountry: Country;
}) {
  const home = COUNTRIES[homeCountry];
  // Deal Finder links here as /market/records?market=XX#gaps. With nothing over
  // the floor the anchor still lands on a heading that says so, rather than on
  // nothing (the board used to render null, and #gaps went nowhere).
  if (gaps.length === 0) {
    return (
      <section id="gaps" className="scroll-mt-40 xl:scroll-mt-36">
        <h2 className="text-xl font-extrabold text-white">Biggest cross-market price gaps</h2>
        <p className="mt-1 text-sm text-slate-400">
          No card is at least {formatMoney(GAP_MIN_SAVING_CENTS, home.currency)} cheaper in another tracked market than in{" "}
          {home.place} right now.
        </p>
      </section>
    );
  }
  return (
    <section id="gaps" className="scroll-mt-40 xl:scroll-mt-36">
      <h2 className="text-xl font-extrabold text-white">Biggest cross-market price gaps</h2>
      <p className="mt-1 text-sm text-slate-400">
        Cards that cost meaningfully less in another tracked market than they do in {home.place}, ranked by the
        size of the gap in money, before postage or customs. Converted at our reference exchange rate so the two
        figures are comparable.
      </p>
      {/* Rows stack on phones exactly like RecordsBoard's (see its doc comment):
          this board's metric line is the long one that zeroed the name. */}
      <ol className="mt-3 divide-y divide-ink-800 overflow-hidden rounded-xl border border-ink-800 bg-ink-950/60">
        {gaps.map(({ gap: g, savingCents }, i) => (
          <li key={g.card.id} className="grid grid-cols-[1.25rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 px-3 py-2.5 sm:flex">
            <span className="num w-5 shrink-0 text-center text-xs font-bold text-slate-600">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <CardCell card={g.card} />
            </div>
            {/* The saving leads and the percentage is secondary, matching how the
                board is now ranked. A number that is not what the list is sorted
                by must not be the biggest thing in the row. */}
            <div className="col-start-2 text-left sm:shrink-0 sm:text-right">
              <div className="num text-sm font-extrabold text-brand-400">
                {formatMoney(savingCents, g.homeCurrency)} less
              </div>
              <div className="text-[11px] text-slate-500">
                {COUNTRIES[g.awayCountry].flag} {formatMoney(g.awayCentsNative, g.awayCurrency)} vs{" "}
                {formatMoney(g.homeCents, g.homeCurrency)} · −{g.gapPct}%
              </div>
            </div>
          </li>
        ))}
      </ol>
      {/* The honest caveat. A gap is not a saving until the card is in your hands,
          and none of international postage, customs or whether that market's
          stores ship abroad is modelled here. The link below is to the list that
          IS actionable where you live: cards below TCGplayer market at stores in
          your own market. It used to promise a sortable cross-market screener
          in Deal Finder — a tab with no sort and no store links, cut 2026-09-25.
          It names no market on purpose: this board's market comes from
          ?market=, Deal Finder's from the visitor's own market setting, and the
          two differ whenever someone browses another market's board. */}
      <p className="mt-2 text-[11px] text-slate-600">
        Informational: shipping internationally, customs and whether an overseas store ships to you are not included, and can
        easily exceed the gap. For cards selling below TCGplayer market at stores in your own market, see{" "}
        <Link href="/tools/deal-finder" className="text-brand-400 hover:underline">
          <DealFinderName />
        </Link>
        .
      </p>
    </section>
  );
}

export default async function MarketRecordsPage({ searchParams }: { searchParams: { market?: string } }) {
  const country = parseMarket(searchParams.market);
  const info = COUNTRIES[country];
  const currency = currencyOf(country);

  const [records, gapPage] = await Promise.all([
    getAllTimeRecords(country, RECORDS_LIST_SIZE),
    getCrossRegionGaps(country, 1, GAPS_CANDIDATES),
  ]);

  // Re-rank by MONEY, not percentage — see GAP_MIN_SAVING_CENTS. Done here
  // rather than in getCrossRegionGaps, which keeps the plain percentage order
  // (tests/market-records.test.ts pins the ranking to this page).
  const gaps = gapPage.items
    .map((g) => ({ gap: g, savingCents: g.homeCents - g.awayCentsConverted }))
    .filter((r) => r.savingCents >= GAP_MIN_SAVING_CENTS)
    .sort((a, b) => b.savingCents - a.savingCents)
    .slice(0, GAPS_SHOWN);

  const asOf = prettyDay(records.asOf);
  // The off-peak and at-low boards compare today's price only with prices on
  // the CURRENT pricing basis (lib/market-records.ts, 2026-09-25), so they are
  // records since the basis started, not all-time — and they say so.
  const since = prettyDay(records.currentSince);
  const hasRecords = records.peaks.length > 0 || records.offPeak.length > 0 || records.atLow.length > 0;
  const hasAnything = hasRecords || gaps.length > 0;

  const sections = [
    ...(gaps.length ? [{ id: "gaps", label: "Price gaps" }] : []),
    ...(records.peaks.length ? [{ id: "highs", label: "All-time highs" }] : []),
    ...(records.offPeak.length ? [{ id: "off-peak", label: "Off their peak" }] : []),
    ...(records.atLow.length ? [{ id: "lows", label: since ? "At their lows" : "At all-time lows" }] : []),
  ];

  // Stated from lib/market-records.ts (2026-09-26): the record series is the
  // weekly worldwide low (historySource), not a daily per-market price, and the
  // floor is a count of recorded prices (MIN_DAYS), not two weeks of days.
  const FAQS = [
    {
      q: "What does an all-time high mean on RiftCompare?",
      a: `The highest price in the history we keep for that card, shown in ${currency}. Each point in that history is the cheapest in-stock listing we tracked across Australia, the US, the UK and Singapore at the time, converted, so a record was a real asking price, not an average or an estimate.`,
    },
    {
      q: "How far back does the record go?",
      a: "As far back as the price history we keep for every card, which now records one price a week. A card needs several recorded prices before it can appear here at all — a card priced once or twice technically has an all-time high, and it would not mean anything.",
    },
    {
      q: "Can I actually buy at the cross-market price?",
      a: "Sometimes. The gap is real — it is two live in-stock prices converted into one currency — but international postage, customs and whether that market's stores ship to you are not included, and on a cheap card they will usually swallow the gap entirely. It is most useful on expensive singles.",
    },
    {
      q: "How often does this update?",
      a: "The record boards move once a day, when the new daily price is recorded. The cross-market gaps read current prices, which our import refreshes twice a day. Every record carries the date it was set, so you can see exactly how current it is.",
    },
  ];
  const faqLd = faqPage(FAQS);
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Market Index", item: `${SITE_URL}/market` },
      { "@type": "ListItem", position: 3, name: "Price Records", item: `${SITE_URL}/market/records` },
    ],
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }} />
      {faqLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />}

      <header className="space-y-3">
        <nav aria-label="Breadcrumb" className="text-xs text-slate-500">
          <Link href="/market" className="hover:text-brand-400">
            Market Index
          </Link>{" "}
          / <span className="text-slate-400">Price records</span>
        </nav>
        <h1 className="text-3xl font-extrabold text-white sm:text-4xl">Riftbound price records &amp; market gaps</h1>
        {/* How both boards are built and read (2026-09-26, "Blog and tools,
            joined up"): lib/content/hub-intros.ts, in place of a lede that
            called the records this market's own daily prices. */}
        <HubIntro path="/market/records" className="max-w-3xl space-y-2.5 text-sm leading-relaxed text-slate-400" />
        <div className="flex flex-wrap items-center gap-3">
          <MarketSwitcher
            value={country}
            basePath="/market/records"
            label="Choose the market these records cover"
          />
          {asOf && <span className="text-xs text-slate-500">Latest data {asOf}</span>}
        </div>
      </header>

      {!hasAnything ? (
        <AnswerBox heading="No records yet">
          We do not have enough recorded price history to publish records for {info.place} yet. Records need several weeks of
          recorded prices behind them, and we would rather show nothing than call a price seen once or twice an all-time
          high.{" "}
          <Link href="/movers" className="text-brand-400 hover:underline">
            This week&apos;s movers
          </Link>{" "}
          work from a shorter window.
        </AnswerBox>
      ) : (
        <>
          <AnswerBox
            points={[
              `Records are shown for ${info.flag} ${info.place}, in ${currency}.`,
              "Each recorded price is the cheapest in-stock listing across Australia, the US, the UK and Singapore at the time, converted.",
              "Cards need several recorded prices before they can hold a record.",
            ]}
          >
            An all-time high here was a real asking price — the cheapest in-stock listing we tracked when it was set, not a
            market average. The cross-market board below shows where the same card is listed cheaper somewhere else right
            now.
          </AnswerBox>

          {sections.length > 1 && <MarketSectionNav sections={sections} />}

          <Reveal>
            <GapsBoard gaps={gaps} homeCountry={country} />
          </Reveal>

          <AdSlot />

          <Reveal>
            <RecordsBoard
              id="highs"
              heading="All-time highs"
              blurb={`The most expensive a card has ever been in ${info.place}, and the day it got there.`}
              rows={records.peaks}
              currency={currency}
              metric={(r) => ({
                value: formatMoney(r.peakCents, currency),
                sub: prettyDay(r.peakDay) ? `set ${prettyDay(r.peakDay)}` : `${r.days} days tracked`,
              })}
            />
          </Reveal>

          <Reveal>
            <RecordsBoard
              id="off-peak"
              heading={since ? `Furthest below their high since ${since}` : "Furthest below their all-time high"}
              blurb={
                since
                  ? `Cards trading well under their own highest price since ${since}, when the way we source one of our prices changed — earlier prices are not compared with later ones. Measured at each card's latest recorded price.`
                  : "Cards trading well under their own record, measured at each card's latest recorded price."
              }
              rows={records.offPeak}
              currency={currency}
              metric={(r) => ({
                value: `−${r.offPeakPct}%`,
                sub: `${formatMoney(r.nowCents, currency)} · peak ${formatMoney(r.peakCents, currency)}`,
                tone: "up",
              })}
            />
          </Reveal>

          <Reveal>
            <RecordsBoard
              id="lows"
              heading={since ? `At their lowest since ${since}` : "At their all-time low"}
              blurb={
                since
                  ? `Cards sitting at, or within a couple of percent of, the cheapest we have recorded them since ${since}, after coming down from a higher price in that time.`
                  : "Cards sitting at, or within a couple of percent of, the cheapest we have ever recorded them."
              }
              rows={records.atLow}
              currency={currency}
              metric={(r) => ({
                value: formatMoney(r.nowCents, currency),
                sub: prettyDay(r.troughDay) ? `low set ${prettyDay(r.troughDay)}` : `${r.days} days tracked`,
                tone: "down",
              })}
            />
          </Reveal>
        </>
      )}

      {/* The guides behind both boards, after the data. */}
      <RelatedGuides guides={guidesForTool("/market/records")} className="card-surface p-5" />

      <HubFaq faqs={FAQS} />

      <nav className="flex flex-wrap gap-2 border-t border-ink-800 pt-6 text-sm">
        <Link href="/market" className="chip border border-ink-700 px-3 py-1.5 hover:border-brand-500">
          The RiftCompare Index →
        </Link>
        <Link href="/movers" className="chip border border-ink-700 px-3 py-1.5 hover:border-brand-500">
          This week&apos;s movers →
        </Link>
        <Link href="/tools/deal-finder" className="chip border border-ink-700 px-3 py-1.5 hover:border-brand-500">
          <DealFinderName /> →
        </Link>
      </nav>
    </div>
  );
}
