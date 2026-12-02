import Link from "next/link";
import { CardTile } from "@/components/CardTile";
import { getCheapestCards, getPopularCards, getValuableCards } from "@/lib/cheapest-cards";
import { getHomeStats } from "@/lib/home-stats";
import { getPriceMovers } from "@/lib/price-history";
import { COUNTRIES } from "@/lib/country";
import { SETS } from "@/lib/constants";
import { ebayLabel } from "@/lib/affiliate";
import { cardHref } from "@/lib/card-url";
import { SITE_URL } from "@/lib/site";
import { breadcrumb, faqPage, ldJson, webPage } from "@/lib/jsonld";
import {
  COMPARE_PLACE,
  COMPARE_REGIONS,
  comparePricesPath,
  comparePricesTitle,
  type CompareRegion,
} from "@/lib/compare-prices";

// Shared body for the five per-region "Compare Riftbound Card Prices" landing
// pages (/au, /uk, /sg, /ca, /eu + /compare-riftbound-card-prices). Modelled on
// DexCompare's live /<region>/compare-pokemon-card-prices page: intro with real
// counts from this site's own data, most-searched, cheapest, most-valuable,
// price drops, by-set, by-market, FAQ + FAQPage/BreadcrumbList/ItemList JSON-LD.
//
// Every data read fails open to an empty section (the gallery route's pattern):
// a database blip must render a thinner page, never a 500 on an indexed URL,
// and this is also what lets the route build with no database at all. Counts
// are never printed as 0 — an unknown count drops out of the copy instead.
// Prices are ranked by item price, with postage only where a store publishes
// it (tests/site-claims.test.ts bans "delivered cost" ranking claims).
export async function CompareRiftboundPricesPage({ region }: { region: CompareRegion }) {
  const info = COUNTRIES[region];
  const place = COMPARE_PLACE[region];
  const path = comparePricesPath(region);
  const title = comparePricesTitle(region);

  const [stats, popularCards, cheapestCards, valuableCards, movers] = await Promise.all([
    getHomeStats().catch(() => null),
    getPopularCards(12, region).catch(() => []),
    getCheapestCards(12, region).catch(() => []),
    getValuableCards(12, region).catch(() => []),
    getPriceMovers(region, 6).catch(() => ({ spiking: [], plummeting: [], value: [] })),
  ]);

  const stat = stats?.statsByCountry[region];
  const liveStores = stats?.liveStoresByCountry?.[region] ?? null;
  const priced = stat?.priced ?? null;
  const storeWord = stat?.stores === 1 ? "store" : "stores";
  const drops = movers.plummeting.filter((m) => m.pct !== 0).slice(0, 6);
  const releasedSets = SETS.filter((s) => !s.comingSoon);

  const faqs = [
    {
      q: `Where can I buy Riftbound cards in ${place}?`,
      a:
        liveStores && liveStores > 0
          ? `RiftCompare tracks ${liveStores} ${info.adjective} ${storeWord} stocking Riftbound: League of Legends TCG singles and sealed product, plus ${ebayLabel(region)}, and lists every result cheapest first by item price. Where a store publishes its postage to ${place}, the delivered total is shown beside the price; otherwise postage is added at that store's checkout.`
          : `RiftCompare tracks ${info.adjective} stores stocking Riftbound: League of Legends TCG singles and sealed product, plus ${ebayLabel(region)}, and lists every result cheapest first by item price. Where a store publishes its postage to ${place}, the delivered total is shown beside the price; otherwise postage is added at that store's checkout.`,
    },
    {
      q: `Are prices shown in ${info.currency}?`,
      a: `Yes — every store price on this page and across the ${info.adjective} store listings is in ${info.currency}, the real currency those stores charge in. Figures from our weekly worldwide price history, such as the 7-day change and price drops, are converted into ${info.currency} at our reference rate.`,
    },
    {
      q: `How do I find the cheapest Riftbound card prices in ${place}?`,
      a: `Search or browse the card database — every card shows its lowest live price in your market, cheapest first by item price. Open a card for the full store-by-store comparison, and use Best Basket when buying several cards at once: once each store's measured postage is counted, one or two stores can beat buying each card wherever it is lowest.`,
    },
    {
      q: `How often are Riftbound prices in ${place} updated?`,
      a: `Store prices are imported twice a day, and the counts and lists on this page refresh with them. Stock and prices can change between our update and your visit, so always confirm the final price at checkout — the comparison reflects each store's most recent listed price.`,
    },
  ];

  return (
    <div className="flex flex-col gap-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: ldJson(
            webPage({
              name: title,
              href: path,
              description: `Compare live Riftbound card prices in ${place} across ${info.adjective} stores and eBay, cheapest first by item price.`,
              type: "CollectionPage",
            }),
            breadcrumb([{ name: `Compare Riftbound Card Prices in ${place}`, href: path }]),
            faqPage(faqs),
            ...(popularCards.length > 0
              ? [
                  {
                    "@context": "https://schema.org",
                    "@type": "ItemList",
                    name: `Most popular Riftbound cards in ${place}`,
                    itemListElement: popularCards.map((c, i) => ({
                      "@type": "ListItem",
                      position: i + 1,
                      name: c.name,
                      url: `${SITE_URL}/card/${c.slug ?? c.id}`,
                    })),
                  },
                ]
              : []),
          ),
        }}
      />

      {/* Hero */}
      <section className="card-surface relative overflow-hidden">
        <div className="border-l-2 border-brand-500 bg-ink-900 px-6 py-8 sm:px-8 sm:py-10">
          <nav className="mb-3 flex items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-slate-300">Home</Link>
            <span>/</span>
            <span className="text-slate-300">Compare Riftbound Card Prices in {place}</span>
          </nav>
          <h1 className="text-2xl font-extrabold text-white sm:text-4xl">{title}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-400 sm:text-base">
            Compare live Riftbound card prices in {place} — every Riftbound: League of Legends TCG single and
            sealed product, across {info.adjective} stores plus {ebayLabel(region)}, cheapest first by item price.
            {priced && priced > 0 ? (
              <>
                {" "}
                <span className="num text-slate-300">{priced.toLocaleString()}</span> cards priced in this market
              </>
            ) : null}
            {liveStores && liveStores > 0 ? (
              <>
                {" "}
                across <span className="num text-slate-300">{liveStores}</span> {info.adjective} {storeWord} with
                live listings
              </>
            ) : null}
            , updated twice a day. Open any card to see every store&apos;s price side by side, with the delivered
            total shown where the store publishes its postage.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/browse" className="btn-primary">Browse every card →</Link>
            <Link href="/browse?priced=1&sort=price_asc" className="btn-ghost">Cheapest cards in {place}</Link>
            <Link href="/movers" className="btn-ghost">Biggest price drops</Link>
          </div>
        </div>
      </section>

      {/* Most popular right now */}
      {popularCards.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-extrabold text-white">Most popular Riftbound cards in {place} right now</h2>
          <p className="mb-4 max-w-3xl text-sm leading-relaxed text-slate-400">
            The most-searched Riftbound singles in {place}, cheapest first by item price in {info.currency}. These
            are the cards {info.adjective} players are looking up most — chase cards and deck staples first.
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {popularCards.map((c) => (
              <CardTile key={c.id} card={c} />
            ))}
          </div>
        </section>
      )}

      {/* Cheapest today */}
      {cheapestCards.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-extrabold text-white">Cheapest Riftbound cards in {place} today</h2>
          <p className="mb-4 max-w-3xl text-sm leading-relaxed text-slate-400">
            The lowest-priced Riftbound singles available in {place} right now, cheapest first — well-stocked
            bargains lead, so the cheapest card here is one you can actually buy.
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {cheapestCards.map((c) => (
              <CardTile key={c.id} card={c} />
            ))}
          </div>
        </section>
      )}

      {/* Highest-priced in stock */}
      {valuableCards.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-extrabold text-white">Highest-priced Riftbound cards in stock</h2>
          <p className="mb-4 max-w-3xl text-sm leading-relaxed text-slate-400">
            The most valuable Riftbound singles in {place} right now — the chase printings collectors are paying
            the most for, with live prices in {info.currency}.
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {valuableCards.map((c) => (
              <CardTile key={c.id} card={c} />
            ))}
          </div>
        </section>
      )}

      {/* Biggest price drops */}
      {drops.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-extrabold text-white">Biggest Riftbound price drops in {place} this week</h2>
          <p className="mb-4 max-w-3xl text-sm leading-relaxed text-slate-400">
            Cards whose lowest price fell the most against their recent high. A drop is a buying window, not a
            guarantee — check the card page for the full price history before buying.
          </p>
          <ul className="divide-y divide-ink-800 border-y border-ink-800">
            {drops.map((m) => (
              <li key={m.card.id} className="flex items-baseline justify-between gap-3 py-3">
                <Link href={cardHref(m.card)} className="font-semibold text-white hover:text-brand-300">
                  {m.card.name}
                  <span className="ml-2 text-sm font-normal text-slate-500">{m.card.setName}</span>
                </Link>
                <span className="num shrink-0 text-sm font-semibold text-emerald-400">
                  {Math.abs(m.pct).toFixed(1)}% down
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm">
            <Link href="/movers" className="font-semibold text-brand-300 underline-offset-2 hover:underline">
              See all Riftbound price movers →
            </Link>
          </p>
        </section>
      )}

      {/* Compare by set */}
      <section>
        <h2 className="mb-4 text-xl font-extrabold text-white">Compare Riftbound card prices by set</h2>
        <p className="mb-4 max-w-3xl text-sm leading-relaxed text-slate-400">
          Every released Riftbound set, priced card by card in {place}. Start with the newest set, or go back to
          Origins for the cards that started it all.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {releasedSets.map((s) => (
            <Link
              key={s.slug}
              href={`/sets/${s.slug}`}
              className="card-surface block px-5 py-4 hover:border-brand-500"
            >
              <span className="font-semibold text-white">{s.name}</span>
              {s.totalCards ? (
                <span className="ml-2 text-sm text-slate-500">{s.totalCards} cards</span>
              ) : null}
              <span className="mt-1 block text-sm text-slate-400">Compare prices in {place} →</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Compare by market */}
      <section>
        <h2 className="mb-4 text-xl font-extrabold text-white">Compare Riftbound card prices in other markets</h2>
        <p className="mb-4 max-w-3xl text-sm leading-relaxed text-slate-400">
          The same comparison, priced in each market&apos;s own currency from its own stores. Prices differ by
          market — a card that is cheapest in {place} is not always cheapest everywhere.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {COMPARE_REGIONS.filter((r) => r !== region).map((r) => (
            <Link
              key={r}
              href={comparePricesPath(r)}
              className="card-surface block px-5 py-4 hover:border-brand-500"
            >
              <span className="font-semibold text-white">{COMPARE_PLACE[r]}</span>
              <span className="mt-1 block text-sm text-slate-400">Compare Riftbound card prices in {COMPARE_PLACE[r]} →</span>
            </Link>
          ))}
          <Link href="/" className="card-surface block px-5 py-4 hover:border-brand-500">
            <span className="font-semibold text-white">United States</span>
            <span className="mt-1 block text-sm text-slate-400">RiftCompare homepage — the US market →</span>
          </Link>
        </div>
      </section>

      {/* FAQ */}
      <section className="max-w-3xl">
        <h2 className="mb-4 text-xl font-extrabold text-white">Comparing Riftbound card prices in {place} — FAQ</h2>
        <div className="divide-y divide-ink-800 border-t border-ink-800">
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
    </div>
  );
}
