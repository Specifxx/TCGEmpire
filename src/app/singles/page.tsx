import { InlineAds } from "@/components/InlineAds";
import type { Metadata } from "next";
import { Fragment } from "react";
import Link from "next/link";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/db";
import { SETS, DOMAIN_KEYS, domainInfo, hasSetHub } from "@/lib/constants";
import { SITE_URL } from "@/lib/site";
import { CONTENT_TAG } from "@/lib/revalidate-content";
import { COUNTRY_GUIDE_SLUGS, pageAlternates, siteOpenGraph } from "@/lib/seo";
import { EbayBuyCta } from "@/components/EbayBuyCta";
import { RelatedGuides } from "@/components/RelatedGuides";
import { COUNTRY_LIST } from "@/lib/country";
import { getArticles } from "@/lib/articles";
import { articleHref, guidesForTool } from "@/lib/content/tool-guides";
import { getPopularCards } from "@/lib/cheapest-cards";
import { pickPrice } from "@/lib/country";
import { formatMoney } from "@/lib/format";
import { RegionLine } from "@/components/RegionLine";

// SEO hub for the "Riftbound singles" search intent. Market-neutral, richly
// internally-linked, indexable — funnels searchers into the database / sets /
// domains where the live price comparison lives. Deliberately light on DB reads
// (one cached count) to keep egress negligible. A day since 2026-10-14, the
// count's cache with it (DECISIONS.md, "Cached pages refresh every 6 to 24
// hours", 2026-10-14).
export const revalidate = 86400;

export const metadata: Metadata = {
  title: { absolute: "Buy Riftbound Singles — Compare Prices | RiftCompare" },
  description:
    "The cheapest place to buy Riftbound singles — compare live prices across stores in AU, the US, the UK, Singapore, Canada & the EU. Updated twice a day.",
  keywords: [
    "Riftbound singles",
    "buy Riftbound singles",
    "cheapest Riftbound singles",
    "Riftbound single cards",
    "Riftbound TCG singles",
    "Riftbound card prices",
    "compare Riftbound singles",
  ],
  alternates: pageAlternates("/singles"),
  openGraph: siteOpenGraph({
    title: "Buy Riftbound Singles — Compare Prices",
    description:
      "Compare live prices for every Riftbound single across stores in AU, the US, the UK, Singapore, Canada & the EU — cheapest first, updated twice a day. Free.",
    url: "/singles",
  }),
};

const FAQS: { q: string; a: string }[] = [
  {
    q: "What are Riftbound singles?",
    a: "Riftbound singles are individual cards from the Riftbound: League of Legends TCG, sold one at a time rather than in sealed booster packs or boxes. Buying singles lets you get exactly the cards you need for a deck — champions, spells, gear and runes — without opening packs and hoping.",
  },
  {
    q: "Where can I buy Riftbound singles?",
    a: "RiftCompare compares live singles prices across a wide range of local stores in Australia, the US, the UK, Singapore, Canada and the EU, plus eBay. Search any card to see every store's price for that single, cheapest first by item price, and click straight through to buy from the store you choose.",
  },
  {
    q: "How do I find the cheapest Riftbound singles?",
    a: "Search or browse the card database — every single shows its lowest live price in your market. Open a card for the full store-by-store comparison, cheapest first by item price, with the delivered total shown where the store publishes its postage. For several cards at once, Best Basket prices the whole order with each store's measured postage — once postage is counted, one or two stores can beat buying each card wherever it is lowest.",
  },
  {
    q: "Are Riftbound singles cheaper than buying packs?",
    a: "For a specific card you want, singles are almost always cheaper and more reliable than chasing it through packs. Packs are for the fun of opening and for chase-card gambling; singles are how you build a deck efficiently. RiftCompare shows the exact singles price so you can decide.",
  },
  {
    q: "Are the singles prices on RiftCompare accurate?",
    a: "Prices are pulled directly from each store's live public listings and refreshed twice a day, in each market's local currency. Stock and prices can change between our update and your visit, so always confirm the final price at checkout — but the comparison reflects each store's most recent listed price.",
  },
];

// Search Recovery, 2026-12-03 (owner: "capture more of those keywords"; "riftbound singles" and "buy riftbound singles" sat at
// position 31 on a page of links with no prices). The most-searched singles with today's lowest US listing and how many
// US stores have them in stock, server-rendered, so the page answers the search it is for. One bounded read, cached a day like
// the page; getPopularCards does not cache itself.
const WANTED = 20;
function getWanted() {
  return unstable_cache(() => getPopularCards(WANTED, "US"), ["singles-wanted-us"], { revalidate: 86400, tags: [CONTENT_TAG] })().catch(() => []);
}

async function getTotal(): Promise<number> {
  return unstable_cache(() => prisma.card.count(), ["singles-total"], { revalidate: 86400, tags: [CONTENT_TAG] })().catch(() => 0);
}

export default async function SinglesPage() {
  const [total, wanted] = await Promise.all([getTotal(), getWanted()]);
  const published = getArticles();
  const marketGuides = COUNTRY_LIST.flatMap((c) => {
    const a = published.find((x) => x.slug === COUNTRY_GUIDE_SLUGS[c.code]);
    return a ? [{ href: articleHref(a), label: c.label }] : [];
  });

  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Riftbound Singles", item: `${SITE_URL}/singles` },
    ],
  };
  const collectionLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Buy Riftbound Singles — Compare Prices",
    url: `${SITE_URL}/singles`,
      // Edges back to the site-level graph in app/layout.tsx. Without them this
      // node is an island and the Organization/WebSite entity signals — sameAs,
      // areaServed, knowsAbout — don't propagate to the page.
      isPartOf: { "@id": `${SITE_URL}/#website` },
      publisher: { "@id": `${SITE_URL}/#org` },
    description: "Compare live prices for every Riftbound single across stores in Australia, the US, the UK, Singapore, Canada and the EU.",
  };

  return (
    <div className="flex flex-col gap-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([faqLd, breadcrumbLd, collectionLd]) }} />

      {/* Hero */}
      <section className="card-surface relative overflow-hidden">
        <div className="border-l-2 border-brand-500 bg-ink-900 px-6 py-8 sm:px-8 sm:py-10">
          <nav className="mb-3 flex items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-slate-300">Home</Link>
            <span>/</span>
            <span className="text-slate-300">Riftbound Singles</span>
          </nav>
          <h1 className="text-2xl font-extrabold text-white sm:text-4xl">Buy Riftbound singles — for less</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-400 sm:text-base">
            RiftCompare is the price comparison for <strong className="text-slate-200">Riftbound: League of Legends TCG
            singles</strong>. Search any card and see every store&apos;s live price side by side — cheapest first by item
            price, across Australia, the US, the UK, Singapore, Canada and the EU, updated twice a day. Find the cheapest
            place to buy the exact cards your deck needs.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/browse" className="btn-primary">Every single in the database →</Link>
            <Link href="/browse?priced=1&sort=price_asc" className="btn-ghost">Cheapest singles</Link>
          </div>
          {total > 0 && (
            <p className="mt-4 text-xs text-slate-500">
              <span className="num text-slate-300">{total.toLocaleString()}</span> Riftbound cards in the database, priced twice a day.
            </p>
          )}
          {/* Widest-selection buy-path — eBay carries every Riftbound single
              (new/used/graded) in every market, so it's the always-available option
              beside the local store comparison. */}
          <EbayBuyCta className="mt-5 max-w-2xl" />
        </div>
      </section>
      <RegionLine />
      <InlineAds at="top" pageType="singles" />

      {/* The singles people search for most, with today's price: the answer to "where do I buy it now". */}
      {wanted.length > 0 && (
        <section>
          <h2 className="mb-2 text-xl font-extrabold text-white">Where to buy the most-wanted Riftbound singles now</h2>
          <p className="mb-4 max-w-2xl text-sm text-slate-400">
            The {wanted.length} singles searched most on RiftCompare, with the lowest in-stock US listing today and how many US stores have
            each one. Open a card for every store&apos;s price in your own market.
          </p>
          <div className="card-surface overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2">Card</th>
                  <th className="px-4 py-2">Set</th>
                  <th className="px-4 py-2 text-right">Lowest US listing</th>
                  <th className="px-4 py-2 text-right">US stores in stock</th>
                </tr>
              </thead>
              <tbody>
                {wanted.map((c) => {
                  const cents = pickPrice(c, "US");
                  const stores = c.storeCounts?.US ?? null;
                  return (
                    <tr key={c.id} className="border-t border-ink-800">
                      <td className="px-4 py-2">
                        {c.slug ? (
                          <Link href={`/card/${c.slug}`} className="font-semibold text-slate-100 hover:text-brand-400">
                            {c.name}
                          </Link>
                        ) : (
                          <span className="font-semibold text-slate-100">{c.name}</span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-slate-400">{c.setName}</td>
                      <td className="num px-4 py-2 text-right text-slate-100">{cents != null ? formatMoney(cents, "USD") : "—"}</td>
                      <td className="num px-4 py-2 text-right text-slate-400">{stores ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-slate-500">Item price before postage: the lowest in-stock US listing at a store or on eBay, refreshed twice a day.</p>
        </section>
      )}

      {/* Entry points */}
      <section>
        <h2 className="mb-4 text-xl font-extrabold text-white">Find the single you&apos;re after</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <HubCard href="/browse" title="Full card database" desc="Every Riftbound single, filterable by set, domain, rarity, type and price — with live prices." />
          <HubCard href="/browse?priced=1&sort=price_asc" title="Cheapest singles" desc="The lowest-priced Riftbound cards available right now in your market." />
          <HubCard href="/movers" title="Price movers" desc="Which singles rose or fell the most this week, and by how much." />
          <HubCard href="/market" title="The RiftCompare Index" desc="One number for the whole Riftbound singles market, recalculated weekly." />
          <HubCard href="/deck" title="Whole-deck pricer" desc="Build or paste a deck and see what it costs at each card's cheapest listing in your market." />
          <HubCard href="/stores/tracked" title="Stores we compare" desc="Every Riftbound retailer in the comparison, by market." />
        </div>
      </section>

      {/* By set */}
      <section>
        <h2 className="mb-4 text-xl font-extrabold text-white">Riftbound singles by set</h2>
        {/* Same 6-set grid as the homepage's "By set": 3 × 2 from sm, one row
            of 6 at xl. `lg:grid-cols-5` left RAD alone on a second row from
            1024 (2026-09-23); xl, not lg, because of the 17rem desktop rail.
            Only sets with a page worth linking (hasSetHub): a coming-soon set
            with no singles yet (Legacy, from 2026-10-25) is not a "singles" link
            — it keeps the grid at six, and its tile lives on the homepage. */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {SETS.filter(hasSetHub).map((s) => (
            <Link
              key={s.code}
              href={`/sets/${s.slug}`}
              className="card-surface flex flex-col gap-1 p-4 transition-colors hover:border-brand-500 hover:bg-ink-800"
            >
              <span className="text-lg font-bold text-white">{s.code}</span>
              <span className="text-xs text-slate-400">{s.name} singles</span>
            </Link>
          ))}
        </div>
      </section>

      {/* By domain */}
      <section>
        <h2 className="mb-4 text-xl font-extrabold text-white">Riftbound singles by domain</h2>
        <div className="flex flex-wrap gap-2">
          {DOMAIN_KEYS.map((k) => {
            const d = domainInfo(k);
            return (
              <Link
                key={k}
                href={`/domains/${k.toLowerCase()}`}
                className="chip border border-ink-700 px-3 py-1.5 text-sm transition-colors hover:border-brand-500 hover:bg-ink-800"
              >
                <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: d.color }} aria-hidden />
                {d.label}
              </Link>
            );
          })}
        </div>
      </section>

      {/* How to buy for less */}
      <section className="card-surface p-6 sm:p-8">
        <h2 className="text-xl font-extrabold text-white">How to buy Riftbound singles for less</h2>
        <ol className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <li>
            <div className="text-sm font-bold text-brand-300">1 · Search the card</div>
            <p className="mt-1 text-sm text-slate-400">Find any Riftbound single in the <Link href="/browse" className="text-brand-400 hover:underline">database</Link> — it shows the lowest live price in your market instantly.</p>
          </li>
          <li>
            <div className="text-sm font-bold text-brand-300">2 · Compare every store</div>
            <p className="mt-1 text-sm text-slate-400">Open the card for the full store-by-store table: in stock, <strong className="text-slate-200">cheapest first by item price</strong>, with the delivered total shown where the store publishes its postage.</p>
          </li>
          <li>
            <div className="text-sm font-bold text-brand-300">3 · Buy from the cheapest</div>
            <p className="mt-1 text-sm text-slate-400">Click straight through to the exact listing at the store charging the least — no hunting across tabs.</p>
          </li>
        </ol>
        {/* Every market's buying guide, from COUNTRY_GUIDE_SLUGS (lib/seo.ts)
            rather than typed out: the typed list stopped at four markets and
            never gained Canada or the EU. */}
        {marketGuides.length > 0 && (
          <p className="mt-5 text-sm text-slate-400">
            New to buying singles? Read the market guides:{" "}
            {marketGuides.map((g, i) => (
              <Fragment key={g.href}>
                {i > 0 && (i === marketGuides.length - 1 ? " and " : ", ")}
                <Link href={g.href} className="text-brand-400 hover:underline">{g.label}</Link>
              </Fragment>
            ))}
            .
          </p>
        )}
      </section>

      {/* The guides behind this hub (lib/content/tool-guides.ts), after its own
          content and before the FAQ. */}
      <RelatedGuides guides={guidesForTool("/singles")} className="card-surface p-5" />

      {/* FAQ */}
      <section className="card-surface divide-y divide-ink-800 overflow-hidden">
        <h2 className="px-6 py-4 text-lg font-extrabold text-white">Riftbound singles — FAQ</h2>
        {/* The padding lives on <summary>, not <details> (2026-09-23): on the
            details it made only the 20–24px question strip clickable inside a
            52–80px row, so a tap near the row's edge did nothing. The webkit
            marker class hides Safari's triangle on a flex summary. */}
        {FAQS.map((f) => (
          <details key={f.q} className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-4 text-sm font-semibold text-slate-200 hover:text-white [&::-webkit-details-marker]:hidden">
              {f.q}
              <span className="shrink-0 text-slate-500 transition-transform group-open:rotate-180" aria-hidden>▾</span>
            </summary>
            <p className="px-6 pb-4 text-sm leading-relaxed text-slate-400">{f.a}</p>
          </details>
        ))}
      </section>
    </div>
  );
}

function HubCard({ href, title, desc }: { href: string; title: string; desc: string }) {
  return (
    <Link href={href} className="card-surface flex flex-col gap-1 p-5 transition-colors hover:border-brand-500 hover:bg-ink-800">
      <span className="font-bold text-white">{title}</span>
      <span className="text-sm text-slate-400">{desc}</span>
    </Link>
  );
}
