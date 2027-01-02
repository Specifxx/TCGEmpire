import { InlineAds } from "@/components/InlineAds";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { notFoundMetadata } from "@/lib/not-found-metadata";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { DatabaseFan } from "@/components/browse/DatabaseFan";
import { CardTile } from "@/components/CardTile";
import { cardTileSelect } from "@/lib/cards";
import { pickPrice, DEFAULT_COUNTRY, COUNTRIES } from "@/lib/country";
import { buildCollectionNarrative } from "@/lib/content/collection-narrative";
import { getSiteMedianCents } from "@/lib/content/site-median";
import { DOMAIN_PAGES, domainBySlug } from "@/lib/domains";
import { SITE_URL } from "@/lib/site";
import { pageAlternates, siteOpenGraph } from "@/lib/seo";
import { RelatedGuides } from "@/components/RelatedGuides";
import { guidesForTool } from "@/lib/content/tool-guides";
import { RegionLine } from "@/components/RegionLine";

// AU baseline server render (country-neutral copy); card tiles localise the price
// client-side from the per-market price columns, like the set pages.
export const revalidate = 86400;

// Empty on purpose, as on /decks/[slug]: without it Next ignores `revalidate` on a [slug] page and builds it again on every visit
// (2026-12-25). Nothing is prerendered at build.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const domain = domainBySlug(params.slug);
  if (!domain) return notFoundMetadata("Domain");
  // Stepped down like card/[id]/page.tsx and sets/[set]/page.tsx: the previous
  // single fixed string had no length guard — every one of the 7 domain pages
  // rendered over 60 chars with the suffix, part of Bing's 397 "Title too
  // long" warnings.
  //
  // "Prices" front-loaded right after the domain name, matching the champion
  // hub's ordering — a domain hub is a price-comparison list first, and
  // "Riftbound Fury cards" is the query, not "cards Riftbound Fury".
  const titleCandidates = [
    `${domain.label} Prices — Riftbound Domain Cards & Values`,
    `${domain.label} Prices — Riftbound Domain Cards`,
    `Riftbound ${domain.label} Cards`,
  ];
  const title =
    titleCandidates.find((t) => `${t} | RiftCompare`.length <= 60) ?? titleCandidates[titleCandidates.length - 1];
  // domain.tagline ("Aggression & burst", "Control & knowledge") is per-domain
  // copy that already exists in lib/domains.ts and was going unused in metadata.
  // Without it the seven domain descriptions differed by a single repeated word
  // and read as one description to a near-duplicate detector — see
  // GROWTH-AUDIT.md § 4. It is also simply more useful: it says what the domain
  // IS, which is what someone searching "riftbound fury cards" wants confirmed.
  const description = `Every Riftbound ${domain.label} card — ${domain.tagline.toLowerCase()} — with live prices compared across stores. The full ${domain.label} card list and values, updated daily.`;
  return {
    title: { absolute: `${title} | RiftCompare` },
    description,
    keywords: [
      `Riftbound ${domain.label}`,
      `Riftbound ${domain.label} cards`,
      `Riftbound ${domain.label} prices`,
      `${domain.label} domain Riftbound`,
      `cheapest Riftbound ${domain.label} cards`,
    ],
    alternates: pageAlternates(`/domains/${domain.slug}`),
    openGraph: siteOpenGraph({ title: `${title} | RiftCompare`, description, url: `/domains/${domain.slug}` }),
  };
}

/** Tiles drawn on the page, dearest first; the rest are a list of links under them. */
const WALL = 60;

export default async function DomainPage({ params }: { params: { slug: string } }) {
  const domain = domainBySlug(params.slug);
  if (!domain) notFound();

  const country = DEFAULT_COUNTRY; // AU baseline; client tiles localise the price

  // Most-valuable first — the cards people actually search for lead, and every tile
  // is an internal link to a long-tail card page (the whole point of these hubs).
  const cards = await prisma.card.findMany({
    where: { domain: domain.key },
    orderBy: [
      { lowestPriceCents: { sort: "desc", nulls: "last" } },
      { collectorNumber: "asc" },
    ],
    select: cardTileSelect(country),
  });
  const priced = cards.filter((c) => pickPrice(c, country) != null).length;

  // Data-derived editorial intro (GROWTH-AUDIT.md § 3). This page measured ~80
  // words of real prose — an intro sentence, two hand-written lore sentences and
  // a link row — carrying 233 inbound internal links, which made it the site's
  // best-linked thin page. buildCollectionNarrative already supported
  // kind: "domain" and was simply never called here; it is the same generator
  // the champion hubs and the type/rarity/printing facets use, so the tone
  // matches by construction rather than by imitation.
  //
  // NO EXTRA QUERY: it reads the card rows this page has already fetched, so
  // every figure is the same data the grid below renders and the two cannot
  // disagree. Anything the data doesn't support, the generator omits.
  const siteMedianCents = await getSiteMedianCents(country);
  const intro = buildCollectionNarrative({
    kind: "domain",
    label: domain.label,
    currency: COUNTRIES[country].currency,
    place: COUNTRIES[country].place,
    members: cards.map((c) => ({
      name: c.name,
      priceCents: pickPrice(c, country),
      setCode: c.setCode,
      rarity: c.rarity,
      collectorNumber: c.collectorNumber,
    })),
    siteMedianCents,
  });

  const otherDomains = DOMAIN_PAGES.filter((d) => d.slug !== domain.slug);

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Domains", item: `${SITE_URL}/domains` },
      { "@type": "ListItem", position: 3, name: domain.label, item: `${SITE_URL}/domains/${domain.slug}` },
    ],
  };
  const collection = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `Riftbound ${domain.label} Card Prices & List`,
    url: `${SITE_URL}/domains/${domain.slug}`,
      // Edges back to the site-level graph in app/layout.tsx. Without them this
      // node is an island and the Organization/WebSite entity signals — sameAs,
      // areaServed, knowsAbout — don't propagate to the page.
      isPartOf: { "@id": `${SITE_URL}/#website` },
      publisher: { "@id": `${SITE_URL}/#org` },
    description: `Live prices for every Riftbound ${domain.label} card.`,
  };

  return (
    <div className="flex flex-col gap-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([breadcrumb, collection]) }} />

      {/* Breadcrumb + hero */}
      <div>
        <nav className="mb-3 flex items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-slate-300">Home</Link>
          <span>/</span>
          <Link href="/domains" className="hover:text-slate-300">Domains</Link>
          <span>/</span>
          <span className="text-slate-300">{domain.label}</span>
        </nav>
        <div className="db-head">
        <div className="db-words">
        <h1 className="flex items-center gap-2.5 text-2xl font-extrabold text-white sm:text-3xl">
          <span className="h-4 w-4 shrink-0 rounded-full" style={{ backgroundColor: domain.color }} aria-hidden />
          Riftbound {domain.label} cards — prices &amp; full list
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-400">
          {cards.length > 0 ? (
            <>Browse all {cards.length} Riftbound <strong className="text-slate-200">{domain.label}</strong> cards and compare live prices across stores to find the cheapest singles. {priced.toLocaleString()} are priced right now, updated twice a day — switch your country at the top to see local prices.</>
          ) : (
            <>We&apos;re tracking the Riftbound <strong className="text-slate-200">{domain.label}</strong> domain — {domain.label} cards with live prices will appear here as they release.</>
          )}
        </p>
        </div>
        <DatabaseFan cards={cards} />
        </div>
      </div>
      <RegionLine />
      <InlineAds at="top" pageType="domains" />

      {/* Card grid */}
      {cards.length === 0 ? (
        <div className="card-surface grid place-items-center p-16 text-center text-slate-400">
          <div>
            <p className="text-lg font-semibold text-white">No {domain.label} cards yet</p>
            <Link href="/browse" className="btn-primary mt-4">Card database</Link>
          </div>
        </div>
      ) : (
        <>
          <div className="card-wall grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
            {cards.slice(0, WALL).map((c) => (
              <CardTile key={c.id} card={c} />
            ))}
          </div>
          {/* Every other card as a plain line, not a tile: 335 tiles were 1.3 MB of HTML (2026-12-25). Each still links its own page. */}
          {cards.length > WALL && (
            <section aria-labelledby="domain-rest">
              <h2 id="domain-rest" className="mb-3 text-lg font-bold text-white">More {domain.label} cards</h2>
              <ul className="gap-x-8 text-sm sm:columns-2 lg:columns-3">
                {cards.slice(WALL).map((c) => (
                  <li key={c.id} className="break-inside-avoid border-b border-ink-800">
                    <a href={`/card/${c.slug ?? c.id}`} className="block truncate py-2.5 text-slate-300 hover:text-white">
                      {c.name} <span className="text-xs text-slate-500">{c.setCode} {c.collectorNumber}</span>
                    </a>
                  </li>
                ))}
              </ul>
              <Link href={`/browse?domain=${domain.key}`} rel="nofollow" className="btn-ghost mt-4">Sort and filter all {cards.length} by price →</Link>
            </section>
          )}
        </>
      )}

      {/* Internal links to the other domains (crawl + UX) */}
      <section>
        <h2 className="mb-3 text-lg font-bold text-white">Other Riftbound domains</h2>
        <div className="flex flex-wrap gap-2">
          {/* --data-ink, not `color`, so the light theme can darken the domain
              hex (globals.css .data-ink): Order's #cbd5e1 read 1.37:1 there. */}
          {otherDomains.map((d) => (
            <Link key={d.slug} href={`/domains/${d.slug}`} className="chip data-ink border border-ink-700 px-3 py-1.5 text-sm hover:border-brand-500" style={{ "--data-ink": d.color } as CSSProperties}>
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: d.color }} />
              {d.label}
            </Link>
          ))}
          <Link href="/browse" className="chip border border-ink-700 px-3 py-1.5 text-sm hover:border-brand-500">All cards →</Link>
        </div>
      </section>

      {/* Keyword-relevant copy for search */}
      <section className="card-surface p-6">
        <h2 className="text-xl font-extrabold text-white">About the {domain.label} domain</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-400">{domain.lore}</p>
        {/* The day's figures for this domain: under the cards since 2026-12-25, so the cards open the page. */}
        {intro.length > 0 && (
          <div className="mt-3 max-w-3xl space-y-2.5 text-sm leading-relaxed text-slate-400">
            {intro.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        )}
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-400">
          Click any card above for every store&apos;s price in your market, cheapest first by item price, with
          the delivered total shown where the store publishes its postage — or
          {" "}
          <Link href={`/browse?domain=${domain.key}`} className="text-brand-400 hover:underline">
            filter the full database by the {domain.label} domain
          </Link>
          .
        </p>
      </section>

      {/* The guides behind domain hubs (lib/content/tool-guides.ts, keyed on the
          parent /domains route), after the page's own cards and copy. */}
      <RelatedGuides guides={guidesForTool("/domains")} className="card-surface p-5" />
    </div>
  );
}
