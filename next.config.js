/** @type {import('next').NextConfig} */

// An ENFORCING Content-Security-Policy is still deliberately omitted: a wrong one
// silently breaks ads/affiliates, so it must be tuned in Report-Only first (below).
// The Report-Only policy reports violations without blocking anything, so we can
// watch the report stream and promote a verified policy to enforcing later.
//
// NOTHING HERE MAY EVER BLOCK GOOGLE'S AD OR CONSENT ORIGINS. Even in
// Report-Only — which by definition blocks nothing — the allow-list is kept
// correct and complete, so that promoting this policy to enforcing later cannot
// silently kill ad delivery or the EEA/UK/CH consent message. The origin lists
// below mirror ADSENSE_SCRIPT_ORIGINS / _FRAME_ / _CONNECT_ in
// src/lib/adsense.ts; scripts/adsense-guard.ts asserts every one of them still
// appears in this file, so the two can't drift.
//
// Allow-list rationale (third parties that actually load on the site):
//  • Google AdSense delivery + Privacy & Messaging (see the ADS_* lists below)
//  • Vercel Analytics + Speed Insights (va.vercel-scripts.com, *.vercel-insights.com)
//  • Card art CDN (cdn.riftscribe.gg) + sealed/marketplace product images
//  • TCGplayer + eBay affiliate banners (partner.tcgplayer.com, *.ebay.com)
// 'unsafe-inline' is permitted for script/style because Next streams inline
// hydration scripts and the JSON-LD blocks; a nonce-based policy is a later step.
// (Google's ad tags also inject inline script, so 'unsafe-inline' is a hard
// requirement for AdSense specifically, not just a Next convenience.)
const ADS_SCRIPT_SRC = [
  "https://pagead2.googlesyndication.com",
  "https://partner.googleadservices.com",
  "https://tpc.googlesyndication.com",
  "https://googleads.g.doubleclick.net",
  "https://fundingchoicesmessages.google.com",
  "https://www.googletagservices.com",
  "https://adservice.google.com",
  // Journey by Mediavine (components/MediavineLoader.tsx).
  "https://scripts.mediavine.com",
];
const ADS_FRAME_SRC = [
  "https://googleads.g.doubleclick.net",
  "https://tpc.googlesyndication.com",
  "https://www.google.com",
  "https://fundingchoicesmessages.google.com",
];
// Google Analytics 4 (gtag.js) + its collection endpoints. Mirrors
// GA_SCRIPT_ORIGINS / GA_CONNECT_ORIGINS in src/lib/ga.ts — next.config.js can't
// import a TS module at config-load time, so this is a duplicated literal like
// the ADS_* array around it. The CSP is Report-Only today, but the header
// comment's rule is that the allow-list stays correct and complete so
// promoting it to enforcing can never silently kill measurement.
const GA_SCRIPT_SRC = ["https://www.googletagmanager.com"];
// TikTok's tracking code, for visits from our own TikTok ad only (src/lib/tiktok-pixel.ts).
const TIKTOK_SRC = "https://analytics.tiktok.com";
const GA_CONNECT_SRC = [
  "https://www.googletagmanager.com",
  "https://www.google-analytics.com",
  // Regional collectors: region1.google-analytics.com, analytics.google.com, ...
  "https://*.google-analytics.com",
  "https://*.analytics.google.com",
];

const ADS_CONNECT_SRC = [
  "https://pagead2.googlesyndication.com",
  "https://googleads.g.doubleclick.net",
  "https://tpc.googlesyndication.com",
  // Google's ad-traffic-quality beacons. Blocking these degrades invalid-traffic
  // detection, which shows up as an account-health problem rather than a visible
  // breakage — the worst kind to miss.
  "https://ep1.adtrafficquality.google",
  "https://ep2.adtrafficquality.google",
  "https://fundingchoicesmessages.google.com",
  "https://csi.gstatic.com",
];

const cspReportOnly = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://va.vercel-scripts.com https://*.vercel-insights.com ${ADS_SCRIPT_SRC.join(" ")} ${GA_SCRIPT_SRC.join(" ")} ${TIKTOK_SRC}`,
  "style-src 'self' 'unsafe-inline'",
  // Ad creatives and tracking pixels come from arbitrary advertiser domains, so
  // img-src must stay open to https: — narrowing it would blank creatives.
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' https://api.github.com https://raw.githubusercontent.com https://*.vercel-insights.com https://vitals.vercel-insights.com https://cdn.riftscribe.gg ${ADS_CONNECT_SRC.join(" ")} ${GA_CONNECT_SRC.join(" ")} ${TIKTOK_SRC}`,
  // Ads render inside cross-origin iframes; the consent message does too.
  `frame-src 'self' https: ${ADS_FRAME_SRC.join(" ")}`,
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

// Baseline security headers applied to every response. These are safe defaults
// that don't depend on the page's content.
const securityHeaders = [
  // Force HTTPS for two years, including subdomains. Vercel serves HTTPS already;
  // this tells browsers to never even attempt plain HTTP.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  // Don't let browsers MIME-sniff responses into a different content type.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Clickjacking protection: only this origin may frame the site.
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  // Don't leak full URLs (incl. any ?key=… tokens) to third parties via Referer.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // We don't use these device APIs — deny them.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Report-only CSP: surfaces violations without blocking, so it can be tuned
  // before being promoted to an enforcing Content-Security-Policy.
  { key: "Content-Security-Policy-Report-Only", value: cspReportOnly },
];

const PUBLIC_DATA_BUNDLED = ["files", "fallback"].includes((process.env.PUBLIC_DATA_MODE || "").trim().toLowerCase());
// The gzipped copy of data/public/ that `npm run build` writes just before
// `next build` (scripts/pack-public-data.ts, layout in
// src/lib/public-data/format.ts). Bundled instead of data/public/ whenever it
// exists: 72 files and ~7.5 MB per function instead of 1,710 files and 76 MB,
// which is what had stretched production builds from ~3 to ~6 minutes
// (DECISIONS.md, "Deploys slowed as the bundled snapshot grew"). A build that
// skipped the packer bundles data/public/ as before.
const PUBLIC_DATA_PACKED = require("node:fs").existsSync(require("node:path").join(__dirname, ".public-data-pack", "pack.json"));
const PUBLIC_DATA_FILES = !PUBLIC_DATA_BUNDLED ? [] : PUBLIC_DATA_PACKED ? ["./.public-data-pack/**/*"] : ["./data/public/**/*.json"];

// The Pokémon section (2026-11-01, DECISIONS.md "The Pokémon section returns,
// served from files in the repository") is on when this build carries its
// catalogue, data/pokemon/products.json, written by pokemon-import.yml. The
// answer is inlined into client and server code as POKEMON_DATA_BUILT
// (src/lib/pokemon/flag.ts), so a build without the files shows no nav link,
// homepage promo or sitemap section. NEXT_PUBLIC_POKEMON_SECTION="0" in Vercel
// still turns it off.
const POKEMON_DATA_BUILT = require("node:fs").existsSync(require("node:path").join(__dirname, "data", "pokemon", "products.json")) ? "1" : "0";

const CARD_CDN_CACHE = "public, s-maxage=86400, stale-while-revalidate=86400";
// THE searchParams PAGES (2026-11-05, DECISIONS.md "The searchParams pages join
// the CDN"): /auctions, /market and /market/records take their market from
// ?market=, which makes them dynamic, so the ISR windows they carried never
// cached anything and every visit was a function render. Vercel's CDN keys on
// the full URL, so one copy per market is right for everyone; nothing in their
// trees reads a cookie, a header or the session (tests/card-cdn.test.ts). Six
// hours, a day stale: the auction sweep runs every four hours and the market
// index moves with the twice-daily import (the pages' six-hour floor).
const QUERY_CDN_CACHE = "public, s-maxage=21600, stale-while-revalidate=86400";
// /sealed joined on 2026-11-05 ("The sealed page becomes one CDN copy per URL"):
// its HTML carries the baseline market and the SealedMarketBoard island fetches
// the visitor's from /api/sealed-view. The source is the page alone (one
// segment); /sealed/:slug keeps its own day-long rule below.
const QUERY_CDN_PAGES = ["/auctions", "/market", "/market/records", "/sealed", "/price-guide", "/sets/:set"];
// /browse joined the same day ("The card list becomes one CDN copy per URL"),
// except for a text search: `/browse?q=…` is rewritten below to
// app/browse/search/page.tsx, which meters the search per account (a cookie and
// session read) and renders the visitor's own market, so it must never be
// cached. The header rule carries `missing: q`; the rewrite keeps the URL.
const BROWSE_SEARCH_QUERY = [{ type: "query", key: "q" }];
// A name, not a literal: tests/content-links.test.ts and tests/watchlist.test.ts
// read every literal `source: "/…"` in this file as a REDIRECT source.
const BROWSE_PATH = "/browse";
const PREMIUM_PATH = "/premium";

const nextConfig = {
  env: { POKEMON_DATA_BUILT },
  // Public data as files (src/lib/public-data/, DECISIONS.md 2026-10-09): the
  // router and mode modules import node:fs / node:crypto / node:async_hooks, and
  // lib/db.ts (which imports them) is reachable from a few client components via
  // shared helpers. The browser bundle gets no-op stand-ins instead; no query
  // ever runs there (@prisma/client is its own browser stub).
  webpack(config, { isServer, webpack }) {
    if (!isServer) {
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(/(^|[\\/])(route|mode)$/, (resource) => {
          const inPublicData = /public-data[\\/](route|mode)$/.test(resource.request) || /[\\/]public-data$/.test(resource.context || "");
          if (inPublicData) resource.request = resource.request.replace(/(route|mode)$/, "$1.browser");
        }),
      );
    }
    return config;
  },
  reactStrictMode: true,
  experimental: {
    // The public price history is day files in the repository
    // (data/price-history, read with fs by src/lib/price-history-store.ts).
    // A runtime fs read is invisible to Next's file tracing, so without this the
    // deployed functions would hold no history at all and every chart, mover
    // and the Index would come up empty. Every route: the readers sit under
    // shared libraries (card pages, sitemaps, /api, OG images) and a route that
    // never reads history only carries a few MB of JSON it does not open.
    outputFileTracingIncludes: {
      // The public data snapshot only when the build will read it:
      // PUBLIC_DATA_MODE "files" or "fallback" (src/lib/public-data/mode.ts),
      // packed when the packer ran (PUBLIC_DATA_FILES above). In "db" mode no
      // function needs it, so it stays out of all ~300 function bundles.
      "/**": ["./data/price-history/**/*.json", ...PUBLIC_DATA_FILES],
      // The Pokémon section's files only where they are read: its pages, its
      // API routes and the child sitemaps (src/lib/pokemon/store.ts). Never "/**":
      // ~300 Riftbound functions have no use for them.
      "/card/[id]": ["./data/fetch-live/**/*.json"],
      "/api/card/[id]": ["./data/fetch-live/**/*.json"],
      // What every link picture reads from disk: the typeface, the mark, a giveaway's prize art (lib/og/kit-og.tsx). The tracer follows
      // such a path only while the code that reads it is in the route's own file. In a shared library it ends up in a shared chunk,
      // where the tracer does not see it: from 22 to 23 December every picture drawn after a release answered 500 (DECISIONS.md).
      "/**/opengraph-image": ["./assets/**/*", "./public/logo-r-green.png"],
      // The monthly cheapest-store record (lib/store-wins.ts): the store pages and their leaderboard.
      "/stores/**": ["./data/store-wins/**/*.json"],
      "/pokemon/**": ["./data/pokemon/**/*.json"],
      "/api/pokemon/**": ["./data/pokemon/**/*.json"],
      "/sitemaps/**": ["./data/pokemon/**/*.json"],
      "/sitemap.xml": ["./data/pokemon/**/*.json"],
    },
    // With the pack bundled, data/public/ never is, even if the tracer follows
    // the reader's path.join(process.cwd(), "data", "public") on its own.
    // The store-only CARD series (lib/store-history.ts, ~160 KB a day) is read by scripts, never by a page: keep it out of every
    // function bundle. The sealed one (~10 KB a day, under 1 MB) is in, for the members' sealed chart (api/sealed-quick/[slug]/history).
    // The link pictures (lib/og/kit-og.tsx) read photos from public/ by a path known only when they run, so the tracer takes the
    // whole folder: 184 MB in every function that draws one. The library that draws them reads PNG and JPEG only, so our WebP and
    // AVIF copies stay out (165 MB); visitors get those files from the CDN, never from a function.
    outputFileTracingExcludes: {
      "/**": [
        ...(PUBLIC_DATA_PACKED ? ["./data/public/**"] : []),
        "./data/price-history/store-cards/**",
        "./public/**/*.webp",
        "./public/**/*.avif",
      ],
    },
  },
  images: {
    // Lets next/image re-encode (AVIF/WebP) and downsize these hotlinked CDNs
    // instead of shipping their full-resolution source at thumbnail display
    // size. cdn.riftscribe.gg (card art for the bulk-imported catalogue),
    // cmsassets.rgpub.io (Riot's own CDN — card art for Vendetta and every set
    // onward, see prisma/riftbound-cards.json vs. the live-feed import) and
    // tcgplayer-cdn.tcgplayer.com (sealed product photos, served at a fixed
    // 1000x1000) are single, fixed hosts, so they're safe to allow-list
    // outright. i.ebayimg.com is listed too, but components/EbayPicksLive.tsx
    // and EbayAdCarouselLive.tsx deliberately stay on a plain <img>: eBay
    // listing photos come from whichever host the seller's listing happens to
    // use, not always this one, and next/image throws for any host not on
    // this list — see the comment at their <img> tags.
    //
    // cmsassets.rgpub.io was missing until 2026-08-13: every card.imageUrl /
    // imageThumbUrl from Vendetta onward points there (see the live-feed
    // import), and components/TodaysTopDeals.tsx renders deal.imageUrl
    // through next/image directly — so once Vendetta started dominating
    // "today's deals" as the newest, most-traded set, a large share of that
    // section's thumbnails 400'd instead of rendering. cdn.riftscribe.gg-only
    // cards (everything pre-Vendetta) were unaffected, which is why this
    // wasn't visible until Vendetta's card mix caught up.
    remotePatterns: [
      { protocol: "https", hostname: "cdn.riftscribe.gg" },
      { protocol: "https", hostname: "cmsassets.rgpub.io" },
      { protocol: "https", hostname: "tcgplayer-cdn.tcgplayer.com" },
      { protocol: "https", hostname: "i.ebayimg.com" },
    ],
  },
  async redirects() {
    return [
      // The Vercel project alias riftcompare.vercel.app 308s to https://riftcompare.com (2026-12-14, AEO research: Google listed mtgcompare.vercel.app beside
      // mtgcompare.app). Only the project's own alias: deployment URLs keep serving for the deploy probes, and /api/* is left
      // alone so a webhook or eBay POST is never sent through a redirect.
      { source: "/", has: [{ type: "host", value: "riftcompare.vercel.app" }], destination: "https://riftcompare.com/", permanent: true },
      { source: "/:path((?!api/).+)", has: [{ type: "host", value: "riftcompare.vercel.app" }], destination: "https://riftcompare.com/:path", permanent: true },
      // /pricing → /premium (2026-10-22, owner: "Redirect /pricing to /premium
      // (301)"). statusCode, not `permanent`, which would answer 308.
      { source: "/pricing", destination: "/premium", statusCode: 301 },
      // Every sister site's store-owner page is /list-your-store (2026-11-04);
      // RiftCompare's lives at /stores/suggest.
      { source: "/list-your-store", destination: "/stores/suggest", permanent: true },
      // /decks is a live route again (2026-09-26, DECISIONS.md "Public decks"):
      // the PLAYER-PUBLISHED deck library. The 2026-09-12 redirects that sent
      // every /decks URL to /deck (after the hand-copied meta decks were
      // removed) are gone with it; the old meta-deck slugs now simply 404.
      // Retired the /card-value lander — the card database is the real value
      // checker. 301 so any indexed/inbound links flow to /browse instead of 404ing.
      {
        source: "/card-value",
        destination: "/browse",
        permanent: true,
      },
      // Retired the "Sell us your cards" buylist lander. It described a service
      // that doesn't exist — a four-step mail-in flow around a placeholder postal
      // address ("PO Box 0000") that was never replaced with a real one, so every
      // visitor who followed it to the end was told to post cards to nowhere.
      // The page was noindex/nofollow and only reachable from the command
      // launcher, so there is nothing indexed to preserve; the redirect is purely
      // so a bookmark or launcher-history entry lands somewhere instead of 404ing.
      // Points at the homepage now that the marketplace (its old target) is gone.
      {
        source: "/sell-cards",
        destination: "/",
        permanent: true,
      },
      // The retired wallet/escrow flows: /sell (selling) and /wanted (buy
      // orders). The peer-to-peer Marketplace that replaced them was removed
      // too, and RiftCompare has no first-party buying or selling. These used
      // to be page.tsx stubs calling redirect("/"). Next served them as a
      // cached static page, a 307 with NO Location header: a blank error
      // document, then a client-side hop (CLS ~0.8, plus a gtag
      // ReferenceError). A config redirect is a real edge 308 with no render
      // (2026-09-23). They exist only to keep old inbound links off a 404.
      { source: "/sell", destination: "/", permanent: true },
      { source: "/wanted", destination: "/", permanent: true },
      // THE 2026-09-25 PREMIUM LINEUP (DECISIONS.md, "Premium lineup: fewer
      // tools, each one worth paying for"). Four tools left the paid tiers, each
      // to the FREE page that now carries its useful part, so no member loses a
      // capability and no inbound link 404s:
      //   • Condition Impact Calculator — card-independent (NM→LP was always
      //     −15%, whatever the card). Its explanation lives in the condition
      //     guide, a category "guide" article served under /guides/.
      //   • Value Finder — its "going cheap" intent is /movers'.
      //   • Rising Sealed — too few sealed history points to rank honestly;
      //     /sealed carries prices and the sold-out badge.
      //   • Bulk Pricer — a paywall over the same list pricing the free /deck
      //     already does; its paste/plain-name/quantity handling moved there.
      // Demand Finder left with them and came back the same day as a Premium
      // tool (DECISIONS.md, "Demand Finder returns as a Premium tool"), so its
      // /tools/demand → /movers#most-searched entry is gone again.
      // tests/lineup-removals.test.ts pins each entry and that no internal link
      // still points at a source.
      { source: "/tools/condition-calculator", destination: "/guides/riftbound-card-condition-guide", permanent: true },
      { source: "/tools/value-finder", destination: "/movers", permanent: true },
      { source: "/tools/rising-sealed", destination: "/sealed", permanent: true },
      { source: "/bulk-pricer", destination: "/deck", permanent: true },
      // Two addresses people are sent to that answered 404 (2026-12-22, DECISIONS.md): the sister sites' ranked list is
      // /hot-100, and Rift's own is the movers page; "/rising" was the Rising Cards link in the 3-day pass email. Only the
      // bare path: /rising/<token>, a shared Hot 40 list, is its own page.
      { source: "/hot-100", destination: "/movers", permanent: true },
      { source: "/rising", destination: "/tools/rising", permanent: true },
      // These three shipped as guides and were moved to the blog shortly after.
      // Both routes assert the article's category (app/guides/[slug]/page.tsx
      // notFound()s when it isn't "guide"), so the old paths became hard 404s the
      // moment the category flipped — and they had already been served live and
      // listed in sitemaps/content.xml. 301 rather than leave them dead.
      //
      // These are safe to keep permanently: /guides/[slug] is a dynamic route, so
      // a static source here only ever shadows a slug that no longer resolves
      // under /guides. Should any of the three ever move back, delete its entry —
      // a permanent redirect is browser-cached and would otherwise win.
      // how-to-read and whats-in-unleashed were then RETIRED outright in the
      // Aug 2026 low-performer prune (zero Search Console impressions under
      // either URL form), so their old /guides sources now point straight at
      // each post's surviving equivalent rather than chaining through the dead
      // /blog URL (their own /blog redirects live in the prune block below).
      // whats-in-unleashed came back as a published guide on 2026-09-10 and its
      // /guides entry was deleted on 2026-09-26: it had shadowed the live guide
      // with a 308 to /sets/unleashed ("Blog and tools, joined up" in
      // DECISIONS.md; tests/articles-integrity.test.ts).
      {
        source: "/guides/how-to-read-a-riftbound-card",
        destination: "/guides/riftbound-rules-explained",
        permanent: true,
      },
      // Articles hardly anyone found, folded into the stronger page on the same question (2026-12-31, "Twenty quiet articles" in DECISIONS.md).
      { source: "/guides/most-valuable-riftbound-cards", destination: "/blog/most-expensive-riftbound-cards", permanent: true },
      { source: "/blog/riftbound-card-values", destination: "/browse", permanent: true },
      { source: "/blog/riftbound-vendetta-chase-cards-so-far", destination: "/guides/riftbound-vendetta-overnumbers-explained", permanent: true },
      { source: "/blog/riftbound-vendetta-unit-gear-decrees", destination: "/sets/vendetta", permanent: true },
      { source: "/guides/building-for-riftbound-vendetta", destination: "/guides/best-riftbound-vendetta-decks", permanent: true },
      { source: "/blog/riftbound-radiance-preorder-prices-two-weeks-later", destination: "/blog/riftbound-radiance-price-guide", permanent: true },
      { source: "/blog/riftbound-radiance-signature-prices-now", destination: "/blog/riftbound-radiance-signature-cards", permanent: true },
      { source: "/blog/riftbound-radiance-seraphine-signature", destination: "/blog/riftbound-radiance-signature-cards", permanent: true },
      { source: "/blog/riftbound-july-2026-ban-list-update", destination: "/guides/riftbound-banlist-explained", permanent: true },
      { source: "/blog/riftbound-august-2026-state-of-the-game-takeaways", destination: "/blog/riftbound-2027-set-roadmap", permanent: true },
      { source: "/blog/riftbound-meta-shift-radiance-singapore", destination: "/guides/riftbound-deck-archetypes-guide", permanent: true },
      { source: "/blog/riftbound-2026-regional-qualifier-los-angeles", destination: "/guides/riftbound-regional-championships-2026", permanent: true },
      { source: "/blog/how-to-choose-a-riftbound-marketplace", destination: "/blog/best-riftbound-marketplaces", permanent: true },
      { source: "/blog/ebay-bidding-strategies", destination: "/blog/best-riftbound-marketplaces", permanent: true },
      { source: "/blog/currency-conversion-fees", destination: "/blog/are-riftbound-cards-cheaper-in-another-country", permanent: true },
      { source: "/blog/riftcompare-launches-in-the-eu", destination: "/eu", permanent: true },
      { source: "/blog/buying-singles-vs-opening-packs", destination: "/guides/riftbound-booster-box-ev-worth-ripping-or-buying-singles", permanent: true },
      { source: "/guides/riftbound-singles-vs-sealed", destination: "/guides/riftbound-booster-box-ev-worth-ripping-or-buying-singles", permanent: true },
      { source: "/guides/jayce-mel-riftbound-empower-explained", destination: "/guides/riftbound-empower-explained", permanent: true },
      { source: "/blog/riftcompare-review", destination: "/about", permanent: true },
      // Competing pages folded into one (2026-10-27, "Competing pages folded" in DECISIONS.md).
      { source: "/blog/riftbound-heartsteel-cards", destination: "/blog/riftbound-heartsteel-overnumbered-cards", permanent: true },
      { source: "/blog/riftbound-radiance-preview-week-one", destination: "/blog/riftbound-radiance-spoilers", permanent: true },
      { source: "/blog/riftbound-radiance-leaked-mechanics", destination: "/blog/riftbound-radiance-spoilers", permanent: true },
      { source: "/blog/every-riftbound-vendetta-card-revealed", destination: "/sets/vendetta", permanent: true },
      { source: "/blog/riftbound-radiance-biggest-release-since-origins", destination: "/sets/radiance", permanent: true },
      { source: "/blog/riftbound-radiance-card-list", destination: "/sets/radiance", permanent: true },
      {
        source: "/guides/every-ahri-card-in-riftbound",
        destination: "/blog/every-ahri-card-in-riftbound",
        permanent: true,
      },
      // Retired the proxy printer entirely (thin/low-value utility page, part of
      // the AdSense Publisher Policy remediation). 301 any indexed/inbound links
      // (incl. ?list= shares) to the deck pricer, its nearest surviving equivalent.
      {
        source: "/proxy",
        destination: "/deck",
        permanent: true,
      },
      // Retired arcade games, each 301'd to the game that replaced it so any
      // indexed or shared link lands on a live game: the Space Invaders shooter
      // (replaced by Card Rain, 2026-09-10), then Card Rain and Pairs (the two
      // least played, retired 2026-10-16 for Seraphine's Piano). Space Invaders
      // points straight at the new game rather than through a second hop.
      {
        source: "/games/space-invaders",
        destination: "/games/seraphines-piano",
        permanent: true,
      },
      {
        source: "/games/card-rain",
        destination: "/games/seraphines-piano",
        permanent: true,
      },
      {
        source: "/games/pairs",
        destination: "/games/seraphines-piano",
        permanent: true,
      },
      // Riftbound 2048 was retired on 2026-10-16 (owner: "get rid of riftbound
      // 2048"). No game replaced it, so its URL lands on the arcade.
      {
        source: "/games/twenty48",
        destination: "/games",
        permanent: true,
      },
      // Price Check, Zoomed In, Card Smash and Sealed Bid went the same day
      // (DECISIONS.md, "Ten features nobody used"): one or two Google clicks
      // each in 90 days. Nothing replaced them, so they land on the arcade.
      { source: "/games/price-check", destination: "/games", permanent: true },
      { source: "/games/zoomed", destination: "/games", permanent: true },
      { source: "/games/card-smash", destination: "/games", permanent: true },
      { source: "/games/sealed-bid", destination: "/games", permanent: true },
      // Store consulting (one booking ever) and the community links page (two
      // Google clicks in 90 days) went with them.
      { source: "/stores/consulting", destination: "/stores", permanent: true },
      { source: "/stores/consulting/confirmed", destination: "/stores", permanent: true },
      { source: "/community", destination: "/", permanent: true },
      // The daily-market-wrap archive, the auto-generated market reports and the
      // RiftCompare Index have all been retired. 301 any surviving inbound/indexed
      // /market/wrap links to the price movers page — the closest live surface —
      // rather than 404ing them.
      {
        source: "/market/wrap",
        destination: "/movers",
        permanent: true,
      },
      // CONSOLIDATION (AdSense remediation § Phase 12b). "Where to Buy Riftbound
      // Cards in Australia" was a 294-word guide whose entire topic is covered —
      // and covered far better — by the 1,100-word multi-market guide it linked
      // to twice in its own body. Its one genuinely unique section (why we always
      // request each store's local-currency price) has been merged into the
      // target, so nothing is lost; a 301 keeps its link equity and any bookmark
      // working. The AU-specific /blog/buy-riftbound-cards-australia post stays —
      // it is a different, live-data-backed piece, not a duplicate.
      {
        source: "/guides/where-to-buy-riftbound-australia",
        destination: "/guides/where-to-buy-riftbound-cards",
        permanent: true,
      },
      // CONSOLIDATION (AdSense remediation § Phase 25). A second content-quality
      // pass, prompted by a fresh AdSense rejection citing "low value content".
      // The audit tool (scripts/adsense-audit.ts) reports 0 near-duplicate
      // clusters at its 90%-shingle-similarity threshold, so this cluster is
      // real but a level the automated check doesn't catch: seven posts that
      // independently restate the same handful of facts about ONE product
      // launch (Vendetta, 31 Jul 2026) rather than sharing literal text — same
      // topic, same intent, different wording. Now three weeks-plus stale, they
      // added nothing a reader couldn't get from one canonical page. Consolidated
      // into the two pages that already covered the same ground best, and
      // nothing unique was lost — verified article-by-article before deleting.
      //
      // Three "all 166 Vendetta cards" posts → the one with the actual live,
      // filterable card gallery embedded (not just prose about the card count).
      { source: "/guides/riftbound-vendetta-card-list", destination: "/sets/vendetta", permanent: true },
      { source: "/blog/riftbound-vendetta-spoiler-season-complete-166-cards", destination: "/sets/vendetta", permanent: true },
      // A third "how RiftCompare prices Vendetta cards" post that duplicated the
      // same live gallery embed as the page above, with generic prose around it.
      { source: "/blog/riftbound-vendetta-card-prices-where-to-buy-cheapest", destination: "/sets/vendetta", permanent: true },
      // Three "get ready for Vendetta" posts (a pre-release announcement, a
      // launch-week checklist, a release-date countdown) that restated the same
      // four-item checklist — wishlist, compare sealed, price your deck, don't
      // overpay — into the one hub post that already contains it, plus the full
      // set rundown the other three didn't have.
      // …their hub post itself was then retired in the Aug 2026 low-performer
      // prune (4 impressions in 28 days, 7 weeks after publishing), so all
      // three — and the early-release post below — now point at the Vendetta
      // set hub, the surviving page that answers the same query, rather than
      // chaining through the dead post.
      // The ban list as people type it (2026-10-02).
      { source: "/blog/riftbound-ban-list", destination: "/guides/riftbound-banlist-explained", permanent: true },
      { source: "/blog/riftbound-vendetta-next-set", destination: "/sets/vendetta", permanent: true },
      { source: "/blog/riftbound-vendetta-launch-week-buying-checklist", destination: "/sets/vendetta", permanent: true },
      { source: "/blog/riftbound-vendetta-countdown-how-long-until-release", destination: "/sets/vendetta", permanent: true },
      // A second general "how to buy Riftbound cards" guide that linked to the
      // same five regional posts as its sibling and covered the same singles-
      // vs-sealed ground; the survivor (just expanded to 6 markets / 100+ stores)
      // already covers everything this one did.
      { source: "/blog/where-to-buy-riftbound-singles", destination: "/guides/where-to-buy-riftbound-cards", permanent: true },
      // CONSOLIDATION (AdSense remediation § Phase 26). A deeper editorial pass at
      // the user's request ("a lot of irrelevant blog posts... remove"), on top of
      // Phase 25's duplicate-topic cleanup. These seven are a different failure
      // mode: not duplicates of each other, but posts whose entire premise has
      // expired — a site-launch announcement now superseded by /about, a meta
      // snapshot for a metagame that no longer exists (and was actively wrong to
      // leave live), a "should you buy before X drops" question X has since
      // answered, an "early trickle" trading-window post for a window that closed
      // weeks ago, and a now-closed collectible drawing's dated logistics (its
      // still-good analysis was merged forward, not lost — see
      // riftbound-t1-worlds-champion-collection in src/lib/articles.ts). Each
      // verified individually before deletion; every internal link into them was
      // found and repointed rather than left to ride the redirect.
      { source: "/blog/welcome-to-riftcompareau", destination: "/about", permanent: true },
      // Was → /decks until the meta decks were removed (2026-09-12); the archetype
      // guide is the evergreen answer to what that snapshot used to ask.
      { source: "/blog/unleashed-meta-snapshot-june-2026", destination: "/guides/riftbound-deck-archetypes-guide", permanent: true },
      { source: "/blog/should-you-buy-riftbound-origins-before-vendetta", destination: "/guides/why-riftbound-card-prices-change", permanent: true },
      { source: "/blog/riftbound-vendetta-is-here-early-release", destination: "/sets/vendetta", permanent: true },
      { source: "/blog/how-to-start-buying-riftbound-vendetta-decks", destination: "/guides/best-riftbound-vendetta-decks", permanent: true },
      { source: "/blog/riftbound-t1-signature-edition-drawing", destination: "/blog/riftbound-t1-worlds-champion-collection", permanent: true },
      // LOW-PERFORMER PRUNE (Aug 2026, at the user's request). The ten lowest-
      // performing blog posts by 28-day Search Console impressions, among posts
      // published more than 7 days before the prune (the GSC monitor's
      // worst-first /blog/ table is the ranking; posts absent from it entirely
      // had zero impressions). Seven of the ten had literally no impressions;
      // the other three had 2, 4 and 19 across a full month. Each 301 targets
      // the surviving page that best answers the retired post's query — never
      // /blog generically — per the convention of the blocks above. Internal
      // links into all ten were found and repointed (sets/[set], keywords,
      // blog FEATURED_POSTS), not left to ride these redirects.
      { source: "/blog/how-to-read-a-riftbound-card", destination: "/guides/riftbound-rules-explained", permanent: true },
      { source: "/blog/whats-in-the-riftbound-unleashed-set", destination: "/sets/unleashed", permanent: true },
      { source: "/blog/ggez-teemo-riftbound-explained", destination: "/champions/teemo", permanent: true },
      { source: "/blog/lee-sin-centered-nexus-night-promo", destination: "/blog/riftbound-vendetta-nexus-night-promo-cards", permanent: true },
      { source: "/blog/mel-newly-awakened-vendetta-spotlight", destination: "/blog/riftbound-vendetta-nexus-night-promo-cards", permanent: true },
      { source: "/blog/why-origins-cards-are-worth-more", destination: "/sets/origins", permanent: true },
      { source: "/blog/riftbound-cards-to-watch", destination: "/movers", permanent: true },
      { source: "/blog/riftbound-price-movers-how-to-track", destination: "/movers", permanent: true },
      { source: "/blog/riftbound-vendetta-everything-you-need-to-know", destination: "/sets/vendetta", permanent: true },
      { source: "/blog/riftbound-vendetta-new-mechanics-flow-burn-empower", destination: "/guides/riftbound-empower-explained", permanent: true },
      { source: "/blog/riftbound-vendetta-synergies-with-existing-cards", destination: "/guides/best-riftbound-vendetta-decks", permanent: true },
      // The tool is called "Deal Finder" in its own H1, nav entry, metadata and
      // every internal link — only the URL still said "arbitrage", a word no
      // buyer searches for. Renamed to /tools/deal-finder; this 301 preserves
      // the indexed URL's link equity and keeps any bookmarks/inbound links
      // working. Next.js carries the query string across automatically, so the
      // ?view=/?buy=/?sort=/?page= deep links survive the redirect.
      {
        source: "/tools/arbitrage",
        destination: "/tools/deal-finder",
        permanent: true,
      },
      // SHORT URLs the editorial content asks for. The 2026 content pack's
      // articles were briefed to link to "/deals (deal finder)" and to
      // "/guides/us", "/guides/uk" … — neither shape exists as a route, and
      // both name a page that DOES exist under a different URL. Minting real
      // pages at these paths would create duplicate content competing with the
      // originals, so each is a 301 to the canonical page instead. The article
      // bodies link straight to the canonical URL (no redirect hop); these
      // exist so the short URL a reader types, or an inbound link uses, still
      // lands somewhere correct.
      { source: "/deals", destination: "/tools/deal-finder", permanent: true },
      // /search is the address people and browsers guess for site search (design pass 2026-12-16: it 404ed). The query
      // string rides the redirect to /browse, the WebSite SearchAction target.
      { source: "/search", destination: "/browse", permanent: true },
      { source: "/guides/us", destination: "/blog/buy-riftbound-cards-us", permanent: true },
      { source: "/guides/uk", destination: "/blog/buy-riftbound-cards-uk", permanent: true },
      { source: "/guides/au", destination: "/blog/buy-riftbound-cards-australia", permanent: true },
      // NZ was removed as a supported market 2026-08-20 (see lib/country.ts);
      // /nz (the region homepage), /guides/nz and /blog/buy-riftbound-cards-nz
      // no longer exist, so any inbound link/bookmark now lands somewhere real
      // instead of a 404.
      { source: "/nz", destination: "/", permanent: true },
      { source: "/guides/nz", destination: "/guides/where-to-buy-riftbound-cards", permanent: true },
      { source: "/blog/buy-riftbound-cards-nz", destination: "/guides/where-to-buy-riftbound-cards", permanent: true },
      { source: "/guides/ca", destination: "/blog/buy-riftbound-cards-canada", permanent: true },
      { source: "/guides/sg", destination: "/blog/riftbound-price-comparison-singapore", permanent: true },
      // The watchlist/alerts explainer lives at /alerts; /watchlist is the other
      // word people type for it.
      { source: "/watchlist", destination: "/alerts", permanent: true },
      // RETIRED COUNTDOWN. /vendetta-countdown existed to answer "when does
      // Vendetta release"; it released on 31 Jul 2026, so the page had already
      // been rewritten into the past tense and was, by then, a worse version of
      // /sets/vendetta — which answers the same question and also shows prices.
      // Replaced by /radiance-countdown, the countdown for the set that is
      // actually upcoming.
      //
      // 301, NOT 404: "riftbound vendetta release date" is one of the highest-
      // volume queries in this niche and the URL carried ~35 internal links.
      // Sending it to the set page keeps that equity on a page that still
      // answers the query, instead of dropping it on the floor.
      { source: "/vendetta-countdown", destination: "/sets/vendetta", permanent: true },
      // ...and /radiance-countdown, which replaced it, is retired for the same
      // reason one release earlier than last time: a page named after a set goes
      // stale on a date you can see coming. /release-dates is the permanent
      // replacement — it reads lib/release-calendar.ts, counts down to whichever
      // release is next, and needs no edit on release day. This is the last
      // redirect this slot should ever need.
      //
      // 301, NOT 404: /radiance-countdown carried the "riftbound radiance
      // release date" query and was internally linked from the nav, the
      // homepage, the pre-order page and half a dozen articles. The destination
      // answers the same query (it leads with Radiance's date until Radiance
      // ships), so the equity moves rather than being dropped.
      { source: "/radiance-countdown", destination: "/release-dates", permanent: true },
      // RETIRED PASSWORD AUTH. Sign-in is Google/Discord only; /register, /forgot
      // and /reset no longer exist. They were linked from the navbar, a dozen
      // in-page CTAs and previously-sent emails, so they 301 to /login — which is
      // now both "sign in" and "create account" — rather than 404.
      { source: "/register", destination: "/login", permanent: true },
      { source: "/forgot", destination: "/login", permanent: true },
      { source: "/reset", destination: "/login", permanent: true },
      // The sign-in and account addresses people guess (design pass 2026-12-16: they 404ed); the sister sites' sign-in sends to
      // /login too.
      { source: "/signin", destination: "/login", permanent: true },
      { source: "/sign-in", destination: "/login", permanent: true },
      { source: "/signup", destination: "/login", permanent: true },
      { source: "/sign-up", destination: "/login", permanent: true },
      { source: "/account", destination: "/dashboard", permanent: false },
      // AI-AGENT ".md" CONVENTION. llms.txt and llms-full.txt tell agents that a
      // card page's markdown version is reachable by appending ".md" to its URL —
      // but /card/<slug> is a real page route, not a markdown one, so
      // /card/<slug>.md 404'd. The actual markdown route is /llm/card/<slug> (see
      // app/llm/card/[id]/route.ts and the card page's own rel=alternate
      // type=text/markdown link). Rather than rewrite the docs to a less
      // discoverable convention, this makes the documented shorthand real: a
      // named param followed by a literal suffix in the same segment is a
      // supported next.config.js redirect pattern.
      { source: "/card/:slug.md", destination: "/llm/card/:slug", permanent: true },
    ];
  },
  async headers() {
    return [
      // Embeddable price widget (/embed/*): must be frameable on ANY third-party
      // site, so it can't carry X-Frame-Options: SAMEORIGIN. Allow cross-origin
      // framing via CSP frame-ancestors while keeping the other safe defaults.
      //
      // `:path+` (one or more segments), NOT `:path*` (zero or more). The bare
      // /embed path is the human-facing directory of these widgets — an ordinary
      // page with the site nav on it, added 2026-09-21 as the thing partnership
      // outreach points at. `:path*` matched it too, which would have handed the
      // one /embed route that is NOT a widget both this rule's `frame-ancestors *`
      // and the default rule's X-Frame-Options at once. The default rule's
      // negative lookahead is `(?!embed/)` — with the slash — so the bare page
      // already falls through to the protective defaults, which is what it wants.
      {
        source: "/embed/:path+",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Content-Security-Policy", value: "frame-ancestors *" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      // Everything else keeps the clickjacking-protective defaults (negative
      // lookahead so this rule never double-sets headers on /embed/*).
      { source: "/((?!embed/).*)", headers: securityHeaders },
      // The card scanner's live viewfinder (DECISIONS.md 2026-11-19 "Card scanner v2") is the one page that may ask for
      // the camera, and only for this origin. Next applies the last matching rule for a header key, so this overrides
      // the camera=() above on /scan alone; every other page still denies it. Written as a pattern (it matches exactly
      // "/scan") so tests/watchlist.test.ts's redirect-shadow check, which reads every static source, does not take it
      // for a redirect.
      { source: "/:page(scan)", headers: [{ key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" }] },

      // /llm/* — the markdown mirrors of card, blog, guide and market pages for
      // AI agents (llms.txt, and each page's rel=alternate). Search Console had
      // 169 of them "Crawled – currently not indexed" as duplicates of the card
      // pages they mirror (2026-09-24). noindex by HEADER, because they are
      // text/markdown and cannot carry a meta tag; NOT a robots.txt Disallow,
      // which would stop AI bots fetching them at all — and stop Google seeing
      // the noindex. They stay fetchable; they just stop competing in search.
      { source: "/llm/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
      // Generated share images (2026-09-24): an opengraph-image is a picture for
      // link previews, not a page, and Google was indexing them as images of
      // our pages. Next serves them at …/opengraph-image with an optional
      // "-<hash>" suffix, at the root and under any route.
      { source: "/opengraph-image:suffix(.*)", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
      { source: "/:path*/opengraph-image:suffix(.*)", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
      // The Pokémon section (2026-12-03, Search Console review after the November core update): off-topic for a
      // Riftbound site, position ~25, and the section's pages share one template. noindex, follow by HEADER for the
      // whole /pokemon tree (one rule, so no page's own metadata can undo it) and out of the sitemap
      // (lib/sitemap-sections.ts). Pages stay live and linked. POKEMON_INDEX_SECTION=1 in Vercel brings it back.
      ...(process.env.POKEMON_INDEX_SECTION === "1" ? [] : [
        { source: "/:section(pokemon)", headers: [{ key: "X-Robots-Tag", value: "noindex, follow" }] }, // the hub itself; a param, so no static source shadows the route
        { source: "/pokemon/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, follow" }] },
      ]),

      // ─────────────────────────────────────────────────────────────────────
      // STATIC IMAGE CACHING. Measured, not assumed.
      // ─────────────────────────────────────────────────────────────────────
      // Next.js only sets `immutable` on /_next/static/*. Everything under
      // public/ gets Vercel's default `public, max-age=0, must-revalidate`,
      // which is right for a file whose name never changes and wrong for one
      // whose name contains its own content hash.
      //
      // It was measurably wrong for the card page's LCP element. Fetched live
      // on 2026-09-20, the 104 KB hero of /card/irelia-fervent-sfd-225s-221:
      //
      //   cache-control: public, max-age=0, must-revalidate
      //   x-vercel-cache: MISS
      //
      // — so every visit revalidated it over the network and the CDN was not
      // holding it. Speed Insights had /card/[id] at 4.42s LCP with
      // `picture>img.relative.z-10…` (CardImage) named as the element.
      //
      // MATCHED BY FILE EXTENSION, NOT BY DIRECTORY, and that is the whole
      // safety argument rather than a style choice. A `/blog/:path*` rule also
      // matches `/blog/<slug>` — a real page route — and would have put a
      // day of browser caching on article HTML, making an edit invisible to
      // anyone who had already read it. Same trap for /sealed and /premium.
      // An extension-scoped rule cannot match an HTML route at all.
      {
        // Every other static image. NOT content-hashed
        // (`akali-rogue-assassin-ven189-480w.webp`), so replacing one reuses its
        // URL and `immutable` would pin a stale copy in every browser that had
        // seen it, for a year, with no way to recall it. A day of browser cache
        // plus a week of stale-while-revalidate is the conservative version:
        // still far better than revalidating on every single view, and a
        // replaced image is stale for at most a day.
        source: "/:path*.:ext(webp|avif|jpg|jpeg|png|gif)",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
      {
        // CONTENT-HASHED, and LAST ON PURPOSE. `ogn-001-298-8de89b4b8fb3186d.webp`
        // in one flat directory: the hash IS the filename, so the bytes behind a
        // given URL can never change and `immutable` is provably safe — a changed
        // image is a changed URL. This is where the measured LCP element lives.
        //
        // The ORDER is load-bearing and was verified, not assumed: every matching
        // rule is applied and the LAST one wins for a repeated key, so with this
        // above the catch-all the card art got the weaker 24h value instead.
        // tests/static-image-caching.test.ts pins the ordering for that reason.
        source: "/card-art/:file.webp",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        // THE CDN COPY OF THE CARD PAGES (2026-10-17, DECISIONS.md "Card pages
        // leave ISR for the CDN"). The page is force-dynamic; Vercel's CDN reads
        // Vercel-CDN-Cache-Control before the page's own `private, no-store` and
        // never forwards it to the browser. A day, plus a day stale: the data
        // changes with the daily release, which empties the CDN. Only a page
        // that reads nothing per visitor may be here (tests/card-cdn.test.ts).
        // The pattern is the page alone (one segment): /card/<slug>/opengraph-image
        // and other children keep their own headers.
        source: "/card/:id",
        headers: [{ key: "Vercel-CDN-Cache-Control", value: CARD_CDN_CACHE }],
      },
      {
        // A sealed product's page (2026-11-03, DECISIONS.md "Sealed products get
        // their own pages"), on the card pages' terms: force-dynamic, one CDN
        // copy a day plus a day stale, nothing read per visitor
        // (tests/sealed-product-page.test.ts). /sealed itself reads the market
        // cookie and is not here.
        source: "/sealed/:slug",
        headers: [{ key: "Vercel-CDN-Cache-Control", value: CARD_CDN_CACHE }],
      },
      ...QUERY_CDN_PAGES.map((source) => ({ source, headers: [{ key: "Vercel-CDN-Cache-Control", value: QUERY_CDN_CACHE }] })),
      { source: BROWSE_PATH, missing: BROWSE_SEARCH_QUERY, headers: [{ key: "Vercel-CDN-Cache-Control", value: QUERY_CDN_CACHE }] },
    ];
  },
  async rewrites() {
    return {
      // Before the filesystem, or /browse itself would answer. The query string
      // travels with the rewrite; the visitor's URL stays /browse.
      beforeFiles: [
        { source: BROWSE_PATH, has: BROWSE_SEARCH_QUERY, destination: "/browse/search" },
        // /premium for someone with no session is a stored page (app/premium/plans), so it opens at once (owner, 2026-12-30).
        // A session, a remembered creator code or ?code= goes to app/premium/page.tsx, which reads the account.
        {
          source: PREMIUM_PATH,
          missing: [{ type: "cookie", key: "tcge_session" }, { type: "cookie", key: "rc_aff" }, { type: "query", key: "code" }],
          destination: "/premium/plans",
        },
      ],
    };
  },
};

module.exports = nextConfig;
