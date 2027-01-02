import Link from "next/link";
import { InlineAds } from "@/components/InlineAds";
import { AdSlot } from "@/components/AdSlot";
import { RelatedGuides } from "@/components/RelatedGuides";
import { CHAMPIONS } from "@/lib/champions";
import { SETS } from "@/lib/constants";
import { DOMAIN_PAGES } from "@/lib/domains";
import { SITE_URL } from "@/lib/site";
import { guidesForTool } from "@/lib/content/tool-guides";
import { browseQuery, type BrowseParams, type BrowseView as View } from "@/lib/browse-view";
import { isCleanPagination } from "@/lib/browse-seo";
import { BrowseMarketBoard, BrowseMarketWord } from "./BrowseMarketBoard";
import { DatabaseFan } from "./DatabaseFan";
import { FilterDeck } from "./FilterDeck";
import { RegionLine } from "@/components/RegionLine";

// Breakout Google Trends champions get first billing in the cross-link row
// below. Deliberately a short curated list, not all ~80 champions — this is
// a discovery aid on the default view, not a directory (that's what
// /champions itself, linked right after these, is for).
const POPULAR_CHAMPION_SLUGS = ["vex", "draven", "azir", "leblanc", "irelia"];

// The card list, drawn by both of its routes (2026-11-05, DECISIONS.md "The card
// list becomes one CDN copy per URL"): app/browse/page.tsx renders the baseline
// market and is kept by the CDN; app/browse/search/page.tsx renders a metered
// text search for the visitor's own market. One tree, so the two can never
// drift: the JSON-LD, the filters, the intro and the BrowseMarketBoard island,
// which swaps in the visitor's market where the view is not pinned.
export function BrowseView({
  searchParams,
  view,
  pinned,
  before,
  setBox,
  lead,
}: {
  searchParams: BrowseParams;
  view: View;
  /** The view is the visitor's already (a `?market=` link or a metered search): the island fetches nothing. */
  pinned: boolean;
  /** The search route's quota tick, drawn first in the results column. */
  before?: React.ReactNode;
  /** bb1 (lib/browse-box-boot.ts): the set's booster box block, drawn above the results on /browse only. */
  setBox?: React.ReactNode;
  /** One price in the page's first line (lib/wanted-card.ts): /browse only, the search results have no intro. */
  lead?: React.ReactNode;
}) {
  const { country, q, page, totalPages, cards } = view;
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Browse Cards", item: `${SITE_URL}/browse` },
    ],
  };
  const collectionLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Riftbound Card Database — All Cards & Prices",
    // Matches the page's canonical: clean paginated views self-canonicalise, so
    // their structured data must not contradict that with a bare /browse url.
    url:
      page > 1 && isCleanPagination(searchParams) && page <= totalPages
        ? `${SITE_URL}/browse?page=${page}`
        : `${SITE_URL}/browse`,
    description:
      "Browse every Riftbound TCG card and compare live prices across stores to find the cheapest place to buy Riftbound singles. Updated twice a day.",
    isPartOf: { "@id": `${SITE_URL}/#website` },
    // ItemList of the cards actually rendered on this page (ranked positionally).
    ...(cards.length > 0
      ? {
          mainEntity: {
            "@type": "ItemList",
            itemListElement: cards.map((c, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: c.name,
              url: `${SITE_URL}/card/${c.slug ?? c.id}`,
            })),
          },
        }
      : {}),
  };
  const word = (what: "place" | "currency" | "ebay-us-note") => <BrowseMarketWord baseline={country} pinned={pinned} what={what} />;

  return (
    <div className="db">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([breadcrumbLd, collectionLd]) }}
      />
      <section className="min-w-0">
        {before}
        {!q && (
          <div className="db-head">
            <div className="db-words">
            {/* H1 carries the same exact phrase as the <title> (see
                browseMetadata's comment for why this page owns "Riftbound card
                list"). "Buy Riftbound Cards" — the previous H1 — moves into the
                subhead rather than being dropped, so the buy intent it carried is
                still on the page in visible copy. Market list corrected here too:
                it named AU/US/UK only, three launches out of date. */}
            <h1 className="font-display">Riftbound Card List</h1>
            <p className="db-lead">
              {lead && <>{lead} </>}
              Browse every single and buy Riftbound cards for less: live prices from local stores in the US, AU, UK,
              Singapore, Canada &amp; the EU.
            </p>
            {/* How to read the grid (2026-09-26, "Blog and tools, joined up" in
                DECISIONS.md): what a tile's price is, how fresh it is, and where
                postage comes in — the card list had none of it. Under the H1 by
                the owner's brief; kept to two short paragraphs so the grid still
                starts high on a phone. Written for the visitor's own market
                (place and currency): the
                baseline's words in the HTML, theirs after hydration
                (BrowseMarketWord), so it costs no query and no cookie read.
                ONE LINE UNTIL OPENED since 2026-11-13 (owner: "the product's very easy to access"; DECISIONS.md
                "Minimal redesign"): on a 390px phone the two paragraphs filled the first screen and no card was on
                it. A native <details>, closed: still under the H1, and every word still in the server HTML. */}
            <details className="group/read mt-1 max-w-2xl">
              <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-semibold text-brand-400 hover:underline [&::-webkit-details-marker]:hidden">
                How to read these prices
                <svg className="h-3.5 w-3.5 shrink-0 transition-transform group-open/read:rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </summary>
              <div className="space-y-2 pb-2 text-sm leading-relaxed text-slate-400">
                <p>
                  A tile&apos;s &ldquo;from&rdquo; price is the cheapest in-stock listing we have for that card in{" "}
                  {word("place")}, in {word("currency")} — the item price, before postage
                  {word("ebay-us-note")}.
                  &ldquo;Stocked elsewhere&rdquo; means no seller in {word("place")} has it in stock but
                  another market does. Prices come from two imports a day, at 07:00 and 19:00 UTC.
                </p>
                <p>
                  The list opens on the cards searched and viewed most here; sort it by price, name or set and
                  card number, or filter by set, domain, rarity, type or printing. Open a card for every store&apos;s price,
                  cheapest first by item price, with the delivered total shown where the store publishes its postage (
                  <Link href="/methodology#ordering" className="text-brand-400 hover:underline">how we compare</Link>
                  ). For every card&apos;s price in one table, sorted dearest first, see the{" "}
                  <Link href="/price-guide" className="text-brand-400 hover:underline">Riftbound price guide</Link>. New to buying? See{" "}
                  <Link href="/guides/where-to-buy-riftbound-cards" className="text-brand-400 hover:underline">where to buy Riftbound cards</Link>{" "}
                  in each market.
                </p>
              </div>
            </details>
            </div>
            <DatabaseFan cards={cards} />
          </div>
        )}
        {!q && (
          <>
            {/* The compact TCGplayer strip on the first screen, wherever the side rails do not reach (owner, 2026-12-30). A search has no top strip: its results lead. */}
            <RegionLine />
            <InlineAds at="top" pageType="browse" className="mt-2" />
          </>
        )}

        {/* The count, controls, eBay search, active filters, EbayPicks, sealed
            matches, grid and pager for the visitor's market; the HTML carries
            the baseline market's (see the island). EbayPicks never gets the
            visitor's query: it sells the newest set's chase cards. */}
        {setBox}
        {/* The market column's currency, which honours ?market= (country above). */}
        <FilterDeck currency={view.currency} />
        <BrowseMarketBoard
          baseline={view}
          query={browseQuery(searchParams)}
          pinned={pinned}
          marketParam={searchParams.market || undefined}
          picks={<InlineAds className="mt-6" pageType="browse" at={q ? undefined : "bottom"} />}
          guides={<RelatedGuides guides={guidesForTool("/browse")} />}
        />

        {!q && (
          <>
            {/* Popular-champion cross-links — /browse had no path into the
                per-champion hub pages at all (card pages already link to
                them; this was the other half the brief asked for). Only
                on the default view, matching the H1/subhead above it, so a
                filtered/searched view (noindexed, canonicalized to plain
                /browse) doesn't carry a duplicate set of the same links.

                tap-link on both (2026-09-23): the chips measured 26px tall and
                "All champions" 95x16 at 390. `.chip` itself stays a badge (the
                TrendingChips precedent); tap-link is 24px on a mouse, 48px on touch. */}
            {/* The filter pills above are buttons; these are the links a crawler (and a visitor who wants a page to share) can follow. */}
            {[
              { label: "Card lists by set:", links: SETS.map((s) => ({ href: `/sets/${s.slug}`, name: s.name })) },
              { label: "By domain:", links: DOMAIN_PAGES.map((d) => ({ href: `/domains/${d.slug}`, name: d.label })) },
            ].map((row) => (
              <div key={row.label} className="mt-6 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-slate-500">{row.label}</span>
                {row.links.map((l) => (
                  <Link key={l.href} href={l.href} prefetch={false} className="chip tap-link border border-ink-700 px-2.5 py-1 font-semibold text-slate-300 transition-colors hover:border-brand-500 hover:text-white">
                    {l.name}
                  </Link>
                ))}
              </div>
            ))}
            <div className="mt-6 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-500">Popular champions:</span>
              {POPULAR_CHAMPION_SLUGS.map((slug) => {
                const champ = CHAMPIONS.find((c) => c.slug === slug);
                if (!champ) return null;
                return (
                  <Link
                    key={slug}
                    href={`/champions/${slug}`}
                    className="chip tap-link border border-ink-700 px-2.5 py-1 font-semibold text-slate-300 transition-colors hover:border-brand-500 hover:text-white"
                  >
                    {champ.name}
                  </Link>
                );
              })}
              <Link href="/champions" className="tap-link text-brand-400 hover:underline">
                All champions →
              </Link>
            </div>
          </>
        )}

        {/* Below the results (was above, ahead of EbayPicks) — a visitor
            searching a card wants to see matches first; the ad now sits after
            them instead of being the first thing rendered. */}
        <AdSlot format="horizontal" height={90} className="mt-6" />
      </section>
    </div>
  );
}
