import { InlineAds } from "@/components/InlineAds";
import Link from "next/link";
import type { ReactNode } from "react";
import { prisma } from "@/lib/db";
import { buildCardWhere, buildCardOrderBy, cardTileSelect } from "@/lib/cards";
import { DEFAULT_COUNTRY, priceField, COUNTRIES } from "@/lib/country";
import { DatabaseFan } from "./browse/DatabaseFan";
import { CardTile } from "./CardTile";
import { EbayBuyCta } from "./EbayBuyCta";
import { formatMoney } from "@/lib/format";
import { SITE_URL } from "@/lib/site";
import { buildCollectionNarrative, type CollectionKind } from "@/lib/content/collection-narrative";
import { getSiteMedianCents } from "@/lib/content/site-median";
import type { Facet } from "@/lib/facets";
import { RegionLine } from "@/components/RegionLine";

// Bounded render — a "Unit" or "Common" facet can run into the hundreds of cards,
// and an unbounded server-rendered grid is exactly the kind of thing that
// regresses Core Web Vitals without being measured first. Capped at the same
// order of magnitude as the site's other galleries (embeds/similar-cards rails
// take 12-24); this is the top end of that range because the whole page IS the
// grid. Anyone who wants the rest gets a real link to the same filter in /browse,
// which already paginates.
const RENDER_CAP = 60;

// The price table above the grid (Search Recovery, 2026-11-26): the facet pages slid from
// about position 9 to 12 in the November core update while their visible content was a
// caption over image tiles. A plain HTML table of the most valuable cards (name, set,
// rarity, US price, in-stock stores) is text Google can read and quote, and answers
// "how much are <facet> cards" before the grid. Same rows as the grid's first tiles: no
// extra query. Priced rows only, never a last-known or converted price.
export const PRICE_TABLE_ROWS = 10;

// Shared body for every /cards/<dimension>/<value> facet page — one query shape
// (buildCardWhere, from lib/cards.ts) so a facet page and the equivalent /browse
// checkbox can never disagree on what counts as a match.
export async function FacetPageBody({
  facet,
  dimensionLabel,
  crumbLabel,
  crumbHref,
  siblings,
  collectionKind = "type",
  related,
}: {
  facet: Facet;
  dimensionLabel: string; // "card type" | "rarity" | "printing" — used in copy
  crumbLabel: string; // "Type" | "Rarity" | "Printing" — breadcrumb segment
  /**
   * "/cards/type" etc. — the SIBLING LINK BASE only.
   *
   * NOT a breadcrumb href, despite the name it used to carry. There is no route
   * at /cards/type, /cards/rarity or /cards/printing: src/app/cards/ holds only
   * the [type]/[rarity]/[printing] dynamic segments and an index page at /cards.
   * Linking the trail there gave all 15 facet pages a 404 in their breadcrumb —
   * and, worse, asserted that dead URL as a hierarchy level in BreadcrumbList
   * JSON-LD, which tells Google the site's own structure includes a page that
   * does not exist. Found by scripts/content-quality.ts; see GROWTH-AUDIT.md § 4.
   *
   * The dimension is now a plain, unlinked trail segment and is absent from the
   * markup chain, which is Home → Cards → <facet>. `/cards/<dimension>/<slug>`
   * is still correct and is still used for the sibling chips at the bottom.
   */
  crumbHref: string;
  siblings: Facet[]; // other values in the same dimension, for cross-links
  /** Which kind of collection this is, for the generated intro's buyer advice. */
  collectionKind?: CollectionKind;
  /** The guides that explain this facet (a RelatedGuides block), rendered after
   *  the grid and BEFORE the eBay block, so our own writing leads the commercial
   *  one (Phase 8; "Blog and tools, joined up" in DECISIONS.md, 2026-09-26). */
  related?: ReactNode;
}) {
  const country = DEFAULT_COUNTRY;
  const field = priceField(country);
  const where = buildCardWhere(facet.query, country);

  const [total, priced, agg, cards] = await Promise.all([
    prisma.card.count({ where }),
    prisma.card.count({ where: { ...where, [field]: { not: null } } }),
    prisma.card.aggregate({ where, _min: { [field]: true }, _max: { [field]: true } } as never),
    prisma.card.findMany({
      where,
      orderBy: buildCardOrderBy("price_desc", country),
      take: RENDER_CAP,
      select: cardTileSelect(country),
    }),
  ]);
  const min = (agg as unknown as Record<string, Record<string, number | null>>)._min[field];
  const max = (agg as unknown as Record<string, Record<string, number | null>>)._max[field];

  // A generated, page-specific editorial intro from this facet's own live data:
  // scale and price coverage, the range, where the value is concentrated,
  // which cards matter, and what a buyer should do with that. `facet.intro` (a
  // hand-written line per value) stays as the lead sentence — this is what turns
  // the rest of the page from a grid with a caption into something worth
  // indexing. See docs/adsense-remediation.md § Phase 7c.
  const siteMedianCents = await getSiteMedianCents(country);
  const intro = buildCollectionNarrative({
    kind: collectionKind,
    label: facet.label,
    currency: COUNTRIES[country].currency,
    place: COUNTRIES[country].place,
    members: cards.map((c) => ({
      name: c.name,
      priceCents: (c as unknown as Record<string, number | null>)[field] ?? null,
      setCode: c.setCode,
      rarity: c.rarity,
      collectorNumber: c.collectorNumber,
    })),
    siteMedianCents,
  });

  const browseHref = `/browse?${Object.entries(facet.query)
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join("&")}`;

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Cards", item: `${SITE_URL}/cards` },
      { "@type": "ListItem", position: 3, name: facet.label, item: `${SITE_URL}${crumbHref}/${facet.slug}` },
    ],
  };
  const itemListLd =
    cards.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: `Riftbound ${facet.label} cards`,
          url: `${SITE_URL}${crumbHref}/${facet.slug}`,
      // Edges back to the site-level graph in app/layout.tsx. Without them this
      // node is an island and the Organization/WebSite entity signals — sameAs,
      // areaServed, knowsAbout — don't propagate to the page.
      isPartOf: { "@id": `${SITE_URL}/#website` },
      publisher: { "@id": `${SITE_URL}/#org` },
          itemListElement: cards.map((c, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: c.name,
            url: `${SITE_URL}/card/${c.slug ?? c.id}`,
          })),
        }
      : null;

  return (
    <div className="flex flex-col gap-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([breadcrumbLd, ...(itemListLd ? [itemListLd] : [])]) }}
      />

      <div>
        <nav className="mb-3 flex items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-slate-300">Home</Link>
          <span>/</span>
          <Link href="/cards" className="hover:text-slate-300">Cards</Link>
          <span>/</span>
          {/* Plain text, not a link — see crumbHref's note above. */}
          <span>{crumbLabel}</span>
          <span>/</span>
          <span className="text-slate-300">{facet.label}</span>
        </nav>
        <div className="db-head">
        <div className="db-words">
        <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
          Riftbound {facet.label} cards — prices &amp; full list
        </h1>
        <div className="mt-3 max-w-3xl space-y-2.5 text-sm leading-relaxed text-slate-400">
          <p>
            {facet.intro}{" "}
            {total > 0
              ? `Tracking ${total.toLocaleString()} card${total === 1 ? "" : "s"}, ${priced.toLocaleString()} priced right now.`
              : `We're tracking this ${dimensionLabel} — cards will appear here as they're priced.`}
          </p>
        </div>
        {min != null && max != null && (
          <p className="mt-1 text-xs text-slate-500">
            Prices from {formatMoney(min, COUNTRIES[country].currency)} to {formatMoney(max, COUNTRIES[country].currency)} across every store we track
            ({COUNTRIES[country].label} baseline — switch markets on any card page).
          </p>
        )}
        </div>
        <DatabaseFan cards={cards} />
        </div>
      </div>
      <RegionLine />
      <InlineAds at="top" pageType="cards-facet" />

      {(() => {
        const rows = cards
          .map((c) => ({ c, cents: (c as unknown as Record<string, number | null>)[field] ?? null }))
          .filter((r): r is { c: (typeof cards)[number]; cents: number } => r.cents != null && r.cents > 0)
          .slice(0, PRICE_TABLE_ROWS);
        if (rows.length < 3) return null;
        return (
          <section aria-labelledby="facet-price-table" className="card-surface overflow-x-auto p-4">
            <h2 id="facet-price-table" className="mb-2 text-lg font-bold text-white">
              Most valuable Riftbound {facet.label} cards right now
            </h2>
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="py-1.5 pr-3 font-semibold">Card</th>
                  <th scope="col" className="hidden py-1.5 pr-3 font-semibold sm:table-cell">Set</th>
                  <th scope="col" className="hidden py-1.5 pr-3 font-semibold sm:table-cell">Rarity</th>
                  <th scope="col" className="py-1.5 text-right font-semibold sm:pr-3">Lowest price</th>
                  <th scope="col" className="hidden py-1.5 text-right font-semibold sm:table-cell">Stores</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800 text-slate-300">
                {rows.map(({ c, cents }) => {
                  const stores = c._count?.retailerPrices ?? 0;
                  return (
                  <tr key={c.id}>
                    <td className="py-1.5 pr-3">
                      <Link href={`/card/${c.slug ?? c.id}`} className="text-brand-300 hover:underline">{c.name}</Link>{" "}
                      {c.collectorNumber ? <span className="text-xs text-slate-500">#{c.collectorNumber}</span> : null}
                      {/* On a phone the set, the rarity and the stores are a line under the name, so the price is on the screen. */}
                      <span className="block text-xs text-slate-500 sm:hidden">
                        {[c.setName ?? c.setCode, c.rarity, `${stores}\u00a0${stores === 1 ? "store" : "stores"}`].filter(Boolean).join(" · ")}
                      </span>
                    </td>
                    <td className="hidden py-1.5 pr-3 sm:table-cell">{c.setName ?? c.setCode}</td>
                    <td className="hidden py-1.5 pr-3 sm:table-cell">{c.rarity ?? "—"}</td>
                    <td className="num whitespace-nowrap py-1.5 text-right font-semibold text-white sm:pr-3">{formatMoney(cents, COUNTRIES[country].currency)}</td>
                    <td className="num hidden py-1.5 text-right sm:table-cell">{stores}</td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-slate-500">
              Lowest in-stock {COUNTRIES[country].label} price across the stores we track, checked daily. Prices for
              other markets are on each card&apos;s page.
            </p>
          </section>
        );
      })()}

      {cards.length === 0 ? (
        <div className="card-surface grid place-items-center p-16 text-center text-slate-400">
          <div>
            <p className="text-lg font-semibold text-white">No {facet.label.toLowerCase()} cards priced yet</p>
            <Link href="/browse" className="btn-primary mt-4">Card database</Link>
          </div>
        </div>
      ) : (
        <>
          <div className="card-wall grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
            {cards.map((c) => (
              <CardTile key={c.id} card={c} />
            ))}
          </div>
          {total > RENDER_CAP && (
            <p className="text-center text-sm text-slate-500">
              Showing the {RENDER_CAP} highest-value of {total.toLocaleString()} cards —{" "}
              <Link href={browseHref} className="text-brand-400 hover:underline">see all {total.toLocaleString()} in the database →</Link>
            </p>
          )}
        </>
      )}

      {/* The day's figures in words: under the cards since 2026-12-25, so the table and the cards open the page. */}
      {intro.length > 0 && (
        <section aria-label={`About ${facet.label} cards`} className="max-w-3xl space-y-2.5 text-sm leading-relaxed text-slate-400">
          {intro.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </section>
      )}

      {/* One buy path for every facet route at once — /cards/type/*,
          /cards/rarity/* and /cards/printing/* all render through this body, and
          none of them had one. These are collector-shopping queries ("riftbound
          alt art cards", "riftbound epic cards") landing on a grid sorted by
          value, so the reader arrives already looking to buy a category rather
          than a specific card — which is exactly what a marketplace search
          answers better than our per-card comparison. Placed under the grid, not
          above it: our own priced cards lead. */}
      {related}

      <EbayBuyCta query={facet.label} heading={`${facet.label} cards on eBay`} />

      {siblings.length > 1 && (
        <section>
          <h2 className="mb-3 text-lg font-bold text-white">Other {dimensionLabel}s</h2>
          <div className="flex flex-wrap gap-2">
            {siblings.filter((s) => s.slug !== facet.slug).map((s) => (
              <Link key={s.slug} href={`${crumbHref}/${s.slug}`} className="chip border border-ink-700 px-3 py-1.5 text-sm hover:border-brand-500">
                {s.label}
              </Link>
            ))}
            <Link href="/cards" className="chip border border-ink-700 px-3 py-1.5 text-sm hover:border-brand-500">All facets →</Link>
          </div>
        </section>
      )}

    </div>
  );
}
