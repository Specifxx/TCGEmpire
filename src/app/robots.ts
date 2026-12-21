import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { SECTIONS } from "@/lib/sitemap-sections";

// Citation / answer-engine crawlers we WANT: they read a page and cite/link back
// (referral traffic + AI-answer visibility). Allowed on all public content plus the
// machine-readable surfaces (the JSON data API, llms.txt). GPTBot/ClaudeBot also
// train on the content, which helps the brand become a "known" entity.
const CITATION_BOTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "Perplexity-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "Google-Extended",
  "Applebot-Extended",
  "cohere-ai",
  "Amazonbot",
  // CCBot (Common Crawl) was previously in BLOCKED_BOTS on the reasoning that it
  // sends no referral traffic. That reasoning is right about referrals and wrong
  // about the goal: Common Crawl is a primary corpus for a large share of the
  // models that answer "which Riftbound price comparison site should I use", and
  // being absent from it is a direct cause of being absent from those answers.
  // With AI visibility measured at ~20% (mentioned in 2 of 10 LLM answers) and a
  // competitor leading, second-hand inclusion is worth more than the crawl budget
  // it costs. Reverse this only if the visibility number stops mattering.
  "CCBot",
];

// Bulk scrapers that neither cite back nor feed a corpus anyone answers from —
// no upside, so blocked. The second line (2026-10-16) is backlink, data and
// minor-engine crawlers: they render page after page of the long tail for
// someone else's index and send no visitors. AhrefsBot and SemrushBot stay
// allowed (the owner's own SEO tools; tests/critical-path.test.ts). A bot that
// ignores robots.txt needs the Vercel Firewall instead (DECISIONS.md, "The
// import stops purging pages the files serve").
const BLOCKED_BOTS = [
  "Bytespider",
  "MJ12bot", "DotBot", "PetalBot", "DataForSeoBot", "BLEXBot", "Barkrowler", "serpstatbot", "SeekportBot", "ImagesiftBot", "Timpibot",
];

// QUERY-STRING URLS ARE NOT CRAWLED (2026-10-16). No sitemap URL carries a
// query string, and every page that reads one (/browse, /sealed, /price-guide,
// /market, /auctions, /sets/[set] filters, the tools) canonicalises to its
// clean URL, so a crawler walking ?sort= / ?page= / ?utm_ variants only buys
// renders and cache writes. The ALLOWS keep what a crawler needs that does
// carry a query: Next's assets (?dpl=, without them Google cannot render a
// page), the share images (og:image is ".../opengraph-image?<hash>", and
// Twitterbot obeys robots.txt) and the icons. The longest matching rule wins,
// so each Allow beats "/*?".
const QUERY_DISALLOW = "/*?";
// A shared link (utm_source=share, lib/share-link.ts) too: X and Reddit fetch its preview and obey robots.txt.
// Clean pagination (?page=N and nothing else) is crawlable again (SEO audit, 2026-11-07): /browse and each set page
// self-canonicalise page 2+ (BrowseView, sets/[set]), and with "/*?" blocking them the only path to a deep card was the
// sitemap. Every other query (?q=, ?sort=, a page with another filter) stays blocked: each variant is a render we pay for,
// and those views are noindex anyway. A bare "?page=" prefix also matches "?page=2&size=…", which still canonicalises to
// the clean page, so nothing new reaches the index.
const PAGINATION_ALLOWS = ["/browse?page=", "/sets/*?page="];
// /login?next=<page> (2026-12-03): every "sign in to watch" link carries the page it came from, so Google met one /login?next=
// URL per card, champion and tool page. "/*?" blocked them, Google never saw the login page's noindex, and Search Console
// counted 627 of them "Indexed, though blocked by robots.txt" (a quarter of the 2,720 indexed URLs: empty sign-in shells in
// the index of a site the core update had just judged thin). Allowing the crawl lets Google read the noindex and drop them.
const LOGIN_ALLOWS = ["/login?"];
// /api/og (2026-12-21, SEO audit): the share-card route behind the og:image of deck, Riftle, deck-cost, pack-sim and pull
// results pages. "/api/" blocked it, and Twitterbot obeys robots.txt, so those links unfurled on X without their picture.
// An image route renders no page, so allowing it costs no index slot; "/api/og" is longer than "/api/" and "/*?", so it wins.
const OG_ALLOWS = ["/api/og"];
const QUERY_ALLOWS = ["/_next/", "/*opengraph-image", "/*twitter-image", "/icon", "/apple-icon", "/*utm_source=share", ...PAGINATION_ALLOWS, ...OG_ALLOWS, ...LOGIN_ALLOWS];

// META AI IS ALLOWED (owner, 2026-12-13: "we need to get visitors from gemini, claude, muse, grok, etc. as well"). Meta's crawler
// (meta-externalagent) feeds Meta AI and its Muse agent, which already send visitors (l.meta.ai in Vercel's referrers) while it was
// blocked here since 2026-10. It is a heavy crawler, so it keeps off the long tail of card pages (/card/, each fetch a billed render)
// and reads everything else; meta-externalfetcher (a page fetched because a person asked Meta AI) is not named, so it reads every
// page under "*".
export const META_BOTS = ["meta-externalagent", "Meta-ExternalAgent"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        // Allow the public data API (/api/v1/*) for everyone — it carries an
        // `X-Robots-Tag: noindex` header so it's fetchable by agents/dashboards but
        // never indexed as a page. Everything else under /api/ stays blocked.
        allow: ["/", "/api/v1/", ...QUERY_ALLOWS],
        // Block ONLY machine endpoints. Account/utility/admin PAGES are kept out
        // of the index with a `noindex` meta tag instead of a robots Disallow —
        // because a Disallow stops Google from ever crawling the page, so it never
        // SEES the noindex. That mismatch is exactly what produced the Search
        // Console "Blocked by robots.txt" and "Indexed, though blocked by
        // robots.txt" buckets. Leaving these pages crawlable lets Google read the
        // noindex and drop them cleanly (as "Excluded by noindex tag").
        disallow: ["/api/", "/out/", QUERY_DISALLOW],
      },
      {
        // AI citation/search crawlers: public content + the agent-readable surfaces.
        // Allow /api/v1/ (the public data API) and llms.txt; keep the rest of /api/
        // (auth/account/machine routes) blocked — Allow is more specific, so it wins.
        userAgent: CITATION_BOTS,
        allow: ["/", "/api/v1/", "/llms.txt", "/llms-full.txt", ...QUERY_ALLOWS],
        disallow: ["/api/", "/out/", QUERY_DISALLOW],
      },
      {
        // Meta AI's crawler: as the citation bots, minus the card long tail (note above META_BOTS).
        userAgent: META_BOTS,
        allow: ["/", "/api/v1/", "/llms.txt", "/llms-full.txt", ...QUERY_ALLOWS],
        disallow: ["/api/", "/out/", QUERY_DISALLOW, "/card/"],
      },
      {
        // Non-citing bulk scrapers: no crawl.
        userAgent: BLOCKED_BOTS,
        disallow: "/",
      },
    ],
    // /sitemap.xml is a sitemap INDEX pointing at one child per section
    // (see lib/sitemap-sections.ts). Listing the children here as well is
    // redundant for discovery — Google follows the index — but it costs nothing
    // and means a crawler that mishandles indexes still finds every section.
    sitemap: [
      `${SITE_URL}/sitemap.xml`,
      ...SECTIONS.map((id) => `${SITE_URL}/sitemaps/${id}.xml`),
      `${SITE_URL}/news-sitemap.xml`,
    ],
    // NOTE: no `host` directive — it's non-standard (Bing/Google ignore it);
    // host canonicalisation is handled by 301 redirects, not robots.txt.
  };
}
