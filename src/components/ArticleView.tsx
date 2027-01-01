import "@/styles/story.css";
import { Fragment } from "react";
import { LegacyChaseLead, LegacyChaseTable } from "@/components/sets/LegacyChase";
import { LegacyRevealLead, LegacyRevealText } from "@/components/sets/LegacyRevealLead";
import { getLegacyRevealTiles } from "@/lib/radiance-reveals";
import { loadLegacyRevealItems } from "@/lib/reveals/legacy-live";
import { chaseItems, legacySpoilersTitle, newestRevealDay } from "@/lib/reveals/legacy-items";
import { TcgplayerPicks } from "@/components/TcgplayerPicks";
import Link from "next/link";
import { PageTrail } from "@/components/PageTrail";
import type { Article, ArticleCloseUp, ArticleEmbed } from "@/lib/articles";
import { ARTICLES } from "@/lib/articles";
import { prisma } from "@/lib/db";
import { cardTileSelect } from "@/lib/cards";
import { cardImageSrc } from "@/lib/card-image-url";
import { DEFAULT_COUNTRY } from "@/lib/country";
import { CardTile, type CardTileData } from "./CardTile";
import { FilterableCardGallery } from "./FilterableCardGallery";
import { Markdown } from "./Markdown";
import { fmtDate } from "./ArticleList";
import { AdSlot } from "./AdSlot";
import { ArticleShopStrip } from "./ArticleShopStrip";
import { EbayPicks } from "./EbayPicks";
import { ArticleMarketData } from "./ArticleMarketData";
import { ARTICLE_PROCESS, authorByName, authorJsonLd } from "@/lib/content/authors";
import { TOOL_GUIDES, toolsForArticle, type ToolRoute } from "@/lib/content/tool-guides";
import { SITE_URL } from "@/lib/site";
import { extractToc } from "@/lib/toc";
import { XmasOrderBy } from "@/components/XmasOrderBy";
import { AnswerBox } from "./AnswerBox";
import { ArticleToc } from "./ArticleToc";
import { ArticleFaq } from "./ArticleFaq";
import { ArticleShare } from "./ArticleShare";
import { GoogleFavorite } from "./GoogleFavorite";
import { CopyCredit } from "./CopyCredit";
import { ArticleTopValue } from "./ArticleTopValue";
import { GuideSetBox } from "./GuideSetBox";
import { getSetBoxes } from "@/lib/card-box-load";
import { setOfQuery } from "@/lib/search-box-first";
import { SETS } from "@/lib/constants";
import { Picture } from "./Picture";
import { getPopularCards } from "@/lib/cheapest-cards";
import { ScrollDepthTracker } from "./ScrollDepthTracker";
import { ArticleSignupCta } from "./ArticleSignupCta";
import { carriesRadiancePreorderCta, isBeforeRadianceRelease, RADIANCE_CALLOUT_SLUGS } from "@/lib/sets/radiance";
import { RadiancePreorderCta } from "./RadiancePreorderCta";
import { LegacyAlertRow } from "./LegacyAlertRow";
import { LegacyPreorderCta } from "./LegacyPreorderCta";
import { LEGACY_SET_CODE, carriesLegacyPreorderCta, isBeforeLegacyRelease } from "@/lib/sets/legacy";
import { BanListTable } from "./BanListTable";
import { BANLIST_SLUG } from "@/lib/banlist";
import { EbayCardSearchRow, EbayCountryLink } from "./EbayCountryLink";
import { AffiliateDisclosure } from "./AffiliateDisclosure";
import { isCurrentSetCode } from "@/lib/constants";
import { resolveArticleCardMentions } from "@/lib/card-mentions-server";
import { ReleaseAlertSignup } from "./ReleaseAlertSignup";
import { ChaseWatchCta } from "./ChaseWatchCta";
import { getRadianceChaseCards } from "@/lib/radiance-watch";
import { NewsletterSignup } from "./NewsletterSignup";
import { setByCode } from "@/lib/constants";
import { RADIANCE_SET_CODE } from "@/lib/sets/radiance";
import { PostPriceTable } from "./CardPriceChip";
import { currentSlug, withSlugAliases } from "@/lib/card-slug-renames";
import { sisterSitesFor } from "@/lib/sister-sites";
import { SisterSites } from "./SisterSites";

// A card printed beyond the set's total (e.g. 167/166) or carrying an SP special
// number — the "overnumbered" chase class. Signature "*" prints are their own thing
// and excluded here. Classified in JS because SQL can't compare the two halves of
// the "num/total" collector-number string.
function isOvernumbered(c: { collectorNumber: string }): boolean {
  if (/^sp/i.test(c.collectorNumber)) return true;
  if (c.collectorNumber.includes("*")) return false;
  const [n, t] = c.collectorNumber.split("/");
  const ni = parseInt(n, 10);
  const ti = parseInt(t ?? "", 10);
  return Number.isFinite(ni) && Number.isFinite(ti) && ni > ti;
}

// Resolve one embedded card gallery to real card rows. Resilient: any DB error (or
// the build sandbox's missing DATABASE_URL) → [] and the article still renders.
// `slugs` preserves the author's order; `chaseSet` self-populates with the set's
// chase-tier printings (optionally one `chaseTier` slice) so a spoiler-season
// gallery fills as reveals are imported — no fabricated cards, ever.
async function resolveEmbed(e: ArticleEmbed | undefined): Promise<CardTileData[]> {
  if (!e) return [];
  const select = cardTileSelect(DEFAULT_COUNTRY);
  try {
    if (e.slugs?.length) {
      // Renamed slugs match under either name (lib/card-slug-renames.ts).
      const rows = await prisma.card.findMany({ where: { slug: { in: withSlugAliases(e.slugs) } }, select });
      const bySlug = new Map(rows.map((r) => [currentSlug(r.slug ?? ""), r]));
      return e.slugs.map((sl) => bySlug.get(currentSlug(sl))).filter(Boolean) as unknown as CardTileData[];
    }
    if (e.popular) {
      // Most-wanted: search demand, ties toward the dearer card, priced-only —
      // the same query the homepage's popular carousel runs, so an article
      // gallery and the homepage can never disagree about what "popular" means.
      // (Replaced the `metaStaples` mode on 2026-09-12 — see ArticleEmbed.)
      return getPopularCards(e.take ?? 12, DEFAULT_COUNTRY);
    }
    if (e.rulesContain) {
      const rows = await prisma.card.findMany({
        where: {
          ...(e.rulesSet ? { setCode: e.rulesSet } : {}),
          description: { contains: e.rulesContain },
          ...(e.rulesExclude?.length ? { NOT: e.rulesExclude.map((x) => ({ description: { contains: x } })) } : {}),
        },
        orderBy: [{ rarity: "asc" }, { collectorNumber: "asc" }],
        take: e.take ?? 12,
        select,
      });
      return rows as unknown as CardTileData[];
    }
    if (e.setAll) {
      // EVERY card of a set (spoiler-tracker galleries) — ordered by collector
      // number, generous default cap so a full set fits. createdAt is included so a
      // filterable gallery can offer a "most recently added" sort (= newest reveal).
      const rows = await prisma.card.findMany({
        where: { setCode: e.setAll, isPromo: false },
        orderBy: [{ collectorNumber: "asc" }],
        take: e.take ?? 400,
        select: { ...select, createdAt: true },
      });
      return rows.map((r) => {
        const { createdAt, ...rest } = r as typeof r & { createdAt: Date };
        return { ...rest, createdAt: createdAt.toISOString() };
      }) as unknown as CardTileData[];
    }
    if (e.chaseSet && e.chaseTier) {
      // Tier slices need the num>total comparison, so fetch the set and filter here.
      // Promos are included in the fetch (they're their own tier) and excluded from
      // every other tier — one tier per card keeps the post's framing.
      const rows = await prisma.card.findMany({
        where: { setCode: e.chaseSet },
        orderBy: [{ collectorNumber: "asc" }],
        select,
      });
      const all = rows as unknown as (CardTileData & { collectorNumber: string; rarity: string; variant: string | null; isPromo: boolean })[];
      const tier =
        e.chaseTier === "signature"
          ? all.filter((c) => !c.isPromo && c.collectorNumber.includes("*"))
          : e.chaseTier === "overnumbered"
          ? all.filter((c) => !c.isPromo && isOvernumbered(c))
          : e.chaseTier === "promo"
          ? all.filter((c) => c.isPromo)
          : e.chaseTier === "altart"
          ? all.filter((c) => !c.isPromo && c.variant != null && !isOvernumbered(c) && !c.collectorNumber.includes("*"))
          : all.filter((c) => !c.isPromo && c.rarity === "Epic" && c.variant == null && !isOvernumbered(c) && !c.collectorNumber.includes("*"));
      return tier.slice(0, e.take ?? 24);
    }
    if (e.chaseSet) {
      const rows = await prisma.card.findMany({
        where: {
          setCode: e.chaseSet,
          OR: [
            { rarity: { in: ["Showcase", "Epic"] } },
            { collectorNumber: { contains: "*" } },
            { variant: { not: null } },
          ],
        },
        orderBy: [{ rarity: "asc" }, { collectorNumber: "asc" }],
        take: e.take ?? 12,
        select,
      });
      return rows as unknown as CardTileData[];
    }
  } catch {
    /* no DB (build sandbox) or query failure — render the article without the gallery */
  }
  return [];
}

// Riftbound portrait card images are 744×1039 (h/w ≈ 1.396). A close-up crops a
// horizontal band: the wrapper's padding-top sets the band's height (as % of card
// height, converted to %-of-width) and translateY slides the full-size image up so
// the requested region shows. Pure CSS on the official image — no derivative files.
function CardCloseUpFig({ cu, card }: { cu: ArticleCloseUp; card?: CardTileData }) {
  const art = card ? cardImageSrc(card, { full: true }) : null;
  if (!card || !art) return null;
  const top = cu.topPct ?? 56;
  const height = cu.heightPct ?? 30;
  return (
    <figure className="my-6">
      <div
        className="relative overflow-hidden rounded-xl border border-ink-700 bg-ink-900"
        style={{ paddingTop: `${(height * 1039) / 744}%` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={art}
          alt={`${card.name} — rules-text close-up`}
          loading="lazy"
          className="absolute left-0 top-0 w-full"
          style={{ transform: `translateY(-${top}%)` }}
        />
      </div>
      <figcaption className="mt-2 text-center text-sm text-slate-400">
        {cu.caption}
        {card.slug && (
          <>
            {" "}
            <Link prefetch={false} href={`/card/${card.slug}`} className="text-brand-400 hover:underline">
              (view {card.name} →)
            </Link>
          </>
        )}
      </figcaption>
    </figure>
  );
}

// Per-card eBay searches under a gallery (2026-09-26, "Pushing eBay clicks" in
// DECISIONS.md): only a SMALL gallery (2–6 cards) whose every card is from a
// current set (lib/constants.ts isCurrentSetCode: unreleased, or out under 45
// days). That is the spoiler post — a handful of just-revealed cards, and a
// reader asking where each one can be found. A long list or a gallery of older
// cards gets nothing: the tile's own QuickView and card page are the better
// next step there, and a wall of links under 12 tiles reads as a link farm —
// unless the article opts a small, hand-picked gallery in with `ebaySearch`
// (2026-09-27, "Popular pages tuned for eBay"): the same 2–6 bound applies.
const GALLERY_EBAY_MIN = 2;
const GALLERY_EBAY_MAX = 6;
function galleryHasEbaySearch(embed: ArticleEmbed, cards: CardTileData[]): boolean {
  return (
    !embed.filterable &&
    cards.length >= GALLERY_EBAY_MIN &&
    cards.length <= GALLERY_EBAY_MAX &&
    (embed.ebaySearch === true || cards.every((c) => isCurrentSetCode(c.setCode)))
  );
}

// One gallery section: title + note + CardTile grid, or (for the self-populating
// chase mode) an honest "fills as reveals land" placeholder instead of an empty box.
function EmbedGallery({ embed, cards }: { embed: ArticleEmbed; cards: CardTileData[] }) {
  if (cards.length > 0) {
    return (
      <section className="mt-8">
        <h2 className="text-xl font-extrabold text-white">{embed.title}</h2>
        {embed.note && <p className="mt-1 text-sm text-slate-400">{embed.note}</p>}
        {embed.filterable ? (
          <FilterableCardGallery cards={cards} defaultSort={embed.defaultSort} initialCount={embed.initialCount} />
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {cards.map((c) => (
              <CardTile key={c.id} card={c} />
            ))}
          </div>
        )}
        {galleryHasEbaySearch(embed, cards) && (
          <EbayCardSearchRow names={cards.map((c) => c.name)} source="gallery-card" pageType="article" />
        )}
      </section>
    );
  }
  if (embed.chaseSet || embed.setAll) {
    return (
      <p className="mt-8 rounded-xl border border-ink-700 bg-ink-850 p-4 text-sm text-slate-400">
        🃏 {embed.title}: cards appear here as they&apos;re revealed and added to the database — check back through
        spoiler season.
      </p>
    );
  }
  return null;
}

// "Recommended reads" — other articles sharing at least one tag, most-overlapping
// (then most-recent) first. A plain data computation, no DB call.
//
// TOPPED UP TO `take` with the newest articles in the same category when the tag
// overlap doesn't produce enough. A post with unusual tags used to render NO
// related module at all, which is the exact page where a reader has nowhere to go
// next — the opposite of what the module is for.
function relatedArticles(article: Article, take = 3): Article[] {
  const tags = new Set(article.tags);
  // `!a.draft` throughout: an unpublished post must not be surfaced by the one
  // module whose whole job is sending readers to another page.
  const scored = ARTICLES
    .filter((a) => !a.draft && a.slug !== article.slug && a.tags.some((t) => tags.has(t)))
    .map((a) => ({ a, overlap: a.tags.filter((t) => tags.has(t)).length }))
    .sort((x, y) => y.overlap - x.overlap || (y.a.date < x.a.date ? -1 : 1))
    .map((x) => x.a);
  if (scored.length >= take) return scored.slice(0, take);
  const seen = new Set([article.slug, ...scored.map((a) => a.slug)]);
  const filler = ARTICLES
    .filter((a) => !a.draft && !seen.has(a.slug) && a.category === article.category)
    .sort((x, y) => (x.date < y.date ? 1 : -1));
  return [...scored, ...filler].slice(0, take);
}

// The tool links under "Ready to buy?" (2026-09-26, "Blog and tools, joined up"
// in DECISIONS.md). They were the same three on every article — /sealed, /deck,
// /champions — whatever the article was about. Now they are the tools this
// article explains, read from the one tool↔guide map (toolsForArticle), minus
// the page "Ready to buy?" already sends the reader to. An article the map
// names for fewer than three tools is topped up from that old trio, deduped,
// so every article still offers three ways on. Pure: no query, no cache.
const TOOL_FALLBACK: readonly ToolRoute[] = ["/sealed", "/deck", "/champions"];
function articleTools(slug: string, ctaHref: string): { href: ToolRoute; label: string }[] {
  const ctaPath = ctaHref.split(/[?#]/)[0];
  const tools = toolsForArticle(slug, ctaPath);
  for (const href of TOOL_FALLBACK) {
    if (tools.length >= 3) break;
    if (href === ctaPath || tools.some((t) => t.href === href)) continue;
    tools.push({ href, label: TOOL_GUIDES[href].label });
  }
  return tools;
}

// "Riftbound essentials" (2026-11-03, owner's Search Console report: "link from
// Radiance and Legacy news posts into evergreen pages so the traffic spike
// benefits them"). News posts take the spikes (spoilers, signatures, chase
// cards) while the reference guides that answer the standing questions sit at
// position 6-9 with almost no clicks. Every blog post now links the same small
// set of evergreen answers, as plain server-rendered links. Guides already link
// each other through "Recommended reads", so they don't get the block.
const EVERGREEN_LINKS: readonly { href: string; label: string }[] = [
  { href: "/price-guide", label: "Riftbound price guide" },
  { href: "/guides/riftbound-sets-in-order", label: "Every set in order" },
  { href: "/guides/how-a-riftbound-deck-is-built", label: "Deck size and deck rules" },
  { href: "/guides/riftbound-card-size-sleeves-deck-boxes", label: "Card size and sleeves" },
  { href: "/guides/riftbound-banlist-explained", label: "Current ban list" },
  { href: "/guides/riftbound-format-legality-rotation", label: "Does Riftbound rotate?" },
  { href: "/keywords", label: "Keyword glossary" },
  { href: "/blog/how-to-sell-riftbound-cards", label: "How to sell your cards" },
];

const DEFAULT_BROWSE_CTA = {
  href: "/browse",
  label: "Browse the card database →",
  blurb: "Compare live prices for every Riftbound single across every store we track.",
};

// A post whose "Ready to buy?" pointed at the Radiance pre-order comparison
// gets this instead from release day (2026-10-22, owner: "Radiance is out
// now"): the boxes it compared are priced on /sealed now. The post's own
// browseCta in lib/articles.ts is left as written, so the swap needs no
// per-article edit and the pre-release copy stays exactly as it was.
const RADIANCE_RELEASED_CTA = {
  href: `/sealed?set=${RADIANCE_SET_CODE}`,
  label: "Compare Radiance booster box prices →",
  blurb: "Radiance is out: every tracked store's price for boxes, the Vault and the Showdown Decks, in your currency.",
};

export async function ArticleView({ article }: { article: Article }) {
  const related = relatedArticles(article);
  const radianceSeason = isBeforeRadianceRelease();
  const legacySeason = article.tags.includes("legacy") && isBeforeLegacyRelease();
  // `authoredCta` is what the post asked for; `cta` is what renders. The
  // "Buying Radiance?" block below still keys on the authored one, so a post
  // whose own CTA was the pre-order page never gets both.
  const authoredCta = article.browseCta ?? DEFAULT_BROWSE_CTA;
  const cta = !radianceSeason && authoredCta.href === "/radiance-preorders" ? RADIANCE_RELEASED_CTA : authoredCta;
  const tools = articleTools(article.slug, cta.href);
  // Boxes and cases W6: the set the guide is about (its own eBay picks set, else the first set its title names).
  const guideSet = (typeof article.ebayPicks === "object" && article.ebayPicks.setCode) || setOfQuery(`${article.title} ${article.slug.replace(/-/g, " ")}`);
  const guideBoxes = guideSet ? await getSetBoxes(guideSet).catch(() => ({})) : {};
  const guideSetName = SETS.find((s) => s.code === guideSet)?.name ?? "";
  // Every Radiance news post (lib/sets/radiance.ts carriesRadiancePreorderCta).
  // The block itself switches to "see Radiance prices" on release day, so the
  // rule does not expire.
  const preorderCta = carriesRadiancePreorderCta(article);
  // Every legacy-tagged post until Legacy's street date (lib/sets/legacy.ts).
  // Never both: a post tagged for both sets keeps Radiance's block.
  const isGuide = article.category === "guide";
  const legacyCta = !preorderCta && carriesLegacyPreorderCta(article);
  // A spoilers post opens with every revealed card, and [[reveals]] in its body places their text (2026-12-22; the strip in
  // the body, 2026-11-27, sat over five phone screens down). The Signature page opens with the chase prints alone, and places
  // its Legend table there. Null from release day: the post reads as an ordinary one again.
  const chase = article.reveals === "legacy-chase";
  const reveals = article.reveals ? await getLegacyRevealTiles(DEFAULT_COUNTRY, 86400) : null;
  const revealItems = reveals ? await loadLegacyRevealItems(reveals) : [];
  const revealsLead = revealItems.length > 0;
  const heading = revealsLead && !chase ? legacySpoilersTitle(revealItems.length) : article.title;
  // A new card is an update to this post, whether or not anyone touched its words. One shown before the post was written is not.
  const updated = [article.updated, revealsLead ? newestRevealDay(chase ? chaseItems(revealItems) : revealItems) : null]
    .filter((d) => d && d > article.date)
    .sort()
    .pop();
  const radianceAlertOpen = !!setByCode(RADIANCE_SET_CODE)?.comingSoon;
  // Radiance posts lead with "Follow the chase cards" instead of the email box
  // (2026-10-16 growth pass, components/ChaseWatchCta.tsx): their readers came
  // for the spoilers, and one click makes an account that is already watching.
  const chaseCards = article.tags.includes("radiance") ? await getRadianceChaseCards() : [];

  // All galleries: `embeds` (positioned in the body via [[embed:N]] markers) plus
  // the legacy single `embed` (always rendered after the body). Close-ups reuse the
  // same resolver with take:1, so they can only ever show a real imported card.
  const embeds = article.embeds ?? [];
  // The set's own chase galleries, with prices, wait for release day: until then the page opens with the same cards.
  const waits = (e: ArticleEmbed) => revealsLead && e.chaseSet === LEGACY_SET_CODE;
  const closeups = article.closeups ?? [];
  const [embedsCards, closeupCards, legacyCards] = await Promise.all([
    Promise.all(embeds.map((e) => (waits(e) ? [] : resolveEmbed(e)))),
    Promise.all(closeups.map((c) => resolveEmbed({ title: "", slugs: c.slugs, rulesContain: c.rulesContain, rulesSet: c.rulesSet, take: 1 }))),
    resolveEmbed(article.embed),
  ]);
  // Split the body on [[embed:N]] / [[closeup:N]] / [[shop]] markers. With two
  // capture groups, split() yields [text, kind, index, text, kind, index, …] — a
  // stride of 3. The index is optional (`(?::(\d+))?`) because `shop` takes none:
  // an article has exactly one `shop` array, so there is nothing to index into.
  // An absent group comes back `undefined`, which keeps the stride at 3.
  // Card mentions (2026-09-26): the first unlinked mention of each known card
  // is linked to its page, and every card link carries an inline price chip in
  // the viewer's market. Resolved here, at ISR render time.
  const mentions = await resolveArticleCardMentions(article.body);
  const cards = mentions.cards;
  const bodyParts = mentions.body.split(/^\[\[(embed|closeup|shop|reveals|story)(?::(\d+))?\]\]$/m);
  const placed = new Set<number>();
  for (let i = 1; i < bodyParts.length; i += 3) {
    if (bodyParts[i] === "embed") placed.add(parseInt(bodyParts[i + 1], 10));
  }
  // The reveal list ends the spoilers post's first section, so the blocks that follow a first section wait for it: its heading
  // promises the cards' text, not a box price.
  const listFirst = revealsLead && bodyParts[1] === "reveals";
  const afterFirstSection = (
    <>
      {guideSetName && Object.keys(guideBoxes).length ? <GuideSetBox boxes={guideBoxes} setName={guideSetName} /> : null}
      {preorderCta && <RadiancePreorderCta placement="section" withSignup />}
      {legacyCta && <LegacyPreorderCta placement="section" page={isGuide ? "/guides" : "/blog"} />}
    </>
  );
  // Whether the body positions the shop strip itself. The strip is worth far more
  // mid-article than under the fold — a reader deciding what to buy is at peak
  // intent right after the section that told them what to buy, not four blocks
  // later past the FAQ. When a body places it, the tail copy below is skipped so
  // the strip can never render twice.
  const shopPlaced = bodyParts.some((p, i) => i % 3 === 1 && p === "shop");
  const toc = extractToc(article.body);
  const bodyHasFaqSection = /^##+ .*\bFAQ\b/m.test(article.body);
  const backHref = isGuide ? "/guides" : "/blog";
  const backLabel = isGuide ? "All guides" : "All posts";

  const articleUrl = `${SITE_URL}/${isGuide ? "guides" : "blog"}/${article.slug}`;
  const byline = authorByName(article.author);
  const authorSlug = byline?.slug ?? null;
  const articleLd = {
    "@context": "https://schema.org",
    "@type": isGuide ? "TechArticle" : "BlogPosting",
    headline: heading,
    description: article.excerpt,
    datePublished: article.date,
    // dateModified defaults to the publish date until an article carries an
    // explicit `updated` — never older than datePublished.
    dateModified: updated ?? article.date,
    // Typed from lib/content/authors.ts: Bill's own articles as a Person, the
    // site's byline as an Organization — each what it truthfully is. See that
    // file's header on why no author is ever invented.
    author: authorJsonLd(article.author),
    publisher: { "@type": "Organization", "@id": `${SITE_URL}/#org`, name: "RiftCompare" },
    mainEntityOfPage: articleUrl,
    // Ties the article into the site-level graph declared once in app/layout.tsx,
    // so the Organization's entity signals propagate rather than each post being
    // an island.
    isPartOf: { "@id": `${SITE_URL}/#website` },
    ...(article.hero
      ? { image: [article.hero.src.startsWith("http") ? article.hero.src : `${SITE_URL}${article.hero.src}`] }
      : {}),
    articleSection: article.tags[0],
    wordCount: article.body.split(/\s+/).filter(Boolean).length,
  };
  // Breadcrumb mirrors the visible "← back" link: Home → Blog|Guides → {title}.
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: isGuide ? "Guides" : "Blog", item: `${SITE_URL}${backHref}` },
      { "@type": "ListItem", position: 3, name: article.title, item: articleUrl },
    ],
  };
  // FAQPage schema from the article's structured `faq` field (kept in sync with
  // the visible "## X FAQ" markdown section by whoever edits the guide — see the
  // field's doc comment in lib/articles.ts). Omitted entirely when a guide
  // carries no structured FAQ, rather than parsed out of the markdown body.
  // ItemList for listicles — the ranked entities, in the order the page shows them.
  const itemListLd = article.itemList
    ? {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: article.itemList.name,
        url: articleUrl,
        numberOfItems: article.itemList.items.length,
        itemListOrder: "https://schema.org/ItemListOrderDescending",
        itemListElement: article.itemList.items.map((it, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: it.name,
          ...(it.description ? { description: it.description } : {}),
          ...(it.url ? { url: it.url } : {}),
        })),
      }
    : null;

  const faqLd =
    article.faq && article.faq.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: article.faq.map((f) => ({
            "@type": "Question",
            name: f.q,
            acceptedAnswer: { "@type": "Answer", text: f.a },
          })),
        }
      : null;

  return (
    <article className="mx-auto max-w-3xl min-[1700px]:relative">
      {/* Client island, renders null — covers both /blog/[slug] and
          /guides/[slug], the only two routes that render ArticleView. */}
      <ScrollDepthTracker />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([articleLd, breadcrumbLd, ...(itemListLd ? [itemListLd] : []), ...(faqLd ? [faqLd] : [])]),
        }}
      />

      {/* One page header across page types (2026-11-14): the visible trail matches breadcrumbLd above. "← All
          guides" / "← All posts" stays at the foot of the article. */}
      <PageTrail trail={[{ name: isGuide ? "Guides" : "Blog", href: backHref }]} className="mb-3" />

      <div className="mb-3 flex flex-wrap gap-1.5">
        {article.tags.map((t) => (
          <span key={t} className="chip bg-ink-800 text-slate-400">{t}</span>
        ))}
      </div>

      <h1 className="pp-title text-white">{heading}</h1>
      <div className="mt-3 text-sm text-slate-500">
        {/* The byline links to a real author page with a real bio, and to the
            editorial policy. Anonymous long-form content at scale is one of the
            strongest "machine-generated" signals a reviewer looks for. */}
        {authorSlug ? (
          <Link href={`/authors/${authorSlug}`} className="text-slate-400 underline hover:text-brand-400">
            {article.author}
          </Link>
        ) : (
          article.author
        )}{" "}
        · <time dateTime={article.date}>{fmtDate(article.date)}</time> · {article.readMins} min read
        {/* Real freshness signal — Article.updated already exists on ~30 articles
            but was never rendered anywhere, so a genuinely-refreshed guide looked
            exactly as stale as one that hadn't been touched since launch. */}
        {updated && updated !== article.date && (
          <>
            {" "}· <time dateTime={updated} className="text-slate-400">Updated {fmtDate(updated)}</time>
          </>
        )}
        {" "}·{" "}
        <Link href="/editorial-policy" className="text-slate-400 underline hover:text-brand-400">
          How we research this
        </Link>
      </div>

      {/* The ban list's answer — every banned card — as the first thing under
          the H1 (lib/banlist.ts). */}
      {article.slug === BANLIST_SLUG && <BanListTable />}

      {/* The spoilers post answers with the cards; the pre-order line keeps its place high on the page, after the newest day. */}
      {revealsLead &&
        (chase ? (
          <LegacyChaseLead items={revealItems}>{legacyCta && <LegacyPreorderCta placement="top" page={isGuide ? "/guides" : "/blog"} />}</LegacyChaseLead>
        ) : (
          <LegacyRevealLead items={revealItems}>{legacyCta && <LegacyPreorderCta placement="top" page={isGuide ? "/guides" : "/blog"} />}</LegacyRevealLead>
        ))}

      <div className="mt-4">
        <ArticleShare url={articleUrl} title={heading} />
      </div>

      {/* Featured image. `priority` because on an article this IS the LCP element,
          and <Picture> serves it as AVIF/WebP with explicit intrinsic dimensions
          from the build-time manifest, so it can't shift the layout. `object-contain`
          + a height cap is deliberate: a landscape generated banner still fills
          edge-to-edge (its scaled height never reaches the cap), while a portrait
          card photo is shown whole, letterboxed, rather than cropped or stretched
          to banner-tall. */}
      {!revealsLead && article.hero && (
        <div className="guide-photo mt-5">
          <Picture
            src={article.hero.src}
            alt={article.hero.alt}
            priority
            sizes="(max-width: 768px) 100vw, 768px"
            width={744}
            height={1039}
            className="h-auto w-full object-contain"
          />
        </div>
      )}

      {/* Preview-season callout at the TOP of the highest-traffic Radiance
          posts (RADIANCE_CALLOUT_SLUGS), pointing at the set page's live reveal
          counter. Switches off on release day with everything else. */}
      {radianceSeason && (RADIANCE_CALLOUT_SLUGS as readonly string[]).includes(article.slug) && (
        <Link
          href="/sets/radiance"
          className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-gold/30 bg-gold/10 px-4 py-3 text-sm text-slate-200 hover:border-gold/60"
        >
          <span>
            <strong className="text-gold">Radiance preview season:</strong> every card revealed so far, newest first, on the
            Radiance set page.
          </span>
          <span className="shrink-0 font-semibold text-gold">See the reveals →</span>
        </Link>
      )}

      {/* Radiance pre-order CTA, first placement: above the TL;DR, so it is on
          the first screen of the site's highest-traffic post. */}
      {preorderCta && <RadiancePreorderCta placement="top" />}
      {legacyCta && !revealsLead && <LegacyPreorderCta placement="top" page={isGuide ? "/guides" : "/blog"} />}

      {/* Answer-first TL;DR — the block a featured snippet or an AI answer engine
          lifts. Above the fold, above the first ad. */}
      {article.summary && article.summary.length > 0 && (
        <AnswerBox heading="The short version" points={article.summary} className="mt-5" />
      )}

      {/* Christmas posts: the carriers' last send dates, 1-24 December (lib/xmas-delivery.ts). */}
      {article.tags?.includes("christmas") && <XmasOrderBy />}

      <ArticleToc entries={toc} />

      <AdSlot className="mt-6" height={120} />

      {/* `mv-article-body` is the container Mediavine may place ads in (MediavineLoader.tsx): never rename it without telling them. */}
      <div className="mv-article-body mt-6 border-t border-ink-800 pt-4">
        {/* Body chunks interleaved with their [[embed:N]] galleries / [[closeup:N]]
            figures / [[shop]] strip — each sits under its own section heading
            instead of piling up at the end. Split stride is 3: text, marker kind,
            marker index (undefined for `shop`, which takes no index). */}
        {bodyParts.map((part, i) => {
          // The intro CTA sits at the end of the article's intro: the text
          // before its first "## " heading, inside the first body chunk. A body
          // with no H2 before its first marker gets it after that chunk.
          if (i === 0) {
            const cut = part.search(/\n## /);
            const intro = cut > 0 ? part.slice(0, cut) : part;
            const rest = cut > 0 ? part.slice(cut) : "";
            // The pre-order CTA's second placement: after the FIRST major
            // section, i.e. just before the second "## " heading (or at the end
            // of this chunk when it holds only one section).
            const second = preorderCta ? rest.slice(1).search(/\n## /) : -1;
            const firstSection = second >= 0 ? rest.slice(0, second + 1) : rest;
            const afterFirst = second >= 0 ? rest.slice(second + 1) : "";
            return (
              <Fragment key={i}>
                {intro.trim() ? <Markdown content={intro} cards={cards} /> : null}
                {legacyCta && <LegacyPreorderCta placement="intro" page={isGuide ? "/guides" : "/blog"} />}
                {/* A Legacy post asks for one email, the one its reader has a use for; the weekly one is asked for at the end (2027-01-01). */}
                {legacyCta ? (
                  <LegacyAlertRow source="article_top" className="not-prose my-6" />
                ) : chaseCards.length ? (
                  <ChaseWatchCta cards={chaseCards} released={!radianceSeason} className="my-6" />
                ) : (
                  <ArticleSignupCta placement="article_intro" radianceSeason={radianceSeason} legacySeason={legacySeason} />
                )}
                {firstSection.trim() ? <Markdown content={firstSection} cards={cards} /> : null}
                {!listFirst && afterFirstSection}
                {afterFirst.trim() ? <Markdown content={afterFirst} cards={cards} /> : null}
              </Fragment>
            );
          }
          if (i % 3 === 0) return part.trim() ? <Markdown key={i} content={part} cards={cards} /> : null;
          if (i % 3 === 2) return null; // the index token — consumed with its kind below
          const n = parseInt(bodyParts[i + 1], 10);
          if (part === "reveals") {
            return revealsLead ? (
              <Fragment key={i}>
                {chase ? <LegacyChaseTable items={revealItems} /> : <LegacyRevealText items={revealItems} />}
                {listFirst && afterFirstSection}
              </Fragment>
            ) : chase ? null : (
              <p key={i} className="my-5 text-slate-300">
                Every card, with its text and live prices, is on{" "}
                <Link href="/sets/legacy" className="font-semibold text-brand-400 underline-offset-2 hover:underline">
                  the Legacy card list
                </Link>
                .
              </p>
            );
          }
          if (part === "shop") {
            return article.shop && article.shop.length > 0 ? (
              <ArticleShopStrip key={i} items={article.shop} placement="inline" />
            ) : null;
          }
          if (part === "embed") {
            const e = embeds[n];
            return e && !waits(e) ? <EmbedGallery key={i} embed={e} cards={embedsCards[n] ?? []} /> : null;
          }
          if (part === "story") {
            const html = article.story?.[n];
            return html ? <div key={i} dangerouslySetInnerHTML={{ __html: html }} /> : null;
          }
          const cu = closeups[n];
          return cu ? <CardCloseUpFig key={i} cu={cu} card={closeupCards[n]?.[0]} /> : null;
        })}
      </div>

      {/* Galleries without a body marker render after the body (incl. the legacy
          single `embed`) — real CardTiles (tap → QuickView popup → card page). */}
      {embeds.map((e, n) => (placed.has(n) ? null : <EmbedGallery key={`tail-${n}`} embed={e} cards={embedsCards[n] ?? []} />))}
      {article.embed && <EmbedGallery embed={article.embed} cards={legacyCards} />}

      {/* Every card the post links, priced in the viewer's market (2026-09-26).
          Only when the post mentions two or more cards. */}
      {mentions.ordered.length >= 2 && <PostPriceTable cards={mentions.ordered} />}

      {/* The Radiance release alert (2026-09-26, lib/release-alerts.ts) on
          EVERY Radiance post, right after the body: two emails at most — when
          singles get store prices and if sold-out pre-orders restock. The
          release-day newsletter capture further down is unchanged. */}
      {article.tags.includes("radiance") && radianceAlertOpen && (
        <ReleaseAlertSignup setCode={RADIANCE_SET_CODE} setName="Radiance" source="article" className="mt-8" />
      )}

      {/* Per-article eBay affiliate searches — the reader is at peak intent right
          after finishing the guide; this is where a well-ranking page converts. */}
      {/* Live market data BEFORE the affiliate strip — our own current figures
          lead, the commercial block follows. Same ordering principle as the card
          page (see docs/adsense-remediation.md § Phase 8). */}
      {article.marketData && <ArticleMarketData country={article.marketData} />}

      {/* Live "most expensive right now" table — real figures from the card
          database instead of a hand-typed top-10 that goes stale in a week. */}
      {article.topValue && (
        <ArticleTopValue
          country={article.topValue.country}
          take={article.topValue.take}
          heading={article.topValue.heading}
        />
      )}

      {/* "Shop this guide" — ABOVE the FAQ, not below it. The FAQ is a long
          accordion and ArticleMarketData/ArticleTopValue are full-width blocks;
          with the strip underneath all three, a reader who finished the article
          had to scroll past every one of them to reach the only buy path on the
          page, and most never did. Our own live data still leads (marketData and
          topValue above) — the commercial block just no longer sits below the
          page's longest element.

          Skipped when the body positions the strip itself via [[shop]] (see
          `shopPlaced`), so it can never render twice. */}
      {!shopPlaced && article.shop && article.shop.length > 0 && <ArticleShopStrip items={article.shop} />}

      {/* The FAQ, rendered from the SAME array that feeds the FAQPage JSON-LD
          above — one source of truth, so the markup can never describe questions
          the page doesn't show.

          SKIPPED when the body already hand-writes its own "## … FAQ" section.
          Ten older articles carry both (see the `faq` field's doc comment in
          lib/articles.ts); rendering this as well would show those readers the
          same questions twice. Those articles are migrating to the structured
          field; until then the body's copy wins, because it is the one the
          author is actually maintaining. */}
      {article.faq && article.faq.length > 0 && !bodyHasFaqSection && <ArticleFaq faq={article.faq} />}

      {/* Tailored eBay unit, opt-in per article (lib/articles.ts's ebayPicks).
          Sits under the body where a finished reader is deciding what to buy —
          not mid-article, which would interrupt the read for the same click. */}
      {article.ebayPicks && (
        <EbayPicks
          className="mt-8"
          pageType="article"
          {...(typeof article.ebayPicks === "object"
            ? {
                ...(article.ebayPicks.setCode ? { setCode: article.ebayPicks.setCode } : {}),
                ...(article.ebayPicks.heading ? { heading: article.ebayPicks.heading } : {}),
              }
            : {})}
        />
      )}
      {article.ebayPicks && (
        <TcgplayerPicks
          className="mt-6"
          pageType="article"
          {...(typeof article.ebayPicks === "object" && article.ebayPicks.setCode ? { setCode: article.ebayPicks.setCode } : {})}
        />
      )}

      {/* Radiance pre-order CTA — every article tagged "radiance" gets this
          automatically, rather than relying on each post's author to remember to
          hand-link /radiance-preorders in the body (several already do; this is
          the template-level guarantee for the ones that don't and for whatever
          gets tagged "radiance" next). Retires itself the same way the rest of
          the Radiance surfaces do: isPreorderSetCode("RAD") flips false the
          moment the set ships, and getPreorderGroups() (which the page itself
          reads) returns [] from then on, so this keeps pointing at a live page
          rather than an empty one — no separate expiry to remember here. */}
      {/* The second button (2026-09-26, "Pushing eBay clicks" in DECISIONS.md):
          an eBay search beside the comparison, for the reader who would rather
          buy there. Ghost weight in eBay blue, so the store comparison stays
          the primary; client-localised (EbayCountryLink) because this page is
          ISR and cookie-free; its disclosure sits directly under both. */}
      {/* From release day (isBeforeRadianceRelease false, 2026-10-22 owner:
          "Radiance is out now") the same block asks "Buying Radiance?" and
          points at the set's live card prices and its sealed prices instead. */}
      {article.tags.includes("radiance") && authoredCta.href !== "/radiance-preorders" && (
        <section className="card-surface mt-8 flex flex-wrap items-center justify-between gap-3 border-brand-500/30 bg-brand-500/5 p-5">
          <div>
            <h2 className="font-bold text-white">{radianceSeason ? "Pre-ordering Radiance?" : "Buying Radiance?"}</h2>
            <p className="mt-1 text-sm text-slate-400">
              {radianceSeason
                ? "Opening prices already differ a lot between stores — see the real spread before you order."
                : "Radiance is out. Every card and box is priced at every tracked store — see the real spread before you buy."}
            </p>
          </div>
          <div className="flex max-w-full flex-wrap gap-2">
            {radianceSeason ? (
              <Link href="/radiance-preorders" className="btn-primary max-w-full text-center">Compare Radiance preorder prices</Link>
            ) : (
              <>
                <Link href="/sets/radiance#price-guide" className="btn-primary max-w-full text-center">See Radiance card prices</Link>
                <Link href={`/sealed?set=${RADIANCE_SET_CODE}`} className="btn-ghost max-w-full text-center">Radiance sealed prices</Link>
              </>
            )}
            <EbayCountryLink
              query="Riftbound Radiance"
              source="article-preorder-end"
              label="Search {ebay} for Radiance"
              pageType="article"
              surface="preorder_cta_ebay"
              className="btn-ebay-ghost max-w-full text-center"
            />
          </div>
          <AffiliateDisclosure partner="ebay" tight className="basis-full" />
        </section>
      )}

      {/* Radiance launch capture (2026-09-23) — the release-day email
          (lib/release-day.ts) goes to the newsletter list, and the Radiance posts
          offered no way onto it — though one leak post alone drew 28% of the
          site's search clicks in the 28 days to 2026-09-21 (DECISIONS.md, that
          date). Outside the pre-order section's `cta.href` guard so the
          what-we-know post (whose "Ready to buy?" already IS the pre-order link)
          gets it too. `button="ghost"`: "Compare Radiance preorder prices" above
          stays the primary, and "Ready to buy?" below is filled green as well.
          mt-4 only under that pre-order section, so the two read as one group;
          where the section is suppressed, mt-8 like every other block here —
          at mt-4 the what-we-know post's capture sat 16px under the FAQ
          accordion and 32px above "Ready to buy?", reading as part of the FAQ
          (d1440, 2026-09-23). */}
      {/* The end-of-article sign-up CTA (2026-09-24). A radiance-tagged post
          before release already ends on the release-day capture just below,
          so it gets that one instead of two stacked email forms. */}
      {!(article.tags.includes("radiance") && radianceSeason) && (
        <ArticleSignupCta placement="article_end" radianceSeason={radianceSeason} legacySeason={legacySeason} />
      )}

      {/* Skipped on the pre-order CTA pages: their mid-article CTA already
          carries this exact capture. */}
      {article.tags.includes("radiance") && isBeforeRadianceRelease() && !preorderCta && (
        <div className={authoredCta.href !== "/radiance-preorders" ? "mt-4" : "mt-8"}>
          <NewsletterSignup
            siteName="RiftCompare"
            variant="card"
            source="radiance-launch"
            trackEvent="radiance_notify_click"
            heading="Get an email the day Radiance prices go live"
            cta="Notify me"
            done="You're on the list. We'll email you on release day."
            button="ghost"
          />
        </div>
      )}

      {/* "Ready to buy?" — every article is fundamentally about Riftbound cards, so
          always offer the direct path into the live database. Guides can override
          this to point somewhere more specific (browseCta) instead of the generic
          /browse — this is the single biggest lever for pages-per-visit, since a
          reader who finishes an article currently has nowhere obvious to go next. */}
      <section className="card-surface mt-8 flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <h2 className="font-bold text-white">Ready to buy?</h2>
          <p className="mt-1 text-sm text-slate-400">{cta.blurb}</p>
        </div>
        {/* max-w-full, not shrink-0 (2026-09-23): a shrink-0 button can never
            be narrower than its one-line label, so on 320-360px phones it ran
            past the card and body's overflow clip cut the label off. Now the
            label wraps inside the button instead. */}
        <Link href={cta.href} className="btn-primary max-w-full text-center">{cta.label}</Link>
      </section>

      {/* Related tools — the tools this article explains (articleTools above),
          so a reader who finishes it has somewhere specific to go besides
          "Ready to buy?" and a same-tag read. The bounce rate on this template
          is high, and the same three links on every article matched few of
          them. */}
      <nav aria-label="Related tools" className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-400">
        <span className="text-slate-500">Related tools:</span>
        {tools.map((t) => (
          <Link key={t.href} href={t.href} className="tap-link text-brand-400 hover:underline">{t.label} →</Link>
        ))}
      </nav>

      {/* About the author (2026-10-02, from Reddit's "AI slop" feedback): who
          wrote this and how it was made, at the end where a reader decides
          whether to trust it. The registry's own words only — bio[0] is the
          link-free paragraph, ARTICLE_PROCESS is the owner's statement. */}
      {byline && (
        <aside data-author-box className="card-surface mt-8 p-4 text-sm">
          <p className="font-semibold text-white">
            Written by{" "}
            <Link href={`/authors/${byline.slug}`} className="text-brand-400 hover:underline">
              {byline.name}
            </Link>
            <span className="font-normal text-slate-500"> · {byline.role}</span>
          </p>
          <p className="mt-1.5 leading-relaxed text-slate-400">{byline.bio[0]}</p>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{ARTICLE_PROCESS}</p>
        </aside>
      )}

      {/* News posts are what other sites quote; a guide answers its own reader. */}
      {article.category === "blog" && <CopyCredit className="mt-8" text={`RiftCompare, "${heading}": ${articleUrl}`} />}

      {/* Related guides — same-tag articles, so a reader who liked this piece has
          somewhere obvious to go next instead of bouncing. */}
      {related.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-extrabold text-white">Recommended reads</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {related.map((r) => (
              <Link
                key={r.slug}
                href={`/${r.category === "guide" ? "guides" : "blog"}/${r.slug}`}
                className="card-surface flex flex-col gap-1 p-4 transition-colors hover:border-brand-500 hover:bg-ink-800"
              >
                <span className="line-clamp-2 font-semibold text-white">{r.title}</span>
                <span className="line-clamp-2 text-xs text-slate-500">{r.excerpt}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {article.category === "blog" && (
        <nav aria-label="Riftbound essentials" className="mt-6">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-400">Riftbound essentials</h2>
          <ul className="flex flex-wrap gap-2 text-sm">
            {EVERGREEN_LINKS.filter((l) => l.href !== `/blog/${article.slug}`).map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="chip bg-ink-800 text-slate-300 hover:bg-ink-700 hover:text-white">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {/* Sister sites (owner, 2026-10-14): the cross-game guides link their
          game's site, buying and price-comparison reading links all three.
          Most articles link none (lib/sister-sites.ts). */}
      <SisterSites sites={sisterSitesFor(article)} />

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-ink-800 pt-4">
        <ArticleShare url={articleUrl} title={article.title} />
        <GoogleFavorite />
        <Link href={backHref} className="text-sm text-slate-400 hover:text-white">
          ← {backLabel}
        </Link>
      </div>

      <AdSlot className="mt-8" height={120} />
    </article>
  );
}
