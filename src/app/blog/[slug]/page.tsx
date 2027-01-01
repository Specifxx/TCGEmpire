import type { Metadata } from "next";
import { MOST_EXPENSIVE_SLUG, mostExpensiveTitle } from "@/lib/most-expensive-title";
import { topValueCached } from "@/components/ArticleTopValue";
import { pickPrice } from "@/lib/country";
import { notFoundMetadata } from "@/lib/not-found-metadata";
import { notFound } from "next/navigation";
import { getArticle, getArticles } from "@/lib/articles";
import { getBlogPost } from "@/lib/posts";
import { ArticleView } from "@/components/ArticleView";
import { MediavineLoader } from "@/components/MediavineLoader";
import { SITE_URL } from "@/lib/site";
import { clampText } from "@/lib/format";
import { hreflangForCountryGuide, pageAlternates, pageOpenGraph } from "@/lib/seo";
import { revealsPicture } from "@/lib/og/reveals-picture";
import { DEFAULT_COUNTRY } from "@/lib/country";
import { getLegacyRevealTiles } from "@/lib/radiance-reveals";
import { loadLegacyRevealItems } from "@/lib/reveals/legacy-live";
import {
  chaseItems,
  legacySignaturesTitle,
  legacySpoilersDescription,
  legacySpoilersTitle,
  newestRevealDay,
  revealCounts,
} from "@/lib/reveals/legacy-items";

// Soft cap at generation time — belt-and-suspenders alongside actually keeping
// each post's own `excerpt` under this length (see lib/articles.ts). An SEO
// audit found 19 of 36 published posts' excerpts rendering straight into
// <meta name="description"> past Google's ~155-160 char SERP truncation point
// (as long as 246 chars) with nothing to catch it — this is that catch, so a
// future post can't silently reintroduce the same bug just by writing a long
// excerpt. clampText is shared with card/[id]/page.tsx, which needed the
// identical truncate-on-a-word-boundary rule for the same reason.
const DESCRIPTION_MAX = 155;

// Pre-render the file-based posts.
// ISR: 24 hours, with the price importer's /api/revalidate POST purging this
// path outright at the end of every run (see lib/revalidate-content.ts).
//
// It was 600. Nothing here changes on a ten-minute clock: the prose is compiled
// into the bundle, so an edit ships with a deploy, and the only live data is the
// embedded card galleries, which move when the importer runs. The short TTL was
// compensating for these routes being absent from the on-demand purge list —
// they are on it now, so freshness went UP (immediate on import, not up to ten
// minutes late) while regenerations went from 144 a day to 1.
//
// Across 56 posts + 38 guides that is ~13,500 renders a day, each re-running its
// article's embed queries against Neon, replaced by ~2. See the egress rules at
// the top of lib/db.ts for why that matters here specifically.
export const revalidate = 86400;

export function generateStaticParams() {
  return getArticles("blog").map((a) => ({ slug: a.slug }));
}

// The #1 card of the most-expensive post's live table, for its <title>. The
// same cached read the table itself makes (ArticleTopValue), so no new query.
async function topMostExpensive(): Promise<{ name: string; priceCents: number } | null> {
  const top = (await topValueCached("US", 10).catch(() => []))[0];
  const cents = top ? pickPrice(top, "US") : null;
  return top && cents != null ? { name: top.name, priceCents: cents } : null;
}

// The spoilers post's title counts the cards its gallery draws (2026-12-22), and the Signature page's the Signatures: the same two
// cached reads, so no new query. Null from release day, when each goes back to its written title.
async function liveReveals(kind: "legacy" | "legacy-chase"): Promise<{ title: string; description?: string; updated: string | null } | null> {
  const tiles = await getLegacyRevealTiles(DEFAULT_COUNTRY, 86400);
  const items = tiles ? await loadLegacyRevealItems(tiles) : [];
  if (items.length === 0) return null;
  if (kind === "legacy-chase") {
    const chase = chaseItems(items);
    return { title: legacySignaturesTitle(revealCounts(chase).signature), updated: newestRevealDay(chase) };
  }
  return { title: legacySpoilersTitle(items.length), description: legacySpoilersDescription(items), updated: newestRevealDay(items) };
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const a = await getBlogPost(params.slug);
  if (!a) return notFoundMetadata("Post");
  // A DRAFT is noindexed: it is reachable by direct URL so it can be reviewed,
  // but it must not be indexed while it still has unverified content in it.
  const article = getArticle(params.slug);
  const isDraft = !!article?.draft;
  const live = article?.reveals ? await liveReveals(article.reveals) : null;
  const description = clampText(live?.description ?? a.excerpt, DESCRIPTION_MAX);
  const updated = [a.updated ?? a.date, live?.updated].filter(Boolean).sort().pop();
  return {
    // " — RiftCompare", not " — RiftCompare Blog": matches the suffix every
    // other indexed page on the site uses (the root layout's title template).
    // The extra " Blog" cost every
    // rendered <title> 5 more characters for a distinction the URL (/blog/…)
    // and the page's own content already make — on a site where article
    // titles are already long, that was enough on its own to push a lot of
    // otherwise-fine titles past Google's ~60-char SERP truncation point.
    title: {
      absolute:
        a.slug === MOST_EXPENSIVE_SLUG
          ? mostExpensiveTitle(await topMostExpensive())
          : live?.title ?? a.seoTitle ?? `${a.title} — RiftCompare`,
    },
    description,
    ...(isDraft ? { robots: { index: false, follow: true } } : {}),
    alternates: pageAlternates(`/blog/${a.slug}`, {
      types: { "text/markdown": `${SITE_URL}/llm/blog/${a.slug}` },
      // The six country buying guides are the ONE place on this site where
      // per-market hreflang is honest: each is a separately-indexable page about
      // buying in one market, in that market's currency, and they are genuine
      // alternates of each other. Everywhere else the market is a cookie over a
      // single URL set, so pageAlternates() falls back to x-default only.
      ...(hreflangForCountryGuide(a.slug) ? { languages: hreflangForCountryGuide(a.slug)! } : {}),
    }),
    openGraph: pageOpenGraph({
      type: "article",
      title: live?.title ?? a.title,
      description: live?.description ?? a.excerpt,
      url: `/blog/${a.slug}`,
      publishedTime: a.date,
      modifiedTime: updated ?? a.date,
      authors: [a.author],
      // og:image is the sibling opengraph-image.tsx: a real card or product photo beside the title (2026-12-18). The two posts
      // that fill from the reveal log give it a new address with each card, so a new link never gets yesterday's picture.
      ...(live ? await revealsPicture(`/blog/${a.slug}`) : {}),
    }),
  };
}

export default async function BlogArticlePage({ params }: { params: { slug: string } }) {
  // File-based editorial posts and ban-wave posts (lib/fast-news) render as plain articles. Anything else (including
  // the retired auto-generated market-report slugs) is not found.
  const file = await getBlogPost(params.slug);
  if (file) return (
    <>
      <MediavineLoader />
      <ArticleView article={file} />
    </>
  );
  notFound();
}
