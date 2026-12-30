import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { hasSetHub, SETS } from "@/lib/constants";
import { getPopularCards } from "@/lib/cheapest-cards";
import { CardTile } from "@/components/CardTile";
import { HubIntro } from "@/components/HubIntro";
import { SITE_URL } from "@/lib/site";
import { pageAlternates, siteOpenGraph } from "@/lib/seo";
import { galleryDescription, galleryTitle } from "@/lib/gallery-seo";
import { RelatedGuides } from "@/components/RelatedGuides";
import { guidesForTool } from "@/lib/content/tool-guides";

// /gallery — added 2026-08-20 to target the "Riftbound card gallery" query
// directly. Every set already has its own full-art gallery
// (/sets/<set>/gallery — see that file's own doc comment: built after Search
// Console showed real impressions for "vendetta card gallery" /
// "riftbound vendetta gallery" queries sitting around position 8), but there
// was no single page for the general, set-agnostic query. This is that page:
// a real hub, not a duplicate — it does not re-render any set's card grid
// itself (that stays on the per-set page, which needs the full tile count to
// be a genuine gallery), it links to each one and shows a live, real
// highlight strip so the page has genuine content of its own rather than
// being a bare link list.
//
// A day, like /sets and the /cards hubs (an hour until 2026-10-14,
// DECISIONS.md, "Cached pages refresh every 6 to 24 hours", 2026-10-14): a hub
// of set links and twelve popular tiles, refreshed on demand after each import
// through the CONTENT_TAG its tiles' loader carries.
export const revalidate = 86400;

// One groupBy per render, shared by generateMetadata and the page through
// React's request cache — the title needs the same per-set counts the set
// list renders, and a second query for a number the page already has would be
// the kind of duplicate read src/lib/db.ts's egress rules are about. Fails
// open to an empty list so a DB blip renders a link hub (and a count-less
// title) rather than a 500 on an indexed URL.
//
// A set still revealing cards (comingSoon with a hub, e.g. Radiance through
// preview season) is listed apart, as `upcoming`: its gallery is real and
// indexable once it has cards, but its partial count stays out of the title's
// "all N cards, every set", which counts released sets only.
const getSetCounts = cache(async () => {
  try {
    const counts = await prisma.card.groupBy({ by: ["setCode"], _count: { _all: true } });
    const countByCode = new Map(counts.map((c) => [c.setCode, c._count._all]));
    const withCounts = SETS.map((s) => ({ ...s, cards: countByCode.get(s.code) ?? 0 })).filter((s) => s.cards > 0);
    return {
      released: withCounts.filter((s) => !s.comingSoon),
      upcoming: withCounts.filter((s) => s.comingSoon && hasSetHub(s)),
    };
  } catch {
    return { released: [], upcoming: [] };
  }
});

export async function generateMetadata(): Promise<Metadata> {
  const { released } = await getSetCounts();
  const total = released.reduce((n, s) => n + s.cards, 0);
  return {
    title: { absolute: `${galleryTitle(total)} | RiftCompare` },
    description: galleryDescription(total, released.map((s) => s.name)),
    alternates: pageAlternates("/gallery"),
    openGraph: siteOpenGraph({
      title: galleryTitle(total),
      description: "Every Riftbound set's cards in one visual browse, with live prices.",
      url: "/gallery",
    }),
  };
}

export default async function GalleryIndexPage() {
  const [{ released, upcoming }, highlights] = await Promise.all([getSetCounts(), getPopularCards(12)]);
  const total = released.reduce((n, s) => n + s.cards, 0);

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Gallery", item: `${SITE_URL}/gallery` },
    ],
  };
  const itemListLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Riftbound set galleries",
    itemListElement: [...upcoming, ...released].map((s, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: `${s.name} gallery`,
      url: `${SITE_URL}/sets/${s.slug}/gallery`,
    })),
  };

  return (
    <div className="flex flex-col gap-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([breadcrumbLd, itemListLd]) }} />

      <div>
        <nav className="mb-3 flex items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-slate-300">Home</Link>
          <span>/</span>
          <span className="text-slate-300">Gallery</span>
        </nav>
        <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
          Riftbound card gallery{total > 0 && <> — all {total.toLocaleString("en-US")} cards, every set</>}
        </h1>
        <HubIntro path="/gallery" />
      </div>

      {highlights.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-extrabold text-white">Trending right now</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-6">
            {highlights.map((c) => (
              <CardTile key={c.id} card={c} />
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-extrabold text-white">Browse the gallery by set</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {upcoming.map((s) => (
            <Link
              key={s.slug}
              href={`/sets/${s.slug}/gallery`}
              className="card-surface flex items-center justify-between gap-2 border-brand-500/40 p-4 transition-colors hover:border-brand-500"
            >
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-extrabold text-white">{s.name}</h3>
                  <span className="chip bg-brand-500/15 text-[10px] text-brand-300">Upcoming</span>
                </div>
                <p className="text-xs text-slate-500">{s.slug === "legacy" ? "Every reveal and leak so far, in large pictures" : "Every card shown so far, official images"}</p>
              </div>
              <span className="text-xs font-semibold text-slate-500">{s.cards.toLocaleString()} so far →</span>
            </Link>
          ))}
          {released.map((s) => (
            <Link
              key={s.slug}
              href={`/sets/${s.slug}/gallery`}
              className="card-surface flex items-center justify-between gap-2 p-4 transition-colors hover:border-brand-500"
            >
              <div>
                <h3 className="text-base font-extrabold text-white">{s.name}</h3>
                <p className="text-xs text-slate-500">Every card, full art, one page</p>
              </div>
              <span className="text-xs font-semibold text-slate-500">{s.cards.toLocaleString()} cards →</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="card-surface p-6">
        <h2 className="text-xl font-extrabold text-white">Looking for prices instead of art?</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-400">
          The gallery is for looking, not filtering — for that, browse cards by{" "}
          <Link href="/cards" className="text-brand-400 hover:underline">type, rarity or printing</Link>, see every{" "}
          <Link href="/cards/rarity" className="text-brand-400 hover:underline">rarity tier explained</Link>, or use the{" "}
          <Link href="/browse" className="text-brand-400 hover:underline">full filterable card database</Link> to search and sort every card at once.
        </p>
      </section>

      <RelatedGuides guides={guidesForTool("/gallery")} className="card-surface p-5" />
    </div>
  );
}
