// Sitemap data, split into independently-fetchable sections.
//
// WHY SPLIT: this was one ~1,500-URL file. That's well inside Google's 50,000-URL
// limit, so the split is not about size — it's about DIAGNOSIS. Search Console
// reports index coverage PER SUBMITTED SITEMAP, so a single file can only ever
// tell you "N of 1,500 indexed". With sections you can see that (say) card pages
// index at 95% while facet pages index at 10%, which is the difference between
// knowing you have a problem and knowing where it is. That matters here
// specifically because of a 237-URL "crawled – currently not indexed" backlog.
//
// Each section is built on demand by its own route (/sitemaps/<id>.xml), so a
// request for one section never runs the other sections' queries.
import { BANLIST_SLUG } from "@/lib/banlist";
import { getWaveArticles } from "@/lib/fast-news/live";
import { publicRead, routeRaw } from "./public-data/route";
import { prisma } from "./db";
import { cardHistoryLatestDay } from "./price-history-store";
import { SITE_URL } from "./site";
import { cardImageSrc } from "./card-image-url";
import { getArticles } from "./articles";
import { SETS } from "./constants";
import { getSealedProductSlugs } from "./sealed-import";
import { openAutoPreorderSets } from "./release-calendar";
import { DOMAIN_PAGES } from "./domains";
import { KEYWORDS, KEYWORD_THIN_THRESHOLD, keywordCardWhere } from "./keywords";
import { CHAMPIONS, championCardWhere, CHAMPION_THIN_THRESHOLD } from "./champions";
import { TYPE_FACETS, RARITY_FACETS, PRINTING_FACETS, FACET_THIN_THRESHOLD } from "./facets";
import { STORE_PAGES, STORE_THIN_THRESHOLD } from "./store-pages";
import { buildCardWhere } from "./cards";
import { getDuplicateCardIds } from "./card-duplicates";
import { GOOGLE_QUIET_CARDS } from "./google-quiet-cards";
import { DEFAULT_COUNTRY } from "./country";
import { hasAnyMarketPrice } from "./market-rows";
import { staticPageDate } from "./static-page-dates";
import { normalizeSearch } from "./format";
import { AUTHORS } from "./content/authors";
import { REGION_HOME_PATH } from "./seo";
import { COMPARE_REGIONS, comparePricesPath } from "./compare-prices";
import { pokemonSectionIndexed, pokemonSectionOn } from "./pokemon/flag";
import { pokemonSitemapEntries } from "./pokemon/sitemap";
import { withoutOffSeasonSales } from "@/lib/sale-seasons";

export interface SitemapEntry {
  url: string;
  lastModified?: Date;
  changeFrequency?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: number;
  images?: string[];
}

const ALL_SECTIONS = [
  "core",
  "cards",
  "sets",
  "domains",
  "keywords",
  "facets",
  "champions",
  "stores",
  "content",
  "pokemon",
] as const;
export type SectionId = (typeof ALL_SECTIONS)[number];
// "pokemon" (2026-10-01) exists only while the section's switch is on and, since 2026-12-03, POKEMON_INDEX_SECTION=1, so a
// switched-off section leaves no empty child sitemap behind in the index,
// robots.txt or the purge list (all three read SECTIONS).
export const SECTIONS: readonly SectionId[] = ALL_SECTIONS.filter((s) => s !== "pokemon" || (pokemonSectionOn() && pokemonSectionIndexed()));

// Honest lastModified for price-bearing pages: the day of the latest price
// snapshot (i.e. when the page's content really last changed). Stamping every URL
// with "now" on every regeneration teaches Google to DISTRUST the sitemap's dates
// entirely — a classic route into "Crawled – currently not indexed". Evergreen
// pages that carry no price/DB data of their own (privacy, games, about…) get a
// hand-maintained date instead (see static-page-dates.ts) — every URL needs a
// real lastmod, but "real" means "true fact about the page", never `new Date()`.
async function priceDay(): Promise<Date | undefined> {
  try {
    return cardHistoryLatestDay();
  } catch {
    return undefined;
  }
}

// /auctions' honest lastmod is the last time the auction sweep wrote anything —
// not the price-snapshot day (a different pipeline entirely) and certainly not a
// hand-maintained date in static-page-dates.ts, which would freeze at whatever
// day someone last remembered to bump while the board turned over completely
// every few hours. undefined on failure, exactly like priceDay above: no lastmod
// beats a made-up one.
async function auctionSweepDay(): Promise<Date | undefined> {
  try {
    return (
      await prisma.ebayAuctionListing.findFirst({
        orderBy: { updatedAt: "desc" },
        select: { updatedAt: true },
      })
    )?.updatedAt;
  } catch {
    return undefined;
  }
}

async function core(): Promise<SitemapEntry[]> {
  const day = await priceDay();
  const auctionDay = await auctionSweepDay();
  // /guides and /blog are hubs whose own visible content is "whatever articles
  // exist" — their honest lastmod is the newest article in each category, not a
  // fabricated date and not the unrelated price-snapshot day.
  const articles = getArticles();
  const dateOf = (a: ReturnType<typeof getArticles>[number]) => new Date(`${a.updated ?? a.date}T09:00:00+10:00`).getTime();
  const guideDates = articles.filter((a) => a.category === "guide").map(dateOf);
  const blogDates = articles.filter((a) => a.category === "blog").map(dateOf);
  const latestGuide = guideDates.length ? new Date(Math.max(...guideDates)) : staticPageDate("/guides");
  const latestBlog = blogDates.length ? new Date(Math.max(...blogDates)) : staticPageDate("/blog");

  // Region home pages (/au, /uk, /sg, /ca) — real, region-locked variants
  // of "/" itself (see components/home/RegionHome.tsx). REGION_HOME_PATH also
  // maps US to "/", already listed on the next line, so it's skipped here.
  const regionHomeEntries: SitemapEntry[] = Object.entries(REGION_HOME_PATH)
    .filter(([, path]) => path !== "/")
    .map(([, path]) => ({ url: `${SITE_URL}${path}`, changeFrequency: "daily" as const, priority: 0.9, lastModified: day }));

  return [
    { url: `${SITE_URL}/`, changeFrequency: "daily", priority: 1, lastModified: day },
    ...regionHomeEntries,
    // Per-region "Compare Riftbound Card Prices" landing pages (2026-12-02):
    // one URL per non-US market, region-locked content, no US head page.
    ...COMPARE_REGIONS.map((r) => ({
      url: `${SITE_URL}${comparePricesPath(r)}`,
      changeFrequency: "daily" as const,
      priority: 0.8,
      lastModified: day,
    })),
    { url: `${SITE_URL}/browse`, changeFrequency: "daily", priority: 0.9, lastModified: day },
    // The site-wide price guide (2026-10-02): force-dynamic, so `day`, never
    // staticPageDate(). Only the clean URL; ?page=N is reached by its links.
    { url: `${SITE_URL}/price-guide`, changeFrequency: "daily", priority: 0.8, lastModified: day },
    { url: `${SITE_URL}/singles`, changeFrequency: "daily", priority: 0.9, lastModified: day },
    { url: `${SITE_URL}/movers`, changeFrequency: "daily", priority: 0.8, lastModified: day },
    // Hourly, genuinely: the board is swept every 4 hours and its lots expire on
    // a clock, so this is one of the few pages on the site where "hourly" is a
    // description rather than a wish.
    { url: `${SITE_URL}/auctions`, changeFrequency: "hourly", priority: 0.8, lastModified: auctionDay },
    { url: `${SITE_URL}/graded`, changeFrequency: "daily", priority: 0.7, lastModified: day },
    { url: `${SITE_URL}/market`, changeFrequency: "daily", priority: 0.8, lastModified: day },
    { url: `${SITE_URL}/market/records`, changeFrequency: "daily", priority: 0.7, lastModified: day },
    { url: `${SITE_URL}/market/report`, changeFrequency: "weekly", priority: 0.7, lastModified: day },
    { url: `${SITE_URL}/sealed`, changeFrequency: "daily", priority: 0.8, lastModified: day },
    { url: `${SITE_URL}/sets`, changeFrequency: "weekly", priority: 0.8, lastModified: day },
    { url: `${SITE_URL}/deck`, changeFrequency: "weekly", priority: 0.7, lastModified: staticPageDate("/deck") },
    { url: `${SITE_URL}/deck-builder`, changeFrequency: "weekly", priority: 0.8, lastModified: staticPageDate("/deck-builder") },
    { url: `${SITE_URL}/trade`, changeFrequency: "monthly", priority: 0.7, lastModified: staticPageDate("/trade") },
    { url: `${SITE_URL}/learn`, changeFrequency: "monthly", priority: 0.8, lastModified: day },
    { url: `${SITE_URL}/riftle`, changeFrequency: "daily", priority: 0.7, lastModified: staticPageDate("/riftle") },
    { url: `${SITE_URL}/games`, changeFrequency: "weekly", priority: 0.7, lastModified: day },
    // PRIORITY AND CHANGEFREQ, re-set 2026-09-26 ("Blog and tools, joined up"
    // in DECISIONS.md) to one scheme: the editorial hubs 0.8 and daily; tools
    // and data pages 0.7-0.8; articles 0.7; the policy and trust pages 0.4-0.5,
    // monthly; the arcade mini-games 0.5. A page whose content is the price
    // snapshot (lastModified: day) says "daily"; a static tool shell keeps the
    // frequency its hand-kept date can back up, because a "daily" beside a
    // months-old lastmod is the sitemap contradicting itself. Google weighs
    // neither field much; lastmod, which stays honest, is the one it reads.
    { url: `${SITE_URL}/tools`, changeFrequency: "weekly", priority: 0.8, lastModified: staticPageDate("/tools") },
    { url: `${SITE_URL}/tools/box-ev`, changeFrequency: "daily", priority: 0.7, lastModified: day },
    // The pull tracker, one page per set (2026-10-16). Shared results (/s/…) are noindex and stay out.
    ...["radiance", "vendetta", "unleashed", "spiritforged", "origins"].map((s) => ({ url: `${SITE_URL}/tools/pull-tracker/${s}`, changeFrequency: "daily" as const, priority: 0.6, lastModified: day })),
    // Community pull rates (2026-11-26): the hub only. A set's page is noindex until enough packs are in,
    // and is reached by the hub's links once it is published.
    { url: `${SITE_URL}/pull-rates`, changeFrequency: "daily", priority: 0.7, lastModified: day },
    { url: `${SITE_URL}/tools/selling-fees`, changeFrequency: "monthly", priority: 0.7, lastModified: staticPageDate("/tools/selling-fees") },
    { url: `${SITE_URL}/tools/is-this-a-good-price`, changeFrequency: "monthly", priority: 0.7, lastModified: staticPageDate("/tools/is-this-a-good-price") },
    // Raised from 0.6 to 0.8 when it briefly had a header nav item and a
    // homepage section — the homepage section stays (see HomeSections.tsx) even
    // though the header link didn't (Best Basket moved back to Premium — see
    // lib/premium.ts's tier note), and it is still the most defensible,
    // hardest-to-replicate feature on the site (per-store shipping optimisation,
    // not just price lookup), so the priority stays where it landed.
    { url: `${SITE_URL}/tools/best-basket`, changeFrequency: "weekly", priority: 0.8, lastModified: staticPageDate("/tools/best-basket") },
    // Rising and Demand stay a step below the free tools: a signed-out visitor,
    // and so a crawler, sees their locked preview rather than the data.
    { url: `${SITE_URL}/tools/rising`, changeFrequency: "daily", priority: 0.6, lastModified: day },
    { url: `${SITE_URL}/tools/demand`, changeFrequency: "daily", priority: 0.6, lastModified: day },
    { url: `${SITE_URL}/tools/deal-finder`, changeFrequency: "daily", priority: 0.7, lastModified: day },
    // The price-alerts explainer (2026-09-26): indexable, linked from the rail
    // and the menu, and the one page answering "riftbound price alert" — but
    // it was never submitted. An evergreen page, so a hand-kept date.
    { url: `${SITE_URL}/alerts`, changeFrequency: "monthly", priority: 0.6, lastModified: staticPageDate("/alerts") },
    { url: `${SITE_URL}/stores/tracked`, changeFrequency: "weekly", priority: 0.6, lastModified: staticPageDate("/stores/tracked") },
    { url: `${SITE_URL}/stores/suggest`, changeFrequency: "monthly", priority: 0.5, lastModified: staticPageDate("/stores/suggest") },
    { url: `${SITE_URL}/stores/partners`, changeFrequency: "monthly", priority: 0.5, lastModified: staticPageDate("/stores/partners") },
    { url: `${SITE_URL}/premium`, changeFrequency: "monthly", priority: 0.6, lastModified: staticPageDate("/premium") },
    { url: `${SITE_URL}/domains`, changeFrequency: "weekly", priority: 0.7, lastModified: day },
    { url: `${SITE_URL}/keywords`, changeFrequency: "weekly", priority: 0.7, lastModified: staticPageDate("/keywords") },
    { url: `${SITE_URL}/cards`, changeFrequency: "weekly", priority: 0.7, lastModified: day },
    // The flat HTML index of every card page. `day` (the latest price-history
    // day), not a static date: its content is the catalogue, which grows on an
    // import, and every entry's own page reprices daily.
    { url: `${SITE_URL}/cards/all`, changeFrequency: "daily", priority: 0.7, lastModified: day },
    // Added 2026-08-20 targeting "riftbound cards rarity" / "riftbound card
    // gallery" directly — see each route's own doc comment.
    { url: `${SITE_URL}/cards/rarity`, changeFrequency: "weekly", priority: 0.7, lastModified: day },
    { url: `${SITE_URL}/gallery`, changeFrequency: "daily", priority: 0.8, lastModified: day },
    { url: `${SITE_URL}/champions`, changeFrequency: "daily", priority: 0.8, lastModified: day },
    { url: `${SITE_URL}/stores`, changeFrequency: "monthly", priority: 0.5, lastModified: day },
    { url: `${SITE_URL}/games/higher-lower`, changeFrequency: "monthly", priority: 0.5, lastModified: staticPageDate("/games/higher-lower") },
    // The pack simulator is not a minor mini-game any more: it is the page
    // targeting "riftbound pack opening simulator", it carries the sourced pack
    // structure and pull-rate tables, and the incumbent at #1 (riftcore.app)
    // serves an empty SPA shell that canonicalises to its own homepage. Rated
    // like the other flagship tools rather than like Riftle.
    { url: `${SITE_URL}/games/pack-sim`, changeFrequency: "weekly", priority: 0.8, lastModified: staticPageDate("/games/pack-sim") },
    { url: `${SITE_URL}/games/seraphines-piano`, changeFrequency: "monthly", priority: 0.6, lastModified: staticPageDate("/games/seraphines-piano") },
    // The editorial hubs, the pages the owner's brief puts first. Each changes
    // whenever an article in its category is published or updated, and its
    // lastmod is that newest article, so the date stays honest whatever this
    // frequency hint says.
    { url: `${SITE_URL}/guides`, changeFrequency: "daily", priority: 0.8, lastModified: latestGuide },
    { url: `${SITE_URL}/blog`, changeFrequency: "daily", priority: 0.8, lastModified: latestBlog },
    // The release calendar. This slot used to be a per-set countdown URL that had
    // to be swapped here every launch (/vendetta-countdown, then
    // /radiance-countdown — both now 301, see next.config.js), and a redirecting
    // URL left in a sitemap is a soft error in Search Console. /release-dates is
    // set-agnostic, so this line stays put through every future launch.
    { url: `${SITE_URL}/release-dates`, changeFrequency: "daily", priority: 0.8, lastModified: staticPageDate("/release-dates") },
    // Local events and Riot's big ones (2027-01-02): one page, read from the shops every morning.
    { url: `${SITE_URL}/events`, changeFrequency: "daily", priority: 0.8, lastModified: staticPageDate("/events") },
    { url: `${SITE_URL}/card-scanner`, changeFrequency: "monthly", priority: 0.6, lastModified: staticPageDate("/card-scanner") },
    { url: `${SITE_URL}/radiance-preorders`, changeFrequency: "daily", priority: 0.8, lastModified: staticPageDate("/radiance-preorders") },
    // Legacy's pre-order page (2026-10-25). Indexable from day one, unlike
    // /sets/legacy: it carries real content (Riot's product list, the
    // distributor's contents, the FAQ) even before a store lists a pre-order.
    { url: `${SITE_URL}/legacy-preorders`, changeFrequency: "daily", priority: 0.8, lastModified: staticPageDate("/legacy-preorders") },
    // Every coming-soon set without a hand-built page has the automatic /preorders/<slug> (2026-11-02), listed only
    // while it is taking pre-orders, so a retired (redirecting) one never lingers here.
    ...openAutoPreorderSets().map((s) => ({ url: `${SITE_URL}/preorders/${s.slug}`, changeFrequency: "daily" as const, priority: 0.8 })),
    // Black Friday sealed deals (2026-10-30), one URL kept year round so it builds history.
    { url: `${SITE_URL}/black-friday`, changeFrequency: "daily", priority: 0.8, lastModified: staticPageDate("/black-friday") },
    // The prize draw (2026-11-18): indexable while it runs, so "Riftbound giveaway" searches can find it.
    { url: `${SITE_URL}/giveaway`, changeFrequency: "weekly", priority: 0.6, lastModified: staticPageDate("/giveaway") },
    // Cyber Monday's own URL (2026-11-06), the same page and price watch under the Monday query.
    { url: `${SITE_URL}/cyber-monday`, changeFrequency: "daily", priority: 0.8, lastModified: staticPageDate("/cyber-monday") },
    // The seasonal sale pages (2026-11-02): only while each is in season (2026-11-19, lib/sale-seasons.ts saleIndexable).
    ...withoutOffSeasonSales(["/boxing-day", "/january-sales"] as const, new Date().toISOString().slice(0, 10)).map((p) => ({ url: `${SITE_URL}${p}`, changeFrequency: "daily" as const, priority: 0.8, lastModified: staticPageDate(p) })),
    // /feedback is NOT submitted: src/app/feedback/page.tsx sets
    // robots: { index: false, follow: true } (AdSense remediation § Phase 7 —
    // /contact already covers the same intent with real content). Submitting a
    // URL that then says noindex is the "Submitted URL marked 'noindex'" error in
    // Search Console: it spends crawl budget to be told to go away, and reads as
    // a site that disagrees with itself. The noindex is right and stays — the
    // sitemap entry is what was wrong. The page keeps `follow`, and the footer
    // still links it, so it remains crawlable and the link graph is untouched.
    { url: `${SITE_URL}/about`, changeFrequency: "monthly", priority: 0.5, lastModified: staticPageDate("/about") },
    // Every card game the family compares, one page for the generic query (2026-10-28).
    { url: `${SITE_URL}/tcg-price-comparison`, changeFrequency: "monthly", priority: 0.5, lastModified: staticPageDate("/tcg-price-comparison") },
    { url: `${SITE_URL}/creators`, changeFrequency: "monthly", priority: 0.4, lastModified: staticPageDate("/creators") },
    // Advertise with us (owner, 2026-12-07): the companies' page, meant to be found.
    { url: `${SITE_URL}/advertise`, changeFrequency: "monthly", priority: 0.5, lastModified: staticPageDate("/advertise") },
    { url: `${SITE_URL}/creators/apply`, changeFrequency: "monthly", priority: 0.4, lastModified: staticPageDate("/creators/apply") },
    // The widget directory. Submitted rather than left to the footer because it
    // is the page partnership outreach links to, and the whole point of that
    // outreach is that another site's webmaster lands here and copies a snippet.
    // The WIDGETS themselves (/embed/card/…, /embed/index, /embed/release-countdown)
    // are noindex and stay out of the sitemap — submitting a noindex URL is the
    // "Submitted URL marked 'noindex'" error described a few lines above.
    { url: `${SITE_URL}/embed`, changeFrequency: "monthly", priority: 0.4, lastModified: staticPageDate("/embed") },
    // The community resources page: the other Riftbound fan sites, listed for
    // readers and as the page outreach points other fan sites to.
    { url: `${SITE_URL}/resources`, changeFrequency: "monthly", priority: 0.4, lastModified: staticPageDate("/resources") },
    // Trust pages. /editorial-policy and /authors carry the "who writes this and
    // how are the prices collected" disclosures a reviewer looks for, so they are
    // submitted rather than left to be discovered from the footer.
    { url: `${SITE_URL}/editorial-policy`, changeFrequency: "monthly", priority: 0.5, lastModified: staticPageDate("/editorial-policy") },
    { url: `${SITE_URL}/methodology`, changeFrequency: "monthly", priority: 0.5, lastModified: staticPageDate("/methodology") },
    { url: `${SITE_URL}/how-we-pick-stores`, changeFrequency: "monthly", priority: 0.4, lastModified: staticPageDate("/how-we-pick-stores") },
    { url: `${SITE_URL}/authors`, changeFrequency: "monthly", priority: 0.5, lastModified: staticPageDate("/authors") },
    // Each author page lists only that author's articles (authors/[slug]), so its
    // lastmod is the newest of THEM — guides included — not the newest blog post
    // by anyone, which moved /authors/bill whenever another byline published.
    ...AUTHORS.map((a) => {
      const own = articles.filter((x) => x.author === a.name).map(dateOf);
      return {
        url: `${SITE_URL}/authors/${a.slug}`,
        changeFrequency: "monthly" as const,
        priority: 0.4,
        lastModified: own.length ? new Date(Math.max(...own)) : staticPageDate("/authors"),
      };
    }),
    { url: `${SITE_URL}/contact`, changeFrequency: "monthly", priority: 0.4, lastModified: staticPageDate("/contact") },
    { url: `${SITE_URL}/support`, changeFrequency: "monthly", priority: 0.4, lastModified: staticPageDate("/support") },
    { url: `${SITE_URL}/privacy`, changeFrequency: "monthly", priority: 0.4, lastModified: staticPageDate("/privacy") },
    { url: `${SITE_URL}/terms`, changeFrequency: "monthly", priority: 0.4, lastModified: staticPageDate("/terms") },
  ];
}

async function cards(): Promise<SitemapEntry[]> {
  const day = await priceDay();
  const [rows, dupes, maxLastSeenByCard] = await Promise.all([
    // The BASELINE market's column, not the AU one. `lowestPriceCents` is
    // Australia (see schema.prisma) while DEFAULT_COUNTRY is "US" — the market
    // the card page actually renders for a crawler, and the one whose rows gate
    // its Product JSON-LD. Reading the AU column meant the sitemap described a
    // page it wasn't looking at: US coverage is catalogue-wide (TCGplayer is a
    // real US store) where AU coverage is only what local stores stock, so the
    // common "US-priced, no AU listing" card was stamped with createdAt as its
    // lastmod — a date frozen at import, since Card has no @updatedAt — telling
    // Google a page whose prices change daily had not changed in months.
    prisma.card.findMany({
      select: {
        id: true,
        slug: true,
        lowestPriceCents: true,
        lowestPriceCentsUs: true,
        lowestPriceCentsUk: true,
        lowestPriceCentsSg: true,
        lowestPriceCentsCa: true,
        lowestPriceCentsEu: true,
        imageUrl: true,
        createdAt: true,
      },
      orderBy: { lowestPriceCentsUs: { sort: "desc", nulls: "last" } },
    }),
    // Cards with no in-stock listing anywhere AND under a week of price history
    // carry `robots: noindex` (see app/card/[id]/page.tsx), so listing them here
    // would submit URLs we're simultaneously telling Google not to index — the
    // exact contradiction that fills Search Console's "Excluded by noindex tag"
    // bucket and devalues the sitemap's other 950-odd entries.
    //
    // EVERY CARD IS SUBMITTED NOW. A getEmptyCardIds() call sat here and withheld
    // any card with no live listing and no price history, matching the page's own
    // robots tag. Both are gone: see lib/card-price-state.ts's header. The short
    // version is that indexability was a function of TODAY'S STOCK, so a page
    // would leave Google's index the day its last listing sold out and take its
    // accumulated Search Console history with it.
    //
    // Same contradiction, different cause: duplicate rows for one printing point
    // their canonical at the original and carry noindex, so only the canonical
    // URL belongs here. Also self-healing — merge the rows and they come back.
    getDuplicateCardIds(),
    // PER-CARD freshness — see the note on `lastModified` below for why this
    // replaced the single global `day`. groupBy over the whole RetailerPrice
    // table (not one query per card): 1,400+ cards is exactly the scale where
    // an N+1 query pattern would matter, and this is one query regardless of
    // catalogue size.
    prisma.retailerPrice
      .groupBy({ by: ["cardId"], _max: { lastSeen: true } })
      .then((rows) => new Map(rows.map((r) => [r.cardId, r._max.lastSeen])))
      .catch(() => new Map<string, Date | null>()),
  ]);
  // Duplicates are still withheld — that is a "two URLs, one card" rule, not a
  // judgement about whether a card deserves an index slot.
  // Second copies Google never showed are left out too (lib/google-quiet-cards.ts, 2026-12-31): a frozen list, not a judgement of today's stock.
  return rows.filter((c) => !dupes.has(c.id) && !GOOGLE_QUIET_CARDS.has(c.slug ?? "")).map((c) => {
    // "Priced" means priced in ANY market we track, not just the baseline one.
    // The card page localises client-side off a single ISR render, so a card with
    // only a UK price still serves a page whose prices moved with today's import
    // — its lastmod is that day, not its import date.
    const priced = hasAnyMarketPrice(c);
    // The stored imageUrl points at a CDN path that no longer exists; this is
    // the URL that actually resolves (see lib/card-image-url.ts).
    const art = cardImageSrc(c, { full: true, absolute: true });
    return {
      url: `${SITE_URL}/card/${c.slug ?? c.id}`,
      changeFrequency: "daily" as const,
      // Priced cards (the ones people search for) rank slightly higher; their
      // prices refresh with every snapshot, so that day is their real lastmod.
      priority: priced ? 0.8 : 0.5,
      // PER-CARD, not the single global `day` this used to stamp on every priced
      // card alike. An SEO audit found cards.xml's ~1,400 URLs collapsing to only
      // 2 distinct lastmod values total — every currently-priced card sharing
      // the ONE calendar day of the catalogue's most recent price snapshot,
      // regardless of whether THIS card's own listings were actually touched
      // that day. RetailerPrice.lastSeen is the same per-listing freshness
      // timestamp the card page's own "updated Xh ago" text already reads (see
      // CardMarketSection.tsx's timeAgo(p.lastSeen)) — its per-card MAX is a
      // real fact about when this specific card's data last changed, not a
      // catalogue-wide approximation. Falls back to `day` (old behaviour) only
      // if the groupBy above found no row for this card despite it being
      // "priced" (shouldn't happen — hasAnyMarketPrice and RetailerPrice rows
      // come from the same import — but a stale Card.lowestPrice* column
      // outliving its RetailerPrice rows isn't impossible), then to createdAt.
      lastModified: priced ? maxLastSeenByCard.get(c.id) ?? day ?? c.createdAt : c.createdAt,
      // Image sitemap: surface each card's unique art to image search (absolute URLs only).
      ...(art?.startsWith("http") ? { images: [art] } : {}),
    };
  });
}

async function sets(): Promise<SitemapEntry[]> {
  const day = await priceDay();

  // A set with NOTHING imported is excluded entirely. Both the set page
  // (app/sets/[set]/page.tsx — `cardCount === 0` → robots.index false) and its
  // gallery noindex themselves while empty, so submitting them here would be
  // asking Google to index a page that tells it not to: "Submitted URL marked
  // 'noindex'" in Search Console, twice per announced set.
  //
  // This became reachable the moment an announced-but-unshipped set (Radiance)
  // was added to SETS — Vendetta already had revealed cards by the time it
  // landed here, so the case never arose. The entries reappear on their own the
  // day the official gallery imports, which is also the day the pages start
  // indexing; no code change, and no hand-maintained list to forget.
  // FAILS OPEN. If the count query errors, `countByCode` is null and every set is
  // submitted, exactly as before this filter existed — a transient DB blip must
  // not silently drop every set URL out of the sitemap, which is a far worse
  // outcome than two noindex warnings.
  const countByCode = await prisma.card
    .groupBy({ by: ["setCode"], _count: { _all: true } })
    .then((rows) => new Map(rows.map((c) => [c.setCode, c._count._all])))
    .catch(() => null);


  // PER-SET freshness — same fix as cards()/stores()/champions() above. A set
  // page's content is an aggregate over every card in it, so its honest lastmod
  // is the MOST RECENT listing touch among its OWN cards, not the catalogue-wide
  // `day` every set used to share alike (Vendetta repricing today told Google
  // nothing had changed on Origins, which hasn't seen a real update in months).
  // A raw query, not groupBy: "which set" lives on Card, one join away from
  // RetailerPrice, which groupBy alone can't cross — fully static SQL, no
  // interpolated values, so no escaping concern.
  const lastSeenBySet = await routeRaw(
    // From the public data files when PUBLIC_DATA_MODE says so (routeRaw).
    () => {
      const setOf = new Map(
        publicRead<{ id: string; setCode: string }[]>("Card", "findMany", { select: { id: true, setCode: true } }).map((c) => [c.id, c.setCode]),
      );
      const out: { setCode: string; maxLastSeen: Date | null }[] = [];
      const best = new Map<string, Date>();
      for (const g of publicRead<{ cardId: string; _max: { lastSeen: Date | null } }[]>("RetailerPrice", "groupBy", { by: ["cardId"], _max: { lastSeen: true } })) {
        const set = setOf.get(g.cardId);
        const at = g._max.lastSeen;
        if (!set || !at) continue;
        const prev = best.get(set);
        if (!prev || at > prev) best.set(set, at);
      }
      for (const [setCode, maxLastSeen] of best) out.push({ setCode, maxLastSeen });
      return out;
    },
    () =>
      prisma.$queryRaw<{ setCode: string; maxLastSeen: Date | null }[]>`
        SELECT c."setCode" AS "setCode", MAX(rp."lastSeen") AS "maxLastSeen"
        FROM "RetailerPrice" rp
        JOIN "Card" c ON c.id = rp."cardId"
        GROUP BY c."setCode"
      `,
  )
    .then((rows) => new Map(rows.map((r) => [r.setCode, r.maxLastSeen])))
    .catch(() => new Map<string, Date | null>());

  // comingSoon sets that DO have cards are included at lower priority: pre-release
  // query volume ("riftbound vendetta") is real, the page is live/indexable and
  // linked from the blog, and it self-upgrades the day singles land. A
  // comingSoon set with no listings yet still gets an honest, non-fabricated
  // date (the shared `day` fallback) rather than none at all.
  // One URL per set (2026-10-27): the gallery canonicalises to its set page,
  // so only the set page is submitted ("One page per set in Google").
  const setEntries = SETS.filter((s) => !countByCode || (countByCode.get(s.code) ?? 0) > 0).map((s) => ({
    url: `${SITE_URL}/sets/${s.slug}`,
    changeFrequency: "daily" as const,
    priority: s.comingSoon ? 0.6 : 0.85,
    lastModified: lastSeenBySet.get(s.code) ?? day,
  }));
  // Every sealed product's own page (2026-11-03, DECISIONS.md "Sealed products get their own pages"): the groups /sealed
  // already reads from its cache, so no new query. Fails open to none: a cache miss that errors must not drop the sets.
  const sealedEntries = await getSealedProductSlugs()
    .then((rows) => rows.filter((r) => r.indexable).map((r) => ({ url: `${SITE_URL}/sealed/${r.slug}`, changeFrequency: "daily" as const, priority: 0.7, lastModified: day })))
    .catch(() => []);
  return [...setEntries, ...(await legacyGalleryEntry(day)), ...sealedEntries];
}

// The one gallery with an address of its own in Google (2026-12-30, DECISIONS.md), with its full-screen pictures. Google reads
// at most 1,000 pictures an address.
async function legacyGalleryEntry(day: Date | undefined): Promise<SitemapEntry[]> {
  // Imported here, not at the top: legacy-live reads CONTENT_TAG from revalidate-content, which imports this file.
  const { LEGACY_GALLERY_PATH, getLegacyGallery } = await import("@/lib/reveals/legacy-gallery");
  const gallery = await getLegacyGallery().catch(() => null);
  const newest = gallery?.newest ? new Date(`${gallery.newest}T12:00:00Z`) : day;
  const images = (gallery?.cards ?? []).flatMap((c) => c.full ?? c.img ?? []).map((src) => (src.startsWith("/") ? `${SITE_URL}${src}` : src));
  return [{ url: `${SITE_URL}${LEGACY_GALLERY_PATH}`, changeFrequency: "daily", priority: 0.9, lastModified: newest, images: images.slice(0, 1000) }];
}

async function domains(): Promise<SitemapEntry[]> {
  const day = await priceDay();
  return DOMAIN_PAGES.map((d) => ({
    url: `${SITE_URL}/domains/${d.slug}`,
    changeFrequency: "daily" as const,
    priority: 0.8,
    lastModified: day,
  }));
}

async function keywords(): Promise<SitemapEntry[]> {
  const day = await priceDay();
  // Only keywords with verified rules text (see lib/keywords.ts); the rest of the
  // glossary index isn't a separate URL. Each page carries a live "every card
  // with this keyword" list, so it's price-bearing like the other card hubs.
  const entry = (k: (typeof KEYWORDS)[number]): SitemapEntry => ({
    url: `${SITE_URL}/keywords/${k.slug}`,
    changeFrequency: "weekly",
    priority: 0.7,
    lastModified: day,
  });
  try {
    const counts = await Promise.all(KEYWORDS.map((k) => prisma.card.count({ where: keywordCardWhere(k) })));
    // Thin keyword pages are noindexed at the page level (KEYWORD_THIN_THRESHOLD);
    // submitting them would ask Google to index URLs we tell it not to.
    return KEYWORDS.filter((_, i) => counts[i] >= KEYWORD_THIN_THRESHOLD).map(entry);
  } catch (e) {
    console.error("sitemap/keywords: count query failed, listing all keywords:", e);
    return KEYWORDS.map(entry);
  }
}

async function facets(): Promise<SitemapEntry[]> {
  const day = await priceDay();
  const defs = [
    ...TYPE_FACETS.map((f) => ({ f, base: "type" })),
    ...RARITY_FACETS.map((f) => ({ f, base: "rarity" })),
    ...PRINTING_FACETS.map((f) => ({ f, base: "printing" })),
  ];
  const entry = ({ f, base }: (typeof defs)[number]): SitemapEntry => ({
    url: `${SITE_URL}/cards/${base}/${f.slug}`,
    changeFrequency: "daily",
    priority: 0.6,
    lastModified: day,
  });
  try {
    const counts = await Promise.all(
      defs.map(({ f }) => prisma.card.count({ where: buildCardWhere(f.query, DEFAULT_COUNTRY) }))
    );
    // Thin facets are noindexed at the page level; submitting a URL Google will
    // just drop as noindex wastes crawl budget.
    return defs.filter((_, i) => counts[i] >= FACET_THIN_THRESHOLD).map(entry);
  } catch (e) {
    console.error("sitemap/facets: count query failed, listing all facets:", e);
    return defs.map(entry);
  }
}

async function champions(): Promise<SitemapEntry[]> {
  const day = await priceDay();
  // Only champions that actually have cards — the hub page calls notFound() for
  // an empty one, and submitting a URL that 404s is worse than omitting it.
  const counts = await Promise.all(CHAMPIONS.map((c) => prisma.card.count({ where: championCardWhere(c) })));
  // No per-champion lastmod (2026-10-30): the one aggregate per champion that
  // computed it joined RetailerPrice to Card through a name filter, and the few
  // dozen of them together ran past 30 seconds on a cache miss, so a crawler
  // asking for champions.xml timed out (crawl-audit-sites) and the hubs fell out
  // of the sitemap. The price day is accurate enough for a hub of many cards.
  // Hubs under the threshold carry robots: noindex (see app/champions/[slug]),
  // so submitting them here would ask Google to index URLs we're telling it not
  // to — the contradiction that fills the "Excluded by noindex tag" bucket.
  // Index into `counts` BEFORE filtering, so it stays in step with CHAMPIONS.
  return CHAMPIONS.map((c, i) => ({ c, count: counts[i] }))
    .filter(({ count }) => count >= CHAMPION_THIN_THRESHOLD)
    .map(({ c }) => ({
      url: `${SITE_URL}/champions/${c.slug}`,
      changeFrequency: "daily" as const,
      priority: 0.8,
      lastModified: day,
    }));
}

async function stores(): Promise<SitemapEntry[]> {
  const day = await priceDay();
  // Only stores with real live inventory. Several tracked retailers are
  // deliberately directory-only; their page exists and is linked, but a page
  // whose only content is "nothing in stock" is thin and noindexed.
  //
  // _max: { lastSeen: true } added alongside the existing _count — free on the
  // same groupBy, and PER-STORE freshness (see cards()'s own note on the same
  // fix): a store whose listings haven't actually been touched in days must not
  // share the same lastmod as one that was just re-scraped, which is what the
  // old blanket `day` stamp did for every store page alike.
  const stocked = await prisma.retailerPrice.groupBy({
    by: ["retailer"],
    where: { inStock: true },
    _count: { _all: true },
    _max: { lastSeen: true },
  });
  const byKey = new Map(stocked.map((r) => [r.retailer, r._count._all]));
  const lastSeenByKey = new Map(stocked.map((r) => [r.retailer, r._max.lastSeen]));
  return STORE_PAGES.filter((s) => (byKey.get(s.key) ?? 0) >= STORE_THIN_THRESHOLD).map((s) => ({
    url: `${SITE_URL}/stores/${s.slug}`,
    changeFrequency: "daily" as const,
    priority: 0.6,
    lastModified: lastSeenByKey.get(s.key) ?? day,
  }));
}

async function content(): Promise<SitemapEntry[]> {
  // Real publish OR last-substantive-edit date. `updated` exists on ~30 articles;
  // reading it means a genuinely-refreshed guide no longer looks as stale as one
  // untouched since launch.
  //
  // Legacy auto-generated market reports are DELIBERATELY absent here and
  // noindexed at the page level: one templated post per calendar day is the
  // textbook shape of Google's "scaled content abuse" policy and an AdSense
  // Publisher-Policy risk. Across a full Search Console export not one report URL
  // had earned any traffic to lose. Generation is now DELETED outright, so this
  // list can never regrow — and the read-side was removed with the Index too, so
  // the ~130 legacy rows are no longer served at all (their URLs 404). The rows
  // themselves are left dormant in the database.
  //
  // 0.7 since 2026-09-26: the writing is what the site's editorial case rests
  // on, so it ranks with the tools rather than with facet pages. Still
  // "monthly": most articles are never edited after publication, and their
  // lastmod (`updated ?? date`) says so.
  const articles = getArticles().map((a) => ({
    url: `${SITE_URL}/${a.category === "guide" ? "guides" : "blog"}/${a.slug}`,
    changeFrequency: "monthly" as const,
    priority: 0.7,
    lastModified: new Date(`${a.updated ?? a.date}T09:00:00+10:00`),
  }));
  // A ban wave read since this release (lib/fast-news): its post, and the guide it changed.
  const waves = await getWaveArticles().catch(() => []);
  const newest = waves[0]?.date;
  for (const a of articles) {
    if (newest && a.url.endsWith(`/guides/${BANLIST_SLUG}`)) a.lastModified = new Date(Math.max(a.lastModified.getTime(), new Date(`${newest}T09:00:00+10:00`).getTime()));
  }
  const posts = waves.map((a) => ({
    url: `${SITE_URL}/blog/${a.slug}`,
    changeFrequency: "monthly" as const,
    priority: 0.7,
    lastModified: new Date(`${a.date}T09:00:00+10:00`),
  }));
  return [...posts, ...articles, ...(await deckEntries())];
}

// The public deck library (2026-09-26): /decks, every live published deck, and
// each legend page that has at least one (an empty legend page is noindexed).
// /decks itself only once a deck is live: an empty library is noindexed too
// (decks/page.tsx, the same status: "live" read), and a submitted URL that
// answers noindex is Search Console's "Submitted URL marked 'noindex'". The
// count is this select's own result, so the gate costs no query. One narrow
// select; its own fence so a deck-table problem never empties the articles
// above.
async function deckEntries(): Promise<SitemapEntry[]> {
  try {
    const decks = await prisma.publishedDeck.findMany({
      where: { status: "live" },
      orderBy: { createdAt: "desc" },
      take: 5000,
      select: { slug: true, legendSlug: true, createdAt: true },
    });
    const newest = decks[0]?.createdAt;
    if (!newest) return [];
    const legends = new Map<string, Date>();
    for (const d of decks) if (!legends.has(d.legendSlug)) legends.set(d.legendSlug, d.createdAt);
    return [
      { url: `${SITE_URL}/decks`, changeFrequency: "daily" as const, priority: 0.7, lastModified: newest },
      ...[...legends].map(([slug, at]) => ({ url: `${SITE_URL}/decks/legend/${slug}`, changeFrequency: "weekly" as const, priority: 0.5, lastModified: at })),
      ...decks.map((d) => ({ url: `${SITE_URL}/decks/${d.slug}`, changeFrequency: "weekly" as const, priority: 0.5, lastModified: d.createdAt })),
    ];
  } catch {
    return [];
  }
}

// The Pokémon section's URLs live with the section (lib/pokemon/sitemap.ts).
const pokemon = pokemonSitemapEntries;

const BUILDERS: Record<SectionId, () => Promise<SitemapEntry[]>> = {
  core, cards, sets, domains, keywords, facets, champions, stores, content, pokemon,
};

/**
 * Build one section. Per-section fence: a failure returns [] rather than
 * propagating, because an empty child sitemap degrades one section's discovery
 * whereas a thrown error takes down the whole route.
 */
export async function buildSection(id: SectionId): Promise<SitemapEntry[]> {
  try {
    return await BUILDERS[id]();
  } catch (e) {
    console.error(`sitemap/${id}: build failed, serving an empty section:`, e);
    return [];
  }
}

export const sectionUrl = (id: SectionId): string => `${SITE_URL}/sitemaps/${id}.xml`;
