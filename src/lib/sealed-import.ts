// Imports SEALED / non-single Riftbound products (booster boxes, packs, Proving
// Grounds, bundles, …) from the same AU Shopify stores, into SealedListing. The
// singles importer (price-import.ts) deliberately skips these; this complements it.
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { writeSealedHistoryDay } from "./price-history-store";
import { sydneyDay, cachedOrDirect } from "./price-history";
import { CONTENT_TAG } from "./revalidate-content";
import { closedStoreKeys } from "./closed-shops";
import { deniedKeys, loadDenylist } from "./denylist";
import { RETAILER_LIST, type RetailerInfo } from "./retailers";
import { SEALED_ONLY_SHOPIFY, PRODUCT_PAGE_STORES, FEED_STORES, parseProductPage, productPageReplaceScope, parseSealedFeed, isPurchaseLocked } from "./sealed-stores";
import { offerCurrencyOk, storeCurrency } from "./offer-currency";
import { headlineOffer, openStoreCount, rankOffers } from "./sealed-offers";
import { withLiveStock } from "./preorder-live-stock";
import { decodeEntities, discoverWooRiftboundCategories, fetchWooCategory, productUrl, wooVariants } from "./woocommerce";
import { fetchHtmlStoreProducts } from "./storefront-html";
import { fetchCardHiveSealedProducts } from "./cardhive";
import { fetchSquarespaceStoreProducts } from "./squarespace";
import { isShopify, withShopifyVariant } from "./checkout-link";
import { isEbayEnabled, isEbayRateLimited, searchEbaySealed, primeEbayBudget, sealedFloorCents, ebaySpentThisRun, isGradedListing, namesSeveralSets, partOfSealedProduct, wrongSealedEbayProduct, SEALED_DECK_CHAMPIONS, flatName } from "./ebay";
import { cheapestEnglishSealed, fetchTcgplayerSealed, tcgProductUrl, tcgImageUrl, setCodeFromSetName } from "./tcgplayer";
import { SCRAPE_HEADERS as UA, sleep, REQUEST_DELAY_MS, isRateLimited, robotsAllows, isForeignLanguageAddress, isForeignLanguageTitle } from "./scrape-http";
import { COUNTRY_LIST, DEFAULT_COUNTRY, currencyOf, isoCountry, type Country } from "./country";
import { sealedSlug } from "./sealed-slug";
import { isPreorderSetCode, EBAY_CA_RETAILER, CARDMARKET_RETAILER, SETS } from "./constants";
import { convertCents } from "./fx";
import { joinOverlapping, typeLabel } from "./price-report";
import { RIOT_DRAWINGS } from "./riot-drawings";
import { foldFamily, foldName, foldSlugTarget, isTitleGroupKey, looseSetCode, sealedPageIndexable } from "./sealed-fold";

interface ShopifyImg { src?: string }
interface ShopifyVar { id?: number; price: string; available: boolean }
// `url` is the product's real page URL — see ShopifyProduct.url in
// price-import.ts for why a WooCommerce product must carry one and a Shopify
// product need not.
interface ShopifyProd { title: string; handle: string; variants: ShopifyVar[]; images?: ShopifyImg[]; url?: string }

// The whole-title lookahead is what makes this safe: "Legacy" counts only when
// the same title also carries a Riftbound marker, wherever in the title it sits
// ("Riftbound Legacy Booster Box", "Legacy - Booster Display PREORDER |
// Riftbound"). Exported for tests.
export const LEGACY_TITLE = /^(?=[\s\S]*\b(?:riftbound|league\s*of\s*legends)\b)[\s\S]*\blegacy\b|\bLGC\b/i;
// The Reckoning (Set 7, 30 Apr 2027; code REC from Riot's rundown), guarded the
// same way: "reckoning" is a word on other games' products too.
export const RECKONING_TITLE = /^(?=[\s\S]*\b(?:riftbound|league\s*of\s*legends)\b)[\s\S]*\breckoning\b|\bREC\b/i;

// Proving Grounds 2nd Edition (PG2, Riot, due 19 Feb 2027) is a NEW product
// announced with Legacy, not a reprint of Origins' Proving Grounds: until
// 2026-11-01 "Proving Grounds Box Set 2nd Edition (Pre-Order)" was filed as OGS
// and sat in the Origins Proving Grounds group as its cheapest "in-stock" offer
// (C$47.95 at 401 Games). It goes to LGC, with its own type (classifySealed), so
// it is compared on /legacy-preorders. A "(REPRINT)" first edition stays OGS.
// Both orders and the French spelling since 22 Dec 2026: "2nd Edition [Proving Grounds]" (US) and "Proving Grounds (Second Édition)" (EU)
// were still filed as the first edition. So was "PREVENTA - RIFTBOUND TCG Legacy Proving Grounds EN" (EUR 39.95, 23 Dec 2026; the shop's own text
// says second edition): the first edition came with Origins, so a Proving Grounds of Legacy is always this one.
export const PROVING_GROUNDS_2ND =
  /proving\s*grounds[\s\S]*\b(?:(?:2nd|second)\s*[eé]d(?:ition|\.)?|legacy\b)|\b(?:(?:2nd|second)\s*[eé]d(?:ition|\.)?|legacy\b)[\s\S]*proving\s*grounds|\bPG2\b/i;

const SET_FROM_TITLE: [RegExp, string][] = [
  [PROVING_GROUNDS_2ND, "LGC"],
  [/proving\s*grounds|\bOGS\b/i, "OGS"],
  // Stores' spellings too (2026-12-14): "Spiritforge Case", "Set Two : Spirtforged Booster Box".
  [/spiri?t\s*forged?|\bSFD\b/i, "SFD"],
  [/unleashed|\bUNL\b/i, "UNL"],
  [/vendetta|\bVEN\b/i, "VEN"],
  // MUST stay ahead of Origins: Radiance products are titled e.g. "Riftbound:
  // League of Legends - Radiance Booster Box (Pre-Order)", which contains no
  // other set word, but ordering it late costs nothing and guards against a
  // future title carrying both.
  // "Randiance" (2026-12-14: a US store's box and pack had their own page under that typo).
  [/\bra?n?diance\b|\bRAD\b/i, "RAD"],
  // Legacy (2026-10-25). "legacy" is an ordinary English word and another
  // game's format name (MTG's Legacy, "Legacy of …" Yu-Gi-Oh sets), so the word
  // alone is not enough: it names the set only in a title that ALSO says
  // Riftbound or League of Legends (LEGACY_TITLE). The bare code is unambiguous.
  // After Proving Grounds on purpose: "Riftbound … Legacy - Proving Grounds Box
  // Set (2nd Edition)" is the Proving Grounds product, not a Legacy one. Ahead
  // of Origins for the same reason as Radiance.
  [LEGACY_TITLE, "LGC"],
  [RECKONING_TITLE, "REC"],
  // "Riftbound : Origin Booster Box" (2026-12-14), singular.
  [/origins?\b|\bOGN\b/i, "OGN"],
];
export const SET_NAMES: Record<string, string> = {
  OGN: "Origins", OGS: "Proving Grounds", SFD: "Spiritforged", UNL: "Unleashed", VEN: "Vendetta",
  RAD: "Radiance", LGC: "Legacy", REC: "The Reckoning",
};

// A sealed product must be identifiably RIFTBOUND. Other games slip in when a store
// files them under a shared/mismatched collection — e.g. Gundam "… [Starter Deck 06:
// Clan Unity]" matches "starter deck" — so we require an explicit Riftbound/League
// marker (set name, "Riftbound", "League of Legends", Proving Grounds, Nexus Night).
// "radiance" is NOT in this alternation on purpose — Pokémon's Astral Radiance
// would then satisfy the Riftbound hint on its own. Radiance products reach the
// gate through the "riftbound" / "league of legends" branch (every real storefront
// title carries one), and FOREIGN_RADIANCE below drops the Pokémon ones outright.
// RAD is in the code alternation because a bare set code is unambiguous.
const RIFTBOUND_HINT =
  /riftbound|league\s*of\s*legends|proving\s*grounds|nexus\s*night|spirit\s*forged|spiritforged|\borigins\b|\bunleashed\b|\bvendetta\b|\b(?:OGN|OGS|SFD|UNL|VEN|RAD|LGC|REC)\b/i;

// The Riftbound × T1 2025 Worlds Champion Collection — Riot's first single-team
// collaboration, sold ONLY through a Riot Merch Store drawing (English Signature
// Edition registration 14-17 Aug 2026; Player Bundle later in the year). It carries
// no set code and none of the usual product words, so without this it is invisible
// to every filter below: "T1 2025 Worlds Champion Signature Edition" matches neither
// SEALED_TITLE nor RIFTBOUND_HINT, and the Player Bundle would land in the generic
// "Bundle" bucket next to gift boxes.
//
// ANCHORED ON "worlds champion" (or a nearby "T1"), never on "signature" alone.
// "Signature" by itself is a CARD treatment ("Zed, Master of Shadows Signature
// 191*/166"), and matching it here would scrape singles into the sealed table. The
// second branch exists because Riot's own posts shorten the product to "T1 Worlds
// Signature Set", dropping the word "Champion" that the first branch needs.
const T1_COLLECTION =
  /worlds\s*champion\s*(?:collection|signature\s*edition|player\s*bundle)|\bt1\b[\s\S]{0,30}?(?:signature\s*(?:edition|set)|player\s*bundle)/i;

// Riot's two late-2026 drawing products (owner, 2026-11-04; lib/riot-drawings.ts
// holds the facts). Both are sold only by the Riot Merch Store drawing, so like
// the T1 collection they carry no set code and few of the usual product words:
// "Riftbound x K/DA Couture Collection" has none at all, and "Riftbound Worlds
// 2026 Edition" only its "Edition". Each gets its own title gate here, its own
// product type (classifySealed) and an eBay seed (RIOT_DRAWING_SEEDS).
//
// ANCHORED ON THE PRODUCT'S OWN NAME, never on "K/DA" or "Worlds" alone. The
// catalogue already holds five K/DA special cards (RAD SP1–SP5, "Ahri,
// Confident" …) and Radiance's K/DA alt arts, and resellers title their singles
// "Riftbound K/DA Ahri Nine-Tailed Fox Legend promo"; a bare /k\/?da/ would
// scrape every one of them into the sealed table. "Couture Collection" is the
// product; "Worlds 2026 Edition" / "2026 Worlds Bundle" is the product (Riot's
// own posts use both orders and both nouns). A single card pulled from either
// box still names the card, which SEALED_EXCLUDE and the eBay pass's per-type
// keyword and floor reject as they do the T1 singles.
export const KDA_COLLECTION = /couture\s*collection|\bk\/?da\b[\s\S]{0,30}?\bcouture\b/i;
export const WORLDS_2026 = /worlds\s*2026\s*(?:edition|bundle)|2026\s*worlds\s*(?:edition|bundle)/i;
const RIOT_DRAWING_TITLE = (title: string) => KDA_COLLECTION.test(title) || WORLDS_2026.test(title);

// Riftbound's unreleased sets ARE imported now — as pre-orders. They used to be
// dropped here wholesale, which was right while nothing could tell a pre-order from
// stock on a shelf: an unshipped box listed beside real inventory reads as buyable,
// and its price would have fed "cheapest sealed" and an InStock offer for a product
// no store can post you.
//
// That separation now exists downstream instead of at the door: setCode carries the
// set, constants.isPreorderSetCode() derives "hasn't shipped yet" FROM THE RELEASE
// DATE, and getSealedGroups() keeps pre-orders out of the normal sealed pages while
// getPreorderGroups() serves the dedicated, clearly-labelled pre-order page. So the
// listings are captured while the pre-order window is the whole story, and they
// graduate into the ordinary pages by themselves on release day.
//
// POKÉMON "ASTRAL RADIANCE" IS THE TRAP HERE. Searching tracked stores for
// "radiance" returns Pokémon Astral Radiance boxes, packs and singles far more often
// than Riftbound's set. isRiftboundSealed() already demands a Riftbound marker, which
// is the real guard, but this is the exact collision class that put booster-box
// photos on pack listings once before — so it is also excluded by name, because two
// independent guards is the difference between a bug and a bad headline.
const FOREIGN_RADIANCE = /\bastral\s*radiance\b/i;

function isRiftboundSealed(title: string): boolean {
  return (RIFTBOUND_HINT.test(title) || T1_COLLECTION.test(title) || RIOT_DRAWING_TITLE(title)) && !FOREIGN_RADIANCE.test(title);
}

/**
 * Would a store listing with this title be captured as Riftbound sealed?
 *
 * Exported for tests only — it composes the two private gates every scrape path
 * runs (`isRiftboundSealed` + `looksSealed`) without re-stating their regexes,
 * which a test that copied them would silently stop checking the moment either
 * changed. This is the gate that decides whether a real pre-order on a real
 * storefront reaches the site at all, so it is worth being able to assert on.
 */
/** "Booster Box (In-Store Only)", "in store pickup only", "local pickup only": the shop
 *  will not post it, so the row is kept but never counted as in stock. */
export function isInStoreOnlyTitle(title: string): boolean {
  return /\bin[\s-]*store[\s-]*(?:only|pick[\s-]*up[\s-]*only|purchase[\s-]*only)\b|\b(?:local\s+)?pick[\s-]*up\s+only\b/i.test(title);
}

export function isTrackableSealedTitle(title: string): boolean {
  return isRiftboundSealed(title) && looksSealed(title);
}

// "Does this title describe a sealed PRODUCT (rather than a single/accessory)?"
// SEALED_TITLE keyed off product words the T1 collection simply doesn't use, so it
// gets its own clause here rather than another alternation nobody can read.
function looksSealed(title: string): boolean {
  // isForeignLanguageTitle: the one language list every price source shares
  // (scrape-http.ts). SEALED_EXCLUDE only knew the three CJK words in English, so a
  // French-print box at a Canadian store was grouped with the English ones.
  return looksSealedAnyLanguage(title) && !isForeignLanguageTitle(title);
}

function looksSealedAnyLanguage(title: string): boolean {
  return (
    (SEALED_TITLE.test(title) || T1_COLLECTION.test(title) || RIOT_DRAWING_TITLE(title)) &&
    !SEALED_EXCLUDE.test(withoutProductNotes(title)) &&
    !EVENT_ENTRY.test(title) &&
    !isPreRiftEntry(title) &&
    // A graded slab (PSA/BGS/CGC/SGC) is one card in a case, never sealed product: "Riftbound Slab Caitlyn 068a Arcane
    // Box Set CGC Pristine 10" from a store's sealed collection made its own sealed page (2026-11-20). Every store path
    // and cleanupStaleSealed run through here, so stored slab rows go on the next sealed refresh.
    !isGradedListing(title) &&
    !SINGLE_CARD_SIGNS.test(title) &&
    // One deck of the Proving Grounds box, a deck without its booster (partOfSealedProduct, ebay.ts).
    !partOfSealedProduct(title)
  );
}

// A single card, or a seller's own lot of singles, sold from a store's sealed collection (2026-11-21). Every title is
// from data/public/sealed-listings.json that day: "Annie, Dark Child - Proving Grounds (Rare) [OGS-017]" at EUR 8.95-
// 13 was the cheapest row on the Origins Proving Grounds page in the UK and EU; "Ahri, Nine-Tailed Fox - Riftbound x
// KDA Couture Collection Foil" (a store titles the printing, never the product, "… Foil"), "(001) Foil", "(Oversized)"
// cards and "(V.1 - Showcase) … [T1X-S001]" each made a "sealed" page; eBay's "Vendetta Common & Uncommon Playset
// Bundle" (US$24.99) and "Small Bundle Vendetta Rares" sat in the Vendetta Bundle group. A rarity in brackets, a card
// code in square brackets, a card number before "Foil", a title ending in a bare "Foil", an oversized card, a playset
// or a "small bundle" of rares is never the sealed product. "[Foil]" (pcatoys' Showdown Decks) is not a sign.
// Three more on 22 Dec 2026 (same file): "(Starter)" is a card's rarity too ("Lux – Lady of Luminosity (Starter) (021) - Origins: Proving
// Grounds", CA$10.65, the cheapest "Proving Grounds" in Canada, and GBP 10.49 in the UK); a set code and number in round brackets ("Galio,
// Indefatigable (T1 Worlds Champion Signature Edition Bundle) (T1S 003)", GBP 358); and a serial number out of the T1 cards' 2,025 ("0249/2025
// Galio Faker Riftbound x T1 2025 Worlds Champion Signature Edition", A$5,099): one signed card stood as the whole Signature Edition.
const SINGLE_CARD_SIGNS =
  /\((?:common|uncommon|rare|epic|legendary|showcase|overnumbered|signature|alternate\s+art|starter)\)|\[[A-Z][A-Z0-9]{1,3}-[A-Z]?\d{2,3}[a-z*]?\]|\((?:OG[NS]|SFD|UNL|VEN|RAD|LGC|REC|T1[ASX]|KDA)[\s-]+[A-Z]?\d{2,3}[a-z*]?\)|\b[01]\d{3}\/2025\b|\(\d{3}[a-z]?\)\s*foil\b|\bfoil\s*$|\(oversized\)|\bplaysets?\b|\bsmall\s+bundle\b|\bcommons?\s*(?:&|and)\s*uncommons?\b/i;

// The T1 Signature Edition's Chinese and Korean groups ("…|CN", "…|KR") are
// deliberately non-English (T1_SEEDS below), so the language check above must
// not clean them out.
const LANGUAGE_GROUP = /\|(?:CN|KR)$/;

// A listing that names a weekday or a clock time is a seat at an event, not a
// product: "Riftbound - Radiance - Pre-Rift - Tuesday Oct 20th - 6:30 PM". Stores
// sell Pre-Rift entries that way, one listing per session, and they were typing
// as "Pre-Rift Kit" — four "kits" from one store, each really a different night.
// An entry's price is a local event fee, not something another store can beat.
const EVENT_ENTRY = /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/i;

// A Pre-Rift title that never says "kit" and carries an event or component sign (2026-11-25, every title from
// data/public/sealed-listings.json that day). Event seats: "Riftbound Legacy Pre-Rift (Jan 25th)" (Fabricators Forge,
// US$30, the cheapest US row on /sealed/lgc-pre-rift-kit beside TCGplayer's US$69.97 kit), "Legacy Pre-Rift Events",
// "Legacy Pre-Rift (Two Dates)", "Prerift Legacy Prerift January 23rd 11:30 Sunridge", "Prerift Riftbound Radiance
// 2026-10-16 (18h00)", "Radiance Pre-Rift at Jack's #1", "Radiance Win-A-Box Pre-Rift Oct 17th". A component: "Unleashed
// Pre-Rift Precon - Ivern" (US$12.99, one deck out of the kit) and "Unleashed Pre-Rift Deck". A title with "kit" in it
// is never touched.
// More seat shapes (2026-11-28, every title from data/public/sealed-listings.json of 27 Nov): Riot's products are the
// "Pre-Rift Kit" and the "Pre-Rift Event Kit", so a title that says "Event" but no "kit" (and no box, case, display,
// pack or "sealed") sells the event itself: "(Plainfield) Riftbound Legacy Pre-Rift Event" (Moonshot, US$34.99) and
// "Riftbound: Legacy Pre-Rift @ The Refuge" (US$30) were the two cheapest US rows on /sealed/lgc-pre-rift-kit beside
// TCGplayer's US$69.97 kit; "Riftbound Legacy Pre-Rift Event - 27.01.2027", "Riftbound Legacy Pre-Rift - Aberdeen - 24
// January 2027", "Riftbound Unleashed Pre-Rift Event Unleashed Weekend (Sat 5/2 & Sun 5/3)". Signs: that "event", "@
// <venue>", a day, month and year, a full d.m.yyyy date, a short weekday before a date. A bracketed shipping or release
// note ("(Release Date 06 Feb 2026)", "(Ships 22.01.2027)") is taken out first: it dates the product, not an event.
// A bare "Riftbound Legacy Pre-Rift" is the event too (23 Dec 2026). Of 250 Pre-Rift rows that day 12 never said "kit": four said "Pack", and the
// other eight, from six shops, were tickets by the shops' own product records. They were the lowest price of the Legacy kit in the US (US$30,
// the kit is US$69.90), in Canada (CA$33.50, the kit CA$39.99) and in the UK (GBP 25, its only row). A word for a product, or the language it is
// printed in ("Riftbound Radiance Prerift English"), keeps a title.
const PRE_RIFT = /\bpre[-\s]?rift\b/i;
const MONTH =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const PRE_RIFT_ENTRY_SIGN = new RegExp(
  [
    String.raw`\bevents\b`,
    String.raw`\b(?:two|\d)\s+dates\b`,
    String.raw`\bat\s+[a-z]+'s\b`,
    String.raw`@\s*(?!rrp\b|msrp\b)[a-z]`,
    String.raw`\bwin[-\s]a[-\s]box\b`,
    String.raw`\b${MONTH}\.?\s+\d{1,2}(?:st|nd|rd|th)?\b(?!\d)`,
    String.raw`\b\d{1,2}(?:st|nd|rd|th)?\s+${MONTH}\.?,?\s+\d{4}\b`,
    String.raw`\b\d{1,2}[./]\d{1,2}[./]\d{2,4}\b`,
    String.raw`\b(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\.?\s+\d{1,2}[./]\d{1,2}\b`,
    String.raw`\b\d{4}-\d{2}-\d{2}\b`,
    String.raw`\b\d{1,2}h\d{2}\b`,
    String.raw`\b\d{1,2}:\d{2}\b`,
    String.raw`\bprecons?\b`,
    String.raw`\bdecks?\b`,
  ].join("|"),
  "i",
);
const SHIPPING_NOTE = /\((?:release|releases|ships?|shipping|arriv\w*|pre-?order|available|out)\b[^)]*\)/gi;
const PRODUCT_WORD = /\b(?:sealed|case|box|display|packs?)\b/i;
const BUNDLE_OR_LANGUAGE = /\b(?:bundle|english|eng)\b/i;
export function isPreRiftEntry(title: string): boolean {
  if (!PRE_RIFT.test(title) || /\bkits?\b/i.test(title)) return false;
  const t = title.replace(SHIPPING_NOTE, " ");
  return PRE_RIFT_ENTRY_SIGN.test(t) || (!PRODUCT_WORD.test(t) && (/\bevent\b/i.test(t) || !BUNDLE_OR_LANGUAGE.test(t)));
}

// A sealed product title looks like one of these. "nexus night ... pack" (the real
// product is titled e.g. "Origins Nexus Night Promo Pack" — night, then an optional
// number/"promo", then "pack") — not bare "nexus night", which also matches a store
// listing an individual promo card pulled FROM a Nexus Night pack, e.g. "Stalwart
// Poro Promo Nexus Night 1" — that's a single card, not the sealed pack, and must
// never be scraped as sealed.
const SEALED_TITLE =
  /booster\s*box|booster\s*pack|booster\s*display|display\s*box|display\s*case|booster\s*bundle|\bbundle\b|box\s*set|champion\s*deck|showdown\s*decks?|pre-?rift|event\s*kit|elite|collector|gift\s*box|blister|proving\s*grounds|nexus\s*night\s*(?:\d+\s*)?(?:promo\s*)?pack|promo\s*pack|two[-\s]?player|starter\s*(deck|set)|precon|\bcase\b|mega\s*box|\btin\b|\bvault\b|sealed/i;
// …but never these. Singles / accessories / bulk / break slots / non-English slip
// through otherwise. Condition codes (NM/LP/…) and a set name in parentheses
// (e.g. "(Origins: Proving Grounds)") are tell-tale signs of a single card.
// Funko POP! vinyl figures (2026-11-23): Ozzie's "Arcane: League of Legends (TV) Bundle - 5 POP! Vinyls" (A$104.95)
// and "League of Legends Bundle 2 - 4 POP! Vinyls" passed as Riftbound Bundles and each made a sealed page.
// "Riftbound: Radiance Collector's Album" (CA$54.99, 22 Dec 2026) is a card album, not sealed product: "collector" let it in.
const SEALED_EXCLUDE =
  /\bsingle\b|\bKDA-\d{3}|art\s*book|concept\s*art|playmat|deck\s*box|binder|\balbums?\b|toploader|top\s*loader|dice|counter|\btoken\b|card\s*\d|\/\d{2,3}\b|chinese|japanese|korean|simplified|traditional|\bbulk\s+(?:lot|cards|commons?|singles?)\b|\bopened\b|live\s*break|\bticket\b|protector|acrylic|magnetic|\bempty\b|box\s*only|storage|\bstand\b|\bholder\b|divider|topper|\binsert\b|\b(?:nm|lp|mp|hp|dmg)\b|near\s*mint|lightly\s*played|moderately\s*played|heavily\s*played|\([^)]*\b(?:origins|spirit\s*forged|spiritforged|unleashed|vendetta|radiance|proving\s*grounds)\b[^)]*\)|\bpop!?\s*vinyls?\b|\bfunko\b/i;

// Words in a title that describe the product, not refuse it (2026-11-29, the Rift loop's probe-legacy run over the US
// sealed stores). The Collection Realm's two Legacy pre-orders sat in collections the import reads and were refused by
// SEALED_EXCLUDE: "… Legacy Booster Box 24 Packs 336 Cards- Pre Order Release 1/29/2027" (US$149.99), whose release date
// "/29" read as a card number ("123/298"), and "… Legacy Vault Set 6 Bundle, 6 Booster Packs, 36 Basic Runes, Full-Art
// Foil Promo Tokens and Reusable Storage Box (PREORDER - Release Date January 29, 2027)" (US$119.99), whose contents
// list reads "storage". Before that check only: a full m/d/yyyy date right after a release, ship or pre-order word (a
// card number has one slash; a bare date may be an event's, so it stays), and "reusable storage box" in the contents
// list of a vault or bundle that also counts its booster packs. Every other refusal, and every other check, reads the
// whole title (review, 29 Nov).
const RELEASE_NOTE_DATE =
  /\b(?:release[sd]?|releasing|release\s+date|ships?|shipping|pre-?\s?orders?|available|out)\b([^/\d]{0,20})\d{1,2}\/\d{1,2}\/\d{2,4}\b/gi;
const CONTENTS_STORAGE_BOX = /(?:,|\band\b|\bwith\b)\s*(?:a\s+)?reusable\s+storage\s+box\b/gi;
function withoutProductNotes(title: string): string {
  let t = title.replace(RELEASE_NOTE_DATE, (_m, gap: string) => `release${gap}`);
  if (/\b(?:vault|bundle)\b/i.test(t) && /\b\d+\s+booster\s+packs?\b/i.test(t)) t = t.replace(CONTENTS_STORAGE_BOX, " ");
  return t;
}

async function fetchText(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, { headers: UA });
    return r.ok ? await r.text() : null;
  } catch {
    return null;
  }
}

// Stores with no product feed, read one product page at a time
// (lib/sealed-stores.ts). robots.txt is checked per URL and the store's own
// Crawl-delay is honoured between requests. A page that fails, or that states
// a different currency from the store's, keeps that store's existing rows —
// the same "one bad run keeps yesterday's rows" rule as the Shopify path.
// Stores that publish their own stock feed (lib/sealed-stores.ts FEED_STORES).
// Same rules as every other source: the sealed title gates, the per-type price
// floor, one row per product group, and the store's rows are replaced only on a
// feed that parsed — a failed or untrustworthy read keeps yesterday's rows.
async function importFeedStores(): Promise<number> {
  let count = 0;
  for (const store of FEED_STORES) {
    const allowed = await robotsAllows(store.base);
    if (!allowed(new URL(store.feedUrl).pathname)) {
      console.warn(`Sealed: ${store.key} robots.txt disallows ${store.feedUrl} — skipped.`);
      continue;
    }
    const text = await fetchText(store.feedUrl);
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    const items = parseSealedFeed(data, store.currency);
    if (!items) {
      console.warn(`Sealed: ${store.key} — feed unreadable or not ${store.currency} Riftbound; rows kept.`);
      continue;
    }
    const rows = new Map<string, Prisma.SealedListingCreateManyInput>();
    for (const it of items) {
      if (!isTrackableSealedTitle(it.title)) continue;
      const type = classifySealed(it.title);
      const setCode = sealedSetCode(it.title, type);
      if (it.priceCents < sealedFloorCents(type)) continue;
      const groupKey = setCode ? `${setCode}|${type}` : titleGroupKey(it.title);
      const prev = rows.get(groupKey);
      if (prev && (prev.inStock || !it.inStock) && prev.priceCents <= it.priceCents) continue;
      rows.set(groupKey, {
        groupKey,
        title: it.title,
        productType: type,
        setCode,
        retailer: store.key,
        retailerName: store.name,
        priceCents: it.priceCents,
        url: it.url,
        imageUrl: null,
        country: store.country,
        inStock: it.inStock,
      });
    }
    await prisma.sealedListing.deleteMany({ where: { retailer: store.key } });
    if (rows.size) await prisma.sealedListing.createMany({ data: Array.from(rows.values()) });
    count += rows.size;
    console.log(`Sealed: ${store.key} — ${rows.size} product(s) from its feed.`);
  }
  return count;
}

async function importProductPageStores(): Promise<number> {
  let count = 0;
  const categoryKeys = new Set<string>([...RETAILER_LIST, ...SEALED_ONLY_SHOPIFY].map((s) => s.key));
  for (const store of PRODUCT_PAGE_STORES) {
    const allowed = await robotsAllows(store.base);
    const rows = new Map<string, Prisma.SealedListingCreateManyInput>();
    let failed = false;
    for (const [i, url] of store.productUrls.entries()) {
      if (!allowed(new URL(url).pathname)) {
        console.warn(`Sealed: ${store.key} robots.txt disallows ${url} — skipped.`);
        continue;
      }
      if (i > 0) await sleep(store.crawlDelayMs);
      const html = await fetchText(url);
      const page = html ? parseProductPage(html) : null;
      if (!page) {
        failed = true;
        console.warn(`Sealed: ${store.key} — no price read from ${url}.`);
        continue;
      }
      if (page.currency && page.currency !== store.currency) {
        failed = true;
        console.warn(`Sealed: ${store.key} quoted ${page.currency}, expected ${store.currency} — not written.`);
        continue;
      }
      if (!isRiftboundSealed(page.title) && !/riftbound/i.test(url)) continue;
      const type = classifySealed(page.title);
      const setCode = setLessGroupKey(page.title) ? null : sealedSetCode(page.title, type) ?? detectSet(url.replace(/[-/]/g, " "));
      if (page.priceCents < sealedFloorCents(type)) continue;
      const groupKey = setCode ? `${setCode}|${type}` : titleGroupKey(page.title);
      rows.set(groupKey, {
        groupKey,
        title: page.title,
        productType: type,
        setCode,
        retailer: store.key,
        retailerName: store.name,
        priceCents: page.priceCents,
        url,
        imageUrl: page.imageUrl,
        country: store.country,
        // A page that states no availability is not evidence of stock.
        inStock: page.available === true,
      });
    }
    if (failed || !rows.size) continue;
    // A store whose category is read too keeps those rows (productPageReplaceScope).
    await prisma.sealedListing.deleteMany({ where: productPageReplaceScope(store.key, [...rows.keys()], categoryKeys) });
    await prisma.sealedListing.createMany({ data: Array.from(rows.values()) });
    count += rows.size;
    console.log(`Sealed: ${store.key} — ${rows.size} product page(s) read.`);
  }
  return count;
}

// Discover ALL riftbound collections (including sealed-only ones, which the singles
// importer skips) so we can find boxes/packs wherever the store files them.
// PRE-ORDER COLLECTIONS (2026-09-24; DECISIONS.md "Radiance pre-orders: the
// stores we were not reading"). Stores file an unreleased set's sealed product
// in a general pre-order collection — "preorders",
// "magic-the-gathering-new-releases-and-preorders" — not in their Riftbound
// one, and discovery only ever kept handles containing "riftbound". A live
// probe of every tracked store's search found Radiance Pre-Rift Kits, Showdown
// Decks and boxes at stores in five markets that /radiance-preorders never
// showed. These collections mix every game, so what they yield is held to the
// stricter STRICT_RIFTBOUND title test below, not RIFTBOUND_HINT's loose set
// words ("Origins", "Unleashed" are other games' words too).
//
// GENERIC pre-order handles only, anchored. The first, unanchored version also
// matched "all-non-pre-order-in-stock" and "yugioh-no-preorder" — a store's
// entire inventory — and seventeen per-game collections at one store; a dry run
// over all 172 stores showed every Riftbound pre-order sat in one of the
// generic shapes below, or in a collection named for the set itself
// ("radiance-pre-order"), which RIFT_ADJACENT_COLLECTION catches.
const PREORDER_COLLECTION =
  /^(?:(?:all|tcg|tcgs|card-games?|trading-card-games?)-)?pre-?orders?(?:-(?:products|card-games?|\d+))?$/i;
// Anchored: "radiance", "radiance-pre-order", "riftbound-radiance…" — not
// another game's "blooming-radiance-hbp01" or "flash-of-radiance" (seen in the
// dry run), which only cost a wasted request but crowd the per-store cap.
const RIFT_ADJACENT_COLLECTION = /^(?:riftbound-)?radiance(?:-|$)|league-of-legends|lol-tcg/i;
// The NEXT sets' own pre-order collections (2026-11-18, Legacy's pre-order
// window): the rule above was written for Radiance alone, so a store filing
// Legacy under "legacy-pre-order" was read only if its sitemap also named a
// generic pre-order handle. Built from SETS' coming-soon sets, never a hand
// list, and only WITH the pre-order suffix: "legacy" alone is Magic's format
// and Yu-Gi-Oh!'s "legacy-of-the-duelist"; "legacy-pre-order" is a set's
// pre-orders, and its titles still have to pass STRICT_RIFTBOUND.
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const COMING_SET_PREORDER_COLLECTION = new RegExp(
  `^(?:riftbound-)?(?:${SETS.filter((s) => s.comingSoon).map((s) => escapeRe(s.slug)).join("|") || "(?!)"})-pre-?orders?$`,
  "i",
);
const MAX_PREORDER_HANDLES = 3;
// Tried when a store's sitemap names no pre-order collection at all. Two 404s
// at worst, per store per run.
const CONVENTIONAL_PREORDER_HANDLES = ["preorders", "pre-orders"];
const STRICT_RIFTBOUND = /riftbound|league\s*of\s*legends/i;

/** Which of a store's collections the sealed importer reads, and how strictly. */
export function collectionKind(handle: string): "riftbound" | "preorder" | null {
  if (/\.(jpe?g|png|gif|webp|svg)$/i.test(handle)) return null;
  if (/riftbound/i.test(handle)) return "riftbound";
  if (PREORDER_COLLECTION.test(handle)) return "preorder";
  if (RIFT_ADJACENT_COLLECTION.test(handle) && !/astral/i.test(handle)) return "preorder";
  if (COMING_SET_PREORDER_COLLECTION.test(handle)) return "preorder";
  return null;
}

const setNamed = (h: string) => Number(RIFT_ADJACENT_COLLECTION.test(h) || COMING_SET_PREORDER_COLLECTION.test(h));

export async function discoverCollections(base: string): Promise<{ riftbound: string[]; preorder: string[] }> {
  const allowed = await robotsAllows(base);
  if (!allowed("/sitemap.xml")) return { riftbound: [], preorder: [] };
  const handles = new Set<string>();
  const preorder = new Set<string>();
  const index = await fetchText(`${base}/sitemap.xml`);
  let sitemaps = index
    ? Array.from(index.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1]).filter((u) => /sitemap_collections/i.test(u))
    : [];
  if (!sitemaps.length) sitemaps = [`${base}/sitemap_collections_1.xml`];
  for (const [i, sm] of sitemaps.slice(0, 8).entries()) {
    if (i > 0) await sleep(REQUEST_DELAY_MS);
    const xml = await fetchText(sm);
    if (!xml) continue;
    for (const m of xml.matchAll(/\/collections\/([^<\/?#"]+)/g)) {
      const h = m[1];
      const kind = collectionKind(h);
      if (kind === "riftbound") handles.add(h);
      else if (kind === "preorder") preorder.add(h);
    }
  }
  // Set-named collections first — they are the likeliest to hold the product.
  const ranked = Array.from(preorder).sort((a, b) => setNamed(b) - setNamed(a));
  return {
    riftbound: Array.from(handles),
    preorder: ranked.length ? ranked.slice(0, MAX_PREORDER_HANDLES) : CONVENTIONAL_PREORDER_HANDLES,
  };
}

/** Pages of 250 read per collection. A store whose Riftbound products sit deep in
 *  a big general collection sets its own `maxPages` (lib/sealed-stores.ts). */
export const DEFAULT_COLLECTION_PAGES = 10;

/** The collection handle that means "the store's whole catalogue": /products.json
 *  rather than /collections/<handle>/products.json. For a store that serves
 *  Shopify's feed format without Shopify's collections (L'Atelier TCG). Such a
 *  store has no Shopify sitemap, so nothing is discovered for it, and its
 *  catalogue holds every game: set `strictTitles` beside it. */
export const WHOLE_CATALOGUE = "*";

export async function fetchProducts(base: string, handle: string, country: Country, maxPages = DEFAULT_COLLECTION_PAGES): Promise<ShopifyProd[]> {
  const path = handle === WHOLE_CATALOGUE ? "/products.json" : `/collections/${handle}/products.json`;
  const allowed = await robotsAllows(base);
  if (!allowed(path)) return [];
  const all: ShopifyProd[] = [];
  for (let page = 1; page <= maxPages; page++) {
    if (page > 1) await sleep(REQUEST_DELAY_MS);
    // country=XX forces the store's market price (Shopify Markets serves a different
    // price per country): AUD for AU stores, USD for US stores, etc.
    //
    // ISO codes through isoCountry, never our own market codes (2026-10-15). This
    // line sent "UK" and "EU", which Shopify does not recognise, so a store with a
    // US market priced the request by the runner's location (GitHub's US machines):
    // Thistle Tavern, Monster Card Corner, Axion Now and Mox in the Hole were stored
    // in US dollars as pounds (£40.00 for a £25.99 deck), Universe TCG in dollars as
    // euros. The singles importer has always used isoCountry (price-import.ts).
    const url = `${base}${path}?limit=250&page=${page}&country=${isoCountry(country)}&_=${Date.now()}`;
    let res: Response;
    try {
      res = await fetch(url, { headers: { ...UA, "Cache-Control": "no-cache" }, cache: "no-store" });
    } catch {
      break;
    }
    if (isRateLimited(res)) break;
    if (!res.ok) break;
    const data = await res.json().catch(() => null);
    const products: ShopifyProd[] = data?.products ?? [];
    if (!products.length) break;
    all.push(...products);
    if (products.length < 250) break;
  }
  return all;
}

// typeLabel (what a product type is CALLED for one set) lives in price-report.ts
// beside joinOverlapping, so the /sealed tile and the fixed-report email name a
// group identically. Re-exported for callers of this module.
export { typeLabel };

/** The set a sealed title names, or null. Exported for tests (Legacy's word guard). */
export function detectSet(title: string): string | null {
  return SET_FROM_TITLE.find(([re]) => re.test(title))?.[1] ?? null;
}

// Set-less products every store names differently (2026-11-19, DECISIONS.md "One group for Gift of the Rift"). A
// product with no set code is grouped by its title, cut to 40 letters, so "Riftbound: League of Legends TCG - Gift
// of the Rift Bundle (Pre-Order)" and "Riftbound Gift of the Rift Bundle" became two pages, each with a store or
// two, and TCG Prices (which takes a group by the TCGplayer id of its own TCGplayer row) got none of the ~20 store
// rows. A title on this list keeps ONE fixed key: the one TCGplayer's own row already had, so that page's URL
// stays. Checked before the set: the bundle's packs come from five sets, and a title naming one ("… Vendetta
// promos") must not file it under that set. The title must say "bundle" (a promo card sold alone is not the
// product), and a case, a lot or several bundles is never the single bundle.
export const SET_LESS_GROUPS: readonly { re: RegExp; word: string; groupKey: string }[] = [
  { re: /^(?=.*\bgift\s+of\s+the\s+rift\b)(?=.*\bbundle\b)/i, word: "giftoftherift", groupKey: "giftoftheriftbundle" },
  // Riot's event-only Secret Garden Bundle (2026-11-26, DECISIONS.md "One group for the Secret Garden Bundle"): the 25
  // Nov export had it on four pages: TCGplayer's "Secret Garden Box" (secretgardenbox, with one eBay row), Cardmarket's
  // "Secret Garden Box Set" (EU), Tier Zero's "… Gift Box Set - Event Exclusive Sealed" (UK) and, because two titles
  // say "Unleashed" (its three boosters), the Unleashed Bundle page (SpellNexus EUR 350, eBay US$229 beside a real
  // ~US$50 bundle). Stores call it a bundle, a box or a box set; any of the three is the one product.
  { re: /^(?=.*\bsecret\s+garden\b)(?=.*\b(?:bundle|box)\b)/i, word: "secretgarden", groupKey: "secretgardenbox" },
];
const SEVERAL = /\bcase\b|\blots?\b|\bset\s+of\s+\d|\b\d+\s*x\b|\bx\s*\d+\b|\(\s*\d+\s*(?:bundles|boxes)\s*\)/i;

/** The fixed group of a set-less product a title names (SET_LESS_GROUPS), or null. */
export function setLessGroupKey(title: string): string | null {
  if (SEVERAL.test(title)) return null;
  return SET_LESS_GROUPS.find((g) => g.re.test(title))?.groupKey ?? null;
}

/** True when a title names a SET_LESS_GROUPS product but a row of it is stored under another group. Pure. */
export function misfiledSetLess(title: string, groupKey: string): boolean {
  const key = setLessGroupKey(title);
  return key != null && key !== groupKey;
}

// CHAMPION DECKS THAT NAME NO SET (2026-11-22, DECISIONS.md "A Champion Deck's champion names its set"). Many stores
// title a deck "Riftbound Champion Deck - Jinx" or "RIFTBOUND CHAMPION DECK VEX (LIMIT 1)" with no set word, so each
// fell to a title-derived page of one or two stores (79 store rows on 40 such pages in the 22 Nov export, 5 of them US)
// while the set's own page (OGN|Champion Deck (Jinx), 82 rows) never showed them. Each champion below has a deck in
// ONE set only (the set-coded groups of that export), so the champion alone names the set. Exactly one champion, one
// deck: "Jinx & Vi", "4x Lee Sin Sealed Case" or a lot keep their title page. A champion a later set reprises must be
// taken out of this list, never moved: then a title without a set word again names nothing.
export const CHAMPION_DECK_SETS: Readonly<Record<string, string>> = {
  jinx: "OGN", leesin: "OGN", viktor: "OGN",
  fiora: "SFD", rumble: "SFD",
  vex: "UNL", vi: "UNL",
  tryndamere: "LGC", ashe: "LGC", lux: "LGC", garen: "LGC",
  // The Reckoning's two Champion Decks (riftbound.gg, 2026-11-24): stores already list them for 30 Apr 2027.
  shyvana: "REC", vayne: "REC",
};
const ONE_DECK_TYPE = /^Champion Deck \(([^)]+)\)(?: Display)?$/;
const flatChampion = flatName;

/** The set a Champion Deck title names only through its champion, or null. Pure. */
export function championDeckSet(title: string, productType: string): string | null {
  const champ = productType.match(ONE_DECK_TYPE)?.[1];
  if (!champ || SEVERAL.test(title)) return null;
  const named = new Set([...title.matchAll(new RegExp(SEALED_DECK_CHAMPIONS.source, "gi"))].map((m) => flatChampion(m[1])));
  if (named.size !== 1 || !named.has(flatChampion(champ))) return null;
  return CHAMPION_DECK_SETS[flatChampion(champ)] ?? null;
}

/** A sealed title's set: none for a SET_LESS_GROUPS product, else its Showdown pair's, else the set it names, else its
 *  Champion Deck's. Pure. */
export function sealedSetCode(title: string, productType: string): string | null {
  if (setLessGroupKey(title)) return null;
  return showdownDeckSet(title, productType) ?? detectSet(title) ?? championDeckSet(title, productType);
}

// SHOWDOWN DECKS THAT NAME NO SET (2026-11-23, DECISIONS.md "A Showdown pair names its set"). The same gap #613 closed
// for Champion Decks: "RIFTBOUND SHOWDOWN DECK - EVELYNN VS SERAPHINE", "RIFTBOUND League of Legends TCG Zed Vs Shen
// Showdown Decks" and "Riftbound Vandetta Showdown Deck…" (a misspelt set) named no set, so 21 rows of the 22 Nov
// export sat on 9 title pages of one to four stores (CA and UK) while RAD|Showdown Decks (112 rows) and VEN|Showdown
// Decks (144) never showed them. Each pair is ONE product of ONE set, so the pair outranks a set word too: Nerd
// Merchant's "Unleashed - Showdown Decks - Zed vs Shen" (US$14.99) made a one-store UNL|Showdown Decks page for a
// product Unleashed never had. Both champions of the pair must be named; a case or a lot keeps its title page.
export const SHOWDOWN_PAIR_SETS: readonly { pair: readonly [string, string]; set: string }[] = [
  { pair: ["evelynn", "seraphine"], set: "RAD" },
  { pair: ["zed", "shen"], set: "VEN" },
];

/** The set a Showdown Decks title names through its pair, or null. Pure. */
export function showdownDeckSet(title: string, productType: string): string | null {
  if (!/^Showdown Decks(?: Display)?$/.test(productType) || SEVERAL.test(title)) return null;
  const hits = SHOWDOWN_PAIR_SETS.filter((p) => p.pair.every((c) => new RegExp(`\\b${c}\\b`, "i").test(title)));
  return hits.length === 1 ? hits[0].set : null;
}

/** True when a stored row's Showdown pair names another set than the one it is filed under. Pure. */
export function misfiledShowdownDeck(title: string, setCode: string | null): boolean {
  const set = showdownDeckSet(title, classifySealed(title));
  return set != null && set !== setCode;
}

/** Where an old /sealed slug of a Showdown pair goes once its page is empty: the pair's set page when the slug names
 *  one pair's champion (a title key is cut at 40 letters, so "…evelynnvssera" names only Evelynn), else /sealed. Only
 *  called after the slug found no product, so a live page is never redirected. Pure. */
export function showdownDeckSlugRedirect(slug: string): string | null {
  if (!/^[a-z0-9-]+$/.test(slug) || !slug.includes("showdown") && !/evelynnvs|zedvs/.test(slug)) return null;
  if (/case|lots?$|setof\d|\d+x|x\d+/.test(slug)) return null;
  const hits = SHOWDOWN_PAIR_SETS.filter((p) => p.pair.some((c) => slug.includes(c)));
  if (hits.length !== 1) return "/sealed";
  return `/sealed/${sealedSlug(`${hits[0].set}|Showdown Decks${/display/.test(slug) ? " Display" : ""}`)}`;
}

/** True when a stored set-less row's title now names a set through its champion. Pure. */
export function misfiledChampionDeck(title: string, setCode: string | null): boolean {
  return setCode == null && championDeckSet(title, classifySealed(title)) != null;
}

const CHAMPION_NAME: Readonly<Record<string, string>> = {
  jinx: "Jinx", leesin: "Lee Sin", viktor: "Viktor", fiora: "Fiora", rumble: "Rumble", vex: "Vex", vi: "Vi",
  tryndamere: "Tryndamere", ashe: "Ashe", lux: "Lux", garen: "Garen",
  shyvana: "Shyvana", vayne: "Vayne",
};

/** Where an old title-derived /sealed slug of a one-champion deck goes now (its set's deck page), or null. Pure. The
 *  champion must sit right before "championdeck" or right after it (then the slug ends, or "limit", "display" or
 *  "riftbound" follows), so "…championdeckviktor" is never Vi and a slug cut before the name redirects nowhere. */
export function championDeckSlugRedirect(slug: string): string | null {
  if (!/^[a-z0-9]+$/.test(slug) || !slug.includes("championdeck") || /case|lots?|setof\d|\d+x|x\d+/.test(slug)) return null;
  const hits = Object.keys(CHAMPION_DECK_SETS).filter((c) => new RegExp(`championdeck${c}(?:$|limit|display|riftbound)|${c}championdeck`).test(slug));
  if (hits.length !== 1) return null;
  const c = hits[0];
  return sealedSlug(`${CHAMPION_DECK_SETS[c]}|Champion Deck (${CHAMPION_NAME[c]})${/display/.test(slug) ? " Display" : ""}`);
}

/** Where the old page of a set's deck "named" by several champions goes (2026-11-25): "lgc-champion-deck-tryndamere-ashe-
 *  lux-garen" is the four-deck set, any other several-champion bracket the set's plain deck page. One champion misspelt
 *  goes to its own deck ("sfd-champion-deck-fiona", a page until 22 Dec 2026, is Fiora's). Null otherwise. Pure. */
export function severalChampionDeckRedirect(slug: string): string | null {
  const m = slug.match(/^([a-z]{3})-champion-deck-([a-z-]+?)(-display)?$/);
  if (!m || !SETS.some((s) => s.code === m[1].toUpperCase())) return null;
  const named = new Set(m[2].split("-").map(flatChampion).filter((w) => w in CHAMPION_NAME));
  if (named.size === 1) {
    const own = sealedSlug(`${m[1].toUpperCase()}|Champion Deck (${CHAMPION_NAME[[...named][0]]})${m[3] ? " Display" : ""}`);
    return own === slug ? null : own;
  }
  if (named.size < 2) return null;
  return m[1] === "lgc" && LEGACY_FOUR.every((c) => named.has(c)) ? "lgc-champion-deck-set-4" : `${m[1]}-champion-deck${m[3] ?? ""}`;
}

/** A title-derived group key: a SET_LESS_GROUPS key when one fits, else the title's first 40 letters and digits. */
export function titleGroupKey(title: string): string {
  return setLessGroupKey(title) ?? title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 40);
}

/** Where a store-title group folds (lib/sealed-fold.ts): the product's own page, its set and its type. */
export interface FoldTarget { groupKey: string; setCode: string | null; productType: string }
interface FoldRow { groupKey: string; title: string; productType: string; setCode: string | null; retailer: string }

/** The page ONE title names: a set-less family's, else its set's page of the type the title classifies as, when that
 *  page exists in `existing`. Null when unsure: another language, no set, or no such page. Pure. */
function foldTargetFor(r: FoldRow, existing: ReadonlySet<string>): FoldTarget | null {
  const fam = foldFamily(r.title);
  if (fam) return { groupKey: fam.groupKey, setCode: null, productType: fam.productType };
  if (isForeignLanguageTitle(r.title)) return null;
  const raw = classifySealed(r.title);
  const set = detectSet(r.title) ?? looseSetCode(r.title, r.retailer) ?? championDeckSet(r.title, raw);
  if (!set) return null;
  const type = LEGACY_SEALED_TYPE[raw] ?? raw;
  const key = `${set}|${type}`;
  return existing.has(key) ? { groupKey: key, setCode: set, productType: type } : null;
}

/**
 * Which store-title groups of one market fold into a real product page, and where (2026-12-14, DECISIONS.md
 * "Store-title sealed pages fold into the real product"). A group folds only when EVERY store title in it names the
 * same page (an eBay-only group: every eBay title); one title that names nothing or another page keeps the group as it
 * is. Family pages and TCGplayer's own set-less pages are targets, never folded. Pure: rows are the market's stored
 * rows after canonicalSealedRow, `existing` every group key among them.
 */
export function foldTitleGroups(rows: readonly FoldRow[], existing: ReadonlySet<string>): Map<string, FoldTarget> {
  const byGroup = new Map<string, FoldRow[]>();
  for (const r of rows) {
    if (r.setCode != null || !isTitleGroupKey(r.groupKey) || sealedPageIndexable(r.groupKey)) continue;
    const list = byGroup.get(r.groupKey) ?? [];
    list.push(r);
    byGroup.set(r.groupKey, list);
  }
  const out = new Map<string, FoldTarget>();
  for (const [key, list] of byGroup) {
    const stores = list.filter((r) => !r.retailer.startsWith("ebay"));
    const voters = stores.length ? stores : list;
    let target: FoldTarget | null = null;
    let ok = true;
    for (const r of voters) {
      const t = foldTargetFor(r, existing);
      if (!t || (target && (t.groupKey !== target.groupKey || t.productType !== target.productType))) { ok = false; break; }
      target = t;
    }
    // An eBay-only group's rows are dropped, not moved, so it folds only into a page that is there to receive the visit.
    if (ok && target && !stores.length && !existing.has(target.groupKey)) ok = false;
    if (ok && target && target.groupKey !== key) out.set(key, target);
  }
  return out;
}

/** Where a set's old catch-all page ("<SET>|Sealed", slug "rad-sealed") goes once it is empty, or null. Until
 *  2026-11-21 Cardmarket's "Radiance Booster" (EUR 3.50) and spellnexus's "Riftbound Radiance Case English" (EUR 600)
 *  both fell to the bare "Sealed" type and shared that page; classifySealed now types them, so the page empties and
 *  its URL goes to the set's own hub (/sets/<slug>), never a 404. Only called when the slug has no group. */
export function setCatchAllRedirect(slug: string): string | null {
  const code = slug.match(/^([a-z]{3})-sealed$/)?.[1]?.toUpperCase();
  const set = code ? SETS.find((s) => s.code === code) : undefined;
  return set ? `/sets/${set.slug}` : null;
}

/** Where a page that a Pre-Rift ticket made goes now that a ticket is no product ("riftboundcasualprerift", 23 Dec 2026): the list of sealed
 *  products. A title that names a set never made one. Only called when the slug has no group. Pure. */
export function preRiftEntrySlugRedirect(slug: string): string | null {
  return /^[a-z0-9]+$/.test(slug) && slug.includes("prerift") ? "/sealed" : null;
}

/** Where an old /sealed slug of a SET_LESS_GROUPS product goes now (its title-derived keys made many: a key is letters
 *  and digits only, so its slug has no hyphen), or null. Never the page itself, a case or a lot. */
export function setLessSlugRedirect(slug: string): string | null {
  if (!/^[a-z0-9]+$/.test(slug) || /case|lots?$|setof\d|\d+x|x\d+/.test(slug)) return null;
  const g = SET_LESS_GROUPS.find((x) => slug.includes(x.word));
  if (!g) return null;
  const target = sealedSlug(g.groupKey);
  return slug === target ? null : target;
}

// Classify a sealed product into a specific type. Shared by store scraping and the
// TCGplayer catalogue so the same product groups together. Champion Decks keep the
// champion name so each is distinct (e.g. "Champion Deck (Viktor)").
// Champions that have Champion Decks (parens form on TCGplayer; free-form in store
// titles like "… Champion Deck - Vex" or "Jinx Champion Deck"). Longest names first
// so "Viktor"/"Vex" win before the short "Vi".
// Tryndamere and Ashe since 2026-10-25: Legacy's four Champion Decks are
// Tryndamere, Ashe, Lux and Garen (Riot's rundown), and stores already list
// them ("Riftbound Legacy Champion Deck Ashe English (PRESALE)"). Without them
// two different decks would share one "LGC|Champion Deck" group and one price.
// The list lives in ebay.ts since 2026-11-22: the eBay sealed search uses it to refuse another champion's deck.
const CHAMPIONS = SEALED_DECK_CHAMPIONS;
const LEGACY_FOUR = ["tryndamere", "ashe", "lux", "garen"];

// The sealed types whose identity a listing's OWN title can be trusted to
// state, used by the eBay pass to reject a result that belongs to a different
// group. Box vs case vs pack vs sleeved pack differ by a single word and by up
// to an order of magnitude in price, which is what makes a mix-up expensive and
// what makes this list exactly these four. See the check's own comment.
const SELF_TYPED = new Set(["Booster Box", "Booster Case", "Booster Pack", "Sleeved Booster"]);

/**
 * What an eBay listing's price is held against (sealedFloorCents asks for half of it): the cheapest shop, or the middle price once three
 * shops have the product in stock (2026-12-22). Held against the cheapest shop alone, "Radiance Booster Box" at GBP 42.30 passed because one
 * of eleven UK shops asks GBP 75, and deck displays at one deck's price passed because a shop lists one so too.
 */
export function shopReference(rows: readonly { retailer: string; priceCents: number; inStock: boolean }[]): number {
  return middleShopPrice(rows) ?? Math.min(...rows.map((r) => r.priceCents));
}

/** The middle price of the shops that have a product in stock, each shop once at its cheapest, or null under three shops. Pure. */
export function middleShopPrice(rows: readonly { retailer: string; priceCents: number; inStock: boolean }[]): number | null {
  const byShop = new Map<string, number>();
  for (const r of rows) if (r.inStock) byShop.set(r.retailer, Math.min(byShop.get(r.retailer) ?? Infinity, r.priceCents));
  const open = [...byShop.values()].sort((a, b) => a - b);
  if (open.length < 3) return null;
  return Math.round((open[Math.ceil(open.length / 2) - 1] + open[Math.floor(open.length / 2)]) / 2);
}

// Australian shops, and two in Canada, title ONE deck "Riftbound: League of Legends – Champion Deck Display – Unleashed: Vi" (23 Dec 2026), the same
// words a shop uses for the display of four. The title cannot tell them apart, the price can: those rows asked 0.76 to 1.46 times what the
// market's shops ask for the single deck, the displays under the same words 3.8 times and up. TCGplayer files by product, so its rows are
// not judged (nor are Cardmarket's), and neither is a title that states a count ("4CT", "Display of 4").
const DECK_DISPLAY_WORDS = /\bdecks?\s+display\b/i;
const STATES_A_COUNT = /\b(?:x\s*|(?:display|case|set|box)\s+of\s+)(?:[2-9]|1\d)\b|(?<!\bset\s*)\b(?:[2-9]|1\d)[\s-]*(?:x|ct|counts?|un|units?|pcs?|pieces?|decks?)\b|\(\s*(?:[2-9]|1\d)\b(?![\s-]*players?\b)|\b(?:two|three|four|six)\b/i;
const DISPLAY_SUFFIX = " Display";
// cardhub's price for what it does not sell yet: A$9,999.00, sold out (16 rows on 23 Dec 2026).
const PLACEHOLDER_CENTS = 999900;

/** Is a deck display's row priced as one deck? `deckMiddleCents` is the market's middle shop price for the single deck, null under three shops. Pure. */
export function oneDeckAsDisplay(
  r: { title: string; retailer: string; productType: string; priceCents: number },
  deckMiddleCents: number | null,
): boolean {
  if (deckMiddleCents == null || r.retailer === "tcgplayer" || r.retailer === CARDMARKET_RETAILER || !/\bDecks?\b.* Display$/.test(r.productType)) return false;
  return DECK_DISPLAY_WORDS.test(r.title) && !STATES_A_COUNT.test(r.title) && r.priceCents < deckMiddleCents * 2;
}

type DeckRow = { id: string; title: string; retailer: string; productType: string; groupKey: string; country: string; priceCents: number; inStock: boolean };

/** What to do with the deck display rows that are one deck: a shop's goes to the single deck's page, where the shop keeps the better of its two
 *  rows; eBay's goes. So does a display's sold-out placeholder: with the one-deck rows gone, it would be the price eBay's listings are held
 *  against. A market with under three shops for the deck borrows the American middle price. `emptied` names the display groups left with no row
 *  in a market ("AU|OGN|Champion Deck (Lee Sin) Display"), which the eBay pass still searches. Pure. */
export function planDeckDisplays<T extends DeckRow>(rows: readonly T[]): { drop: string[]; refile: T[]; emptied: string[] } {
  const key = (country: string, groupKey: string) => `${country}|${groupKey}`;
  const shopRows = new Map<string, T[]>();
  const left = new Map<string, number>();
  for (const r of rows) {
    const k = key(r.country, r.groupKey);
    left.set(k, (left.get(k) ?? 0) + 1);
    if (!r.retailer.startsWith("ebay") && r.retailer !== CARDMARKET_RETAILER) shopRows.set(k, [...(shopRows.get(k) ?? []), r]);
  }
  const deckMiddle = (country: string, deck: string): number | null => {
    const own = middleShopPrice(shopRows.get(key(country, deck)) ?? []);
    if (own != null) return own;
    const us = middleShopPrice(shopRows.get(key("US", deck)) ?? []);
    return us == null ? null : convertCents(us, "USD", currencyOf(country as Country));
  };
  const drop: string[] = [];
  const refile: T[] = [];
  const emptied: string[] = [];
  for (const r of rows) {
    if (!r.groupKey.endsWith(DISPLAY_SUFFIX) || !/\bDecks?\b/.test(r.productType)) continue;
    const deck = r.groupKey.slice(0, -DISPLAY_SUFFIX.length);
    if (r.retailer !== "tcgplayer" && r.priceCents === PLACEHOLDER_CENTS && !r.inStock) drop.push(r.id);
    else if (!oneDeckAsDisplay(r, deckMiddle(r.country, deck))) continue;
    else if (r.retailer.startsWith("ebay")) drop.push(r.id);
    else {
      const own = (shopRows.get(key(r.country, deck)) ?? []).filter((d) => d.retailer === r.retailer);
      const better = own.every((d) => (r.inStock !== d.inStock ? r.inStock : r.priceCents < d.priceCents));
      if (better) {
        drop.push(...own.map((d) => d.id));
        refile.push({ ...r, groupKey: deck, productType: r.productType.slice(0, -DISPLAY_SUFFIX.length) });
      } else drop.push(r.id);
    }
    const k = key(r.country, r.groupKey);
    left.set(k, left.get(k)! - 1);
    if (left.get(k) === 0) emptied.push(k);
  }
  return { drop, refile, emptied };
}

/** Applies planDeckDisplays to the stored rows. Before the eBay pass, so eBay's listings are held against real displays, and in the clean-up. */
async function fileDeckDisplays(): Promise<{ dropped: number; emptied: string[] }> {
  const { drop, refile, emptied } = planDeckDisplays(
    await prisma.sealedListing.findMany({
      select: { id: true, title: true, retailer: true, productType: true, groupKey: true, country: true, priceCents: true, inStock: true },
    }),
  );
  if (drop.length) await prisma.sealedListing.deleteMany({ where: { id: { in: drop } } });
  for (const r of refile) await prisma.sealedListing.update({ where: { id: r.id }, data: { groupKey: r.groupKey, productType: r.productType }, select: { id: true } });
  if (drop.length || refile.length) console.log(`Sealed deck displays: ${refile.length} filed as the single deck, ${drop.length} left out.`);
  return { dropped: drop.length, emptied };
}

/** Where a set's deck display page goes once it has no row in any market ("ven-champion-deck-display", one eBay row until 24 Dec 2026): the set's
 *  hub. Only called when the slug has no group. Pure. */
export function deckDisplaySlugRedirect(slug: string): string | null {
  const code = slug.match(/^([a-z]{3})-(?:champion|showdown|trial)-decks?(?:-[a-z0-9-]+)?-display$/)?.[1]?.toUpperCase();
  const set = code ? SETS.find((x) => x.code === code) : undefined;
  return set ? `/sets/${set.slug}` : null;
}

const SET_NAME_CASE = /\b(?:origins|spirit\s*forged|unleashed|vendetta|radiance|legacy|reckoning)\s+case\b/;

export function classifySealed(title: string): string {
  const t = title.toLowerCase();
  // A bracket after "Champion Deck" names the champion ("Champion Deck (Viktor)"), unless it is a shipping or pre-order
  // note: "Shyvana Champion Deck (Ships April 2027)" and "Legacy Champion Deck (Pre Order)" (2026-11-24) were filed as
  // decks named "Ships April 2027" and "Pre Order", each its own one-store page.
  const paren = title.match(/champion\s*deck\s*\(([^)]+)\)/i)?.[1]?.trim();
  // A bracket naming several champions is not one deck (2026-11-25): universetcg's "Legacy Champion Deck (Tryndamere,
  // Ashe, Lux, Garen)" (EUR 100, four decks at EUR 25) had its own one-store page beside "Champion Deck Set (4)".
  const parenChamps = paren ? new Set([...paren.matchAll(new RegExp(CHAMPIONS.source, "gi"))].map((m) => flatChampion(m[1]))) : new Set<string>();
  if (parenChamps.size > 1) {
    const allFour = LEGACY_FOUR.every((c) => parenChamps.has(c)) && !/\/|\bor\b/i.test(paren!);
    if (allFour) return "Champion Deck Set (4)";
  }
  const rawChamp = (paren && parenChamps.size <= 1 && !/\b(?:pre[\s-]*orders?|pre[\s-]*sale|presell|ships?|shipping|english|limit|\d{4})\b/i.test(paren) ? paren : null) || title.match(CHAMPIONS)?.[1];
  // A known champion keeps its one spelling: "Origin LeeSin champion deck" (Mayhem Collectables) is the Lee Sin deck.
  const champ = parenChamps.size > 1 ? null : rawChamp ? CHAMPION_NAME[flatChampion(rawChamp)] ?? rawChamp.toLowerCase().replace(/\s+/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()) : null;
  if (PROVING_GROUNDS_2ND.test(title)) return "Proving Grounds 2nd Edition";
  if (/proving\s*grounds/.test(t)) return /\bcase\b/.test(t) ? "Proving Grounds Case" : "Proving Grounds";
  // Legacy's four Champion Decks sold together (2026-11-01): "Legacy - Champion
  // Deck - Set of 4" and "Legacy - Showdown Decks (Set of 4)" are the same
  // four-deck bundle, never one deck (whose group it shared) and never a
  // Showdown Decks pair (Legacy has none). "Lot de 4 Champion Decks" (ludisphere EU, EUR 79.90, 22 Dec 2026) is the same four.
  if (/(?:champion|showdown)\s*decks?/.test(t) && /(?:set|lot)\s*(?:of|de)\s*(?:4|four)|\b4\s*decks\b|all\s*four/.test(t)) return "Champion Deck Set (4)";
  // Cardmarket calls the pack a "… Nexus Night Promo Booster" (2026-11-21): it fell to the bare "Sealed" catch-all.
  if (/nexus\s*night\s*(?:\d+\s*)?(?:promo\s*)?(?:pack|booster)/.test(t)) return "Nexus Night Pack";
  // Origins' Trial Decks (Cardmarket: "Jinx Trial Deck", "Yasuo Trial Deck"): four products, one per champion, each its
  // own group. They shared OGN|Sealed with a EUR 4.99 booster and a EUR 2,250 promo booster until 2026-11-21.
  if (/\btrial\s*deck\b/.test(t)) {
    const who = title.match(/\b([A-Za-z']+)\s+trial\s*deck\b/i)?.[1];
    return who ? `Trial Deck (${who[0].toUpperCase()}${who.slice(1).toLowerCase()})` : "Trial Deck";
  }
  // The Radiance Showdown Decks are also sold as "Champion Deck: Evelynn Vs.
  // Seraphine" (Alt F4, 2026-09-24) — a head-to-head pair is the Showdown Decks
  // product, never a single Champion Deck, so "<a> vs <b>" wins first. It had
  // been filing that listing as a one-store "Radiance Champion Deck" group.
  if (/champion\s*deck/.test(t) && /\bvs\.?\s/.test(t)) return /\bdisplay\b/.test(t) ? "Showdown Decks Display" : "Showdown Decks";
  if (/champion\s*deck/.test(t)) { const n = champ ? ` (${champ})` : ""; return /\bdisplay\b/.test(t) ? `Champion Deck${n} Display` : `Champion Deck${n}`; }
  // MUST stay ahead of the `\bdisplay\b` catch-all below. "Vendetta - Showdown
  // Decks: Zed vs Shen Display" is a display of DECKS, but that catch-all read the
  // word "Display" and typed it as a Booster Box — so it landed in VEN|Booster Box
  // alongside the real Vendetta Booster Display and, being first in the canonical
  // image map, put a picture of two decks on the booster-box tile. Any future
  // "<something> Display" that isn't a booster display needs a rule up here too.
  if (/showdown\s*decks?/.test(t)) return /\bdisplay\b/.test(t) ? "Showdown Decks Display" : "Showdown Decks";
  // "Riftbound: Radiance: Starter Deck: Evelynn vs Seraphine Display (x 4 indv.)" (Progress CCG US, US$57.88) hit the
  // `\bdisplay\b` catch-all and published as the set's Booster Box beside the real ~US$100+ displays (wrong-price
  // report, 2026-11-30). A head-to-head "starter deck <a> vs <b>" pair is the Showdown Decks product, as above.
  if (/starter\s*(?:deck|set)/.test(t) && /\bvs\.?\s/.test(t)) return /\bdisplay\b/.test(t) ? "Showdown Decks Display" : "Showdown Decks";
  if (/sleeved\s*booster/.test(t)) return /\[set of|art\s*bundle/.test(t) ? "Sleeved Booster (Art Set)" : "Sleeved Booster";
  // `booster case` — the plainest way anyone writes it — was NOT in this
  // alternation until 2026-09-20, so "League of Legends Riftbound TCG: Origins
  // Booster Case English Sealed" and "Radiance Booster Case (PREORDER-OCTOBER)"
  // both fell through to the bare "Sealed" catch-all at the bottom, and
  // "Spiritforged Sealed Booster Case 6x Booster Box ENG" fell to Booster Box on
  // its second half. Found by running classifySealed() back over every stored
  // title (scripts/diagnose-sealed.ts).
  //
  // ADJACENT WORDS ONLY, deliberately: a bare /\bcase\b/ here would retype
  // "Origins Booster Box … FRESHLY FROM A CASE" — a single box — as a case,
  // which is the exact defect reported against the eBay US OGN case row.
  // `case <N> booster box` covers the other half of how a case is written, where
  // the word "case" is NOT next to "booster": "Unleashed Case (6x Booster
  // Boxes)", "FACTORY SEALED CASE OF 6 BOOSTER BOX". Adjacency alone typed the
  // first of those as a Booster Box — it says "Booster Boxes" and nothing else
  // matched — and the eBay veto then correctly dropped a genuine AU case
  // listing for disagreeing with its group. Found in the first forced import
  // after the veto shipped, which is exactly what that log line is for.
  //
  // The COUNT is what makes this safe, and it is why the digit is required
  // rather than a bare /\bcase\b/: "x1 Riftbound: Origins Booster Box … FRESHLY
  // FROM A CASE" is one box, has no multiplier next to "booster box", and must
  // keep typing as a Booster Box — that listing is the whole reason this rule is
  // careful.
  if (/booster\s*case|(?:display|booster\s*box|sealed)\s*case|booster\s*display\s*case|case\s*[([]?\s*(?:of\s*)?\d+\s*x?\s*[)\]]?\s*booster\s*box/.test(t)) return "Booster Case";
  // "Riftbound Radiance Case English" (spellnexus, 2026-11-21): a set's own name, then "case", is that set's booster
  // case (EUR 600-900, six boxes); it fell to the bare "Sealed" catch-all beside the set's EUR 3 Cardmarket booster.
  // Only the set name right before "case", so a Vault Bundle Case (above) or "… from a case" never reads as one.
  if (SET_NAME_CASE.test(t)) return "Booster Case";
  if (/booster\s*box|booster\s*display|display\s*box|\bdisplay\b/.test(t)) return "Booster Box";
  if (/pre-?rift\s*event\s*kit/.test(t)) return "Pre-Rift Event Kit";
  if (/pre-?rift|event\s*kit|pre-?release\s*kit/.test(t)) return "Pre-Rift Kit";
  if (/bulk\s*runes/.test(t)) return /\bcase\b/.test(t) ? "Bulk Runes Case" : "Bulk Runes";
  if (/arcane\s*box\s*set|box\s*set/.test(t)) return "Box Set";
  // BEFORE the generic Bundle rule below, which would otherwise swallow the Player
  // Bundle on its bare "bundle" and file the two halves of one collection under
  // different product types. Two distinct types, not one: they are different
  // products at different prices ($360 vs $70) with different contents, and the
  // Signature Edition is the serialised/signed one people are actually searching for.
  // Riot's 2026 drawing products (lib/riot-drawings.ts), ahead of the T1 and
  // generic Bundle rules for the same reason as the T1 Player Bundle: "Worlds
  // 2026 Bundle" carries the bare word "bundle".
  if (KDA_COLLECTION.test(title)) return "K/DA Couture Collection";
  if (WORLDS_2026.test(title)) return "Worlds 2026 Edition";
  if (T1_COLLECTION.test(t) && /signature\s*edition|signature\s*set/.test(t)) return "T1 Signature Edition";
  if (T1_COLLECTION.test(t) && /player\s*bundle/.test(t)) return "T1 Player Bundle";
  // A bare "Vault" IS the Vault Bundle (2026-09-24). This rule used to return a
  // separate "Vault" type on the belief that "Radiance Vault" was its own SKU;
  // UVS's retailer sheet lists one — the Vault Bundle, UVSRB05VB01, US$34.99 —
  // and stores title it "Radiance Vault", "Vault Bundle" or "Radiance Bundle" at
  // the same price. Two types split one product into two half-empty rows in
  // every market ("Radiance Vault" 5 stores, "Radiance Bundle" 4, in the UK).
  // A CASE of Vault Bundles (TCGplayer "Radiance - Vault Bundle Case", ~US$1,600)
  // must not fall into the ~US$35 Bundle row below — it has no "booster" or
  // "display" beside "case", so the Booster Case rule above does not see it.
  // "Riftbound: Radiance: Vault Bundle Master Carton (x12 indv.)" (Progress CCG US, US$499.99) hit the bare `bundle` rule
  // below and sat in the Vault Bundle row beside ~US$35 stores (2026-12-02): a master carton is a CASE of the product.
  if (/(?:vault|bundle)\s*(?:bundle\s*)?(?:case\b|master\s*carton)/.test(t)) return "Bundle Case";
  if (/vault\s*bundle|\bvault\b|worlds\s*bundle|booster\s*bundle|\bbundle\b|gift\s*box/.test(t)) return "Bundle";
  if (/two[-\s]?player|starter|precon/.test(t)) return "Starter Set";
  if (/\btin\b/.test(t)) return "Tin";
  if (/promo\s*pack/.test(t)) return "Promo Pack";
  // Cardmarket's own name for a booster pack is "<Set> Booster" ("Radiance Booster", EUR 3.50), so every set's pack sat
  // in "<SET>|Sealed" with that set's EUR 600+ case (2026-11-21). A title ENDING in "booster" names one pack; a
  // promos booster ("Project K Promos Booster", EUR 2,250) is not the set's pack and stays out.
  if (/\bbooster\s*$/.test(t) && !/\bpromos?\s+booster\s*$/.test(t)) return "Booster Pack";
  if (/booster\s*pack|\bblister\b|\bpack\b/.test(t)) return "Booster Pack";
  return "Sealed";
}

/**
 * Does this URL actually serve an image? A HEAD is enough (the CDN answers 403 for
 * a product it has no asset for) and costs no bandwidth. Anything other than a 2xx
 * with an image content-type counts as missing — including a network error, since
 * "we could not confirm a real photo" and "there is no real photo" should both fall
 * back to the on-brand graphic rather than ship a broken tile.
 */
export async function imageExists(url: string): Promise<boolean> {
  try {
    const r = await fetch(url, { method: "HEAD", headers: UA });
    return r.ok && (r.headers.get("content-type") ?? "").startsWith("image/");
  } catch {
    return false;
  }
}

/** Run `fn` over `items` with at most `limit` in flight. */
async function mapLimit<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) await fn(items[i++]);
    })
  );
}

// Map a TCGplayer setName to our set code (null for cross-set promo products).
// Canonical implementation lives in lib/tcgplayer.ts — imported, not re-declared,
// so the two can't drift apart when a new set is added.

/**
 * Riftbound products from a WOOCOMMERCE store, in the Shopify shape this file
 * already parses (see lib/woocommerce.ts for why the adapter speaks that shape
 * rather than adding a second pipeline).
 *
 * Unlike the singles importer's equivalent this does NOT filter out sealed
 * categories — sealed is what this importer wants, so it takes every Riftbound
 * category the store has and lets looksSealed()/isRiftboundSealed() below do the
 * selecting, exactly as they do for a Shopify store's collections.
 */
async function fetchWooSealedProducts(store: RetailerInfo): Promise<ShopifyProd[]> {
  const allowed = await robotsAllows(store.base);
  if (!allowed("/wp-json/wc/store/v1/products")) return [];
  const categories = await discoverWooRiftboundCategories(store.base, store.collections ?? []);
  const out: ShopifyProd[] = [];
  const seen = new Set<number>();
  for (const [i, id] of categories.entries()) {
    if (i > 0) await sleep(REQUEST_DELAY_MS);
    for (const p of await fetchWooCategory(store.base, id)) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      out.push({ title: decodeEntities(p.name), handle: p.slug, variants: wooVariants(p), url: p.permalink } as ShopifyProd);
    }
  }
  return out;
}

export async function importSealed(): Promise<number> {
  let count = 0;
  // Sealed-only stores (lib/sealed-stores.ts) are read exactly like the
  // registry's Shopify stores; they are just kept out of RETAILERS.
  const allStores = [...RETAILER_LIST, ...SEALED_ONLY_SHOPIFY] as RetailerInfo[];
  const denied = deniedKeys(allStores, await loadDenylist()); // shared scam denylist (price-import purges their rows)
  const closed = await closedStoreKeys(allStores, "sealed"); // they take no online orders, or post none (lib/closed-shops.ts)
  for (const store of allStores) {
    if (denied.includes(store.key)) continue;
    const cc = store.country ?? "AU";
    // Currency guard at the source too (lib/offer-currency.ts): never write a
    // row a market would have to refuse. Logged, so a misconfigured store is
    // visible in the import log rather than silently empty.
    if (storeCurrency(store.key) !== currencyOf(cc)) {
      console.warn(`Sealed: skipped ${store.key} — charges ${storeCurrency(store.key)}, market ${cc} is ${currencyOf(cc)}.`);
      continue;
    }
    const seen = new Set<string>();
    const rows = new Map<string, any>(); // groupKey+store -> row (cheapest per store/product)
    let scraped = false; // did we actually read products (vs an empty/failed fetch)?

    // WooCommerce stores are read through the Store API instead of Shopify
    // collections — and for THIS importer they are the whole reason the adapter
    // exists. The 2026-08-23 eurozone sweep found the EU's WooCommerce shops
    // carry Riftbound SEALED and essentially no singles (one shop, one card,
    // across 41 stores with a Riftbound category), so the singles importer gets
    // almost nothing from them while this one gets a real EUR sealed market.
    //
    // Batched into ONE list rather than per-handle because the Store API is
    // queried by category id, and category discovery already de-duplicates.
    // `strict` marks a batch read from a general pre-order collection, whose
    // titles must name Riftbound outright (STRICT_RIFTBOUND) — see
    // PREORDER_COLLECTION.
    // `own` marks the store's own configured/Riftbound collections: a read of one
    // licenses the replace below even when it is read strictly (strictTitles).
    const batches: { products: ShopifyProd[]; strict: boolean; own?: boolean }[] = [];
    // The Card Hive's own Firebase shop (lib/cardhive.ts): its non-single documents (2026-12-18, the shop asked).
    if (store.platform === "cardhive") {
      batches.push({ products: await fetchCardHiveSealedProducts(store.base), strict: false, own: true });
    } else if (store.platform === "googlefeed") {
      continue; // a Google Merchant feed store (lib/googlefeed-store.ts) is read for singles only
    } else if (store.platform === "woocommerce") {
      batches.push({ products: await fetchWooSealedProducts(store), strict: false });
    } else if (store.platform === "squarespace") {
      // Its shop paths' ?format=json, read only with the owner's recorded yes (lib/squarespace.ts).
      const paths = store.sealedCollections ?? [];
      if (!paths.length) continue;
      batches.push({ products: await fetchSquarespaceStoreProducts(store, paths), strict: false, own: true });
    } else if (store.platform === "bigcommerce" || store.platform === "shopware") {
      // Its sealed category paths, read like a configured collection (lib/storefront-html.ts);
      // a store with none configured is singles-only here.
      const paths = store.sealedCollections ?? [];
      if (!paths.length) continue;
      batches.push({ products: await fetchHtmlStoreProducts(store, paths), strict: false, own: true });
    } else {
      // Auto-discover from the sitemap, but fall back to the store's configured
      // collections (some stores' sitemaps don't expose their collection handles —
      // some sealed stores were being skipped). Mirrors price-import.ts.
      const found = (store.collections ?? []).includes(WHOLE_CATALOGUE) ? { riftbound: [], preorder: [] } : await discoverCollections(store.base);
      const handles = Array.from(new Set([...found.riftbound, ...(store.collections ?? [])]));
      if (!handles.length) continue;
      // A configured collection on a sealed-only store may be a big general one
      // (The Games Corner's "tcgs", Riftbound on page 12): its own page budget.
      // `strictTitles`: that collection carries every game, so its titles must
      // name Riftbound outright — the loose hint let "Magic the Gathering Origins
      // Booster Box" through as an Origins box.
      const own = store as { maxPages?: number; strictTitles?: boolean };
      const pages = own.maxPages ?? DEFAULT_COLLECTION_PAGES;
      for (const handle of handles) batches.push({ products: await fetchProducts(store.base, handle, cc, pages), strict: !!own.strictTitles, own: true });
      // Pre-order collections are read AFTER the Riftbound ones, so a product in
      // both is taken from the Riftbound collection first (`seen` below).
      for (const handle of found.preorder.filter((h) => !handles.includes(h))) {
        batches.push({ products: await fetchProducts(store.base, handle, cc), strict: true });
      }
    }

    for (const { products, strict, own: ownBatch } of batches) {
      // A pre-order collection that yields nothing (or 404s) must not count as
      // a successful read — it would license the delete-and-replace below on a
      // store whose real collections failed.
      if (products.length && (!strict || ownBatch)) scraped = true;
      for (const p of products) {
        if (seen.has(p.handle)) continue;
        const title = p.title ?? "";
        if (strict && !STRICT_RIFTBOUND.test(title)) continue; // another game's pre-order
        seen.add(p.handle);
        if (!looksSealed(title)) continue;
        if (isForeignLanguageAddress(title, p.handle)) continue; // "… Jinx - SC" at …-simplified-chinese-en
        if (!isRiftboundSealed(title)) continue; // drop non-Riftbound + unreleased sets
        const priced = p.variants.filter((v) => parseFloat(v.price) > 0);
        if (!priced.length) continue;
        const avail = priced.filter((v) => v.available);
        // A title that says it can only be bought in the shop is never "in stock" here:
        // the buy button would promise a box nobody can order (US sweep 2026-11-25).
        const inStock = avail.length > 0 && !isInStoreOnlyTitle(title) && !closed.has(store.key);
        const pool = avail.length > 0 ? avail : priced;
        const type = classifySealed(title);
        const setCode = sealedSetCode(title, type);
        // Price-sanity: ignore variants priced implausibly low for the product type —
        // a $1 "deposit"/sample/add-on variant on a real Booster Case, or an outright
        // mis-listing. Taking the raw MIN across all variants otherwise surfaces e.g. a
        // $1.08 "Booster Case" at the top of the homepage's cheapest-sealed column.
        // If NO variant clears the per-type floor, the product is dropped entirely.
        const floor = sealedFloorCents(type);
        const inFloor = pool.filter((v) => Math.round(parseFloat(v.price) * 100) >= floor);
        if (!inFloor.length) continue;
        const cheapestVar = inFloor.reduce((a, b) => (parseFloat(b.price) < parseFloat(a.price) ? b : a));
        const priceCents = Math.round(parseFloat(cheapestVar.price) * 100);
        const groupKey = setCode ? `${setCode}|${type}` : titleGroupKey(title);
        const key = `${groupKey}|${store.key}`;
        const prev = rows.get(key);
        if (prev && (prev.inStock || !inStock) && prev.priceCents <= priceCents) continue;
        rows.set(key, {
          groupKey,
          title,
          productType: type,
          setCode,
          retailer: store.key,
          retailerName: store.name,
          priceCents,
          // The priced variant on the URL, in-stock Shopify rows only: the buy link
          // opens checkout with exactly it (lib/checkout-link.ts).
          url: inStock && isShopify(store) && !p.url ? withShopifyVariant(productUrl(store.base, p), cheapestVar.id) : productUrl(store.base, p),
          imageUrl: p.images?.[0]?.src ?? null,
          country: cc,
          inStock,
        });
      }
    }
    // Refresh when the scrape succeeded — this also CLEARS stale rows when a
    // previously mis-detected single no longer matches (rows.size can be 0). If
    // the fetch failed entirely (no products at all), keep the existing rows.
    //
    // In-store-only locks (RetailerInfo.purchaseLockPages): re-read each in-stock
    // row's product page and switch it OFF when the theme locks it. One-way on
    // purpose — this can only remove a false "open", never invent one — and a
    // page that fails to load leaves the row exactly as products.json said.
    if (scraped && store.purchaseLockPages && rows.size) {
      const allowed = await robotsAllows(store.base);
      let first = true;
      for (const row of rows.values()) {
        if (!row.inStock || !allowed(new URL(row.url).pathname)) continue;
        if (!first) await sleep(REQUEST_DELAY_MS);
        first = false;
        const html = await fetchText(row.url);
        if (html && isPurchaseLocked(html)) {
          row.inStock = false;
          console.log(`Sealed: ${store.key} — ${row.title} is locked to in-store purchase; stored as not in stock.`);
        }
      }
    }
    if (scraped) {
      await prisma.sealedListing.deleteMany({ where: { retailer: store.key } });
      if (rows.size) await prisma.sealedListing.createMany({ data: Array.from(rows.values()) });
      count += rows.size;
    }
  }

  count += await importProductPageStores();
  count += await importFeedStores();
  const { emptied } = await fileDeckDisplays();

  // eBay sealed prices per market (best-effort; skips when rate-limited).
  //
  // This used to search the AU marketplace only and hardcode `country: "AU"` on
  // every row, which meant the US — our DEFAULT market and the largest share of
  // traffic — had NO eBay sealed listings at all. Its sealed comparison was
  // TCGplayer plus US Shopify stores, on the highest-value category we carry:
  // booster boxes are the biggest baskets on the site. That was a structural
  // zero, not a ranking problem, and no amount of placement work could reach it.
  //
  // Cost is not the reason it was AU-only: sealed is a few dozen product groups,
  // not the ~1,400-card singles catalogue, so a full market sweep across all
  // six markets (AU/US/UK/SG/CA/EU) is ~160 Browse calls against a ~4,400
  // budget. It is rounding error — which is why this list does not rotate the
  // way the singles pass now does (see EBAY_SEALED_MARKETS below).
  //
  // Deploys (push) set EBAY_REFRESH=false so they never spend eBay quota; only
  // scheduled / manual runs search eBay (and even then, within the live budget).
  //
  // ONCE A DAY, NOT EVERY RUN (2026-08-20). This import runs on every scheduled
  // invocation (twice daily, 07:00/19:00 UTC), unlike the singles pass which
  // gates itself on staleness. Sealed inventory does not move twice a day, so
  // the second run was pure waste — real Browse calls spent re-searching the
  // same ~30 product groups per market a few hours after the first pass already
  // refreshed them. Gated the same way singles is: due if the newest eBay-sealed
  // row is over 20h old, or EBAY_FORCE=1 bypasses it. The store-scrape and
  // TCGplayer halves above are UNCHANGED — they cost no Browse quota, so there is
  // no reason to make those any staler than the schedule already gives them.
  if (isEbayEnabled() && process.env.EBAY_REFRESH !== "false") {
    const newestEbaySealed = await prisma.sealedListing.findFirst({
      where: { retailer: { startsWith: "ebay" } },
      orderBy: { lastSeen: "desc" },
      select: { lastSeen: true },
    });
    const staleCutoff = new Date(Date.now() - 20 * 3600_000);
    const forced = process.env.EBAY_FORCE === "1";
    const due = forced || !newestEbaySealed || newestEbaySealed.lastSeen < staleCutoff;
    if (due) {
      await primeEbayBudget(); // respect the live daily quota for sealed searches too
      // Cross-market trusted-reference fallback (2026-09-01): a market with NO
      // local store/TCGplayer listing for a product — e.g. no current AU
      // stockist for an older set's booster box — used to fall back to the
      // flat per-type SEALED_MIN_CENTS floor alone, with no real price to
      // anchor against. That floor is a generic "not obviously an accessory"
      // sanity check, not a "not obviously a different, far-cheaper foreign
      // printing" one — a genuine Chinese-print box, undisclosed in an
      // all-English title from a seller eBay doesn't flag as China-based,
      // clears a flat $40 floor easily while trading for a fraction of what
      // the real English product does. Building this map ONCE, before the
      // market loop, and reusing getSealedGroups' own 15-minute memo (each
      // market gets fetched again inside refreshEbaySealedMarket below, for
      // its own market's search — same cache, no extra DB cost) means every
      // market can borrow another market's real reference price instead.
      const elsewhere = new Map<string, SealedGroup>(); // a group's name and type, for a market whose own rows were all one deck
      const marketRefs = new Map<string, Map<string, { cents: number; currency: string }>>();
      for (const m of EBAY_SEALED_MARKETS) {
        // Pre-order groups included too (2026-09-14): a set with no local
        // non-eBay reference in the market being searched can still borrow one
        // from wherever it DOES have store/TCGplayer coverage, same as a
        // shipped set — Radiance already has real pre-order listings in some
        // markets before others. Both calls hit the same getAllSealedGroups
        // memo for this country (see its own comment above), so this costs
        // nothing extra.
        const groups = [...(await getSealedGroups(m.country)), ...(await getPreorderGroups(m.country))];
        const currency = currencyOf(m.country);
        for (const g of groups) {
          if (!elsewhere.has(g.groupKey)) elsewhere.set(g.groupKey, g);
          const nonEbay = g.listings.filter((l) => !l.retailer.startsWith("ebay"));
          if (!nonEbay.length) continue;
          const byCountry = marketRefs.get(g.groupKey) ?? new Map<string, { cents: number; currency: string }>();
          byCountry.set(m.country, { cents: shopReference(nonEbay), currency });
          marketRefs.set(g.groupKey, byCountry);
        }
      }
      for (const mkt of EBAY_SEALED_MARKETS) {
        if (isEbayRateLimited()) break;
        const seeds = emptied.flatMap((k) => {
          const g = k.startsWith(`${mkt.country}|`) ? elsewhere.get(k.slice(mkt.country.length + 1)) : undefined;
          return g ? [{ ...g, listings: [] }] : [];
        });
        count += await refreshEbaySealedMarket(mkt, marketRefs, seeds);
      }
      // The ops monitor and the eBay quota board read this line (sealed first, owner 2026-11-19).
      console.log(`eBay sealed: spent ${ebaySpentThisRun()} Browse calls this run.`);
    } else {
      console.log("eBay sealed: skipped (refreshed within the last 20h).");
    }
  }

  // TCGplayer's official sealed catalogue (US market prices) — adds products the
  // store scrape misses (Champion Decks, cases, sleeved boosters, Pre-Rift kits,
  // Nexus Night packs). Isolated so a hiccup never fails the rest.
  try {
    count += await refreshTcgplayerSealed();
  } catch (e) {
    console.warn("TCGplayer sealed import failed:", e);
  }

  // Self-heal: drop any stored rows that no longer qualify (e.g. a store that
  // failed to re-scrape this run still holds an old mis-detected single, or rows
  // from before the filters tightened).
  await cleanupStaleSealed();

  // AFTER cleanup, not before: recording first-seen for a row cleanupStaleSealed
  // is about to delete would leave a permanent tracking entry for a product that
  // never actually qualified.
  await recordSealedFirstSeen();

  return count;
}

// Insert a first-seen row for every (groupKey, country) currently in
// SealedListing that doesn't already have one — see SealedGroupFirstSeen's
// schema comment for why this can't just be a column on SealedListing itself.
// skipDuplicates makes every already-tracked group a no-op, so a group's
// firstSeenAt is written exactly once and never moves again.
//
// GROUP BY via $queryRaw, deliberately not `findMany({ distinct: [...] })`:
// Prisma's `distinct` dedupes in the CLIENT, so the emitted SQL has no DISTINCT
// and no LIMIT — it drags back every SealedListing row just to compute a
// two-column pair list (see tests/prisma-client-side-distinct.test.ts for the
// 2026-08-22 incident this guards against; that test would fail this file).
export async function recordSealedFirstSeen(): Promise<void> {
  const pairs = await prisma.$queryRaw<{ groupKey: string; country: string }[]>`
    SELECT "groupKey", "country" FROM "SealedListing" GROUP BY "groupKey", "country"
  `;
  if (!pairs.length) return;
  await prisma.sealedGroupFirstSeen.createMany({ data: pairs, skipDuplicates: true });
}

// Sealed product types NOT worth an eBay call.
//
// A single booster pack is the one sealed product where an eBay listing tells a
// buyer nothing useful. The whole category on eBay is resellers breaking boxes,
// weighed/mapped packs and repacks — prices sit far above the per-pack cost of a
// box and bear no relation to the sealed-product market we are actually
// comparing. Every other type (boxes, cases, Proving Grounds, Champion Decks,
// bundles, Nexus Night packs, tins, starter sets) is a discrete product with a
// real secondary market, and those all keep their eBay search.
//
// "Sleeved Booster" is deliberately NOT here — classifySealed gives it its own
// type, it is a distinct collectable product, and it is not what this excludes.
const EBAY_SEALED_SKIP_TYPES = new Set(["Booster Pack"]);

export function ebaySealedWorthSearching(productType: string): boolean {
  return !EBAY_SEALED_SKIP_TYPES.has(productType);
}

/** A set's catch-all page ("OGN|Sealed"): what no rule could name, so nothing eBay can be asked for. On 22 Dec 2026 it held a six-box case
 *  (EUR 1,250, beside Cardmarket's "Project K Promos Booster") and a Radiance Vault (CA$64.95, beside a card album). A set-less "Sealed" group
 *  is one named product (the Secret Garden Box) and keeps its search. Pure. */
export function isSetCatchAll(g: { setCode: string | null; productType: string }): boolean {
  return g.setCode != null && g.productType === "Sealed";
}

/** The marketplaces sealed is searched on, in priority order. */
const EBAY_SEALED_MARKETS = [
  { country: "US", marketplace: "EBAY_US", retailer: "ebay_us" },
  { country: "AU", marketplace: "EBAY_AU", retailer: "ebay" },
  { country: "UK", marketplace: "EBAY_GB", retailer: "ebay_uk" },
  { country: "SG", marketplace: "EBAY_SG", retailer: "ebay_sg" },
  // Added 2026-08-20 — CA was the only tracked market with no eBay sealed
  // presence (singles derive CA from the US pass to skip a ~1,400-card
  // catalogue sweep, but sealed is only ~30 product groups here, so a REAL
  // native search is cheap enough — see the cost note above — and simpler
  // than an FX-converted synthetic like TCG_CA). Reuses EBAY_CA_RETAILER so
  // this shares an identity with the singles importer's "ebay_ca" retailer key
  // even though the derivation differs; both tables are independent, so
  // there's no collision risk in reusing the name.
  { country: "CA", marketplace: "EBAY_CA", retailer: EBAY_CA_RETAILER },
  // Added 2026-08-23 with the EU market, for the same reason CA was added above
  // and on the same cost argument: sealed is ~30 product groups, not a ~350-card
  // catalogue sweep, so a native EUR search is cheap. Note this list does NOT
  // rotate — unlike the singles pass, where EU takes turns with UK and SG (see
  // EBAY_ROTATING_MARKETS in price-import.ts). At ~30 groups a market it does
  // not need to; if that ever changes, this is the list to rotate, not that one.
  { country: "EU", marketplace: "EBAY_ES", retailer: "ebay_eu" },
] as const;

/**
 * One market's eBay sealed pass. Returns the number of rows written.
 *
 * Retailer keys match the singles importer (`ebay`, `ebay_us`, `ebay_uk`,
 * `ebay_sg`, `ebay_ca`) so every existing `retailer.startsWith("ebay")` test —
 * brand colouring, buy-button labels, affiliate tagging, the admin breakdown —
 * classifies these rows without a change.
 */
async function refreshEbaySealedMarket(
  mkt: (typeof EBAY_SEALED_MARKETS)[number],
  // Cross-market trusted-reference fallback — see its own build site in
  // importSealed() for why this exists. groupKey -> country -> that market's
  // OWN trusted (non-eBay) reference in ITS OWN currency; converted into
  // this market's currency only where it's actually borrowed, below.
  marketRefs: Map<string, Map<string, { cents: number; currency: string }>>,
  seeds: SealedGroup[] = [],
): Promise<number> {
  let count = 0;
  // Groups are read for THIS market: the reference price below is compared
  // against listings priced in this marketplace's currency, and SealedListing
  // has no currency column — an AUD reference against a USD listing would
  // reject good listings and admit bad ones.
  //
  // BOTH shipped and pre-order groups (2026-09-14): this used to be
  // getSealedGroups() only, which meant a set in its pre-order window — e.g.
  // Radiance, released via SETS/release-calendar but not yet shipped — got
  // store-scrape and TCGplayer coverage on /radiance-preorders but never an
  // eBay search, even though real pre-order listings exist there. Nothing
  // else below needs to change: trustedRef() already reads each group's own
  // `listings` (which getPreorderGroups() populates identically to
  // getSealedGroups(), just filtered the other way on isPreorderSetCode), the
  // eBay keyword/set-name tables already carry Radiance-specific entries
  // (SEALED_TYPE_KW's Vault/Showdown Decks, ebay.ts's SET_NAMES.RAD), and the
  // write path below keys off mkt.retailer, not shipped-vs-preorder — so a
  // written row shows up via getPreorderGroups() today and getSealedGroups()
  // automatically once isPreorderSetCode flips on release day.
  const groups = [...(await getSealedGroups(mkt.country)), ...(await getPreorderGroups(mkt.country)), ...seeds];
  const mktCurrency = currencyOf(mkt.country);
  // Always attempt eBay for the per-set promo (Nexus Night) packs — even ones no
  // AU store currently lists (e.g. the Unleashed pack) — so they appear once
  // available, with an image pulled from the eBay listing.
  const NEXUS_SEEDS = [
    { groupKey: "OGN|Nexus Night Pack", setCode: "OGN", name: "Origins Nexus Night Promo Pack", productType: "Nexus Night Pack", imageUrl: null as string | null },
    { groupKey: "SFD|Nexus Night Pack", setCode: "SFD", name: "Spiritforged Nexus Night Promo Pack", productType: "Nexus Night Pack", imageUrl: null as string | null },
    { groupKey: "UNL|Nexus Night Pack", setCode: "UNL", name: "Unleashed Nexus Night Promo Pack", productType: "Nexus Night Pack", imageUrl: null as string | null },
  ];
  // Riot's 2026 drawing products (lib/riot-drawings.ts): the same arrangement as
  // the T1 seeds, one English group each (Riot sells the K/DA box in Chinese
  // too, but no CN resale listing had been seen on 2026-11-04 to check a query
  // against, so that edition waits until one has). setCode null for the T1
  // reason: no seller writes a set code these products do not have.
  const RIOT_DRAWING_SEEDS = RIOT_DRAWINGS.map((d) => ({
    groupKey: d.groupKey,
    setCode: null as string | null,
    // The eBay query ("Riftbound " is prepended): the product's own words, no
    // leading brand and no colon, as sellers title it.
    name: d.name.replace(/^Riftbound x /, "").replace(":", ""),
    productType: d.productType,
    imageUrl: d.imageUrl as string | null,
    language: undefined as "CN" | "KR" | undefined,
  }));
  // The T1 Signature Edition, drawing-only via a Riot Merch Store giveaway (see
  // T1_COLLECTION's comment up top) — no store or TCGplayer will ever list it, so
  // like the Nexus seeds above, the ONLY way any of its three language editions
  // ever gets an eBay search run against it is by being seeded here explicitly.
  //
  // LANGUAGE IS PART OF THE GROUP KEY, deliberately: these are three physically
  // distinct products (different print runs inside an identical outer box, and
  // — because the drawing pool sizes differed — very different resale values).
  // Merging them under one groupKey would show, say, a Korean buyer's resale
  // price as though it were what the English edition goes for.
  //
  // setCode is null, NOT "T1S", even though the DB row for the base T1S CARDS
  // uses that code (prisma/manual-cards.json) — searchEbaySealed's setName
  // filter falls back to the raw code when SET_NAMES has no entry for it, which
  // would then require a real listing to literally say "T1S" (something no
  // seller ever writes). SET_NAMES has no T1S entry on purpose; leaving setCode
  // null here just skips that filter rather than mis-arming it.
  //
  // language activates searchEbaySealed's CN/KR override (see ebay.ts) —
  // WITHOUT it, the EN search's normal "reject anything foreign-looking" guards
  // (SEALED_EXCLUDE_EBAY's chinese|japanese|korean words, isForeignListing's
  // CJK/CN-location check) would throw out the Chinese and Korean listings
  // exactly as they're designed to for every OTHER product's search.
  const T1_SEEDS: { groupKey: string; setCode: string | null; name: string; productType: string; imageUrl: string | null; language?: "CN" | "KR" }[] = [
    { groupKey: "T1S|T1 Signature Edition|EN", setCode: null, name: "T1 2025 Worlds Champion Signature Edition", productType: "T1 Signature Edition", imageUrl: T1_GROUP_IMAGE["T1S|T1 Signature Edition|EN"] },
    // CN/KR query wording checked against real live listings on 2026-08-30 (e.g.
    // "Presale Chinese Riftbound x T1 2025 Worlds Champion Signature edition Box
    // Sealed", "2025 Riftbound Korean Worlds Champion T1 Signature Edition Box
    // Sealed Presale") — the language word leads (right after "Riftbound", which
    // searchEbaySealed prepends) and "Box" is added, both matching how sellers
    // actually title these, to help eBay's own relevance ranking surface them
    // within the 50-result window. The post-filters below (LANGUAGE_SIGNAL etc.)
    // are order-independent regexes, so this is query-side only.
    { groupKey: "T1S|T1 Signature Edition|CN", setCode: null, name: "Chinese T1 2025 Worlds Champion Signature Edition Box", productType: "T1 Signature Edition", imageUrl: T1_GROUP_IMAGE["T1S|T1 Signature Edition|CN"], language: "CN" },
    { groupKey: "T1S|T1 Signature Edition|KR", setCode: null, name: "Korean T1 2025 Worlds Champion Signature Edition Box", productType: "T1 Signature Edition", imageUrl: T1_GROUP_IMAGE["T1S|T1 Signature Edition|KR"], language: "KR" },
  ];
  const haveKeys = new Set(groups.map((g) => g.groupKey));
  // Trusted reference = the NON-eBay (store/TCGplayer) price for the product (shopReference), so
  // the eBay search can reject listings priced implausibly below the real product.
  const trustedRef = (g: SealedGroup): number | null => {
    // startsWith, not an exact match: now that eBay writes per-market retailer
    // keys, an exact `!== "ebay"` test would treat this market's own ebay_us /
    // ebay_uk / ebay_sg rows as a trusted reference and let last run's eBay
    // price validate this run's — exactly the self-reinforcing loop the
    // "trusted = non-eBay" rule exists to prevent.
    const nonEbay = g.listings.filter((l) => !l.retailer.startsWith("ebay"));
    if (nonEbay.length) return shopReference(nonEbay);
    // No local reference for this market — borrow another market's, in
    // EBAY_SEALED_MARKETS' own priority order (US first, the dominant
    // TCGplayer-covered market), FX-converted into this market's currency.
    const byCountry = marketRefs.get(g.groupKey);
    if (byCountry) {
      for (const m of EBAY_SEALED_MARKETS) {
        if (m.country === mkt.country) continue;
        const ref = byCountry.get(m.country);
        if (ref) return convertCents(ref.cents, ref.currency, mktCurrency);
      }
    }
    // STILL nothing — no tracked store lists this product in ANY market this
    // run. This used to fall straight through to the flat per-type floor alone
    // (sealedFloorCents' `absolute`), which is how a real Chinese-market Origins
    // Booster Box — titled and shipped in a way that clears every other guard —
    // got published as our AU price: a box with zero local stockists needs only
    // clear $40 to look legitimate. The US list price (msrp.ts) is a THIRD
    // reference tier for exactly this gap: stable, doesn't depend on us currently
    // tracking a live store, and unlike a scraped price can't itself be wrong. In
    // this market's currency since 2026-12-23, so it holds in every market: until
    // then only AU, US and UK had a figure, and AU's was nobody's.
    const listed = usualUsListCents(g.productType, g.groupKey);
    return listed == null ? null : convertCents(listed, "USD", mktCurrency);
  };
  const searchList = [
    ...groups.map((g) => ({ groupKey: g.groupKey, setCode: g.setCode, name: g.name, productType: g.productType, imageUrl: g.imageUrl, language: undefined as "CN" | "KR" | undefined, referenceCents: trustedRef(g) })),
    ...NEXUS_SEEDS.filter((s) => !haveKeys.has(s.groupKey)).map((s) => ({ ...s, language: undefined as "CN" | "KR" | undefined, referenceCents: null as number | null })),
    ...T1_SEEDS.filter((s) => !haveKeys.has(s.groupKey)).map((s) => ({ ...s, referenceCents: null as number | null })),
    ...RIOT_DRAWING_SEEDS.filter((s) => !haveKeys.has(s.groupKey)).map((s) => ({ ...s, referenceCents: null as number | null })),
  ]
    .filter((g) => ebaySealedWorthSearching(g.productType))
    .filter((g) => !isSetCatchAll(g))
    // A box, case or pack no shop named the set of ("Riftbound - League Of Legends - Booster Box") has no search of its own: whatever eBay
    // answers is some set's box. On 22 Dec 2026 one Radiance box at US$99 stood on /sealed as two more products this way.
    .filter((g) => g.setCode || !SELF_TYPED.has(g.productType));
  const ebayRows: any[] = [];
  let truncated = false;
  for (const g of searchList) {
    if (isEbayRateLimited()) {
      truncated = true;
      break;
    }
    // "Radiance Vault Bundle" as an eBay query requires the word "Bundle", which
    // most listings of it ("Radiance Vault") do not carry; "Vault" matches both.
    const query = g.name.replace(/\bVault Bundle$/, "Vault");
    const r = await searchEbaySealed(query, g.productType, g.setCode, g.referenceCents, mkt.marketplace, g.language);
    if (!r) continue;
    // THE LISTING'S OWN TITLE GETS A VOTE (2026-09-20). Until now the group's
    // productType was simply stamped onto whatever the search returned, so a
    // result that cleared the keyword filter was filed as the product we asked
    // for even when its own title said otherwise. That is how a single box
    // ("x1 Riftbound: Origins Booster Box … FRESHLY FROM A CASE") became the
    // cheapest OGN Booster Case on eBay US at US$469 against a real case near
    // US$1,095 — a "half price case" that was never a case.
    //
    // Scoped to the four CONFUSABLE types, not applied to everything: box, case,
    // pack and sleeved pack are the family that differ by one word and by an
    // order of magnitude in price, and they are the ones classifySealed() types
    // cleanly. The others (Bundle, Champion Deck (<name>), the T1 seeds, …)
    // carry group names that do not round-trip through the classifier, and a
    // blanket equality check would silently empty them.
    // A set-less product (SET_LESS_GROUPS) answering another group's search (2026-11-26: "Riftbound Secret Garden
    // Bundle NIB Unleashed", US$229, came back for "Riftbound Unleashed Bundle" and sat on the UNL|Bundle page). The
    // cleanup would drop it after the run; refusing it here keeps it off the page in between.
    if (misfiledSetLess(r.title, g.groupKey)) {
      console.warn(`eBay sealed ${mkt.country}: dropped "${r.title}" from ${g.groupKey}: it is ${setLessGroupKey(r.title)}.`);
      continue;
    }
    if (SELF_TYPED.has(g.productType) && classifySealed(r.title) !== g.productType) {
      console.warn(
        `eBay sealed ${mkt.country}: dropped "${r.title}" from ${g.groupKey} — ` +
          `its own title types as ${classifySealed(r.title)}.`,
      );
      continue;
    }
    ebayRows.push({
      groupKey: g.groupKey,
      title: r.title,
      productType: g.productType,
      setCode: g.setCode,
      retailer: mkt.retailer,
      retailerName: "eBay",
      priceCents: r.priceCents,
      url: r.url,
      imageUrl: r.imageUrl ?? g.imageUrl,
      country: mkt.country,
      inStock: true,
    });
  }
  // Delete is scoped to THIS market's retailer key. A single
  // `deleteMany({ retailer: "ebay" })` would now wipe another market's rows.
  // And, as in the singles pass, a run cut off by the budget keeps what is
  // already there rather than writing a partial set — a shrunken comparison
  // reads as "eBay has nothing" rather than "we ran out of quota".
  if (ebayRows.length > 0 && !truncated) {
    await prisma.sealedListing.deleteMany({ where: { retailer: mkt.retailer } });
    await prisma.sealedListing.createMany({ data: ebayRows });
    count += ebayRows.length;
    console.log(`eBay sealed ${mkt.country}: ${ebayRows.length} listings.`);
  } else if (truncated) {
    console.warn(
      `eBay sealed ${mkt.country}: budget ran out after ${ebayRows.length} of ${searchList.length} ` +
        `products — keeping existing rows rather than writing a partial set.`,
    );
  }
  return count;
}

// Pull TCGplayer's official sealed catalogue (US market prices) into SealedListing.
// TCGplayer is the dominant US marketplace and lists the full sealed line-up
// (booster displays/cases, Champion Decks, Nexus Night packs, Pre-Rift kits,
// sleeved boosters), so this fills the gaps the store scrape misses for the US.
export async function refreshTcgplayerSealed(): Promise<number> {
  let products;
  try {
    products = await fetchTcgplayerSealed();
  } catch (e) {
    console.warn("TCGplayer sealed fetch failed:", (e as Error).message);
    return 0;
  }
  // TCGplayer's image CDN is addressed BY PRODUCT ID, so tcgImageUrl() happily
  // builds a URL for a product it has no photo of — the CDN then answers 403
  // AccessDenied. Those fabricated URLs are non-null, so they beat the on-brand
  // type-correct fallback in getSealedGroups() and render as a broken tile
  // (observed on Origins Proving Grounds Box Set Case, Unleashed Nexus Night
  // Promo Pack and Riftbound Bulk Runes Case — case and promo SKUs are the usual
  // gaps). Probe once per product at import time and store null when there is no
  // real asset, so the fallback graphic can do its job.
  const imageUrls = new Map<number, string | null>();
  await mapLimit(products, 8, async (p) => {
    const url = tcgImageUrl(p.productId);
    imageUrls.set(p.productId, (await imageExists(url)) ? url : null);
  });
  const missing = [...imageUrls.values()].filter((v) => v === null).length;
  if (missing) console.log(`TCGplayer sealed: ${missing} product(s) have no CDN image — using type fallbacks.`);
  const unknownSets = new Map<string, UnknownSet>();

  const rows: any[] = [];
  for (const p of products) {
    const title = (p.productName ?? "").trim();
    // The cheapest in-stock English listing — what a buyer would actually pay —
    // falling back to market price only when the search preview carries no
    // listing. Market price alone used to be the whole rule, which priced
    // Radiance's Showdown Decks off a handful of early presale sales and gave
    // products with NO market price (Sleeved Booster, Vault Bundle Case,
    // Showdown Decks Display) no row at all.
    const listing = cheapestEnglishSealed(p);
    const market = p.marketPrice != null && p.marketPrice > 0 ? p.marketPrice : null;
    const price = listing?.price ?? market;
    if (!title || price == null) continue;
    // Pokémon's Astral Radiance, not Riftbound's Radiance — see FOREIGN_RADIANCE.
    if (FOREIGN_RADIANCE.test(title)) continue;
    const setCode = setLessGroupKey(title) ? null : setCodeFromSetName(p.setName ?? "");
    const type = classifySealed(title);
    if (!setCode) noteUnknownSet(unknownSets, p.setName, title, type);
    const groupKey = setCode ? `${setCode}|${type}` : titleGroupKey(title);
    rows.push({
      groupKey,
      title,
      productType: type,
      setCode,
      retailer: "tcgplayer",
      retailerName: "TCGplayer",
      priceCents: Math.round(price * 100),
      url: tcgProductUrl(p),
      imageUrl: imageUrls.get(p.productId) ?? null,
      country: "US",
      inStock: true,
    });
  }
  // Keep the last TCGplayer prices when there is no fresh data (owner,
  // 2026-12-02): a run that fetches nothing must not wipe the rows the pages
  // show — an empty result is "no new data", not "TCGplayer has nothing".
  // Only replace the stored rows once the fresh set is built.
  if (rows.length) {
    await prisma.sealedListing.deleteMany({ where: { retailer: "tcgplayer" } });
    await prisma.sealedListing.createMany({ data: rows });
  } else {
    console.warn("TCGplayer sealed: no products this run — keeping the last stored rows.");
  }
  console.log(`TCGplayer sealed: ${rows.length} products.`);
  await recordUnknownSets(unknownSets);
  return rows.length;
}

// ── New-set detection (2026-11-05) ───────────────────────────────────────────
// A Riftbound set reaches TCGplayer months before release (Legacy's listings
// were up by 2026-10-25 for a 29 Jan 2027 street date), as a setName this
// site's mappers do not know. Until SETS has it, its listings fall into the
// title-keyed bucket above, no /preorders/<slug> page exists, and nobody is
// told. So the TCGplayer pass notes every unmapped setName that carries a
// BOOSTER product (a real set has boosters; a promo or bundle group has not)
// and stores them for the ops monitor, whose data:new-set check goes RED and
// emails the owner with the runbook step (docs/SET-LAUNCH-RUNBOOK.md). Adding
// the set to SETS makes setCodeFromSetName map it, and the row clears on the
// next import. Private operational detail, one OpsSnapshot row: never exported.
export const UNKNOWN_SETS_KEY = "tcgplayer:unknown-sets";
const BOOSTER_TYPES = new Set(["Booster Box", "Booster Case", "Booster Pack", "Sleeved Booster"]);

export interface UnknownSet {
  /** TCGplayer's setName, exactly as it lists it. */
  setName: string;
  /** One product title under it, for the email. */
  sample: string;
}

/** Pure: adds `setName` when its product is a booster, once per name. Exported for tests. */
export function noteUnknownSet(acc: Map<string, UnknownSet>, setName: string | undefined, title: string, productType: string): void {
  const name = (setName ?? "").trim();
  if (!name || !BOOSTER_TYPES.has(productType) || acc.has(name)) return;
  acc.set(name, { setName: name, sample: title });
}

async function recordUnknownSets(acc: Map<string, UnknownSet>): Promise<void> {
  const json = { checkedAt: new Date().toISOString(), sets: [...acc.values()] };
  try {
    await prisma.opsSnapshot.upsert({ where: { key: UNKNOWN_SETS_KEY }, create: { key: UNKNOWN_SETS_KEY, json }, update: { json }, select: { key: true } });
    if (json.sets.length) console.warn(`TCGplayer lists ${json.sets.length} Riftbound set(s) SETS does not know: ${json.sets.map((s) => s.setName).join(", ")}`);
  } catch (e) {
    console.warn("Could not record unknown TCGplayer sets (continuing):", (e as Error).message);
  }
}

// Delete stored sealed rows whose title should now be excluded — independent of
// scraping, so stale data gets cleaned even when a store didn't refresh.
export async function cleanupStaleSealed(): Promise<number> {
  const { dropped: displays } = await fileDeckDisplays();
  const rows = await prisma.sealedListing.findMany({
    select: { id: true, title: true, retailer: true, productType: true, groupKey: true, setCode: true, country: true, priceCents: true },
  });
  // Trusted reference per market+product: the cheapest NON-eBay (store/TCGplayer) price.
  const trusted = new Map<string, number>();
  for (const r of rows) {
    if (r.retailer === "ebay") continue;
    const k = `${r.country}|${r.groupKey}`;
    const cur = trusted.get(k);
    if (cur == null || r.priceCents < cur) trusted.set(k, r.priceCents);
  }
  // An eBay row in a store-title group that folds into a product page (foldTitleGroups, 2026-12-14): the read side
  // already leaves it out, and the eBay pass searches the product page instead, so the stored row only takes space.
  const foldedEbay = new Set<string>();
  for (const c of COUNTRY_LIST) {
    const mine = rows.filter((r) => r.country === c.code).map((r) => ({ ...canonicalSealedRow(r), id: r.id }));
    const fold = foldTitleGroups(mine, new Set(mine.map((r) => r.groupKey)));
    for (const r of mine) if (r.retailer.startsWith("ebay") && fold.has(r.groupKey)) foldedEbay.add(r.id);
  }
  const ids = rows
    .filter((r) => {
      if (foldedEbay.has(r.id)) return true;
      // Title filters — TCGplayer's official catalogue is trusted, never title-filter it.
      const titleOk = LANGUAGE_GROUP.test(r.groupKey) ? looksSealedAnyLanguage(r.title) : looksSealed(r.title);
      if (r.retailer !== "tcgplayer" && (!titleOk || !isRiftboundSealed(r.title))) return true;
      // A set-less product filed under another group (2026-11-21): Cardmarket's "Gift of the Rift Bundle" sat under
      // VEN|Bundle (its expansion, not the product), and an eBay row kept a pre-#541 title-derived group alive because
      // the eBay pass searches every group that exists. Its source writes it to the right group on its next read.
      if (r.retailer !== "tcgplayer" && misfiledSetLess(r.title, r.groupKey)) return true;
      // A Champion Deck naming no set word (2026-11-22): its store writes it to its set's deck page on the next read;
      // an eBay row in the old title page goes, and the eBay pass then searches the set's page instead.
      if (r.retailer !== "tcgplayer" && misfiledChampionDeck(r.title, r.setCode)) return true;
      // A Showdown pair on another set's page or a title page (2026-11-23): its store rewrites it to the pair's set.
      if (r.retailer !== "tcgplayer" && misfiledShowdownDeck(r.title, r.setCode)) return true;
      // A title that names two sets, on the page of one (23 Dec 2026; eBay's were refused already): "Unleashed - Pre-Rift Kit - Spirit Forged"
      // (US$50) was the lowest Spiritforged kit in the US, and holds Unleashed packs.
      if (r.retailer !== "tcgplayer" && r.setCode && namesSeveralSets(r.title)) return true;
      // A stored eBay row the title rules refuse today (22 Dec 2026). The eBay pass runs once in 20 hours and only on a scheduled import, so
      // without this a refused row stayed the page's first price until the next one.
      if (r.retailer.startsWith("ebay") && (isSetCatchAll(r) || wrongSealedEbayProduct(r.title, r.productType, r.setCode))) return true;
      // Price-sanity (every source except TCGplayer's trusted catalogue): drop listings
      // priced implausibly below the trusted price / per-type floor — an accessory, a $1
      // deposit/sample variant, or a mis-listing that escaped the title filter.
      if (r.retailer !== "tcgplayer" && r.priceCents < sealedFloorCents(r.productType, trusted.get(`${r.country}|${r.groupKey}`) ?? null)) return true;
      return false;
    })
    .map((r) => r.id);
  if (ids.length) await prisma.sealedListing.deleteMany({ where: { id: { in: ids } } });
  return displays + ids.length;
}

import { msrpCents, isAtMsrp, overMsrpPct, usualUsListCents } from "@/lib/msrp";

export interface SealedGroup {
  groupKey: string;
  name: string;
  productType: string;
  setCode: string | null;
  imageUrl: string | null;
  lowestPriceCents: number | null;
  storeCount: number;
  // Availability-at-MSRP (A4): the RRP in the viewer's market (null if none
  // published), whether the cheapest in-stock listing is at/below it, and how
  // far over RRP that price sits (positive = scalped).
  msrpCents: number | null;
  atMsrp: boolean;
  overMsrpPct: number | null;
  // From SealedGroupFirstSeen (see that model's schema comment) — null only for a
  // group this table's own writer (recordSealedFirstSeen) hasn't caught up to yet,
  // which self-heals on the next import run. Powers /sealed's "Recently Added" sort.
  firstSeenAt: Date | null;
  /** Old /sealed slugs of store-title pages folded into this one (foldTitleGroups): each 308s here. */
  aliases?: string[];
  listings: {
    retailer: string;
    retailerName: string;
    priceCents: number;
    url: string;
    inStock: boolean;
    /** ISO time of the importer's last successful read of this row ("checked Xh ago"). */
    lastSeen: string;
  }[];
}

// Product types an EARLIER classifier wrote that now mean another type. Rows
// are only rewritten when their store is scraped again, and a store whose
// scrape keeps failing never is — so a month-old "RAD|Vault" row kept a second
// "Radiance Vault" group alive beside "Radiance Vault Bundle" on
// /radiance-preorders. Worse, the eBay pass searches every group that exists,
// so it kept writing fresh eBay rows into the dead group too. Normalising on
// READ merges them whatever the table holds. (DECISIONS.md, 2026-09-24.)
const LEGACY_SEALED_TYPE: Record<string, string> = { Vault: "Bundle" };

/** A stored row with its legacy product type (and so its group) brought up to date. Pure. */
export function canonicalSealedRow<T extends { groupKey: string; productType: string; setCode: string | null }>(r: T): T {
  const type = LEGACY_SEALED_TYPE[r.productType];
  if (!type) return r;
  return { ...r, productType: type, groupKey: r.setCode ? `${r.setCode}|${type}` : r.groupKey };
}

/**
 * One listing per store in a group — the best one (open before unknown before
 * sold out, then cheapest). Merging a legacy group into its canonical one can
 * leave a store in both: eBay US had the same Vault Bundle listing in
 * "RAD|Vault" and "RAD|Bundle". Pure.
 */
export function dedupeStoreListings<T extends { retailer: string; priceCents: number; inStock: boolean; lastSeen?: string | null }>(
  listings: T[],
  now: number = Date.now(),
): T[] {
  const seen = new Set<string>();
  return rankOffers(listings, now)
    .filter((l) => (seen.has(l.retailer) ? false : (seen.add(l.retailer), true)))
    .sort((a, b) => a.priceCents - b.priceCents);
}

// Group sealed listings by product for the /sealed page, for one market (AU/US).
//
// TWO LAYERS OF CACHE. This pulls the market's entire sealed table on every
// compute — fetching it from Neon per request is the network-transfer pattern
// that burned through dexcompare's free-tier allowance.
//
//   1. A process-memory memo (below): the fast path within one warm lambda.
//      This used to be the ONLY layer, on the reasoning that unstable_cache
//      can't hold large items (its 2 MB limit fails silently — see the note
//      in lib/db.ts). That reasoning was about the RAW rows. The first egress
//      audit (2026-09-11) showed the memo alone was nearly useless under
//      Vercel's fan-out: 38 cold lambdas in twenty minutes each re-pulled the
//      whole table (~420 listings + the first-seen table) through it.
//   2. The shared Next data cache (getAllSealedGroups → cachedOrDirect), holding
//      the COMPUTED groups — ~100 KB per market, far under the limit — keyed by
//      market, CONTENT_TAG-busted on import. A cold lambda now costs one
//      data-cache read, not one whole-table pull. Should a market's groups ever
//      outgrow the limit, unstable_cache drops the entry silently and the memo
//      is exactly what it was before — never worse than today.
type SealedMemo = Map<string, { at: number; data: SealedGroup[] }>;
const sealedMemo: SealedMemo = ((globalThis as unknown as { __sealedGroups?: SealedMemo }).__sealedGroups ??= new Map());
const SEALED_MEMO_TTL_MS = 15 * 60_000;

// Authoritative product image per groupKey, from TCGplayer's official catalogue.
// Stores frequently reuse the BOOSTER BOX photo on their booster-PACK (and other)
// listings, so the cheapest listing's image is often wrong. TCGplayer publishes a
// correct per-product image, and the art is market-agnostic (a Spiritforged pack looks
// the same in every currency) — so we key it by groupKey and prefer it for all markets.
// Memoized (one small query per warm lambda per TTL) alongside the group memo.
type ImgMemo = { at: number; data: Map<string, string> };
async function getCanonicalSealedImages(): Promise<Map<string, string>> {
  const slot = globalThis as unknown as { __sealedCanonImg?: ImgMemo };
  const cached = slot.__sealedCanonImg;
  if (cached && Date.now() - cached.at < SEALED_MEMO_TTL_MS) return cached.data;
  const map = new Map<string, string>();
  try {
    const rows = await prisma.sealedListing.findMany({
      where: { retailer: "tcgplayer", imageUrl: { not: null } },
      select: { groupKey: true, imageUrl: true },
    });
    for (const r of rows) if (r.imageUrl && !map.has(r.groupKey)) map.set(r.groupKey, r.imageUrl);
  } catch {
    /* best-effort — fall back to per-listing images */
  }
  slot.__sealedCanonImg = { at: Date.now(), data: map };
  return map;
}

// First-seen timestamps from SealedGroupFirstSeen (see that model's schema
// comment for why this lives in its own table rather than a column on
// SealedListing). Keyed by `${groupKey}|${country}` to match how every group is
// already scoped per market. Memoized the same way as the canonical-image map.
type FirstSeenMemo = { at: number; data: Map<string, Date> };
async function getSealedFirstSeen(): Promise<Map<string, Date>> {
  const slot = globalThis as unknown as { __sealedFirstSeen?: FirstSeenMemo };
  const cached = slot.__sealedFirstSeen;
  if (cached && Date.now() - cached.at < SEALED_MEMO_TTL_MS) return cached.data;
  const map = new Map<string, Date>();
  try {
    const rows = await prisma.sealedGroupFirstSeen.findMany({
      select: { groupKey: true, country: true, firstSeenAt: true },
    });
    for (const r of rows) map.set(`${r.groupKey}|${r.country}`, r.firstSeenAt);
  } catch {
    /* best-effort — a group with no row just sorts as null, not an error */
  }
  slot.__sealedFirstSeen = { at: Date.now(), data: map };
  return map;
}

// Image-source preference within a market: official catalogue > eBay > store photo.
const imageSourceRank = (retailer: string) => (retailer === "tcgplayer" ? 0 : retailer === "ebay" ? 1 : 2);

// On-brand, type-correct fallback thumbnails (original RiftCompare graphics in
// public/sealed/). Used ONLY when we lack an authoritative photo — see below. Keyed
// by productType; Champion Decks (which carry a name, e.g. "Champion Deck (Vex)") and
// any unmapped type fall through to the sensible defaults in sealedTypeImage().
const SEALED_TYPE_IMAGE: Record<string, string> = {
  "Booster Pack": "/sealed/sealed-pack.png",
  "Nexus Night Pack": "/sealed/sealed-pack.png",
  "Promo Pack": "/sealed/sealed-pack.png",
  "Sleeved Booster": "/sealed/sealed-pack.png",
  "Sleeved Booster (Art Set)": "/sealed/sealed-pack.png",
  "Booster Box": "/sealed/sealed-box.png",
  "Box Set": "/sealed/sealed-box.png",
  "Booster Case": "/sealed/sealed-case.png",
  "Proving Grounds Case": "/sealed/sealed-case.png",
  "Bulk Runes Case": "/sealed/sealed-case.png",
  "Proving Grounds": "/sealed/sealed-deck.png",
  "Proving Grounds 2nd Edition": "/sealed/sealed-deck.png",
  "Starter Set": "/sealed/sealed-deck.png",
  // The one entry here that is a PHOTO of the real product rather than a RiftCompare
  // graphic. The T1 Signature Edition is drawing-only, so no store or TCGplayer
  // catalogue photo exists to out-rank it — a generic grey box would be the permanent
  // thumbnail otherwise. Self-hosted from Riot's own reveal render (public/
  // t1-worlds-cards/, same approach as the T1 card images in prisma/manual-cards.json).
  "T1 Signature Edition": "/t1-worlds-cards/t1-worlds-signature-edition.jpg",
  // Riot's own renders of its 2026 drawing products (lib/riot-drawings.ts), the
  // same reasoning: drawing-only, so no catalogue photo will ever out-rank them.
  ...Object.fromEntries(RIOT_DRAWINGS.map((d) => [d.productType, d.imageUrl])),
  "Showdown Decks": "/sealed/sealed-deck.png",
  "Showdown Decks Display": "/sealed/sealed-box.png",
};
function sealedTypeImage(productType: string): string {
  if (/^Champion Deck/.test(productType)) return "/sealed/sealed-deck.png";
  return SEALED_TYPE_IMAGE[productType] ?? "/sealed/sealed-generic.png";
}
// Product types where stores routinely reuse the BOOSTER BOX photo on the listing, so
// a store-sourced image is untrustworthy — we replace it with our type-correct graphic
// (box/case/deck store photos are usually the real product, so those we keep).
const DISTRUST_STORE_IMAGE = new Set([
  "Booster Pack", "Nexus Night Pack", "Promo Pack", "Sleeved Booster", "Sleeved Booster (Art Set)",
]);

// Curated, verified thumbnails for the T1 Signature Edition's three language
// editions (see T1_SEEDS in refreshEbaySealedMarket below) — keyed by groupKey,
// not productType, because all three share one productType ("T1 Signature
// Edition") and must NOT share one image. Unlike SEALED_TYPE_IMAGE above, this
// ALWAYS wins over whatever photo a given eBay row carries (applied after the
// TCGplayer-canonical override in getAllSealedGroups, and nothing else can ever
// supply a row for these groupKeys — no store or catalogue sells a drawing-only
// product). A drawing-only collectible's eBay photos are exactly the kind this
// guards against: a reseller's own low-quality photo, an accessory-only shot, or
// — the one that actually matters here — the WRONG language's box.
//
// EN reuses the same official Riot Merch Store render SEALED_TYPE_IMAGE already
// falls back to (self-hosted, never hotlinked — see that entry's comment) but as
// a clean flattened product shot rather than the multi-item composite. CN is a
// self-hosted copy of a real listing photo for the Chinese edition. KR has no
// separate press photo available, so scripts/gen-t1-korean-thumbnail.ts composites
// a "한국어판" (Korean edition) ribbon onto the EN shot — the box itself carries no
// language marking, only the cards inside differ.
const T1_GROUP_IMAGE: Record<string, string> = {
  "T1S|T1 Signature Edition|EN": "/t1-worlds-cards/t1-signature-edition-box-en.jpg",
  "T1S|T1 Signature Edition|CN": "/t1-worlds-cards/t1-signature-edition-box-cn.jpg",
  "T1S|T1 Signature Edition|KR": "/t1-worlds-cards/t1-signature-edition-box-kr.jpg",
};
// Same rationale, for the tile NAME: without this a group's name is whatever the
// winning eBay listing happened to be titled (see the override loop below), which
// for a resold collectible is rarely a clean product name.
const T1_GROUP_NAME: Record<string, string> = {
  "T1S|T1 Signature Edition|EN": "T1 2025 Worlds Champion Signature Edition",
  "T1S|T1 Signature Edition|CN": "T1 2025 Worlds Champion Signature Edition (Chinese)",
  "T1S|T1 Signature Edition|KR": "T1 2025 Worlds Champion Signature Edition (Korean)",
};
// The same two overrides for Riot's 2026 drawing products, from lib/riot-drawings.ts
// (Riot's own render and Riot's own product name), applied in the same loop.
// price-report.ts mirrors the names (SEALED_DRAWING_GROUP_NAME; tests/riot-drawings.test.ts).
const RIOT_DRAWING_IMAGE: Record<string, string> = Object.fromEntries(RIOT_DRAWINGS.map((d) => [d.groupKey, d.imageUrl]));
const RIOT_DRAWING_NAME: Record<string, string> = Object.fromEntries(RIOT_DRAWINGS.map((d) => [d.groupKey, d.name]));

// Every sealed group in a market, pre-orders included. Not exported: callers pick a
// side via getSealedGroups() (shipped) or getPreorderGroups() (not yet), so nothing
// can accidentally price an unshipped box as though it were on a shelf.
async function getAllSealedGroups(country: Country = DEFAULT_COUNTRY): Promise<SealedGroup[]> {
  const hit = sealedMemo.get(country);
  if (hit && Date.now() - hit.at < SEALED_MEMO_TTL_MS) return hit.data;
  const cached = await cachedOrDirect(() => computeAllSealedGroups(country), ["sealed-groups-v3", country], {
    revalidate: 172800,
    tags: [CONTENT_TAG],
  });
  // The data cache is a JSON round-trip: Date comes back as an ISO string.
  const out = cached.map((g) => ({ ...g, firstSeenAt: g.firstSeenAt ? new Date(g.firstSeenAt) : null }));
  sealedMemo.set(country, { at: Date.now(), data: out });
  return out;
}

// The whole-table pull and grouping. Only ever reached through the two cache
// layers above — see the comment on SealedMemo.
async function computeAllSealedGroups(country: Country): Promise<SealedGroup[]> {
  // Only the fields the grouping uses — no point hauling unused columns.
  const rows = await prisma.sealedListing.findMany({
    where: { country },
    orderBy: { priceCents: "asc" },
    select: {
      groupKey: true, title: true, productType: true, setCode: true, imageUrl: true,
      retailer: true, retailerName: true, priceCents: true, url: true, inStock: true, lastSeen: true,
    },
  });
  const canonicalImg = await getCanonicalSealedImages();
  const firstSeen = await getSealedFirstSeen();
  const groups = new Map<string, SealedGroup>();
  const imgRank = new Map<string, number>(); // groupKey -> source rank of the chosen image
  // Store-title pages fold into the product's own page (lib/sealed-fold.ts): their store rows move there, their eBay
  // rows are dropped (the product page has its own eBay search, vetted against its own reference), and the old slug is
  // kept as an alias that 308s.
  const canon = rows.map(canonicalSealedRow);
  const fold = foldTitleGroups(canon, new Set(canon.map((r) => r.groupKey)));
  const aliases = new Map<string, Set<string>>();
  for (const c of canon) {
    let r = c;
    const to = fold.get(r.groupKey);
    if (to) {
      const set = aliases.get(to.groupKey) ?? new Set<string>();
      set.add(sealedSlug(r.groupKey));
      aliases.set(to.groupKey, set);
      if (r.retailer.startsWith("ebay")) continue;
      r = { ...r, groupKey: to.groupKey, setCode: to.setCode, productType: to.productType };
    }
    // Currency guard (lib/offer-currency.ts): a store that charges in another
    // currency never renders in this market, whatever market its rows claim.
    if (!offerCurrencyOk(r.retailer, country)) continue;
    // Price-sanity guard: drop any listing priced implausibly low for its type (e.g. a
    // $1 "Booster Case"). Defends the live site against mis-priced rows already in the
    // DB — takes effect on the next memo refresh, before the importer re-cleans them.
    if (r.priceCents < sealedFloorCents(r.productType)) continue;
    let g = groups.get(r.groupKey);
    if (!g) {
      const setName = r.setCode ? SET_NAMES[r.setCode] ?? r.setCode : null;
      // joinOverlapping, not "set + type": OGS's name is also a product type,
      // and "Proving Grounds" + "Proving Grounds Case" rendered the tile as
      // "Proving Grounds Proving Grounds Case" (2026-09-23). Whole words only,
      // and an exact match still collapses to the set name.
      const name = !setName ? r.title : joinOverlapping(setName, typeLabel(r.setCode, r.productType));
      g = {
        groupKey: r.groupKey,
        name,
        productType: r.productType,
        setCode: r.setCode,
        imageUrl: null,
        lowestPriceCents: null,
        storeCount: 0,
        msrpCents: null,
        atMsrp: false,
        overMsrpPct: null,
        firstSeenAt: firstSeen.get(`${r.groupKey}|${country}`) ?? null,
        listings: [],
      };
      groups.set(r.groupKey, g);
    }
    // Pick the group thumbnail from the most authoritative source (TCGplayer > eBay >
    // store), not just the cheapest listing — stores reuse the box photo on pack
    // listings, so the cheapest image is often the wrong product.
    if (r.imageUrl) {
      const rank = imageSourceRank(r.retailer);
      const cur = imgRank.get(r.groupKey);
      if (cur == null || rank < cur) {
        g.imageUrl = r.imageUrl;
        imgRank.set(r.groupKey, rank);
      }
    }
    g.listings.push({
      retailer: r.retailer,
      retailerName: r.retailerName,
      priceCents: r.priceCents,
      url: r.url,
      inStock: r.inStock,
      lastSeen: r.lastSeen.toISOString(),
    });
  }
  // Riot's drawing products are ITEMS whether or not a resale row exists yet
  // (owner, 2026-11-05: "It must be listed as an item"). A group with no
  // listing in this market still gets its tile, its /sealed page and its quick
  // view ("No store is listing this right now"), with Riot's name, render and
  // RRP; the eBay pass fills the rows in as they appear. Only these: every other
  // product exists because a store or eBay listed it.
  for (const d of RIOT_DRAWINGS) {
    if (groups.has(d.groupKey)) continue;
    groups.set(d.groupKey, {
      groupKey: d.groupKey,
      name: d.name,
      productType: d.productType,
      setCode: null,
      imageUrl: d.imageUrl,
      lowestPriceCents: null,
      storeCount: 0,
      msrpCents: null,
      atMsrp: false,
      overMsrpPct: null,
      firstSeenAt: firstSeen.get(`${d.groupKey}|${country}`) ?? null,
      listings: [],
    });
    imgRank.set(d.groupKey, 0);
  }
  // Override with the official TCGplayer catalogue image where we have one — correct
  // per-product art, market-agnostic, so it fixes markets (AU/UK) whose only
  // listings are store photos of the wrong product.
  for (const g of groups.values()) {
    const canon = canonicalImg.get(g.groupKey);
    if (canon) {
      g.imageUrl = canon;
      imgRank.set(g.groupKey, 0);
    }
  }
  // Same idea, stronger: the T1 Signature Edition groups (see T1_GROUP_IMAGE's
  // comment) have no catalogue to draw from at all, so THIS overrides even a
  // real eBay photo — a drawing-only collectible's eBay listings are exactly
  // where a wrong-language or accessory-only photo would otherwise slip through.
  // The name gets the same treatment for the same reason: without it, the tile
  // shows whatever a specific eBay seller happened to title their listing
  // ("Riftbound T1 Sig Ed CHINESE NEW SEALED Ships Fast!!") instead of a name
  // consistent with every other tile on the page.
  for (const g of groups.values()) {
    const folded = aliases.get(g.groupKey);
    if (folded) g.aliases = [...folded].filter((a) => a !== sealedSlug(g.groupKey)).sort();
    // A family page's fixed name (lib/sealed-fold.ts), not its cheapest store's title.
    const familyName = foldName(g.groupKey);
    if (familyName) g.name = familyName;
    const img = T1_GROUP_IMAGE[g.groupKey];
    if (img) {
      g.imageUrl = img;
      imgRank.set(g.groupKey, 0);
    }
    const name = T1_GROUP_NAME[g.groupKey];
    if (name) g.name = name;
    const drawingImg = RIOT_DRAWING_IMAGE[g.groupKey];
    if (drawingImg) {
      g.imageUrl = drawingImg;
      imgRank.set(g.groupKey, 0);
    }
    const drawingName = RIOT_DRAWING_NAME[g.groupKey];
    if (drawingName) g.name = drawingName;
  }
  // Type-correct branded fallback: if the only image is a STORE photo of a pack-family
  // product (stores reuse the box photo on pack listings → the reported "pack shows a
  // box" bug), or we have no image at all, use our own on-brand, type-correct graphic
  // instead of a wrong/blank thumbnail. Authoritative photos (TCGplayer/eBay) are kept.
  for (const g of groups.values()) {
    const rank = imgRank.get(g.groupKey);
    const storeOnly = rank == null || rank >= 2;
    if (g.imageUrl == null || (storeOnly && DISTRUST_STORE_IMAGE.has(g.productType))) {
      g.imageUrl = sealedTypeImage(g.productType);
    }
  }
  const out = Array.from(groups.values()).map((g) => {
    g.listings = dedupeStoreListings(g.listings);
    // Headline price comes from OPEN listings only — in stock AND read within
    // the staleness window (lib/sealed-offers.ts). null = nothing orderable.
    g.lowestPriceCents = headlineOffer(g.listings)?.priceCents ?? null;
    g.storeCount = openStoreCount(g.listings);
    // Availability-at-MSRP for this market — but NEVER for a set that hasn't
    // shipped: a pre-order's price is a store's ask for stock it is waiting for,
    // and "at MSRP" beside it would read as something you can have today.
    const preorder = isPreorderSetCode(g.setCode);
    g.msrpCents = preorder ? null : msrpCents(g.productType, country, g.setCode, g.groupKey);
    g.atMsrp = !preorder && g.lowestPriceCents != null && isAtMsrp(g.lowestPriceCents, g.productType, country, g.setCode, g.groupKey);
    g.overMsrpPct =
      !preorder && g.lowestPriceCents != null ? overMsrpPct(g.lowestPriceCents, g.productType, country, g.setCode, g.groupKey) : null;
    return g;
  });
  // Boxes/cases first, then by price.
  const order = [
    "Booster Box", "Booster Case", "Proving Grounds", "Proving Grounds 2nd Edition", "Proving Grounds Case", "Box Set",
    "Bundle Case", "Pre-Rift Event Kit", "Pre-Rift Kit", "Vault", "Bundle", "Starter Set",
    "Nexus Night Pack", "Promo Pack", "Sleeved Booster (Art Set)", "Sleeved Booster",
    "Booster Pack", "Bulk Runes Case", "Bulk Runes", "Tin", "Sealed",
  ];
  // Champion Decks slot between bundles and packs (display boxes before singles).
  const rank = (t: string) => {
    if (/champion deck|trial deck/i.test(t)) return /display/i.test(t) ? 8.4 : 8.6;
    if (/showdown decks/i.test(t)) return /display/i.test(t) ? 8.3 : 8.5;
    const i = order.indexOf(t);
    return i < 0 ? 99 : i;
  };
  out.sort((a, b) => {
    const ra = rank(a.productType), rb = rank(b.productType);
    if (ra !== rb) return ra - rb;
    return (a.lowestPriceCents ?? 9e9) - (b.lowestPriceCents ?? 9e9);
  });
  return out;
}

/**
 * Sealed products a store can actually post you today — pre-orders excluded.
 *
 * This is the drop-in every existing caller already had: /sealed, the set pages and
 * the sealed JSON-LD keep behaving exactly as before, because a set that hasn't
 * shipped is filtered out here rather than at import. On release day
 * isPreorderSetCode() flips on the date alone and the set's listings appear in all
 * of them with no code change.
 */
export async function getSealedGroups(country: Country = DEFAULT_COUNTRY): Promise<SealedGroup[]> {
  const all = await getAllSealedGroups(country);
  return all.filter((g) => !isPreorderSetCode(g.setCode));
}

/**
 * The mirror image: ONLY products for sets that haven't shipped yet.
 *
 * Feeds /radiance-preorders. Returns [] the moment the set releases — the page then
 * says so and points at the live prices, rather than showing stale "pre-order" rows.
 */
export async function getPreorderGroups(country: Country = DEFAULT_COUNTRY): Promise<SealedGroup[]> {
  const all = await getAllSealedGroups(country);
  // Pre-orders sell out within hours, faster than the daily snapshot moves: the
  // cheapest open offers are re-checked at the store (lib/preorder-live-stock.ts).
  return withLiveStock(all.filter((g) => isPreorderSetCode(g.setCode)));
}

/**
 * Daily snapshot of every sealed group's lowest in-stock price, across every
 * tracked market — the sealed-side counterpart to price-import.ts's card
 * snapshot, on the same Sydney day boundary (sydneyDay in price-history.ts).
 * Written to data/price-history/sealed (lib/price-history-store.ts) since
 * 2026-10-03, daily; it was a weekly SealedPriceHistory row set in the Neon
 * history project before, which every history rotation also dropped (DECISIONS.md
 * 2026-09-24, "Rising Sealed: the history that every rotation dropped"). A
 * same-day re-run replaces the day's file. A Sealed Index once fed by this
 * series was removed 2026-09-02 per request; the series is kept so its history
 * keeps accumulating.
 *
 * PRE-ORDERS ARE INCLUDED HERE, deliberately, unlike getSealedGroups()'s
 * filter — a pre-order's price genuinely moves (often the most interesting
 * price action of a whole set's launch happens before release), and there's
 * no reason its history shouldn't start accumulating from day one.
 * getSealedGroups() only keeps pre-orders off the ORDINARY page/basket so a
 * box nobody can ship yet isn't priced as though it's on a shelf; it says
 * nothing about whether that price is worth recording for later.
 *
 * Reads SealedListing directly rather than going through
 * getAllSealedGroups()/its 15-minute memo: that function does a lot of
 * display-only work (image resolution, MSRP badges, T1 name/image overrides)
 * this has no use for. A single unfiltered-by-market findMany is cheap
 * regardless — the whole table is a few hundred rows across all six markets
 * (~30 groups × 6 markets × however many stores list each).
 */
export async function writeSealedPriceHistory(): Promise<void> {
  try {
    const day = sydneyDay();
    const rows = await prisma.sealedListing.findMany({
      where: { inStock: true },
      select: { groupKey: true, country: true, priceCents: true, productType: true, setCode: true, retailer: true },
    });
    // Lowest in-stock price per (groupKey, country) — same "cheapest listing
    // wins" rule getAllSealedGroups uses for the live page, plus the same
    // price-sanity floor (an implausibly low row for its product type is
    // dropped rather than recorded as a real price). A nested map, not a
    // "groupKey|country" composite string key — groupKey itself can contain
    // "|" (see the T1 Signature Edition groups above), so concatenating with
    // the same delimiter would be ambiguous to split back apart.
    const lowest = new Map<string, Map<string, number>>(); // groupKey -> country -> cents
    for (const stored of rows) {
      // Same read-side corrections the live page applies (see canonicalSealedRow).
      const r = canonicalSealedRow(stored);
      if (!offerCurrencyOk(r.retailer, r.country as Country)) continue;
      if (r.priceCents < sealedFloorCents(r.productType)) continue;
      const byCountry = lowest.get(r.groupKey) ?? new Map<string, number>();
      const cur = byCountry.get(r.country);
      if (cur == null || r.priceCents < cur) byCountry.set(r.country, r.priceCents);
      lowest.set(r.groupKey, byCountry);
    }
    if (!lowest.size) {
      console.log("Sealed price history: no in-stock listings to snapshot.");
      return;
    }

    const snapshot: { groupKey: string; country: string; day: Date; lowestPriceCents: number }[] = [];
    for (const [groupKey, byCountry] of lowest) {
      for (const [country, lowestPriceCents] of byCountry) {
        snapshot.push({ groupKey, country, day, lowestPriceCents });
      }
    }
    const written = writeSealedHistoryDay(day, snapshot);
    console.log(
      written
        ? `Sealed price history: recorded ${written.count} points for ${day.toISOString().slice(0, 10)} in ${written.file}.`
        : "Sealed price history: nothing to record.",
    );
  } catch (e) {
    // Best-effort, like every other history write — never let a snapshot
    // failure take down the sealed import that already succeeded ahead of it.
    console.warn("Sealed price-history snapshot failed:", e);
  }
}

/**
 * One sealed product's group in every market that lists it, for its own page, /sealed/<slug> (2026-11-03, DECISIONS.md
 * "Sealed products get their own pages"). Reads the same per-market cached groups /sealed reads (getAllSealedGroups: the
 * process memo, then the shared data cache, two days and CONTENT_TAG-busted), so a product page adds no database read of
 * its own. Pre-orders included: a pre-order's page is exactly what its searchers want. Empty when no market lists it.
 */
export async function getSealedProductBySlug(slug: string): Promise<Partial<Record<Country, SealedGroup>>> {
  const out: Partial<Record<Country, SealedGroup>> = {};
  for (const c of COUNTRY_LIST) {
    const g = (await getAllSealedGroups(c.code)).find((x) => sealedSlug(x.groupKey) === slug);
    if (g) out[c.code] = g;
  }
  return out;
}

/** Every sealed product page that exists (a group listed in at least one market), for the sitemap. `indexable` is
 *  false for a page made from one store's title (lib/sealed-fold.ts sealedPageIndexable): live, but not in a sitemap. */
export async function getSealedProductSlugs(): Promise<{ slug: string; name: string; indexable: boolean }[]> {
  const seen = new Map<string, { name: string; indexable: boolean }>();
  for (const c of COUNTRY_LIST) {
    for (const g of await getAllSealedGroups(c.code)) {
      const s = sealedSlug(g.groupKey);
      if (s && !seen.has(s)) seen.set(s, { name: g.name, indexable: sealedPageIndexable(g.groupKey) });
    }
  }
  return [...seen].map(([slug, v]) => ({ slug, ...v }));
}

/** Where an old store-title slug lives now (2026-12-14): the page its rows folded into (an alias in any market), else
 *  the family page its words name (foldSlugTarget), else null. Only called when the slug has no page of its own. */
export async function getSealedSlugRedirect(slug: string): Promise<string | null> {
  for (const c of COUNTRY_LIST) {
    const g = (await getAllSealedGroups(c.code)).find((x) => x.aliases?.includes(slug));
    if (g) return sealedSlug(g.groupKey);
  }
  const fam = foldSlugTarget(slug);
  return fam && sealedSlug(fam) !== slug ? sealedSlug(fam) : null;
}
