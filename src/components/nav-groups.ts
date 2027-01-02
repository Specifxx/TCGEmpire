import { saleStrip } from "@/lib/holiday-strip";
import { DISCORD_URL } from "@/lib/site";
import { SETS, hasSetGallery } from "@/lib/constants";
import { pokemonSectionOn } from "@/lib/pokemon/flag";
import { CARD_SHOP_FINDER } from "@/lib/partners";

// The grouped site navigation, shared by the ⌘K command launcher
// (CommandLauncher.tsx), the menu the header's button opens (CinematicNavMenu.tsx;
// it was also a desktop rail, SideNav.tsx, from 2026-09-21 to 2026-11-13), the footer
// site-map (FOOTER_GROUPS below) and /llms.txt — edit a link here once and all
// four follow.
import type { NavIconName } from "./NavIcon";

export interface NavGroupLink {
  href: string;
  label: string;
  /**
   * True for a link that leaves the site (opens in a new tab, never routed
   * through next/link's client-side navigation or router.push — both would
   * either mis-handle an absolute non-app URL or navigate the current tab
   * away from RiftCompare). Every renderer of NavGroupLink (FooterNav,
   * CinematicNavMenu, CommandLauncher) must branch on this.
   */
  external?: boolean;
  /**
   * Extra words the ⌘K launcher should match this link on — synonyms, plurals
   * the label doesn't contain, and the words people actually type.
   *
   * This exists because the launcher used to match on the label alone, and a
   * label is written to be READ, not searched. "Prices" returned nothing (the
   * only price page is labelled "Bulk Pricer"), "deals" returned nothing (the
   * label is "Deal Finder", singular), "blog" returned nothing (labelled "News
   * & analysis"), and "alerts" returned nothing (labelled "My Watchlist"). Every
   * one of those is a page we have. Keywords are the cheap fix; they are never
   * rendered, so they cost nothing but a line here.
   */
  keywords?: string[];
  /**
   * Keep this link OUT of the footer site-map (it still appears in the launcher,
   * the rail, the phone menu and llms.txt). The launcher is the complete index
   * of the site; the footer is a curated four-column block that has to stay a
   * readable height. Used for two kinds of link: the secondary mini-games,
   * whose hub (/games) is in the footer already; and the privacy policy and terms, which the footer's
   * always-visible link row in layout.tsx already carries on every page, so a
   * second copy in the site map would only repeat them.
   */
  hideInFooter?: boolean;
  /**
   * The days of the year ("MM-DD", both included, may cross New Year) the phone menu shows this link: Black Friday was still listed
   * on 22 December. Only the menu's own list reads it; its search, the launcher and the footer keep every link all year.
   */
  season?: [from: string, to: string];
  /**
   * The rel for an `external` link, when it is not the default
   * "noopener noreferrer": a partner link agreed as followed and with the
   * referrer kept is "noopener" (lib/partners.ts).
   */
  rel?: string;
}

export interface NavGroup {
  title: string;
  /**
   * Which icon the desktop rail shows for this group in its collapsed mode,
   * with the group's links in a flyout. A KEY, not the art: the drawings live
   * in NavIcon.tsx so this stays a plain data module (imported by both server
   * and client components) and so re-drawing an icon touches no nav data.
   *
   * Was an emoji until 2026-09-11 — see NavIcon.tsx for why that changed.
   * Required in practice for NAV_GROUPS, since the menu draws every group's
   * icon; optional on the type because the footer groups carry none.
   */
  icon?: NavIconName;
  links: NavGroupLink[];
}

/** Whether a link is in season on a day ("MM-DD"). A link with no season always is. */
export function inSeason(link: Pick<NavGroupLink, "season">, monthDay: string): boolean {
  if (!link.season) return true;
  const [from, to] = link.season;
  return from <= to ? monthDay >= from && monthDay <= to : monthDay >= from || monthDay <= to;
}

export const NAV_GROUPS: NavGroup[] = [
  {
    // Core price/data pages — the heart of the site.
    title: "Prices",
    icon: "prices",
    links: [
      { href: "/browse", label: "Card Database", keywords: ["cards", "search", "find", "lookup", "compare prices", "database", "singles"] },
      // The site-wide price guide (2026-10-02): every card in one sortable table.
      { href: "/price-guide", label: "Price Guide", keywords: ["price list", "price guide", "card values", "all prices", "value"] },
      // By how a Riftbound buyer looks cards up: set, domain, champion, type and rarity (2026-11-09 nav audit; they sat in "The card
      // database", closed by default, a click further than the search box). Then the sealed buyer's links, then the market.
      { href: "/sets", label: "Sets & card lists", keywords: ["sets", "set list", "card list", "vendetta", "origins", "unleashed", "spirit forged", "proving grounds", "radiance"] },
      { href: "/domains", label: "Domains", keywords: ["domains", "colours", "colors", "fury", "calm", "mind", "body", "chaos", "order"] },
      { href: "/champions", label: "Champions", keywords: ["champions", "by champion", "legends"] },
      { href: "/cards", label: "By type & rarity", keywords: ["type", "rarity", "showcase", "epic", "signature", "promo", "printings", "facets", "alt art"] },
      { href: "/sealed", label: "Sealed Products", keywords: ["booster box", "packs", "boxes", "bundles", "cases", "sealed"] },
      // Label deliberately omits the word "prices": nav search scores the label, and
      // "Radiance pre-order prices" outranked the Bulk Pricer on a bare "prices"
      // query (caught by tests/nav-search.test.ts). Was "Radiance pre-orders" →
      // /radiance-preorders until release (2026-10-22, owner: "Radiance is out
      // now"); the old pre-order keywords still land a searcher on the set.
      { href: "/sets/radiance", label: "Radiance (new set)", keywords: ["radiance", "new set", "set 5", "radiance booster box", "radiance preorder"] },
      // The next set's pre-orders (2026-10-25), as "Radiance pre-orders" was
      // before Radiance shipped. The bare "preorder" keywords moved here: a
      // pre-order searcher now wants Legacy. Same no-"prices" label rule.
      { href: "/legacy-preorders", label: "Legacy pre-orders", keywords: ["legacy", "set 6", "legacy booster box", "legacy preorder", "preorder", "pre-order", "upcoming set"] },
      { href: "/release-dates", label: "Release dates", keywords: ["release date", "release dates", "countdown", "when", "next set", "upcoming", "radiance", "legacy", "when does the next set come out"] },
      // Shops' own Pre-Rift, Nexus Night and tournament tickets, by region, and Riot's big events (2027-01-02, owner).
      { href: "/events", label: "Events near you", keywords: ["events", "event", "calendar", "pre-rift", "prerift", "prerelease", "nexus night", "skirmish", "regional", "tournament", "locals", "local events", "where to play", "near me"] },
      // The iPhone scanner app's page (2027-01-02, owner). The web scanner is /scan.
      { href: "/card-scanner", label: "Card scanner app", keywords: ["scanner", "scan app", "iphone", "app", "app store"] },
      // Black Friday sealed deals (2026-10-30, the weekly growth review). No "prices" or bare "deals" in the label: "deals" belongs to the Deal Finder (tests/nav-search.test.ts).
      // Cyber Monday's own page (2026-11-06): the same deals and price watch under the Monday query.
      // The seasonal sale pages (2026-11-02, DECISIONS.md "Seasonal sale pages"): same no-"deals"/"prices" label rule.
      { href: "/market", label: "Market Index", keywords: ["index", "market", "chart", "trend", "how is the market"] },
      { href: "/movers", label: "Weekly Movers", keywords: ["movers", "risers", "fallers", "gainers", "drops", "trending", "biggest movers", "most searched", "popular cards"] },
      { href: "/auctions", label: "Live Auctions", keywords: ["auctions", "auction", "ebay auctions", "bid", "bidding", "ending soon", "ending soonest", "hot auctions", "graded auctions", "psa auction", "slab", "bidding war"] },
      { href: "/graded", label: "Graded card prices", keywords: ["graded", "psa", "psa 10", "psa 9", "bgs", "cgc", "slab", "graded price"] },
      { href: "/stores/tracked", label: "Stores we track", keywords: ["stores", "shops", "retailers", "which stores"] },
      // The Pokémon section (2026-10-01), only while its switch is on
      // (lib/pokemon/flag.ts). Last in Prices, which renders open on a first
      // visit, so the link is in every page's HTML. No "prices"/"sealed" word
      // that would outrank /deck or /sealed in tests/nav-search.test.ts.
      ...(pokemonSectionOn()
        ? [{ href: "/pokemon", label: "Pokémon (beta)", keywords: ["pokemon", "pokémon", "pokemon tcg", "pokemon booster box", "etb", "elite trainer box"] }]
        : []),
    ],
  },
  {
    // Smart-shopping / value tools (several Premium).
    title: "Deals & value",
    icon: "deals",
    links: [
      { href: "/tools/deal-finder", label: "Deal Finder", keywords: ["deals", "bargains", "cheapest", "savings", "arbitrage", "flip", "flipping", "resale", "underpriced", "undervalued", "best value"] },
      { href: "/tools/rising", label: "Rising Cards", keywords: ["rising", "hot", "momentum", "spiking", "going up"] },
      { href: "/tools/best-basket", label: "Best Basket", keywords: ["basket", "cart", "multi card", "cheapest combination", "one order", "shipping"] },
      // Premium (2026-09-25). "most searched" and "popular cards" stay /movers'
      // too: its free top-10 strip answers them for everyone.
      { href: "/tools/demand", label: "Demand Finder", keywords: ["demand", "most viewed", "most searched", "popular cards", "what players are searching for", "search trends"] },
      { href: "/tools/box-ev", label: "Box EV Calc", keywords: ["ev", "expected value", "is a box worth it", "booster box value", "box ev"] },
      { href: "/tools/pull-tracker/radiance", label: "Pull Tracker", keywords: ["pulls", "what did i pull", "box value", "pack opening", "log my pulls", "radiance pulls"] },
      { href: "/tools/selling-fees", label: "Selling Fee Calc", keywords: ["tcgplayer fees", "ebay fees", "selling fees", "net proceeds", "marketplace commission"] },
      // The seasonal sale pages (moved here from Prices in the 2026-11-09 nav audit: Prices opens on a first visit and is for
      // how to look a card or product up; these are deals).
      { href: "/black-friday", season: ["11-01", "12-02"], label: "Black Friday", keywords: ["black friday", "black friday deals", "sale", "discount", "cheap booster box", "christmas", "holiday"] },
      { href: "/cyber-monday", season: ["11-20", "12-04"], label: "Cyber Monday", keywords: ["cyber monday", "cyber monday deals", "cyber week", "online sale"] },
      { href: "/boxing-day", season: ["12-10", "12-26"], label: "Boxing Day", keywords: ["boxing day", "boxing day sale", "boxing day sales", "boxing day deals", "end of year sale"] },
      { href: "/january-sales", season: ["12-20", "01-31"], label: "January sales", keywords: ["january sale", "january sales", "new year sale", "after christmas sale"] },
      { href: "/lunar-new-year", season: ["01-10", "02-20"], label: "Lunar New Year", keywords: ["lunar new year", "chinese new year", "cny sale", "lunar new year sale"] },
      { href: "/tools", label: "All Tools", keywords: ["tools", "calculators", "utilities"] },
    ],
  },
  {
    // The signed-in user's own stuff + the upgrade.
    title: "Your collection",
    icon: "collection",
    links: [
      // Labelled "My Portfolio" until 2026-09-16. The route stays /portfolio (it is
      // noindex, so nothing SEO rides on the label) and "portfolio" stays a search
      // keyword, so anyone who types it still lands here.
      { href: "/portfolio", label: "My Binder", keywords: ["collection", "my cards", "holdings", "portfolio", "binder", "what is mine worth"] },
      { href: "/watching", label: "My Watchlist", keywords: ["watchlist", "watching", "saved", "favourites", "favorites", "tracked cards"] },
      { href: "/alerts", label: "Price Alerts", keywords: ["alerts", "price alerts", "notify me", "notifications", "email me", "price drop"] },
      { href: "/premium", label: "Premium", keywords: ["premium", "upgrade", "subscription", "pro", "plans", "pricing"] },
    ],
  },
  {
    // Our original editorial work. Promoted out of the footer-only position it
    // used to occupy — see PRIMARY_NAV below and Navbar.tsx. A reviewer (or a
    // reader) landing on a programmatic price page needs a one-click path to
    // something a person wrote, or the whole site reads as a data feed.
    //
    // SECOND, right under Prices, and OPEN BY DEFAULT in the rail (owner,
    // 2026-09-28: "we need the blog and guides to be prominent so that we get
    // approved for adsense with their lazy crawlers"). It sat seventh and
    // collapsed, and the rail of the time (SideNav, removed 2026-11-13) rendered a
    // collapsed group's links not at all, so no page's HTML carried a rail link to
    // /guides or /blog. Order here is the menu's and the launcher's.
    title: "Guides & News",
    icon: "news",
    links: [
      { href: "/guides", label: "Guides", keywords: ["guides", "how to", "tutorials", "explainers"] },
      // "Blog", not "News & analysis" (renamed 2026-09-19, owner call). The site
      // was calling one destination two different things depending on which
      // navigation surface you were in: PRIMARY_NAV (the top bar) has always said
      // "Blog", the page's own H1 is "Blog", and its <title> is "Riftbound Blog —
      // …" — while this entry, which feeds the Explore overlay, the footer,
      // the menu and the ⌘K launcher, said "News & analysis". Clicking it landed
      // you on a page headed something else. The `keywords` below already carry
      // news/articles/announcements, so ⌘K still finds it by any of the old words.
      { href: "/blog", label: "Blog", keywords: ["blog", "news", "articles", "posts", "updates", "announcements", "analysis"] },
      // The beta community forum (owner, 2026-11-01): no accounts, posts on the repo's forum branch.
      { href: "/forum", label: "Community forum", keywords: ["forum", "community", "discussion", "talk", "chat", "questions", "ask"] },
      // hideInFooter: the footer's four columns are already at the top of their
      // readable-spread ceiling (tests/nav-search.test.ts) — still reachable via
      // the ⌘K launcher, the menu and llms.txt, plus the direct links this page
      // added on /blog and /guides themselves.
      // The creators hub (2026-10-15): beside Community links, where a reader
      // looking for "who else makes Riftbound content" looks. Moved from Help.
      { href: "/creators", label: "Riftbound Creators", keywords: ["socials", "social media", "discord", "instagram", "twitter", "x", "facebook", "follow us", "creators", "content creators", "influencers", "partner", "partnership", "youtube", "twitch", "tiktok", "buy a pack", "tip", "donate", "support creators"], hideInFooter: true },
      // The prize draw (2026-11-18, closes 14 Dec 2026): free entry with an account. In the menu and the launcher
      // while it runs; hideInFooter keeps the footer's columns at their ceiling.
      { href: "/giveaway", label: "Giveaway", keywords: ["giveaway", "win", "prize", "contest", "competition", "free card", "draw", "miss fortune"], hideInFooter: true },
      { href: "/learn", label: "Learn Riftbound", keywords: ["learn", "beginner", "how to play", "getting started", "rules"] },
      { href: "/authors", label: "Who writes this", keywords: ["authors", "team", "byline", "who writes"] },
      { href: "/editorial-policy", label: "Editorial policy", keywords: ["editorial", "policy", "standards", "corrections"] },
      { href: "/methodology", label: "Methodology", keywords: ["methodology", "condition", "grading", "fx", "currency", "ranking"] },
    ],
  },
  {
    // The database's own hub pages. These were reachable from the sitemap and
    // from /llms.txt but were NOT in the nav at all, on the old view that "the
    // nav is a shortlist, not an index". The ⌘K launcher is now the index — a
    // visitor searching "champions" or "keywords" was getting "No matches" for
    // pages we very much have — so they live here and llms.txt reads them from
    // this one list instead of keeping its own copy.
    title: "The card database",
    icon: "browse",
    links: [
      { href: "/cards/all", label: "Every card (A-Z)", keywords: ["all cards", "every card", "full list", "complete list", "card index", "sitemap", "a-z", "list of all riftbound cards"] },
      // The set-agnostic hub for /sets/<set>/gallery (added 2026-08-20 to target
      // "riftbound card gallery" directly — see that route's own doc comment for
      // the Search Console data behind the per-set galleries it links to).
      { href: "/gallery", label: "Card gallery", keywords: ["gallery", "card gallery", "full art", "browse art", "card images"] },
      // The set still revealing cards, if there is one (2026-09-30, Radiance):
      // its gallery has every card image shown so far on one page and owns
      // "<set> card gallery" (the set page owns "card list"). It was linked only
      // from its set page and card pages; a sitewide link is what gets a new
      // page crawled during a preview season. Derived from SETS, so the next
      // set's gallery takes the slot when its hub goes live.
      ...SETS.filter((s) => s.comingSoon && s.hubReady && hasSetGallery(s)).map((s) => {
        const n = s.name.toLowerCase();
        return { href: `/sets/${s.slug}/gallery`, label: `${s.name} card gallery`, keywords: [`${n} gallery`, `${n} card gallery`, `${n} cards`, `${n} card images`] };
      }),
      // 2026-09-24: "riftbound ban list" is 8.7K impressions a month; the guide
      // now opens with the full banned-card table (lib/banlist.ts).
      { href: "/guides/riftbound-banlist-explained", label: "Ban list", keywords: ["ban list", "banlist", "banned", "banned cards", "bans", "restricted", "legal cards", "2v2 bans"] },
      { href: "/keywords", label: "Keywords glossary", keywords: ["keywords", "glossary", "mechanics", "rules", "empower", "flow", "burn", "tank", "deflect", "what does"] },
      { href: "/singles", label: "Buy singles", keywords: ["singles", "buy singles", "cheapest single"] },
    ],
  },
  {
    // (Superseded 2026-10-20: the owner put Prices, Deals & value and Your
    // collection first. The 2026-09-16 reasoning below is kept as history.)
    // Decks and Games sat ABOVE the money tools on purpose (2026-09-16).
    //
    // Reader feedback, more than once: "simply a too greedy/capitalistic/money
    // focused site for a card GAME for me". Measured on the live site before
    // this change, /premium was the 2nd internal link on a page and the first
    // game was the 34th; `box-ev` and `selling-fees` — a booster-box gambling
    // calculator and a marketplace commission calculator — both outranked every
    // one of the ten games this site actually has.
    //
    // Prices stay first, because that IS the product and it is what people
    // arrive for. But a site about a card game should reach "build a deck" and
    // "play something" before it reaches "work out your selling fees".
    title: "Decks",
    icon: "decks",
    links: [
      // "Meta Decks" (/decks) led this group until 2026-09-12. It was ten
      // hand-typed lists in prisma/meta-decks.json presented as the metagame —
      // removed, with /decks/* redirecting here (DECISIONS.md, "Meta decks:
      // removed").
      // "& Pricer" since 2026-09-25: the Bulk Pricer folded into /deck
      // (/bulk-pricer 301s here), so this is the list-pricing page too — and
      // the label is what a bare "prices" query in ⌘K ranks on.
      // The visual builder (2026-10-21) leads; /deck stays the paste-a-list pricer.
      { href: "/deck-builder", label: "Deck Builder", keywords: ["build a deck", "deck builder", "deckbuilder", "visual deck builder", "drag and drop", "brew", "share deck", "deck code", "sideboard", "side deck"] },
      { href: "/deck", label: "Deck Pricer", keywords: ["deck price", "deck cost", "decklist", "meta", "decks", "bulk", "price a list", "paste a list", "bulk price checker"] },
      { href: "/decks", label: "Deck Library", keywords: ["decks", "decklists", "riftbound decks", "published decks", "budget decks", "legend decks"] },
      { href: "/trade", label: "Trade Calculator", keywords: ["trade", "swap", "fair trade", "is this trade fair"] },
    ],
  },
  {
    title: "Games",
    icon: "games",
    links: [
      { href: "/riftle", label: "Riftle (daily)", keywords: ["riftle", "wordle", "daily", "puzzle", "guess the card"] },
      { href: "/games/pack-sim", label: "Pack Simulator", keywords: ["pack sim", "pack opening", "open packs", "rip packs", "simulator"] },
      { href: "/games/higher-lower", label: "Higher or Lower", keywords: ["higher lower", "higher or lower"], hideInFooter: true },
      { href: "/games/seraphines-piano", label: "Seraphine's Piano", keywords: ["seraphine", "piano", "rhythm game", "music game", "radiance game"] },
      { href: "/games", label: "All Games", keywords: ["games", "play", "fun", "quiz", "minigames"] },
    ],
  },
  {
    title: "Help",
    icon: "help",
    links: [
      { href: "/support", label: "Support", keywords: ["support", "help", "faq", "problem", "issue", "something is broken"] },
      { href: "/contact", label: "Contact", keywords: ["contact", "email", "get in touch", "reach us"] },
      { href: "/feedback", label: "Rate & review", keywords: ["feedback", "rate", "review", "rating", "suggest", "idea", "feature request"] },
      { href: "/stores", label: "RiftCompare for Stores", keywords: ["for stores", "retailers", "my store", "i own a store", "b2b", "sell riftbound", "repricing", "repricing report", "store report", "lgs", "game store", "shop owner"] },
      { href: "/stores/suggest", label: "List your store", keywords: ["suggest a store", "add a store", "missing store", "list my store", "list your store", "get listed"] },
      { href: "/how-we-pick-stores", label: "How we pick stores", keywords: ["scam", "fake store", "trusted stores", "report a store", "how we pick stores", "vetting"] },
      { href: "/about", label: "About RiftCompare", keywords: ["about", "who we are", "riftcompare", "compare"] },
      // The two policies (2026-09-26, "Blog and tools, joined up" in
      // DECISIONS.md). They were linked only from the footer's link row, so the
      // rail, the phone menu, ⌘K and llms.txt never listed them, and a visitor
      // looking for the privacy policy from the menu found nothing. Beside
      // About, where a reader looks for "who runs this and on what terms".
      // hideInFooter: that same footer row already carries both on every page.
      { href: "/privacy", label: "Privacy policy", keywords: ["privacy", "privacy policy", "cookies", "personal data", "gdpr", "data protection"], hideInFooter: true },
      { href: "/terms", label: "Terms of service", keywords: ["terms", "terms of service", "terms of use", "tos", "conditions"], hideInFooter: true },
      // The widget directory. It inherits the "embed" keywords that used to sit
      // on /creators above, which was the closest thing the launcher had to an
      // answer for "embed" and was the wrong page to land on: /creators lists
      // people, this one lists the three widgets and the HTML to paste. The
      // widgets themselves have been live for months with no public page
      // describing them.
      // The partner programme (2026-12-17): guide writers and creators paid per shopper they send.
      { href: "/partners", label: "Partner programme", keywords: ["affiliate", "affiliate program", "affiliate programme", "partner", "partners", "earn", "referral", "get paid", "blog", "guide writer", "monetise", "monetize"] },
      { href: "/embed", label: "Widgets for your site", keywords: ["embed", "embed widget", "widget", "iframe", "badge", "price badge", "countdown widget", "add to my site", "api"] },
      { href: "/resources", label: "Community sites & tools", keywords: ["resources", "community", "fan sites", "deck builder", "tier list", "riftbound sites", "links"] },
      // The header's own Discord icon is desktop-only (Navbar.tsx, lg:grid) —
      // below that breakpoint (everything under 1024px: every phone AND the
      // whole 640-1023px tablet range) it was reachable from NOWHERE, despite
      // a header comment claiming "Discord is in the footer, so no link is
      // lost." DISCORD_URL had never actually been added to NAV_GROUPS, so
      // that claim was false — this makes it true. External, so every
      // renderer of this list must open it in a new tab, not route through it.
      { href: DISCORD_URL, label: "Join our Discord", keywords: ["discord", "community", "chat", "server"], external: true },
    ],
  },
];

// NOT RENDERED. Nothing draws this list: Navbar.tsx writes the header's links
// out by hand (Database, Sealed, Pricing — see its comments). It survives only because
// tests/market-index-restore.test.ts reads its /market entry. Editing it
// changes nothing on screen: to change the header, edit Navbar.tsx.
//
// It was the header's source once, and why the editorial slot mattered still
// holds: the blog and guides were reachable only from the footer and the
// mega-menu, invisible to anyone who didn't go looking — including an AdSense
// reviewer sampling pages from the homepage. The header's "Blog" link is that
// slot now.
export const PRIMARY_NAV: { href: string; label: string }[] = [
  { href: "/browse", label: "Cards" },
  { href: "/sealed", label: "Sealed" },
  { href: "/market", label: "Index" },
  { href: "/blog", label: "Blog" },
];

// The header's dropdown menus (HeaderMegaMenu.tsx, from 1440px; owner 2026-11-09). Picked BY HREF from NAV_GROUPS, with the link's
// own label, so a rename or removal there reaches the header, rail, phone menu and launcher together; a href that is no longer
// in NAV_GROUPS throws at import (tests/header-menus.test.ts). 7 top-level items or fewer in the header row.
export interface HeaderMenu {
  label: string;
  // Where a click on the label goes: the section page (owner, 2026-11-23), a NAV_GROUPS page.
  href: string;
  columns: { title: string; links: { href: string; label: string }[] }[];
}
const ALL_NAV_LINKS = NAV_GROUPS.flatMap((g) => g.links);
function pick(...hrefs: string[]): { href: string; label: string }[] {
  return hrefs.map((href) => {
    const l = ALL_NAV_LINKS.find((x) => x.href === href);
    if (!l) throw new Error(`HEADER_MENUS: ${href} is not in NAV_GROUPS`);
    return { href: l.href, label: l.label };
  });
}
// The sale page in season, if any, picked from NAV_GROUPS like every other header link. Read at module load: the header is
// in cached HTML that the daily release refreshes, and the sale pages themselves say when their sale is over.
function seasonalPick(today = new Date().toISOString().slice(0, 10)): { href: string; label: string }[] {
  const s = saleStrip(today);
  return s ? pick(s.href).map((l) => ({ ...l, label: `${l.label} ★` })) : [];
}
export const HEADER_MENUS: HeaderMenu[] = [
  {
    label: "Singles",
    // The card database itself (owner, 2026-12-25: Singles "should take you directly to like the database where you can like filter it").
    href: "/browse",
    columns: [
      { title: "Browse cards by", links: pick("/sets", "/domains", "/champions", "/cards") },
      { title: "Find a card", links: pick("/browse", "/price-guide", "/cards/all", "/gallery", "/graded") },
    ],
  },
  {
    label: "Sealed",
    href: "/sealed",
    columns: [
      { title: "Boxes & packs", links: pick("/sealed", "/singles") },
      { title: "Sets & pre-orders", links: pick("/sets/radiance", "/legacy-preorders", "/release-dates") },
      { title: "Opening product", links: pick("/tools/box-ev", "/tools/pull-tracker/radiance") },
    ],
  },
  // Guides and the blog back in the top bar (owner, 2026-12-17; they left it on 2026-11-13). One more dropdown, from 1440px.
  {
    label: "Guides",
    href: "/guides",
    columns: [
      { title: "Read", links: pick("/guides", "/blog") },
      { title: "Learn", links: pick("/learn", "/guides/riftbound-banlist-explained", "/keywords") },
    ],
  },
  {
    label: "Deals & market",
    href: "/tools/deal-finder",
    columns: [
      { title: "Market", links: pick("/market", "/movers", "/auctions") },
      // Fewer, clearer deal links (owner's UX review, 2026-11-24, P2 16: "reduce to four or five, with seasonal pages as one
      // highlighted item"): the Deal Finder, Rising and the sale page in season (saleStrip, the same date rule as the line under
      // the header). Best Basket and Demand stay in the full menu and the footer.
      { title: "Deals", links: [...pick("/tools/deal-finder", "/tools/rising"), ...seasonalPick()] },
      // The prize draw (owner, 2026-11-19): visible in the header while one runs, not only in the launcher.
      { title: "Win", links: pick("/giveaway") },
    ],
  },
];

// The footer's own grouping — 4 columns instead of NAV_GROUPS' 8-9. Same links,
// same hrefs (every one still reachable, still counted for internal linking),
// just re-bucketed by theme so the footer doesn't need a column per nav group.
// Built FROM NAV_GROUPS (not duplicated) so editing a link once still only
// means editing it once. NAV_GROUPS itself is untouched — the ⌘K launcher keeps
// its finer-grained grouping.
//
// COLUMN BALANCE is the thing to preserve when editing. The four columns are
// deliberately kept within roughly 8-15 links of each other; a column at twice
// its neighbours' height leaves a ragged block of whitespace under the other
// three. Links flagged `hideInFooter` (the secondary mini-games, whose /games
// hub is here; and the privacy policy and terms, which the
// footer's own link row carries) are dropped: the launcher is the complete
// index, the footer is a curated block.
const byTitle = Object.fromEntries(
  NAV_GROUPS.map((g) => [g.title, g.links.filter((l) => !l.hideInFooter)])
);

// The Miscellaneous NAV_GROUP has no footer column of its own — four columns is
// the footer's whole layout, and a fifth for one link would be worse than either
// of the alternatives. Its links are folded into Shop instead, which is also
// where /release-dates was already pinned when it lived under "Browse the
// database": without it Shop drops well below Learn & play, just over the 2x
// column-balance ceiling this file's own header comment guards. Reading the
// whole group (rather than naming the one link) means a future Miscellaneous
// entry lands somewhere real instead of silently vanishing from the footer.
const miscLinks = byTitle["Miscellaneous"] ?? [];

// "For stores" has no footer column of its own either, for the same reason
// Miscellaneous doesn't: four columns IS the footer's layout. It folds into
// Shop, which was the shortest column (9 links against 12/12/16) and is the
// one already about retailers — and the footer is where a business reader
// conventionally goes looking for the "for partners" link anyway.
const storeLinks = byTitle["For stores"] ?? [];

// The footer keeps the pages a buyer and a search engine most need (2026-11-19, core-update quality pass: about 63
// links on every page down to these). The full index stays in the header menu and /sitemap.
const FOOTER_KEEP = new Set([
  "/browse", "/price-guide", "/sets", "/cards", "/sealed", "/release-dates", "/events", "/market", "/movers", "/stores/tracked",
  "/decks", "/deck", "/watching", "/portfolio", "/alerts",
  "/tools/deal-finder", "/tools/best-basket", "/tools/box-ev", "/tools",
  "/games/pack-sim", "/riftle",
  "/learn", "/guides", "/blog", "/about", "/methodology", "/editorial-policy", "/how-we-pick-stores", "/contact",
]);
const keep = (l: NavGroupLink) => FOOTER_KEEP.has(l.href) || l.href === CARD_SHOP_FINDER.url;

const FOOTER_ALL: NavGroup[] = [
  {
    title: "Shop",
    links: [...(byTitle["Prices"] ?? []), ...miscLinks, ...storeLinks],
  },
  {
    title: "Cards, decks & collection",
    links: [...(byTitle["The card database"] ?? []), ...(byTitle["Decks"] ?? []), ...(byTitle["Your collection"] ?? [])],
  },
  // Games sit with the tools since 2026-09-25: the premium lineup took four
  // tools out of "Deals & value", which left that column at 8 links against
  // Learn's 17, past the 2x spread above. Moving the three footer games across
  // (the other seven are hideInFooter) rebalances to 10 / 13 / 11 / 14.
  {
    title: "Tools & games",
    links: [...(byTitle["Deals & value"] ?? []), ...(byTitle["Games"] ?? [])],
  },
  {
    title: "Learn & help",
    links: [
      ...(byTitle["Guides & News"] ?? []),
      ...(byTitle["Help"] ?? []),
      // Footer only, not NAV_GROUPS (2026-10-29, owner): the reciprocal link
      // agreed with The Card Shop Finder is one footer link, beside
      // "Community sites & tools", not a launcher or rail entry.
      { href: CARD_SHOP_FINDER.url, label: CARD_SHOP_FINDER.footerLabel, external: true, rel: CARD_SHOP_FINDER.rel },
    ],
  },
];

export const FOOTER_GROUPS: NavGroup[] = FOOTER_ALL.map((g) => ({ ...g, links: g.links.filter(keep) }));
