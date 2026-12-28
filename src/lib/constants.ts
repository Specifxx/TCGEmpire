// Shared domain knowledge for Riftbound cards: domains, rarities, types and
// card conditions, plus the colors used to render them throughout the UI.

// Retailer key for the TCGplayer price surfaced in the UK market (USD market price
// converted to GBP). It's a fallback reference only: excluded from the UK "from"
// price and hidden from the UK listing breakdown whenever a real GBP listing
// exists, so the cheapest figure shown reflects a genuinely buyable UK price.
// Defined here (client-safe) so both server pricing and client UI agree on the key.
export const TCGPLAYER_UK_RETAILER = "tcgplayer_uk";

// Retailer key for the Cardmarket price surfaced in the UK market. Cardmarket's
// public price-guide is EUR-denominated and we convert it to GBP, so — exactly like
// TCGplayer-UK — it's a converted reference: a marketplace "from" aggregate, not a
// single verified in-stock UK listing. It's therefore treated as a fallback too.
export const CARDMARKET_RETAILER = "cardmarket";
// The EU market's Cardmarket row. A SEPARATE retailer key from the UK one above
// because RetailerPrice is uniquely keyed on [cardId, retailer, condition,
// isFoil] with no country in the key — one key serving two markets would collide
// and silently keep whichever row was written last. Same reason eBay has
// ebay/ebay_us/ebay_uk and the marketplace has marketplace_*.
export const CARDMARKET_EU_RETAILER = "cardmarket_eu";

// Retailer key for CardTrader, the EU market's price source (lib/cardtrader.ts).
// UNLIKE the two above, this is NOT a converted fallback: each row is one real,
// in-stock listing from one identified EU seller, quoted in EUR, so it can carry
// the EU "from" price on its own the way a genuine Shopify store listing carries
// the UK's. Kept out of UK_FALLBACK_RETAILERS deliberately for that reason.
export const CARDTRADER_RETAILER = "cardtrader";

// Converted, non-buyable-as-shown UK price sources. These are EXCLUDED from the UK
// "from" price and HIDDEN from the UK listing breakdown whenever a genuine GBP
// listing exists, and only used as a fallback when none does. Real UK stores and
// eBay UK are never in this set. One source of truth shared by the importer
// (headline computation) and the UI (breakdown filtering).
// TCGPLAYER_UK_RETAILER left this list on 2026-10-02 (owner: "we need tcgplayer
// buyable rows for all regions apart from Australia") — see THE RULE below.
export const UK_FALLBACK_RETAILERS: readonly string[] = [CARDMARKET_RETAILER];

// Singapore mirrors the UK pattern: TCGplayer's USD market price converted to SGD is
// surfaced as a reference source, excluded from the SG "from" price whenever a real
// SGD listing (local store / eBay SG) exists.
export const TCGPLAYER_SG_RETAILER = "tcgplayer_sg";
// Empty since 2026-10-02: TCGplayer is a buyable row in Singapore (THE RULE).
export const SG_FALLBACK_RETAILERS: readonly string[] = [];

// AU also gets a TCGplayer (converted to AUD) row — NOT because AU lacks real
// stores (it has plenty), but so the Deal Finder's arbitrage tools can treat
// TCGplayer as a normal buy/sell source in every market, not just US/UK/SG. It
// mirrors the UK/SG fallback pattern exactly: excluded from the AU "from" price
// and the AU listing breakdown whenever real AU listings exist, so it can never
// undercut or clutter the main price comparison — it only ever surfaces via the
// Deal Finder, or as a last-resort fallback if a card has no real AU price at all.
export const TCGPLAYER_AU_RETAILER = "tcgplayer_au";
export const AU_FALLBACK_RETAILERS: readonly string[] = [TCGPLAYER_AU_RETAILER];

// Canada, same pattern as UK/SG/AU. It was the ONE tracked market with no
// TCGplayer row at all: refreshTcgplayerPrices() looped US/UK/SG/AU and simply
// omitted CA, so a Canadian visitor's card page had no CAD reference price and
// the Deal Finder could not use TCGplayer as a buy/sell source for Canada — even
// though CA is a full market everywhere else (its own eBay rotation, its own
// lowestPriceCentsCa column, its own FX rate).
//
// Fallback-only, like the others: a converted USD market price is a REFERENCE,
// not a Canadian retailer, so it must never be counted as a buyable store or
// undercut a real CAD listing. See computeMarket()'s FALLBACK filter.
export const TCGPLAYER_CA_RETAILER = "tcgplayer_ca";

// TCGplayer's US MARKET price, as its own reference row (2026-09-23).
//
// Until this date the single "tcgplayer" US row carried the market price and
// was ALSO the buyable TCGplayer row in the US comparison table — one number
// doing two jobs that want different numbers. Sampled live the day this split
// landed: across 200 English singles, the cheapest in-stock English Near-Mint
// listing sat below market price for 188 of them, median 25% below. So the US
// comparison table was quoting TCGplayer well above what a buyer actually pays
// there, while every other row beside it was a real current price.
//
// Now "tcgplayer" is the cheapest English NM listing of the matching printing
// (a buyable price, like every other store row), and THIS key carries the
// market price for the four consumers that want a stable aggregate rather than
// one seller's ask: the eBay value floor (price-import.ts tcgplayerUsValues),
// the Deal Finder's "worth more on TCGplayer" benchmark, Box EV, and the
// overseas "TCGplayer market price · reference" block. It is registered in
// US_FALLBACK_RETAILERS below, so it can never appear as a store row, set a
// "from" price, or count toward a store total.
export const TCGPLAYER_MARKET_RETAILER = "tcgplayer_market";
// Empty since 2026-10-02: TCGplayer is a buyable row in Canada (THE RULE).
export const CA_FALLBACK_RETAILERS: readonly string[] = [];
// The EU's TCGplayer row (2026-10-02): the same buyable US price, EUR-converted.
// Its own key for the reason CARDMARKET_EU_RETAILER has one: RetailerPrice is
// keyed without a country.
export const TCGPLAYER_EU_RETAILER = "tcgplayer_eu";

// eBay CA. For SINGLES this key is written by price-import.ts's US pass (CA rows
// are FX-derived from the US Browse results, not a separate ~1,400-card search —
// see the note at that write site); for SEALED (sealed-import.ts) it's a real,
// separate Browse search, since sealed is only ~30 product groups per market and
// a native search there is cheap. Defined here (constants.ts imports nothing) so
// both files can share the one key without creating an import cycle between them
// — price-import.ts already imports sealed-import.ts's importSealed().
export const EBAY_CA_RETAILER = "ebay_ca";

/** The line on TCGplayer's US$ row in Australia (owner, 2026-12-28), wherever that row is drawn. */
export const TCGPLAYER_AU_NOTE = "US$, ships to Australia, check shipping at checkout";

// ─────────────────────────────────────────────────────────────────────────────
// THE RULE: a converted reference price is never a row in the price comparison.
// ─────────────────────────────────────────────────────────────────────────────
// AMENDED 2026-10-02 for TCGplayer, by the owner: "we need tcgplayer buyable
// rows for all regions apart from Australia". TCGplayer ships internationally,
// so its UK, SG, CA and EU rows are now its BUYABLE US price (the cheapest
// English Near-Mint listing, else TCGplayer's market price, built from recent
// sales) converted to the local currency, and they are ordinary comparison
// rows: they count as a store and can set the "from" price. Australia is
// different — TCGplayer stays out of the AU comparison (AU_FALLBACK_RETAILERS)
// and is only drawn there as a US$ row (2026-12-28, below).
// Cardmarket is unchanged too. The text below is the original rule; read it
// for Cardmarket and Australia.
//
// TCGplayer is a US marketplace. Its AU/UK/SG/CA figures are its USD market
// price run through an FX rate — useful as a "what is this worth?" reference,
// but NOT a local listing: nobody can buy from "TCGplayer Australia", the price
// excludes international postage and duty, and showing it as a store would let
// it undercut the real AU stores we exist to compare. Cardmarket is the same
// shape for the UK.
//
// So they are excluded ENTIRELY — not deprioritised — from:
//   • the comparison rows and store count      (computeMarket, market-rows.ts)
//   • the QuickView price list                 (components/QuickView.tsx)
//   • the lowestPriceCents* columns            (price-import.ts)
// They survive only in the Deal Finder (arbitrage needs a sell-side reference)
// and in Cardmarket's labelled reference block.
//
// AMENDED 2026-12-28 FOR AUSTRALIA, by the owner: "Australian stores do see TCG
// Player, and it needs to be at the very, very top as well, because TCG Player
// does ship to Australia ... It should be in the price rows." So Australian
// visitors see ONE TCGplayer row, pinned right after eBay, on the card page, the
// sealed page, the Pokémon board and every quick view. It is DISPLAY ONLY: the
// price is TCGplayer's own US$ price, never converted, with TCGPLAYER_AU_NOTE
// beside it. Being another currency it is never the best price and never enters
// the ranking, the store count, savings, alerts, baskets, history or JSON-LD.
// The converted AUD row (AU_FALLBACK_RETAILERS) is still stored for the Deal
// Finder and still excluded from the comparison: isFallbackRetailer is unchanged.
//
// Use this union rather than hand-listing the per-market arrays. Three call
// sites did the latter and every one of them was missing a market by the time CA
// was added — a hand-listed subset silently readmits a reference price as a
// buyable store the moment a new market appears.
// The day predicted in this comment arrived on 2026-08-23: Cardmarket now writes
// a native-EUR row for the EU market (lib/cardmarket.ts) automatically, on
// every price-refresh run — registering the key here BEFORE that shipped is
// the point — or the very first run would have let a marketplace aggregate
// set lowestPriceCentsEu and outrank real EU stores.
export const EU_FALLBACK_RETAILERS: readonly string[] = [CARDMARKET_EU_RETAILER];
// The US has a real, buyable TCGplayer row ("tcgplayer"), so its only reference
// row is the separate market-price key — see TCGPLAYER_MARKET_RETAILER.
export const US_FALLBACK_RETAILERS: readonly string[] = [TCGPLAYER_MARKET_RETAILER];
export const ALL_FALLBACK_RETAILERS: readonly string[] = [
  ...AU_FALLBACK_RETAILERS,
  ...UK_FALLBACK_RETAILERS,
  ...SG_FALLBACK_RETAILERS,
  ...CA_FALLBACK_RETAILERS,
  ...EU_FALLBACK_RETAILERS,
  ...US_FALLBACK_RETAILERS,
];

/** True when `retailer` is a converted reference price, not a buyable store. */
export function isFallbackRetailer(retailer: string): boolean {
  return ALL_FALLBACK_RETAILERS.includes(retailer);
}

/**
 * Which Cardmarket retailer key carries THIS market's reference price, or null
 * for the four markets Cardmarket does not price at all.
 *
 * One line, shared by the card page and the QuickView popup, for the reason
 * lib/tcg-reference.ts exists: the TCGplayer equivalent of this decision was
 * hand-inlined at two call sites and the second copy was wrong for two whole
 * markets. The keys differ per market (RetailerPrice is keyed without a
 * country — see CARDMARKET_EU_RETAILER above), so this is exactly the kind of
 * detail a second copy gets subtly wrong.
 */
export function cardmarketRetailerFor(country: string): string | null {
  if (country === "UK") return CARDMARKET_RETAILER;
  if (country === "EU") return CARDMARKET_EU_RETAILER;
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Reference/aggregate price sources, for MONITORING and DIRECTORY visibility only.
// ─────────────────────────────────────────────────────────────────────────────
// Deliberately NOT in lib/retailers.ts's RETAILER_LIST. That registry drives two
// things a marketplace aggregate must never enter: the generic Shopify/WooCommerce
// scrape loop in price-import.ts (which would try to fetch a real store's
// products.json from Cardmarket's `base`, exactly the direct-scrape approach
// lib/cardmarket.ts's header says this integration must NOT do — it reads only
// the public data dump) and lib/store-pages.ts's STORE_PAGES (a store page with
// "collections"/shipping-policy chrome for something that isn't a discrete shop).
// See store-pages.ts's own note on why RETAILER_LIST must stay real-stores-only.
//
// Before this existed, that same real design decision produced an unintended
// side effect: Cardmarket was invisible everywhere a human looks for "is this
// working" — the admin store-health monitor and the public stores directory —
// so the 2026-09-06 matching-bug regression (0 rows written for days) had no
// dashboard signal at all. This list is the fix for THAT gap, read by
// lib/store-health.ts (folded into its registry so a future zero-row regression
// alerts like any other store) and app/stores/tracked/page.tsx (a clearly
// labelled, separate section — never merged into the real-store count/grid).
export interface ReferenceSource {
  key: string;
  name: string;
  country: string; // the market this row is written for (RetailerPrice.country)
  description: string;
}
export const REFERENCE_SOURCES: readonly ReferenceSource[] = [
  {
    key: CARDMARKET_RETAILER,
    name: "Cardmarket",
    country: "UK",
    description: "Europe's largest card marketplace — lowest listed price, converted to GBP",
  },
  {
    key: CARDMARKET_EU_RETAILER,
    name: "Cardmarket",
    country: "EU",
    description: "Europe's largest card marketplace — lowest listed price, native EUR",
  },
];

export type DomainKey =
  | "Fury"
  | "Calm"
  | "Mind"
  | "Body"
  | "Chaos"
  | "Order"
  | "Colorless";

export interface DomainInfo {
  key: DomainKey;
  label: string;
  // Primary + secondary colors used for generated card art gradients.
  color: string;
  color2: string;
  text: string;
}

export const DOMAINS: Record<DomainKey, DomainInfo> = {
  Fury: { key: "Fury", label: "Fury", color: "#e5484d", color2: "#7a1f23", text: "#ffd9d9" },
  Calm: { key: "Calm", label: "Calm", color: "#30a46c", color2: "#10341f", text: "#d4f7e4" },
  Mind: { key: "Mind", label: "Mind", color: "#3b82f6", color2: "#16275c", text: "#d8e6ff" },
  Body: { key: "Body", label: "Body", color: "#f5a524", color2: "#5e3c08", text: "#ffeccd" },
  Chaos: { key: "Chaos", label: "Chaos", color: "#a855f7", color2: "#3b1063", text: "#eddbff" },
  Order: { key: "Order", label: "Order", color: "#cbd5e1", color2: "#4b5563", text: "#f8fafc" },
  Colorless: { key: "Colorless", label: "Colorless", color: "#8b8f9a", color2: "#2c3038", text: "#e8eaee" },
};

export const DOMAIN_KEYS = Object.keys(DOMAINS) as DomainKey[];

export const CARD_TYPES = [
  "Unit",
  "Spell",
  "Gear",
  "Rune",
  "Battlefield",
  "Legend",
] as const;
export type CardType = (typeof CARD_TYPES)[number];

// Riftbound sets. `comingSoon` = the set isn't officially ON SALE yet (singles
// aren't buyable in stores) — this keeps it out of the sitemap's fresh-content
// signal, movers, box-EV, pack-sim etc. It does NOT mean the set has no Card
// rows: the official-gallery pipeline (scripts/import-set-cards.ts) imports real,
// unpriced Card rows through spoiler season, well before release day — see
// /sets/<slug>'s own comingSoon-but-revealed branch. `sealedAvailable` = sealed
// products (booster boxes/packs) are already buyable and listed on /sealed even
// while the singles are still pending — Vendetta is exactly this state.
// `totalCards` = the official main-set card count once Riot confirms it — lets
// the set page state "all N cards revealed" precisely instead of just "revealed
// so far", and lets setFromTotal()-style price-import matching recognise the set
// from a bare "NNN/total" collector number. `slug` is the SEO landing-page path
// (/sets/<slug>). `recentlyReleased` = purely cosmetic "New" badge for a set that
// just went on sale (short-lived; drop it once the badge has run its course).
// `releasedOn` = the day the set's singles started trading (ISO yyyy-mm-dd).
//
// Its ONE job is to give a launch set first claim on the scarce eBay Browse
// quota, for PRICE_PRIORITY_WINDOW_DAYS and then never again. Deliberately a
// DATE rather than a boolean:
//
//   • It expires by itself. A boolean would sit there earning a permanent head
//     start long after the set stopped being new, because clearing it is exactly
//     the kind of chore nobody remembers — and the cost of forgetting is silent
//     (some other set's cards quietly go unpriced).
//   • It is a fact about the set, not a preference, so the next launch just
//     records its date and inherits the behaviour with no code change.
//
// Deliberately NOT a reuse of `recentlyReleased`, which is documented above as
// purely cosmetic (a "New" badge). Removing that badge must not silently
// reorder the price importer, and prioritising a set for pricing must not force
// a badge onto it. Two decisions, two fields.
//
// Why any of this is needed: refreshEbayMarkets orders cards by search demand,
// and a just-imported card has no demand recorded yet — zero searches, zero
// views, no price — so it sorts LAST, exactly when its price is most wanted. The
// quota cannot cover every market × every card daily, so the tail is what gets
// dropped.
export interface SetInfo {
  code: string;
  name: string;
  slug: string;
  comingSoon?: boolean;
  sealedAvailable?: boolean;
  totalCards?: number;
  /**
   * Riot's ANNOUNCED card count, for a set whose printed `totalCards` run differed
   * from it (Radiance: "180 cards (66 Showcase)" against a printed x/167) or is not
   * known yet. It is the denominator a reader checks a reveal
   * count against — /sets/<slug>'s pre-release title ("N of 180 So Far") and
   * the hub's "N of 180 revealed" counter both read it, so they cannot
   * disagree. Never used for price-import matching; that is `totalCards`.
   */
  announcedCards?: number;
  recentlyReleased?: boolean;
  /**
   * The day an UNRELEASED set started being shown as the newest set (ISO
   * yyyy-mm-dd): its full card list is out, so the homepage tile and the sets
   * index say "New" instead of "Coming soon" (2026-10-12, owner: "radiance is now
   * new and not coming soon"). DISPLAY ONLY, read through showsAsNew(). Every
   * behaviour keeps reading `comingSoon` and `releasedOn`: pre-order labels,
   * release alerts, the countdown, eBay quota priority and the release-day email
   * all still change on the street date. Drop it with `recentlyReleased` once the
   * badge has run its course.
   */
  newFrom?: string;
  releasedOn?: string;
  /**
   * TRUE when `code` is OUR guess, not a code Riot has published.
   *
   * The code still has to be something — it is the join key for every card, price
   * and sealed row — but a guess must not be SHOWN to a reader as though it were
   * official, which is what /sets/<slug>'s code badge was doing for Radiance.
   * Set it alongside the guess, delete it when the real code is confirmed.
   */
  codeProvisional?: boolean;
  /**
   * TRUE only for a set whose /sets/<slug> page has a real, populated content
   * hub (confirmed facts, legends, products, FAQ — see src/lib/sets/<slug>.ts
   * and the RadianceHub-style component that renders it) even while it still
   * has zero imported cards.
   *
   * This is the guard that lets /sets/[set]'s generateMetadata index a
   * pre-release set page: the default rule is noindex whenever cardCount is
   * 0, because an empty stub is thin content. A set with this flag set and a
   * real hub is not thin, so it flips back to indexable — but every OTHER
   * comingSoon set with no hub built yet (a future Legacy, The Reckoning...)
   * keeps the default noindex until it earns the same flag the same way
   * Radiance did: build the hub first, then flip this.
   */
  hubReady?: boolean;
  /**
   * ISO date the set's first official previews land (Legacy: 13 Dec 2026,
   * Convergence Fest). A hubReady set before this day has a hub but no cards,
   * so its /sets/<slug>/gallery would be an empty, noindexed page: the nav, the
   * homepage tile and the other galleries link the hub instead until then
   * (hasSetGallery). Unset means "no wait" (Radiance never needed it).
   */
  previewFrom?: string;
}
export const SETS: SetInfo[] = [
  { code: "OGN", name: "Origins", slug: "origins" },
  { code: "OGS", name: "Origins: Proving Grounds", slug: "proving-grounds" },
  { code: "SFD", name: "Spirit Forged", slug: "spiritforged" },
  { code: "UNL", name: "Unleashed", slug: "unleashed" },
  // Singles started trading (Pre-Rift launch events + early marketplace listings)
  // a few days ahead of the 31 Jul 2026 official street date — treated as released.
  // recentlyReleased dropped 2026-09-30: two months on sale, and the homepage's
  // "New" badge belongs to Radiance's preview now.
  { code: "VEN", name: "Vendetta", slug: "vendetta", totalCards: 166, releasedOn: "2026-07-31" },
  // Set 5, announced in Riot's 4 Aug 2026 product rundown (written up in
  // /blog/riftbound-2027-set-roadmap): 23 Oct 2026. comingSoon with no
  // sealedAvailable, so it renders as a disabled "Coming soon" tile on the homepage
  // and under "Upcoming & unreleased" on /sets, and is excluded from the eBay quota,
  // the box-EV calculator, movers and the pack game until cards actually import.
  //
  // "RAD" IS RIOT'S CODE. It was a placeholder guess until 12 Sep 2026, when it
  // was checked against Riot's own products-and-sets rundown, which lists
  // "3-Letter Code: RAD" (alongside LGC for Legacy and REC for The Reckoning).
  // codeProvisional is therefore gone: the /sets/radiance badge may show it.
  {
    code: "RAD",
    name: "Radiance",
    slug: "radiance",
    // 167, NOT the 180 Riot announced. `totalCards` is the BASE NUMBERED RUN
    // everywhere else in this list — Vendetta's 166 is the number printed on its
    // cards as "x/166" — and the first real Radiance card to surface, the Neeko
    // spoiler (prisma/manual-cards.json), is printed "RAD - 167/167 - EN". A
    // printed denominator beats an announcement: Riot's "180 cards (66 Showcase)"
    // is a marketing total, and 167 base + Showcase printings numbered above it
    // is the same shape every previous set shipped in. lib/price-import.ts's
    // setFromTotal() was updated in the same pass and is the thing that breaks
    // loudly if this is wrong — a listing's "x/167" has to route to RAD or it
    // gets priced as an Origins card.
    totalCards: 167,
    announcedCards: 180,
    // RELEASED 23 Oct 2026 (owner, the evening of 22 Oct UTC, already release
    // morning in Australia: "Radiance is out now … nothing is coming soon
    // anymore"). comingSoon and newFrom are gone, so every pre-order label,
    // countdown and "Upcoming" listing drops it; recentlyReleased keeps the "New"
    // badge for the launch weeks. Release moments are judged from the start of
    // the street date in Australia (streetDateStartMs), so it reads as out here
    // from midnight AEDT, not from midnight UTC eleven hours later.
    recentlyReleased: true,
    releasedOn: "2026-10-23",
    hubReady: true,
  },
  // Set 6, from the same Riot rundown (lib/release-calendar.ts carries the
  // sourced facts: 29 Jan 2027, 239 cards plus 93 Showcase, the first set built
  // for draft, one Common slot becoming a Legend-or-Battlefield slot). Added
  // 2026-10-25 (owner, two days after Radiance shipped: "we need to create a
  // coming soon for Legacy … just in advance"), so it renders exactly as
  // Radiance did before its preview season: a disabled "Coming soon" tile in the
  // homepage's "By set" grid, a chip under "Upcoming & unreleased" on /sets, the
  // /release-dates countdown, and /legacy-preorders.
  //
  // "LGC" IS RIOT'S CODE, from the same rundown that confirmed RAD (see the RAD
  // comment above), so no codeProvisional.
  //
  // totalCards since 2026-12-22: the PRINTED denominator is known. Eleven cards
  // have been shown and every one reads x/239 (Wanderer's Seal 239/239, the
  // overnumbered Singed 252/239), so setFromTotal() in lib/price-import.ts and
  // lib/tcgplayer.ts routes an "x/239" listing here too.
  //
  // Deliberately NOT set: newFrom / sealedAvailable — nothing is out yet.
  // (Sealed PRE-ORDERS are already listed; they go to /legacy-preorders, not
  // /sealed.)
  //
  // hubReady since 2026-11-01: /sets/legacy has its sourced hub
  // (lib/sets/legacy.ts, components/sets/LegacyHub.tsx), so it is indexable
  // with zero cards, the way /sets/radiance was through its preview season.
  {
    code: "LGC",
    name: "Legacy",
    slug: "legacy",
    comingSoon: true,
    totalCards: 239,
    // Riot's "239 (93 Showcase)": the numbered run, with the 93 on top of it
    // (lib/sets/legacy.ts). The same number as totalCards, unlike Radiance's 180.
    announcedCards: 239,
    releasedOn: "2027-01-29",
    hubReady: true,
    previewFrom: "2026-12-13",
  },
  // Set 7, The Reckoning (2026-11-05): Riot's calendar row (lib/release-calendar.ts)
  // dates it 30 April 2027 and its products-and-sets rundown publishes the code
  // REC (see the RAD note above), so the code is not a guess. In SETS this early
  // so the automatic pre-order page (/preorders/the-reckoning, app/preorders/
  // [slug]) and the sealed importer's set mapping exist before the first store
  // lists it, not after: the new-set check in lib/ops/checks.ts (data:new-set)
  // flags any TCGplayer set this list lacks. No totalCards (Riot's 264 is an
  // "around" figure, Showcase included) and no hub yet, so /sets/the-reckoning
  // stays noindex until it earns hubReady the way Legacy did.
  {
    code: "REC",
    name: "The Reckoning",
    slug: "the-reckoning",
    comingSoon: true,
    // Riot's "264 (67 Showcase)": the numbered run, the 67 on top of it, like Legacy's 239. Never used for price matching.
    announcedCards: 264,
    releasedOn: "2027-04-30",
    // hubReady since 2026-11-24: /sets/the-reckoning has its sourced hub (lib/sets/reckoning.ts,
    // components/sets/ReckoningHub.tsx). No previewFrom: Riot has not dated the preview season.
    hubReady: true,
  },
];

/**
 * The moment a street date BEGINS for this site: midnight on that date in
 * eastern Australia (AEDT, UTC+11), the first market we cover to reach any
 * given date. Riot publishes days, not hours (release-calendar.ts), and a set
 * whose release day has started for our biggest market is out. Every "has this
 * set released?" check reads this, never `${date}T00:00:00Z`, which made
 * Radiance read as unreleased until 11:00 on release morning in Sydney.
 * (2026-10-22, DECISIONS.md "Radiance is released".)
 */
export function streetDateStartMs(isoDate: string | null | undefined): number {
  if (!isoDate) return NaN;
  return Date.parse(`${isoDate}T00:00:00+11:00`);
}

// How long after release a set keeps first claim on the eBay quota. Two months:
// long enough to cover the window where a new set's prices move daily and the
// searches arrive before our own demand data does, short enough that it is over
// well before the next set lands.
export const PRICE_PRIORITY_WINDOW_DAYS = 60;

/**
 * Set codes that currently get first claim on the eBay refresh quota.
 *
 * A FUNCTION, not a constant, on purpose: a module-level constant is evaluated
 * once at import and would freeze the answer for the lifetime of a process, so a
 * long-running server would keep prioritising a set for as long as it stayed up.
 * Taking `now` also makes the expiry testable without waiting two months.
 *
 * Returns [] once every set's window has passed — which is the steady state, and
 * restores plain popularity-then-value ordering with no code change.
 *
 * The window is CLOSED AT BOTH ENDS. A set whose release date is still in the
 * future has not released, so it gets nothing: announced-but-unshipped sets now
 * carry a real `releasedOn` (Radiance, 23 Oct 2026), and a one-sided "released >=
 * cutoff" test would have handed the quota to a set with zero cards in the
 * database for months before its street date. Both ends being dated means the
 * window opens and closes entirely on its own.
 */
export function pricePrioritySetCodes(now: Date = new Date()): string[] {
  const at = now.getTime();
  const cutoff = at - PRICE_PRIORITY_WINDOW_DAYS * 86_400_000;
  return SETS.filter((s) => {
    if (!s.releasedOn) return false;
    const released = streetDateStartMs(s.releasedOn);
    // An unparseable date must not silently grant a permanent head start.
    if (Number.isNaN(released)) return false;
    return released >= cutoff && released <= at;
  }).map((s) => s.code);
}
/**
 * The most recently RELEASED set — latest `releasedOn` that is not in the future.
 *
 * Exists so a surface can point at "the current set" without naming one. The
 * homepage used to hard-code Vendetta (a launch band, plus a link to its card
 * gallery); the band is gone, and the gallery link stays but follows whichever
 * set is current, so it moves to Radiance on 23 Oct 2026 with no edit.
 *
 * Takes `now` for the same reason pricePrioritySetCodes() does: a module-level
 * constant would freeze the answer for the lifetime of the process, and it makes
 * the rollover testable without waiting for the date.
 */
export function newestReleasedSet(now: Date = new Date()): SetInfo | undefined {
  const at = now.getTime();
  return SETS.filter((s) => {
    if (!s.releasedOn) return false;
    const released = streetDateStartMs(s.releasedOn);
    return !Number.isNaN(released) && released <= at;
  }).sort((a, b) => (a.releasedOn! < b.releasedOn! ? 1 : -1))[0];
}

/**
 * Does this set wear the "New" badge? A just-released set (`recentlyReleased`), or
 * an unreleased one whose `newFrom` day has come. Badge only: see `newFrom`.
 */
export function showsAsNew(s: SetInfo, now: Date = new Date()): boolean {
  if (s.recentlyReleased) return true;
  if (!s.newFrom) return false;
  const from = Date.parse(`${s.newFrom}T00:00:00Z`);
  return !Number.isNaN(from) && from <= now.getTime();
}

export const setBySlug = (slug: string): SetInfo | undefined => SETS.find((s) => s.slug === slug);
export const setByCode = (code: string): SetInfo | undefined => SETS.find((s) => s.code === code);

/**
 * The next set that hasn't released yet — symmetric with newestReleasedSet()
 * above. Lets a surface (the homepage's release-hype card) point at "the next
 * set" without naming one, so it rolls from Radiance to Legacy on its own once
 * Radiance ships, with no code change.
 *
 * Prefers the earliest dated `comingSoon` entry; an undated one (announced but
 * no release date yet) sorts after any dated entry, since "no date" is further
 * from certain than "has a date, just further out."
 */
export function nextUpcomingSet(now: Date = new Date()): SetInfo | undefined {
  const at = now.getTime();
  return SETS.filter((s) => {
    if (!s.comingSoon) return false;
    if (!s.releasedOn) return true;
    const released = streetDateStartMs(s.releasedOn);
    return Number.isNaN(released) || released > at;
  }).sort((a, b) => {
    if (!a.releasedOn && !b.releasedOn) return 0;
    if (!a.releasedOn) return 1;
    if (!b.releasedOn) return -1;
    return a.releasedOn < b.releasedOn ? -1 : 1;
  })[0];
}

/**
 * Are this set's SINGLES on sale? Released, or a pre-order set whose "New" day
 * has passed: Riot's gallery has the full list and stores are already pricing
 * singles (Radiance from 12 Oct 2026; 149 of its cards were priced in the US on
 * 16 Oct). Card-price surfaces read this; sealed pre-order labels keep reading
 * isPreorderSetCode(), because boxes still ship on release day. Vendetta's
 * singles traded early the same way ("treated as released", SETS above).
 */
export function singlesLive(s: SetInfo, now: Date = new Date()): boolean {
  return !s.comingSoon || showsAsNew(s, now);
}

/**
 * The set the site LEADS with: the upcoming set once its "New" window has opened
 * (`newFrom` — Riot's gallery has the full list and singles are trading), else
 * the newest released one. Radiance from 12 Oct 2026; on 23 Oct it is the newest
 * released set anyway, so the answer does not change on release day, and it
 * moves to the next set on that set's own `newFrom`. Surfaces that sell a set's
 * chase cards (the homepage's eBay Picks and chase tab) read this, not
 * newestReleasedSet(), so they stop selling last set's cards the week a new one
 * arrives (owner, 2026-10-17: "everything needs to be tailored for Radiance now").
 */
export function featuredSet(now: Date = new Date()): SetInfo | undefined {
  const next = nextUpcomingSet(now);
  if (next && showsAsNew(next, now)) return next;
  return newestReleasedSet(now);
}

/**
 * Has this set code NOT shipped yet? — i.e. anything a store sells for it today is
 * a PRE-ORDER, not stock it can post you.
 *
 * Date-driven like every other helper here, so it needs no edit on release day:
 * Radiance stops being a pre-order set the moment 23 Oct 2026 passes, and its
 * listings graduate into the normal sealed pages on their own.
 *
 * An unknown code reads as released. That is the safe default: the only thing
 * this flag suppresses is a "pre-order" label and separate treatment, so guessing
 * "released" for a code we don't recognise shows a real listing plainly rather
 * than hiding it behind a badge that might be wrong.
 */
export function isPreorderSetCode(code: string | null | undefined, now: Date = new Date()): boolean {
  if (!code) return false;
  const set = setByCode(code);
  if (!set?.comingSoon) return false;
  if (!set.releasedOn) return true; // announced, no date — still unreleased
  const released = streetDateStartMs(set.releasedOn);
  return Number.isNaN(released) || released > now.getTime();
}

// How long after release a set still counts as "current" for isCurrentSetCode.
// Six weeks and a bit: the stretch where a new set's singles are what people
// are actively hunting, well inside PRICE_PRIORITY_WINDOW_DAYS.
export const CURRENT_SET_WINDOW_DAYS = 45;

/**
 * Is this set the one people are buying into right now — not yet released, or
 * released within the last CURRENT_SET_WINDOW_DAYS? (2026-09-26, "Pushing eBay
 * clicks" in DECISIONS.md.) Gates the per-card eBay searches under a small
 * article gallery: for a spoiler post's handful of new cards, a reader wants to
 * know where each one can be found; for a gallery of older cards the card page's
 * own comparison is the better next step.
 *
 * Date-driven and set-agnostic, like isPreorderSetCode above: an unknown code,
 * or a set with no release date that is not a pre-order, is not current.
 */
export function isCurrentSetCode(code: string | null | undefined, now: Date = new Date()): boolean {
  if (!code) return false;
  if (isPreorderSetCode(code, now)) return true;
  const releasedOn = setByCode(code)?.releasedOn;
  if (!releasedOn) return false;
  const released = streetDateStartMs(releasedOn);
  if (Number.isNaN(released)) return false;
  const at = now.getTime();
  return released <= at && at - released <= CURRENT_SET_WINDOW_DAYS * 86_400_000;
}

/**
 * Does /sets/<slug> have something worth linking to? Every released set does; a
 * comingSoon set only once it carries `hubReady` (a real content hub, indexable
 * with zero cards — see the flag's own comment).
 *
 * The card page used `!comingSoon` for this, which predates hubReady: every
 * revealed Radiance card linked its breadcrumb, "View all" and gallery link to
 * /browse, and dropped the set crumb from its BreadcrumbList, while
 * /sets/radiance was an indexable hub owning "riftbound radiance card list".
 * A future set with no hub yet still falls back, as before.
 */
export function hasSetHub(s: SetInfo): boolean {
  return !s.comingSoon || !!s.hubReady;
}

/**
 * Does this set have a card gallery worth linking? A set hub, and for an
 * unreleased set, its preview season has begun (previewFrom). Before that the
 * gallery is empty, so surfaces that would link it link /sets/<slug> instead.
 */
export function hasSetGallery(s: SetInfo, now: Date = new Date()): boolean {
  if (!hasSetHub(s)) return false;
  if (!s.comingSoon || !s.previewFrom) return true;
  const from = Date.parse(`${s.previewFrom}T00:00:00Z`);
  return Number.isNaN(from) || from <= now.getTime();
}

export interface RarityInfo {
  key: string;
  label: string;
  color: string;
}

export const RARITIES: Record<string, RarityInfo> = {
  Common: { key: "Common", label: "Common", color: "#9aa0aa" },
  Uncommon: { key: "Uncommon", label: "Uncommon", color: "#30a46c" },
  Rare: { key: "Rare", label: "Rare", color: "#3b82f6" },
  Epic: { key: "Epic", label: "Epic", color: "#a855f7" },
  Showcase: { key: "Showcase", label: "Showcase", color: "#f5a524" },
};

export const RARITY_KEYS = Object.keys(RARITIES);

export interface ConditionInfo {
  key: string;
  label: string;
  full: string;
  color: string;
}

// Card grading scale used across TCG marketplaces.
export const CONDITIONS: Record<string, ConditionInfo> = {
  NM: { key: "NM", label: "NM", full: "Near Mint", color: "#30a46c" },
  LP: { key: "LP", label: "LP", full: "Lightly Played", color: "#86b300" },
  MP: { key: "MP", label: "MP", full: "Moderately Played", color: "#f5a524" },
  HP: { key: "HP", label: "HP", full: "Heavily Played", color: "#f5793b" },
  DMG: { key: "DMG", label: "DMG", full: "Damaged", color: "#e5484d" },
};

export const CONDITION_KEYS = Object.keys(CONDITIONS);

// Relative value multipliers applied to a card's reference price per condition.
export const CONDITION_MULTIPLIER: Record<string, number> = {
  NM: 1.0,
  LP: 0.85,
  MP: 0.7,
  HP: 0.55,
  DMG: 0.4,
};

// Normalise a RAW condition string from any of the four writers into one of our
// five grades, or null when it genuinely can't be told. Four incompatible source
// vocabularies feed RetailerPrice.condition (see prisma/schema.prisma) with no
// mapping between them today:
//   • Shopify stores — the store's own variant title verbatim ("Near Mint", "NM",
//     "Lightly Played", or a non-condition title like "Default Title")
//   • eBay Browse API — eBay's OWN condition vocabulary ("New", "Used", "Brand
//     New", "Very Good", "Good", "Acceptable" — not a TCG grading scale at all)
//   • TCGplayer — always the literal string "NM", stamped onto an algorithmic
//     ALL-CONDITION market price (see the note at price-import.ts's TCGplayer import)
//   • Cardmarket — same shape, always "NM" over a converted low price
//
// price-import.ts's private conditionRank() solves a DIFFERENT problem — picking
// the best-condition Shopify variant to price — and its `return 0` default quietly
// treats anything unrecognised as Near Mint. That default is fine for its actual
// job (Shopify variant titles are rarely enigmatic) but would be actively wrong
// applied to eBay's condition vocabulary: an eBay "Used" listing is not NM, and
// mapping it there is worse than showing nothing. This function is stricter —
// eBay's non-TCG conditions map explicitly, and anything neither writer's shape
// matches returns null rather than guessing.
export function normaliseCondition(raw: string | null | undefined): keyof typeof CONDITIONS | null {
  const t = (raw ?? "").trim().toLowerCase();
  if (!t || t === "default title") return null;
  // TCG-grading-scale phrasing (Shopify variant titles, and our own labels).
  if (/near\s*mint|\bnm\b|\bmint\b/.test(t)) return "NM";
  if (/light(ly)?\s*play|\blp\b/.test(t)) return "LP";
  if (/moderate(ly)?\s*play|\bmp\b/.test(t)) return "MP";
  if (/heav(ily)?\s*play|\bhp\b/.test(t)) return "HP";
  if (/damaged|\bdmg\b|\bdamage\b/.test(t)) return "DMG";
  // eBay's raw-card condition vocabulary is its OWN 4-tier scale for the trading
  // cards category — "Near Mint or Better / Excellent / Very Good / Poor" — not a
  // TCG grading scale and not the generic New/Used item condition. Mapped by
  // relative rank onto our 5-tier scale (best → worst), since guessing a mapping
  // for anything eBay actually returns is worse than getting the order wrong.
  // Checked AFTER the TCG-scale patterns above but deliberately BEFORE any bare
  // "poor" could be mistaken for the TCG-tradition "poor = damaged" — eBay's own
  // "Poor" means the worst of ITS four tiers, not a synonym for actually damaged:
  if (/near\s*mint\s*or\s*better/.test(t)) return "NM";
  if (/^excellent$/.test(t)) return "LP";
  if (/very\s*good/.test(t)) return "MP";
  if (/^poor$/.test(t)) return "HP";
  // Generic eBay item-condition strings (used outside the raw-card scale, e.g.
  // sealed product listings): "New"/"Brand New" is the closest real equivalent of
  // Near Mint for an unopened item.
  if (/^(brand\s*new|new(\s+other)?)$/.test(t)) return "NM";
  return null;
}

export function domainInfo(key: string): DomainInfo {
  return DOMAINS[(key as DomainKey)] ?? DOMAINS.Colorless;
}

// Normalise the lowercase faction/rarity strings from the RiftScribe API to the
// capitalised keys used across the app (e.g. "colorless" -> "Colorless").
export function titleCase(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

// ULTIMATE is a chase TIER above over-numbered, not a base rarity: it is kept
// out of RARITIES / RARITY_KEYS on purpose, because those drive the rarity
// filter (a database column), the /cards/rarity/* facet pages and the importer's
// accepted values, and the stored rarity of an Ultimate print stays "Showcase"
// (chasePrintRarity). It is a DISPLAYED rarity — see displayRarity().
export const ULTIMATE_RARITY: RarityInfo = { key: "Ultimate", label: "Ultimate", color: "#ef4444" };

export function rarityInfo(key: string): RarityInfo {
  if (key === ULTIMATE_RARITY.key) return ULTIMATE_RARITY;
  return RARITIES[key] ?? RARITIES.Common;
}

/** The rarity to SHOW for a card: its stored rarity, except an Ultimate print. */
export function displayRarity(c: { setCode: string; collectorNumber: string; rarity: string }): string {
  return isUltimate(c.setCode, c.collectorNumber) ? ULTIMATE_RARITY.key : c.rarity;
}

// ─────────────────────────────────────────────────────────────────────────────
// A CHASE PRINT DOES NOT SIT IN A BASE RARITY TIER.
// ─────────────────────────────────────────────────────────────────────────────
// Reported live: filtering /browse by "Rare" returned a wall of A$165–172
// Vendetta chase cards — Ambessa 196/166, Swain 173/166, Draven 172/166, Leona
// 184/166. The filter was correct; the DATA said those cards were Rare. The
// official Vendetta gallery labels an overnumbered print by the rarity of the
// card it re-prints, so `import-set-cards.ts` faithfully stored "Rare", and they
// sorted to the top of the Rare filter because they are the most expensive
// things in it.
//
// This is the same bug alt-arts had. scripts/fix-altart-rarity.ts already
// reclassifies those to Showcase precisely so they stop "cluttering that rarity
// filter with the base art" — overnumbered and Signature prints were simply
// never included in it.
//
// The rule: a print that is a SPECIAL TREATMENT of another card belongs in
// Showcase, not in the tier of the card it re-prints. Someone filtering "Rare"
// wants the rare cards of the base set.
//
// PROMOS ARE DELIBERATELY EXCLUDED and keep their base rarity — that is the
// existing convention (they carry their own PROMO badge and their own filter),
// and it is not this change's business to alter it.
//
// Crystal Rose (VEN SP1–SP6) is also untouched: its collector numbers are not
// numeric-over-total, so isOvernumbered() is false for them by construction and
// they keep their genuine Epic tier alongside their own Crystal Rose badge.
export function chasePrintRarity(c: {
  collectorNumber: string;
  variant?: string | null;
  isPromo?: boolean;
  rarity: string;
}): string {
  if (c.isPromo) return c.rarity;
  if (c.variant != null) return "Showcase"; // alt-art (already enforced elsewhere)
  if (isSignature(c.collectorNumber)) return "Showcase";
  if (isOvernumbered(c.collectorNumber)) return "Showcase";
  return c.rarity;
}

// Signature = a "*" in the collector number (e.g. 223*/221). Takes precedence
// over the plain overnumbered badge.
export function isSignature(collectorNumber: string): boolean {
  return collectorNumber.includes("*");
}

// Overnumbered = collector number beyond the set's base count (e.g. 238/219),
// EXCLUDING signatures (those show the Signature badge instead).
export function isOvernumbered(collectorNumber: string): boolean {
  if (collectorNumber.includes("*")) return false;
  const m = collectorNumber.match(/^(\d+)[a-z]?\/(\d+)/i);
  return m ? parseInt(m[1], 10) > parseInt(m[2], 10) : false;
}

// ULTIMATE = a set's single Ultimate-rarity card: a chase tier ABOVE the
// over-numbered prints, pulled at the same odds as a Signature (site owner,
// 2026-09-24: "Baron Nashor overnumbered is actually ultimate rarity and has
// the same odds as a signature card"). Its number is an ordinary over-number
// (238/219), so nothing in the collector number distinguishes it — hence an
// explicit list, keyed by set code and the number before the slash.
// Radiance's is Packed Amphitheater, a Battlefield, 184/167 (site owner,
// 2026-10-07; riftbound.gg, 3 October: "the second Ultimate Rare card in
// Riftbound", shown at the Radiance Creator Summit). Its stored rarity stays
// "Showcase" like Baron's. Riot's gallery files it as Showcase too.
export const ULTIMATE_PRINTS: Record<string, readonly string[]> = {
  UNL: ["238"], // Baron Nashor, 238/219
  RAD: ["184"], // Packed Amphitheater, 184/167 (not the base 164/167)
};

export function isUltimate(setCode: string, collectorNumber: string): boolean {
  const n = collectorNumber.split("/")[0]?.trim().toLowerCase();
  return !!n && (ULTIMATE_PRINTS[setCode] ?? []).includes(n);
}

// Crystal Rose = Vendetta's 6 Wild Rift crossover alt-arts (Kai'Sa, Sona, Ahri,
// Sett, Ezreal, Lux), numbered SP1-SP6 instead of a normal "/NNN" — Riot's own
// wording reserves "Overnumber" for Riftbound-original art, so these get their
// own badge rather than showing as overnumbered.
export function isCrystalRose(setCode: string, collectorNumber: string): boolean {
  return setCode === "VEN" && /^sp\d/i.test(collectorNumber);
}

export function conditionInfo(key: string): ConditionInfo {
  return CONDITIONS[key] ?? CONDITIONS.NM;
}

// ─── The one exception: printings with NO RETAIL CHANNEL ─────────────────────
// "No listing anywhere" is a signal because almost every printing is SOLD by the
// stores we scrape, so an absent listing means something. For a printing Riot
// never sells through retail at all, it means nothing — the page can never earn
// its way out of the empty bucket no matter how sought-after the card is.
//
// The Riftbound × T1 2025 Worlds Champion Collection (T1S) is the first of these:
// distributed by lottery on the Riot Merch Store, 10,125 copies per language,
// never stocked by a shop. Its six printings carry full card data, self-hosted
// art, rules text, our own editorial coverage and — via the name-matched
// "other printings" block — a live-priced retail sibling for four of the five
// champions. That is not a thin page; it is a page with no price, which is a
// different thing, and the page says so in its own words.
//
// WHY THIS ONE IS A HAND-MAINTAINED LIST when nothing else here is: "does a shop
// sell this" is a fact about the world, not about our data. No query we can run
// derives it, so it cannot be inferred — it has to be asserted, once, per
// collector product. Keep this list short and keep the bar high: a set belongs
// here only when it has NO retail distribution at all.
//
// The bar has two parts: a set code here is necessary but not sufficient —
// cardIsSubstantial() in card-price-state.ts also requires real rules text and real art, so a
// half-entered manual card still stays out of the index.
export interface NoRetailChannelProduct {
  /** The product as Riot names it. */
  product: string;
  /** How you get one, in a clause that reads inside a sentence. */
  distribution: string;
  /** Published print run per language edition. */
  copiesPerLanguage: number;
  /** Language editions produced, each with its own print run and numbering. */
  languages: string[];
  /** Top of the serial range printed on the one serialised card per box. */
  serialTop: number;
  /** Distinct champions sharing that serial range — copies-per-champion is the quotient. */
  cardsInSet: number;
  /** Published price of the headline edition, formatted. */
  price: string;
  /** Our own coverage, for the card page to link to. */
  articleSlug: string;
}

// The facts a card page needs to explain itself when it has no price. Kept here
// beside the predicate so "this set has no retail channel" and "here is why"
// cannot drift apart, and deliberately small: published figures only, no
// analysis (that lives in the article this points at).
export const NO_RETAIL_CHANNEL: Record<string, NoRetailChannelProduct> = {
  T1S: {
    product: "Riftbound × T1 2025 Worlds Champion Collection",
    distribution: "a drawing on the Riot Merch Store",
    copiesPerLanguage: 10_125,
    languages: ["English", "Chinese", "Korean"],
    serialTop: 2025,
    cardsInSet: 5,
    price: "US$360",
    articleSlug: "riftbound-t1-worlds-champion-collection",
  },
};

export const NO_RETAIL_CHANNEL_SETS: ReadonlySet<string> = new Set(Object.keys(NO_RETAIL_CHANNEL));

export function hasNoRetailChannel(setCode: string | null | undefined): boolean {
  return setCode != null && setCode in NO_RETAIL_CHANNEL;
}

export function noRetailChannelProduct(setCode: string | null | undefined): NoRetailChannelProduct | null {
  return setCode != null ? NO_RETAIL_CHANNEL[setCode] ?? null : null;
}

