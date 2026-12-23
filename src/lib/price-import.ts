// Reusable price-import engine. Pulls Riftbound singles from AU Shopify stores'
import { metalKindOf, saysMetal, titleFitsMetal } from "./metal-cards";
import { regionalPrinting } from "./regional-printings";
// public products.json feeds, matches them to cards, and writes RetailerPrice
// rows + Card.lowestPriceCents. Called by scripts/import-prices.ts (CLI) and the
// scheduled /api/cron/refresh-prices route.

import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { writeCardHistoryDay, writeGradedHistoryDay } from "./price-history-store";
import { gradedSnapshot, isBigHouse } from "./graded-history";
import { closedStoreKeys } from "./closed-shops";
import { deniedKeys, loadDenylist } from "./denylist";
import { DECOMMISSIONED_RETAILERS, RETAILER_LIST, RetailerInfo, SINGLES_RETIRED_RETAILERS, STORE_ROWS_MAX_AGE_H } from "./retailers";
import { offerCurrencyOk, storeCurrency } from "./offer-currency";
import { cardIdentityStages, conditionInTitle, isEbayEnabled, isEbayRateLimited, searchEbayLowest, primeEbayBudget, ebaySpentThisRun, parseGrade, signatureNamesInTwoSets, isChampionStamped, CARD_ACCESSORY, GRADED_CONDITIONS, GRADED_SLAB, SEALED_EBAY_HOLD, type EbayCardIdentity, type EbayResult } from "./ebay";
import { importSealed } from "./sealed-import";
import { sydneyDay } from "./price-history";
import { snapshotDemand } from "./demand-snapshot";
import { refreshTcgplayerPrices } from "./tcgplayer";
import { preferMarketRows, TCG_US_MARKET_READ_KEYS } from "./tcg-market-rows";
import { refreshCardmarketPrices } from "./cardmarket";
import { refreshCardTraderPrices } from "./cardtrader";
import { conditionRank, isGradedVariant, listingCondition } from "./condition";
import { ALL_FALLBACK_RETAILERS, pricePrioritySetCodes, PRICE_PRIORITY_WINDOW_DAYS, chasePrintRarity, isSignature, isOvernumbered, EBAY_CA_RETAILER, SETS } from "./constants";
import { currencyOf, isoCountry, priceField, type Country } from "./country";
import { USD_TO, convertCents } from "./fx";
import { implausiblyCheap, METAL_REF_USD_CENTS } from "./price-sanity";
import { SCRAPE_HEADERS as UA, sleep, REQUEST_DELAY_MS, isRateLimited, robotsAllows, isForeignLanguageTitle } from "./scrape-http";
import { fetchCardHiveProducts } from "./cardhive";
import { fetchGoogleFeedStoreProducts } from "./googlefeed-store";
import { CONVENTIONAL_SINGLES_HANDLES, decodeEntities, discoverWooRiftboundCategories, fetchWooCategory, productUrl, wooVariants } from "./woocommerce";
import { fetchHtmlStoreProducts } from "./storefront-html";
import { isShopify, withShopifyVariant, withoutShopifyVariant } from "./checkout-link";

// `id` is Shopify's variant id (products.json carries it; other platforms' adapters
// leave it out). It becomes `?variant=<id>` on an in-stock row's URL, which the buy
// link turns into a checkout (lib/checkout-link.ts).
export interface ShopifyVariant { id?: number; title: string; price: string; available: boolean }
export interface ShopifyProduct {
  title: string;
  handle: string;
  variants: ShopifyVariant[];
  // The product's real page URL. Shopify products don't set it — their URL is
  // always `${base}/products/${handle}`, which productUrl() below builds. A
  // WooCommerce product MUST set it: its permalink is whatever the shop's
  // WordPress permalink structure says (/producto/<slug>/, /tienda/<cat>/<slug>/,
  // …), so the Shopify shape would produce a 404 on every outbound buy link —
  // the click that earns the site money, pointed at a dead page.
  url?: string;
  // The printing, when the store's adapter has already decided it from
  // something better than the title (lib/cardhive.ts: Riot's own card picture).
  // null = the adapter could not match it; the title matcher is NOT asked then.
  // Absent = the normal title matcher decides.
  cardId?: string | null;
}


export interface ImportSummary {
  stores: { name: string; products: number; priced: number; matched: number; unmatched: number }[];
  totalMatched: number;
  totalUnmatched: number;
  cardsPriced: number;
}

const SET_FROM_TITLE: [RegExp, string][] = [
  [/proving\s*grounds|\bOGS\b/i, "OGS"],
  [/spirit\s*forged|\bSFD\b/i, "SFD"],
  [/unleashed|\bUNL\b/i, "UNL"],
  [/vendetta|vengeance|\bVEN\b/i, "VEN"],
  // Radiance, ahead of Origins for the same reason the sealed importer orders it
  // that way. The `(?<!astral\s)` is not decoration: Pokémon's "Astral Radiance"
  // is a real set whose singles turn up in the same shop collections, and typing
  // one as Riftbound Radiance would put a Pokémon price on a Riftbound card.
  // lib/sealed-import.ts's FOREIGN_RADIANCE guards the sealed half of this.
  [/(?<!astral\s)\bradiance\b|\bRAD\b/i, "RAD"],
  // Legacy: the word only with a Riftbound marker in the same title, or the bare
  // code — the same rule as lib/sealed-import.ts's LEGACY_TITLE, and for a
  // sharper reason here. A set-name hit switches off the foreign-denominator
  // guard below (foreignTotal), so a bare /legacy/ would let a mixed-game
  // collection's "Legacy's Allure 123/350" MTG single reach the number path.
  [/^(?=[\s\S]*\b(?:riftbound|league\s*of\s*legends)\b)[\s\S]*\blegacy\b|\bLGC\b/i, "LGC"],
  // The Reckoning (Set 7, 2026-11-05): the same Riftbound-marker rule as Legacy,
  // since "reckoning" is a word other games' cards carry too ("Day of Reckoning").
  [/^(?=[\s\S]*\b(?:riftbound|league\s*of\s*legends)\b)[\s\S]*\breckoning\b|\bREC\b/i, "REC"],
  [/origins|\bOGN\b/i, "OGN"],
];

// Set/condition/qualifier tokens to strip when isolating the card name.
const STOP =
  /\b(riftbound|proving\s*grounds|spirit\s*forged|unleashed|vendetta|vengeance|origins|radiance|legacy|reckoning|showcase|signature|overnumbered|alternate\s*art|alt\s*art|foil|holo(foil)?|near mint|lightly played|moderately played|heavily played|damaged|main set|the game|tcg|single)\b/gi;

function numKey(seg: string): string {
  // Riftbound collector numbers come in two shapes, and BOTH have to normalise
  // here or the index and the title parser stop agreeing:
  //   * a plain sequence number — "007", "007a", "223*"
  //   * a LETTER-PREFIXED cycle number — "R01" / "R01a" / "R01b" for the six
  //     basic runes every set prints, "t01" for token cards. These carry no
  //     "/total" at all.
  // The prefix is part of the card's identity so it is kept; the digits are still
  // leading-zero normalised, so "R1" and "R01" resolve to the same card.
  const m = seg.match(/^([a-z]*)0*(\d+)([a-z]*)/i);
  const base = m ? m[1].toLowerCase() + m[2] + m[3].toLowerCase() : seg.toLowerCase();
  // A "*" marks a Signature print (e.g. "223*/221"), a DIFFERENT card from the
  // plain overnumbered "223/221" — keep their keys distinct so listings don't mix.
  return seg.includes("*") ? `${base}s` : base;
}
function nameKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}
function cleanProductName(title: string): string {
  return title
    // A "#43" collector number is never part of a card's name (parseNumber reads it).
    .replace(/#\s*\d{1,3}[a-z]?(?![\w*])/g, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(STOP, " ");
}
// The rune cycle's collector number: "R01", "R02a", "R02b" — a letter prefix, one
// to three digits and an optional print letter, with NO "/total" after it. Only
// "R" is accepted, deliberately: this pattern is loose enough that opening it to
// any letter would start reading store SKUs ("B12", "S2") as collector numbers,
// and a wrong number is worse than no number — it makes resolveCardId reject the
// listing outright. Runes are the only letter-prefixed cycle stores actually list.
//
// There is deliberately NO set-prefixed variant ("[UNL - R02a]") to go with the
// `pref` branch below. It isn't needed — every set that prints runes is already
// recognisable from the title by SET_FROM_TITLE, which reads both the set name
// and its code — and a `([A-Za-z]{2,4})\s*-\s*` prefix would happily read the
// word "Rune" itself out of "Fury Rune - R01" and hand resolveCardId "RUNE" as a
// confident set code, which matches no set and drops the listing.
const RUNE_BARE = new RegExp(String.raw`\bR\d{1,3}[a-z]?\b`, "i");

// Parse a collector number from any store title format, e.g.:
//   "(299*/298)", "(053/219)", "OGN-128/298", "[OGN - 213/298]", "239*/221",
//   "(R02b) (R02b) - Unleashed Foil", "Calm Rune (R02a) [UNL - R02a]"
// Keys are normalised via numKey so "039" and "39" compare equal (the leading-zero
// bug that previously mis-assigned base cards to their alt-art printings).
//
// THE RUNE BRANCHES ARE NOT COSMETIC. Every set prints its six basic runes three
// times — base ("R02"), alt-art ("R02a") and a second special ("R02b") — and all
// three share one name, "Calm Rune". Because the rune number has no "/total",
// this function used to return null for every one of those listings, which skips
// the number-disambiguation guard in resolveCardId entirely and lets name-only
// matching collapse all three prints onto the base card. In a market where the
// only listings a store carried were the alt-arts, that is exactly what happened:
// base runes worth about ten cents were showing $13.70 in one region and $15.00 in AU,
// carrying the alt-art's price, in the database and therefore in the pack sim too.
// Every set code the catalogue actually knows about. parseNumber's no-total
// pattern is anchored to this so a "XX-123" fragment can never invent a set.
const SET_CODES = new Set(SETS.map((s) => s.code.toUpperCase()));

// "Origins #43", "Spiritforged #218": a set name with its collector number
// straight after it (parseNumber). Radiance keeps SET_FROM_TITLE's guard against
// Pokémon's "Astral Radiance".
const SET_HASH_NUMBER = /\b(origins|proving\s*grounds|spirit\s*forged|unleashed|vendetta|(?<!astral\s)radiance)\s*#\s*(\d{1,3})([a-z]?)(?![\w*])/i;
const ACCESSORY_TITLE = /sleeve|playmat|play\s*mat|deck\s*box|binder|portfolio|booster|display|\bpack\b|bundle|\bvault\b|\btin\b/i;

function parseNumber(title: string): { setCode: string | null; key: string; total: string } | null {
  const pref = title.match(/\b([A-Za-z]{2,4})\s*-\s*(\d+)([a-z*]*)\s*\/\s*(\d+)/);
  // "Alternate Art - 230*/221", "Best Of - 267/298", "[OPP - 259/298]": a word before the number is a set only when it is
  // one of ours. Otherwise the total says the set (setFromTotal); read as set "ART" or "OF" they matched nothing, or
  // whichever card of that number came first.
  if (pref) {
    const code = pref[1].toUpperCase();
    return { setCode: SET_CODES.has(code) ? code : null, key: numKey(pref[2] + pref[3]), total: pref[4] };
  }
  const bare = title.match(/(\d+)([a-z*]*)\s*\/\s*(\d+)/);
  if (bare) return { setCode: null, key: numKey(bare[1] + bare[2]), total: bare[3] };
  // SETCODE-NUMBER with NO "/total" — e.g. "OGN-181 Pack of Wonders U".
  //
  // Every pattern above requires a "/total", so a store that numbers its titles
  // this way matched NOTHING, and the failure was invisible: the importer fetched
  // the catalogue fine and simply recorded zero prices, which reads identically to
  // a store that carries no Riftbound singles.
  //
  // Found on 2026-08-23 at apgtcg.com (apextcg), whose Riftbound singles
  // collection returns 250 products in exactly this format and contributed zero
  // rows. store-health reported it as `no-listings` alongside 39 others.
  //
  // ANCHORED TO REAL SET CODES ON PURPOSE. A bare /([A-Za-z]{2,4})-(\d+)/ would
  // match "Deck-2", "Vol-3", a date, or a SKU fragment and hand back a confident
  // setCode that isn't one — and confidentSetCode is what the name path uses to
  // choose between same-named cards in different sets, so a wrong hit there
  // attaches a real price to the wrong printing. Requiring a known code makes a
  // false positive impossible; the cost is that a genuinely new set needs adding
  // to SETS first, which it does anyway to have cards at all.
  const noTotal = title.match(/\b([A-Za-z]{2,4})\s*-\s*(\d+)([a-z*]*)\b(?!\s*\/)/);
  if (noTotal && SET_CODES.has(noTotal[1].toUpperCase())) {
    // total stays "" so setFromTotal() declines — the set comes from the explicit
    // prefix, which is the only evidence this shape carries.
    return { setCode: noTotal[1].toUpperCase(), key: numKey(noTotal[2] + noTotal[3]), total: "" };
  }
  // SET NAME + "#number" with no "/total" — "Charm - Origins #43" (The Nerd
  // Merchant, 2026-10-16: 443 of its 731 singles matched nothing). The number
  // must follow the set name directly, as a collector number does. A looser
  // first version (any "#n" anywhere in a title naming a set) priced Thistle
  // Tavern's "Radiance Art Sleeves #4" and "Radiance Playmat #2" as Radiance
  // cards 4 and 2, which is exactly the wrong-printing price the set-code
  // branch above refuses to risk. Accessories never qualify, and a lone "#12"
  // with no set name is a lot number or a SKU, never evidence of a printing.
  const hash = title.match(SET_HASH_NUMBER);
  if (hash && !ACCESSORY_TITLE.test(title)) {
    const named = SET_FROM_TITLE.find(([re]) => re.test(hash[1]));
    if (named) return { setCode: named[1], key: numKey(hash[2] + hash[3]), total: "" };
  }
  // A BRACKETED NUMBER WITH NO "/total" beside a set name — "Evelynn, In Control
  // (Alternate Art) (109a) Foil - Radiance" (Silver Goblin, reported 2026-11-05 as
  // a wrong item: with no number read, the name path chose between the 109a
  // alternate art and the K/DA special art SP3/005 by catalogue order and priced
  // the C$9.99 alt art as the SP3 card). The set name is required, as it is for
  // "Origins #43" above, so a lone "(12)" is a lot number or a SKU, never a
  // printing; two digits or a print letter keep a "(1)" quantity out. Without a
  // set name only a LETTERED number counts ("(109a)" is a print letter, which no
  // SKU or lot number carries), and the set still has to come from elsewhere.
  const paren = title.match(/[[(]\s*(\d{1,3})([a-z]?)\s*[\])]/i);
  if (paren && (paren[1].length >= 2 || paren[2]) && !ACCESSORY_TITLE.test(title)) {
    const named = SET_FROM_TITLE.find(([re]) => re.test(title));
    if (named) return { setCode: named[1], key: numKey(paren[1] + paren[2]), total: "" };
    if (paren[2] && paren[1].length >= 2) return { setCode: null, key: numKey(paren[1] + paren[2]), total: "" };
  }
  // No "/total" anywhere — the shape a rune number has. `total` stays "" so
  // setFromTotal() simply declines and the set still has to come from the title.
  const rune = title.match(RUNE_BARE);
  if (rune) return { setCode: null, key: numKey(rune[0]), total: "" };
  return null;
}

// Multi-card listings (playsets, lots, bundles) carry a SET price, not a per-card
// price — matching them to a single card would record a wildly wrong number. Stores
// like Cherry Collectables list "PLAYSET (3) 3x Watchful Sentry - 096/298". Mirror
// the bundle/lot guard the eBay matcher uses (EXCLUDE in src/lib/ebay.ts), scoped to
// the multi-quantity signals that actually appear in store titles.
export const MULTI_CARD =
  /\b(playset|lot|lots|bundle|joblot|job lot|x\s*\d+|\d+\s*x|set of|complete set|full set|bulk)\b/i;

// A promo printing shares the base card's collector number, so a listing is only a
// promo when its title says so. These markers route a listing to the promo card and
// keep it out of the base card's price.
export const PROMO_HINT = /\bpromo\b|promotional|pre-?release|gg\s*ez|organi[sz]ed\s*play|nexus\s*night|judge\s*promo/i;
const PROMO_WORDS = /\b(promo|promotional|pre-?release|gg\s*ez|organi[sz]ed\s*play|nexus\s*night|judge|metal|prize\s*wall|best\s*of)\b/gi;

// Many TCG stores list a card with condition variants (Near Mint, Lightly Played,
// …). Picking the absolute cheapest variant records a played/damaged copy's price,
// which is LOWER than the Near-Mint price shoppers see on the product page (a card
// showed $33 when the store's NM price was $45). Rank by condition so we record the
// best available condition — matching the headline price on the listing.
// conditionRank lives in lib/condition.ts, beside the alert run's stricter rank.

// Realistic browser User-Agent + a From: contact header — see scrape-http.ts for
// why this isn't an identifying bot UA (some stores, e.g. Mint Collectables, serve
// a stale/cached price to obvious bot UAs but the fresh price to browsers).

async function fetchText(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, { headers: UA });
    return r.ok ? await r.text() : null;
  } catch {
    return null;
  }
}

// Collection handles that are clearly NOT singles (sealed, accessories, etc.).
const NON_SINGLE = /sealed|booster|box|bundle|preorder|pre-order|accessor|playmat|sleeve|merch|deck-?box|gift|case|tin|blister|collection-box/i;

// A collection handle that names ANOTHER trading-card game is a mixed-game shelf,
// not a Riftbound one — even when it also says "riftbound".
//
// Hobby Collectors Australia files every single it sells, across every game, in
// `/collections/all-singles-one-piece-pokemon-riftbound`. The handle contains
// "riftbound", so discovery took it: 676 Pokémon and One Piece singles, and not
// one Riftbound card. See the foreignTotal note in resolveCardId for what those
// titles then did to real card prices. A Riftbound-only collection never needs to
// name a rival game in its handle, so this costs nothing and shuts the door.
export const OTHER_TCG_HANDLE =
  /pokemon|one-?piece|magic-the-gathering|\bmtg\b|yu-?gi-?oh|flesh-?and-?blood|digimon|lorcana|gundam|dragon-?ball|weiss|star-?wars|sorcery|vanguard|metazoo/i;

// Auto-discover a store's Riftbound singles collections from its Shopify sitemap,
// so we only need the store's domain (handles vary wildly between stores). This is
// how an aggregator like Google captures every store without hard-coding URLs.
async function discoverRiftboundCollections(base: string): Promise<string[]> {
  const allowed = await robotsAllows(base);
  if (!allowed("/sitemap.xml")) return [];
  const handles = new Set<string>();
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
      // Require "riftbound" (not just "rift" — avoids Pokémon "Paradox Rift"),
      // and skip sealed/accessory collections, mixed-game shelves and image URLs.
      if (
        /riftbound/i.test(h) &&
        !NON_SINGLE.test(h) &&
        !OTHER_TCG_HANDLE.test(h) &&
        !/\.(jpe?g|png|gif|webp|svg)$/i.test(h)
      ) {
        handles.add(h);
      }
    }
  }
  return Array.from(handles);
}

// `failed` means the collection could NOT be read — a network error or a non-404
// error status, surviving one retry. It is distinct from "empty": a 404 is a
// handle the store does not have (the conventional BinderPOS handles 404 on most
// stores), and an empty page is a store with no stock. fetchShopifyStoreProducts
// uses it to skip the store for this run rather than replace its rows with
// whatever the other collections happened to return — see DECISIONS.md, "A store
// fell off the site because one request failed", 2026-09-23.
async function fetchCollection(
  store: RetailerInfo,
  handle: string,
): Promise<{ products: ShopifyProduct[]; failed: boolean }> {
  const cc = store.country ?? "AU";
  const path = `/collections/${handle}/products.json`;
  const allowed = await robotsAllows(store.base);
  if (!allowed(path)) {
    console.warn(`${store.name}: robots.txt disallows ${path} — skipping.`);
    return { products: [], failed: false };
  }
  const all: ShopifyProduct[] = [];
  let failed = false;
  for (let page = 1; page <= 20; page++) {
    if (page > 1) await sleep(REQUEST_DELAY_MS);
    // country=XX is CRITICAL: Shopify Markets serves a different price per visitor
    // country, and our (US) server was getting US/default prices — e.g. $33 when the
    // real AU price is $45. Forcing the store's market gives the local shopper price
    // (AUD for AU stores, USD for US stores, etc).
    const url = `${store.base}/collections/${handle}/products.json?limit=250&page=${page}&country=${isoCountry(cc)}&_=${Date.now()}`;
    const get = () =>
      fetch(url, { headers: { ...UA, "Cache-Control": "no-cache", Pragma: "no-cache" }, cache: "no-store" });
    let res: Response | null = null;
    // One retry for a network error or a 5xx/403 — both have been seen to clear
    // within seconds from the runner. A 404 or a 429 is never retried: the first
    // is an answer, the second asks us to back off.
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt > 0) await sleep(REQUEST_DELAY_MS * 4);
      try {
        res = await get();
      } catch (e) {
        res = null;
        console.warn(`${store.name}: ${handle} page ${page} fetch threw (${(e as Error).message})${attempt ? "" : " — retrying once"}.`);
        continue;
      }
      if (res.ok || res.status === 404 || isRateLimited(res)) break;
      console.warn(`${store.name}: ${handle} page ${page} returned HTTP ${res.status}${attempt ? "" : " — retrying once"}.`);
    }
    if (!res) {
      failed = true;
      break;
    }
    if (isRateLimited(res)) {
      console.warn(`${store.name}: rate-limited (429, e.g. Cloudflare 1015) on page ${page} — backing off, not retrying this run.`);
      failed = true;
      break;
    }
    if (!res.ok) {
      if (res.status !== 404) failed = true;
      break;
    }
    // A store can return HTTP 200 with an HTML body — a moved/renamed collection,
    // a WAF/challenge page, a maintenance page — none of which raise on `res.ok`.
    // res.json() throws SyntaxError in that case ("Unexpected token '<'"), and left
    // uncaught that crashed the ENTIRE import run (every store queued after this one
    // silently never ran), not just this one store's page. Treat a parse failure the
    // same as a non-ok response: stop paginating this store, keep whatever was
    // already collected, and let every other store still run.
    let data: { products: ShopifyProduct[] };
    try {
      data = (await res.json()) as { products: ShopifyProduct[] };
    } catch {
      console.warn(`${store.name}: non-JSON response on page ${page} (likely an HTML error/challenge page) — skipping rest of this store.`);
      failed = true;
      break;
    }
    if (!data.products?.length) break;
    all.push(...data.products);
    if (data.products.length < 250) break;
  }
  return { products: all, failed };
}

// Best-condition (then cheapest) price among a product's variants, and that
// variant's condition label — written TOGETHER, so a corrected price can never
// sit beside another variant's label (2026-09-25: the verify pass rewrote a
// played copy's row to a sold-out NM variant's price and left "Heavily Played"
// on it). NOTE: the individual /products/<handle>.json endpoint does NOT
// reliably report `available` (it's often null there), so a variant is skipped
// only when it says `available: false` outright — unknown counts as available —
// and availability itself is never flipped from here (the collection feed,
// which reports it correctly, owns it).
//
// `sameConditionAs` (the verify pass): only variants of the SAME condition rank
// as the row being verified are considered. With availability unknown, the
// best-condition variant may be a sold-out NM copy while the feed recorded the
// in-stock played one — re-pricing the row to it would make a played listing
// read as an NM one at the NM price. No variant of that rank → null, and the
// feed's price stands. Exported for tests/price-verify.test.ts.
export function bestVariantPrice(
  variants: ShopifyVariant[],
  sameConditionAs?: { condition: string | null },
): { priceCents: number; condition: string | null; variantId?: number } | null {
  let priced = variants.filter((v) => parseFloat(v.price) > 0 && (v.available as boolean | null | undefined) !== false && !isGradedVariant(v.title));
  if (sameConditionAs) {
    const rank = conditionRank(sameConditionAs.condition ?? "");
    priced = priced.filter((v) => conditionRank(v.title) === rank);
  }
  if (!priced.length) return null;
  const best = priced.reduce((a, b) => {
    const ra = conditionRank(a.title);
    const rb = conditionRank(b.title);
    if (ra !== rb) return ra < rb ? a : b;
    return parseFloat(a.price) <= parseFloat(b.price) ? a : b;
  });
  return {
    priceCents: Math.round(parseFloat(best.price) * 100),
    // The same rule the feed write uses below.
    condition: best.title && best.title !== "Default Title" ? best.title : null,
    ...(best.id != null ? { variantId: best.id } : {}),
  };
}

// Re-verify each card's CHEAPEST in-stock store listing against its authoritative
// product.json. The collection products.json feed we scrape can lag the live
// product page (a card showed $33 when the product page was $45), so we confirm the
// one price we actually display per card. Updates the row if it has drifted.
// What the verify pass may do to one row, decided from its product.json.
//
// THE ROW'S OWN VARIANT, NEVER ANOTHER (2026-11-25, a Best Basket report). A
// Shopify row's URL carries the variant the collection feed found IN STOCK
// (`?variant=`). Before this, the pass re-picked "the cheapest variant of the
// same condition rank" from product.json, which carries NO availability at all,
// so a product holding an in-stock Near Mint copy and a SOLD-OUT US$0.99 "Near
// Mint Foil" variant was rewritten to the sold-out one: Level Up Games MD's
// Sprite Fountain sat at US$0.99 "in stock" for two weeks (TCGplayer market
// US$5.86), won every Best Basket for it, and the store's checkout refused it.
// Now:
//   • with a variant id, only that variant is read: its price is corrected; a
//     variant that is gone, or says `available: false` outright, takes the row
//     out of stock ("gone"); the condition label never changes;
//   • without one, the old same-rank rule stands;
//   • either way a corrected price the too-cheap guard refuses is not written
//     (the feed path already applies it; this path used to skip it).
// Exported for tests/price-verify.test.ts.
export type VerifyOutcome =
  | { kind: "keep" }
  | { kind: "price"; priceCents: number; condition: string | null; variantId?: number }
  | { kind: "gone" };
export function verifyOutcome(
  row: { url: string; priceCents: number; condition: string | null },
  variants: ShopifyVariant[],
  tooCheap: (priceCents: number, condition: string | null) => boolean = () => false,
): VerifyOutcome {
  let variantId: string | null = null;
  try {
    variantId = new URL(row.url).searchParams.get("variant");
  } catch {
    variantId = null;
  }
  if (variantId) {
    const own = variants.find((v) => v.id != null && String(v.id) === variantId);
    if (!own || (own.available as boolean | null | undefined) === false) return { kind: "gone" };
    const cents = Math.round(parseFloat(own.price) * 100);
    if (!(cents > 0) || cents === row.priceCents || tooCheap(cents, row.condition)) return { kind: "keep" };
    return { kind: "price", priceCents: cents, condition: row.condition };
  }
  const v = bestVariantPrice(variants, { condition: row.condition });
  if (!v || !(v.priceCents > 0)) return { kind: "keep" };
  if (v.priceCents === row.priceCents && v.condition === row.condition) return { kind: "keep" };
  if (tooCheap(v.priceCents, v.condition)) return { kind: "keep" };
  return { kind: "price", ...v };
}

async function verifyCheapestListings(onlyCountry: string | undefined, tcgUs: Map<string, number>): Promise<number> {
  // The database picks the cheapest in-stock listing per card per market
  // (DISTINCT ON), so only those ~one-row-per-card-market come back instead of
  // every in-stock row (~167k rows, ~25 MB a call: Neon transfer, 2026-11-29).
  // The import is script-side and always talks to Neon, never the public files.
  const rows = await prisma.$queryRaw<
    { id: string; cardId: string; priceCents: number; url: string; country: string; condition: string | null }[]
  >`
    SELECT DISTINCT ON ("cardId", "country") "id", "cardId", "priceCents", "url", "country", "condition"
    FROM "RetailerPrice"
    WHERE "inStock" = true AND "retailer" NOT LIKE 'ebay%'
      AND (${onlyCountry ?? null}::text IS NULL OR "country" = ${onlyCountry ?? null}::text)
    ORDER BY "cardId", "country", "priceCents" ASC, "id" ASC`;
  // Cheapest in-stock listing per card PER MARKET, verified separately.
  const cheapest = new Map<string, { id: string; cardId: string; priceCents: number; url: string; country: string; condition: string | null }>();
  for (const r of rows) cheapest.set(`${r.cardId}|${r.country}`, r);
  const targets = Array.from(cheapest.values());
  // `tcgUs`: the store import's own read of TCGplayer's US market per card (the
  // too-cheap guard, lib/price-sanity.ts), passed in so the table is read once.

  // Fetch a product's authoritative price. Uses the CLEAN product.json URL (no
  // cache-bust query param — that returned a stale/blocked response from the runner;
  // the plain URL returns the live price) with a browser UA, and one retry.
  async function fetchProductVariants(url: string, country: string): Promise<ShopifyVariant[] | null> {
    // `${url}.json` is a SHOPIFY convention. A WooCommerce product URL is a
    // WordPress permalink (/producto/<slug>/ …) with no .json sibling, so this
    // would spend two requests per listing to get two 404s and return null —
    // which the caller reads as "couldn't verify, keep the feed price", i.e. the
    // right outcome reached the expensive way. Skipping outright is free and
    // says what is actually true: there is nothing to verify against here.
    //
    // Costs nothing today — the Woo stores in RETAILERS contribute sealed, not
    // RetailerPrice rows, so none of their URLs reach this function — and stops
    // that from silently becoming a per-listing double request the day one of
    // them starts listing singles.
    if (!/\/products\//.test(url)) return null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(`${withoutShopifyVariant(url)}.json?country=${isoCountry(country as Country)}`, {
          headers: { ...UA, "Cache-Control": "no-cache", Pragma: "no-cache" },
          cache: "no-store",
        });
        if (!res.ok) continue;
        const data = (await res.json()) as { product?: { variants?: ShopifyVariant[] } };
        const variants = data.product?.variants;
        if (!variants?.length) return null;
        return variants;
      } catch {
        /* retry */
      }
    }
    return null;
  }

  let corrected = 0;
  const BATCH = 6;
  for (let i = 0; i < targets.length; i += BATCH) {
    await Promise.all(
      targets.slice(i, i + BATCH).map(async (t) => {
        try {
          const variants = await fetchProductVariants(t.url, t.country);
          if (!variants) return;
          const tooCheap = (cents: number, condition: string | null) =>
            implausiblyCheap(cents, currencyOf(t.country as Country), tcgUs.get(t.cardId), condition);
          const v = verifyOutcome(t, variants, tooCheap);
          if (v.kind === "keep") return;
          if (v.kind === "gone") {
            // The exact copy the feed saw is gone or says sold out: no plan,
            // card page or alert may offer it until the next feed read.
            await prisma.retailerPrice.update({ where: { id: t.id }, data: { inStock: false } });
            corrected++;
            return;
          }
          // A row that opens checkout follows the corrected price to its variant,
          // so the cart holds the copy at the price shown (lib/checkout-link.ts).
          // (Only the no-variant path can name a different variant, and its URL
          // has none to follow.)
          const variant = new URL(t.url).searchParams.has("variant") && v.variantId != null ? withShopifyVariant(t.url, v.variantId) : t.url;
          await prisma.retailerPrice.update({
            where: { id: t.id },
            data: { priceCents: v.priceCents, condition: v.condition, ...(variant !== t.url ? { url: variant } : {}) },
          });
          corrected++;
        } catch {
          /* leave the feed price as-is on any failure */
        }
      })
    );
  }
  return corrected;
}

// Refresh eBay prices for the AU (AUD) and US (USD) markets. Returns the total rows
// written. Each market is buffered then atomically replaced, scoped by country, so a
// rate-limited (0-result) market keeps its existing rows and never wipes the other.
// Promos are matched by promo-wording in the listing title (they share base numbers).
/**
 * Put the priority sets at the front of the eBay queue, popularity order intact.
 *
 * The quota cannot cover every market × every card every day, so whatever sits at
 * the tail of this list is what silently goes unpriced. Callers hand cards over
 * already sorted by search demand — but a set that launched last week has no
 * demand recorded yet (zero searches, zero views, no price), so its cards sort
 * dead last precisely while their prices are the ones people are looking for.
 *
 * A STABLE partition, not a re-sort: within each group the caller's popularity
 * order is preserved exactly, so this promotes the new set without flattening
 * "most-wanted first" inside it. Everything still gets queried on a day with
 * budget to spare; this only decides who gets cut when there isn't.
 *
 * Exported for tests — the ordering is the whole behaviour, and it is invisible
 * in a passing import run.
 */
export function orderCardsForEbay<T extends { setCode: string }>(
  cards: T[],
  prioritySetCodes: readonly string[] = pricePrioritySetCodes(),
): T[] {
  if (!prioritySetCodes.length) return cards;
  const priority = new Set(prioritySetCodes.map((c) => c.toUpperCase()));
  const first: T[] = [];
  const rest: T[] = [];
  for (const c of cards) (priority.has((c.setCode ?? "").toUpperCase()) ? first : rest).push(c);
  return [...first, ...rest];
}

// ── Which cards are worth an eBay call ───────────────────────────────────────
// Base-rarity Commons and Uncommons are skipped in EVERY market. They are ~45%
// of the catalogue and the least likely single to be bought through an
// affiliate link: a $0.30 common is stocked by nearly every tracked store, so
// eBay rarely wins the price, and nobody clicks out to a marketplace for one.
// At 3 markets a day that is the largest block of Browse quota we spend on the
// lowest-value half of the catalogue.
//
// They do NOT lose their eBay path. Both the card page and the QuickView show
// the "no live eBay price — search eBay" panel whenever a market has no eBay
// row for a card (`!hasEbay`), which is now always true for these, so every one
// of them keeps an affiliate-tagged search link. The listing data goes away;
// the buy path does not.
//
// EFFECTIVE rarity, not the stored column — this is the trap. A Signature or
// overnumbered print of a Common is stored as "Common" (import-set-cards stores
// the rarity of the card it re-prints; only alt-arts were ever reclassified —
// see chasePrintRarity's note). Filtering the raw column would therefore skip
// exactly the chase prints most worth searching. chasePrintRarity resolves
// those to Showcase, so they are kept.
const EBAY_SKIP_RARITIES = new Set(["Common", "Uncommon"]);

/**
 * Value floor, in TCGplayer US market cents. A card below this is not worth a
 * Browse call: nobody clicks out to a marketplace for a $3 single, and eBay
 * almost never beats a tracked store on one.
 *
 * TCGplayer's US market price is the reference on purpose — it is the one
 * figure that exists for the same card in the same currency across the whole
 * catalogue, so the threshold means the same thing for every card. A local
 * cheapest price would make the floor mean different things in different
 * markets, and a card would drift in and out of the search set as exchange
 * rates moved.
 *
 * Lowered $20→$10→$5, all on 2026-08-20. The first drop was funded by
 * Germany's removal from EBAY_ROTATING_MARKETS (~350 Browse calls/day freed —
 * see EBAY_ALWAYS_MARKETS below) and measured for real: a forced production
 * run read "347 of 1429 cards searched" (up from a 280-card baseline at $20).
 * The second drop to $5 is funded by removing the chase-auction pass entirely
 * (refreshEbayAuctions and the EbayAuction model, deleted the same day —
 * ~960 Browse calls/day for a countdown widget, the single most expensive
 * line in the whole quota model relative to what it returned). Read the real
 * card count this adds off the "eBay catalogue: X of Y cards searched" log
 * line on the next run — any move past $5 should be made from that number,
 * not a second guess.
 */
export const EBAY_MIN_VALUE_USD_CENTS = Number(process.env.EBAY_MIN_VALUE_CENTS ?? 500);

export function eBayWorthSearching(
  c: {
    rarity: string;
    collectorNumber: string;
    variant?: string | null;
    isPromo?: boolean;
  },
  // TCGplayer US market price in USD cents. `null`/undefined means we have no
  // TCGplayer row for this card.
  tcgUsCents?: number | null,
): boolean {
  // UNKNOWN VALUE IS NOT LOW VALUE. A card with no TCGplayer price is kept, and
  // this is the most important line in the function: the cards that lack one are
  // overwhelmingly the ones that JUST released. A brand-new set's chase cards
  // have no market price on day one — which is exactly when their eBay price is
  // most wanted, and exactly what pricePrioritySetCodes() exists to prioritise.
  // Treating "no price" as "cheap" would blank the launch window every time.
  if (tcgUsCents != null && tcgUsCents < EBAY_MIN_VALUE_USD_CENTS) return false;

  // Promos are never skipped on RARITY grounds, whatever the base card's is.
  //
  // chasePrintRarity deliberately leaves a promo on its base rarity — that is
  // the /browse filter convention and not this code's business to change — so a
  // promo of a Common resolves to "Common" and would be skipped by the rule
  // below. For eBay that is the wrong call: a promo is a separate, limited
  // printing that collectors buy as such, and its price is unrelated to the bulk
  // common it re-prints. Handled here rather than by altering chasePrintRarity
  // so the browse-filter convention stays untouched.
  //
  // The value floor above still applies to promos: a promo genuinely worth $2 is
  // no more worth a call than any other $2 card.
  if (c.isPromo) return true;
  return !EBAY_SKIP_RARITIES.has(chasePrintRarity(c));
}

/**
 * TCGplayer US market price per card, in USD cents — the value-floor reference.
 *
 * MARKET, not the buyable listing, on purpose: the floor decides which cards are
 * worth an eBay call at all, and one seller's cheap ask must not drop a card below
 * it. Reads the market reference row, falling back to the legacy row per card —
 * see lib/tcg-market-rows.ts for why that fallback exists (this very function runs
 * BEFORE the TCGplayer step in the same import).
 */
export async function tcgplayerUsValues(): Promise<Map<string, number>> {
  const rows = preferMarketRows(
    await prisma.retailerPrice.findMany({
      where: { retailer: { in: [...TCG_US_MARKET_READ_KEYS] }, country: "US" },
      select: { cardId: true, priceCents: true, retailer: true },
    }),
  );
  const out = new Map<string, number>();
  // A card can have several TCGplayer rows (foil/condition variants); the
  // cheapest is the right reference, so a card is only skipped when even its
  // cheapest printing is under the floor.
  for (const r of rows) {
    const cur = out.get(r.cardId);
    if (cur == null || r.priceCents < cur) out.set(r.cardId, r.priceCents);
  }
  return out;
}

/**
 * The printings refreshed TWICE a day rather than once: promos, Signature
 * prints and overnumbered prints.
 *
 * These are the cards whose prices actually move within a day. They are thin —
 * often one or two live listings in a market — so a single sale changes the
 * cheapest price outright, where a Rare with fifteen listings barely moves. They
 * are also the most expensive things we track, so a stale figure on one is the
 * most costly kind of wrong.
 *
 * Alt-art/Showcase prints are NOT included. They are chase-adjacent but far more
 * numerous, and adding them would roughly double the pass for a much weaker
 * freshness argument. One flag away if that changes.
 */
export function isTwiceDailyPrinting(c: {
  collectorNumber: string;
  isPromo?: boolean;
}): boolean {
  return Boolean(c.isPromo) || isSignature(c.collectorNumber) || isOvernumbered(c.collectorNumber);
}

/** How many slabs we keep per card per market — best grades first, and at the same grade PSA, BGS, CGC and SGC before the smaller houses. */
const GRADED_PER_CARD = 6;

/**
 * Turn captured graded listings into rows.
 *
 * Ordered by GRADE first, not price alone: a PSA 10 at $400
 * and a PSA 8 at $120 are not two prices for one thing, they are different
 * products, and a buyer looking at slabs is choosing a grade before a price.
 * Ungraded-but-slabbed listings (a title saying "PSA" with no number) sort last
 * — they are the least useful and we refuse to guess their grade.
 *
 * Deduped on itemId because the strict and broad queries can both return the
 * same listing, and the table is uniquely keyed on it.
 */
function gradedRowsFor(
  found: EbayResult[],
  cardId: string,
  country: string,
  currency: string,
): Prisma.EbayGradedListingCreateManyInput[] {
  const seen = new Set<string>();
  return found
    .filter((l) => l.itemId && !seen.has(l.itemId) && seen.add(l.itemId))
    .map((l) => ({ l, g: parseGrade(l.title) }))
    .sort((a, b) => (b.g.grade ?? -1) - (a.g.grade ?? -1) || Number(isBigHouse(b.g.grader)) - Number(isBigHouse(a.g.grader)) || a.l.priceCents - b.l.priceCents)
    .slice(0, GRADED_PER_CARD)
    .map(({ l, g }) => ({
      cardId,
      country,
      itemId: l.itemId as string,
      priceCents: l.priceCents,
      shippingCents: l.shippingCents,
      currency,
      url: l.url,
      title: l.title,
      imageUrl: l.imageUrl ?? null,
      grader: g.grader,
      grade: g.grade,
    }));
}

export interface EbayMarketCfg { country: string; marketplace: string; currency: string; retailer: string }

/**
 * Searched on EVERY run.
 *
 * ── WHY UK AND SG LEFT AGAIN, AND WHY THAT IS NOT A REVERSAL (2026-08-23) ───
 * They were demoted to a rotation on 2026-08-03 (4 markets × ~1,400 cards did
 * not fit a ~4,280 budget), promoted back on 2026-08-08 when the value floor
 * cut the searched catalogue to ~240 cards, and are rotating again now. The
 * 2026-08-08 promotion was NOT wrong and is not being undone on its own terms:
 * four always-markets still fit. What changed is that a FIFTH market exists.
 *
 * The choice was never "does UK fit daily" — it was how to spend the headroom
 * the value floor bought. Two ways to add EU:
 *   (a) five always-markets — ~78% of the spendable budget;
 *   (b) two always + a three-way rotation — 3 markets a day, ~48%.
 *
 * BE HONEST ABOUT THIS: (a) FITS. At the numbers tests/affiliate-priority.test.ts
 * models, five daily markets come in under budget with room to spare, so the
 * rotation is not arithmetic, it is headroom — and it is worth having only
 * because the input to that arithmetic is known to be understated. CATALOGUE
 * there is a $10-floor measurement that the $5 floor has never been re-measured
 * against (the constant says so itself), and a set launch inflates the searched
 * set further, because a just-released set's cards have no TCGplayer price yet
 * and "unknown ≠ cheap" keeps every one of them. 78% of budget against a number
 * biased low in both directions is thin; 48% is not.
 *
 * The price of (b) is staleness: UK and SG go from ~24h to ~72h between
 * refreshes, and EU starts there. AU and US stay daily because they are the
 * largest markets and US is the default one. If the $5-floor catalogue is ever
 * measured and turns out comfortable, promoting UK and SG back is a two-line
 * change — and the budget test is written to fail if the rotation stops earning
 * its staleness, rather than leaving it in place out of habit.
 *
 * THIS LIST IS LOAD-BEARING IN TWO PLACES, not one — and the second one is the
 * trap this change had to avoid. The catalogue pass builds from
 * ebayMarketsForDay, but refreshEbayChasePrintings used to be handed
 * EBAY_ALWAYS_MARKETS directly, and it is a whole second pass over the day (it
 * alternates with the catalogue pass across the 07:00/19:00 runs — chaseDue is
 * gated on `!ebayDue`, so one or the other fires per invocation, never both;
 * the PRINTINGS get refreshed twice a day, the chase pass itself runs once).
 * Shrinking this list would therefore have silently stopped refreshing UK and
 * SG promos/signatures
 * — the thinnest, most volatile, most expensive prices on the site — while
 * every other part of those markets kept updating. It is now handed
 * ebayMarketsForDay() instead (see the call site), so the chase set follows the
 * same rotation the catalogue does. tests/affiliate-priority.test.ts models the
 * whole day rather than the catalogue alone, for exactly that reason.
 */
export const EBAY_ALWAYS_MARKETS: EbayMarketCfg[] = [
  { country: "AU", marketplace: "EBAY_AU", currency: "AUD", retailer: "ebay" },
  { country: "US", marketplace: "EBAY_US", currency: "USD", retailer: "ebay_us" },
  // ── CANADA IS A SEARCHED MARKET AGAIN, DAILY (owner, 2026-11-10) ───────────
  // From 2026-08 until 2026-11-10 Canada's rows were the US results converted to
  // CAD with postage blanked (see the note at the old write site in
  // refreshEbayMarkets). The site-by-region review measured Canada as the site's
  // second biggest country (2,413 visitors in 30 days, 127 eBay clicks) with no
  // Canadian listing, no Canadian postage and no Canadian seller on any row.
  // EBAY_CA returns ebay.ca listings in CAD from sellers who post to Canada, so
  // the rows are local like every other market's. It reuses the `ebay_ca`
  // retailer key (EBAY_CA_RETAILER), which sealed-import.ts already searches
  // under, so every reader keeps working.
  { country: "CA", marketplace: "EBAY_CA", currency: "CAD", retailer: EBAY_CA_RETAILER },
];

/**
 * Rotated one per day, in this order — so each of these refreshes every third
 * day, not daily, and is at most ~72h stale.
 *
 * UK and SG moved here from EBAY_ALWAYS_MARKETS on 2026-08-23 to make room for
 * EU without a fifth always-market; see the note above for the arithmetic.
 * Germany briefly held this list alone on 2026-08-20 (see country.ts's header
 * note) before the eurozone-wide market replaced the single-country one.
 *
 * ORDER IS NOT ALPHABETICAL AND NOT ARBITRARY. ebayMarketsForDay indexes this
 * with `dayIndex % length`, so the order only decides WHICH day each market
 * lands on, not how often — every entry gets exactly one day in three. It is
 * written UK → SG → EU so a reader can check the log line against the list.
 *
 * EU is the market with the least proven per-day cost (it is new, and its store
 * coverage is still growing), which is the same reason DE launched in a rotation
 * slot rather than as an always-market: a rotation slot costs nothing on the two
 * days in three it is not picked.
 */
export const EBAY_ROTATING_MARKETS: EbayMarketCfg[] = [
  { country: "UK", marketplace: "EBAY_GB", currency: "GBP", retailer: "ebay_uk" },
  { country: "EU", marketplace: "EBAY_ES", currency: "EUR", retailer: "ebay_eu" },
];

/**
 * Searched ONE day in seven, taking that day's rotating slot (owner, 2026-11-10).
 *
 * Singapore left the UK/SG/EU rotation the day Canada became a daily market. The
 * eBay Partner Network has no Singapore programme: in the 30 days to 10 November
 * Singapore sent 1,262 visitors, 73 eBay clicks and one sale, worth A$0.00 (see
 * the SG reroute in ebay.ts). Its rows are kept fresh enough to compare, once a
 * week, and the day it runs it REPLACES the UK/EU pick rather than adding a fifth
 * market, so no day searches more markets than an ordinary one. UK and EU
 * therefore alternate on the other six days: each about every second day, at
 * worst three, fresher than the one-in-three they had before.
 *
 * The 7-day ebayAdListing sweep in refreshEbayMarkets is exactly one cycle, so a
 * Singapore carousel row refreshed on its day is never swept before the next.
 */
export const EBAY_WEEKLY_MARKETS: EbayMarketCfg[] = [
  { country: "SG", marketplace: "EBAY_SG", currency: "SGD", retailer: "ebay_sg" },
];
/** Which day of the 7-day cycle (dayIndex % 7) belongs to EBAY_WEEKLY_MARKETS. */
export const EBAY_WEEKLY_DAY = 0;

/**
 * The markets a run on `dayIndex` will search, IN THE ORDER IT WILL SEARCH THEM.
 * Pure, so the budget is testable.
 *
 * ── WHY THE ALWAYS-MARKETS ALTERNATE (2026-08-05) ───────────────────────────
 * Order is not cosmetic. refreshEbayMarkets walks this array and `break`s the
 * moment the Browse budget latches, and a market cut off partway has its ENTIRE
 * pass discarded rather than written as a partial (see the truncation guard at
 * the write site — a partial set would shrink coverage). So whichever market is
 * last in the array is the one that loses everything when a run overspends.
 *
 * With a fixed [AU, US] order that made starvation systematic rather than
 * shared: AU had first claim on quota every single day and was never once
 * dropped, while US — the default market and the larger share of traffic — took
 * the loss every time, silently, along with CA (derived from the US pass). That
 * is a plausible contributor to US eBay coverage looking thin in reporting.
 *
 * Rotating by day makes the loser different each day instead of always the same
 * market. It does not create quota; it stops one market monopolising it.
 *
 * ── WHY A ROTATION AND NOT A REVERSE (2026-08-08) ───────────────────────────
 * This used to alternate with `reverse()` on odd days, which was sufficient for
 * exactly two always-markets. With four it would produce only two orderings —
 * [AU,US,UK,SG] and [SG,UK,US,AU] — so US and UK could NEVER lead, and the
 * starvation this function exists to prevent would simply move to a new pair.
 * Rotating by dayIndex gives every market the lead, and the last (first to be
 * dropped) slot, once every n days.
 */
/**
 * The rotation's day number. Keyed off the Australia/Sydney calendar day (the
 * same boundary the price history uses) so "today's market" is STABLE for the
 * whole day: the 07:00 and 19:00 UTC runs, a deploy-triggered run and a manual
 * re-run all pick the same one instead of ping-ponging and double-spending
 * quota on two different markets.
 *
 * Extracted from refreshEbayMarkets on 2026-08-23 because the chase pass now
 * needs the same number (see the call site in importPrices). Two copies of this
 * expression is exactly how the evening chase pass would end up refreshing a
 * DIFFERENT market than the morning catalogue pass on a day the two computed
 * the boundary a millisecond apart.
 */
export function ebayDayIndex(): number {
  return Math.floor(sydneyDay().getTime() / 86_400_000);
}

export function ebayMarketsForDay(dayIndex: number): EbayMarketCfg[] {
  // ── THE US SEARCHES FIRST, EVERY DAY (owner, 2026-11-01) ───────────────────
  // "The eBay API for all websites should also prioritise the US." The US is the
  // default market and the largest EPN payout, so it now has first claim on the
  // quota every day, ahead of even the rotating market, and is never the market
  // a latched budget discards. The other daily markets (AU today) still rotate
  // among themselves for the trailing slot below, and the rotating market keeps
  // the place straight after the US, so it is still never last (the 2026-08-23
  // reasoning below holds for everything after the US).
  const us = EBAY_ALWAYS_MARKETS.filter((m) => m.country === "US");
  const rest = EBAY_ALWAYS_MARKETS.filter((m) => m.country !== "US");
  const n = rest.length;
  // `% n` twice with an added n: dayIndex is derived from a clock and is always
  // positive today, but a negative index would otherwise produce a negative
  // slice offset and silently return a SHORTER market list — a dropped market,
  // not an error.
  const offset = n === 0 ? 0 : ((dayIndex % n) + n) % n;
  const others = [...rest.slice(offset), ...rest.slice(0, offset)];
  const always = [...us, ...others];
  // No rotating markets today. Indexing an empty array here would yield
  // `undefined` and append it, and the pass would crash on `mkt.marketplace`
  // rather than simply searching the always-markets.
  const r = EBAY_ROTATING_MARKETS.length;
  const w = EBAY_WEEKLY_MARKETS.length;
  const weekDay = ((dayIndex % 7) + 7) % 7;
  let today: EbayMarketCfg | undefined;
  if (w > 0 && weekDay === EBAY_WEEKLY_DAY) {
    // One weekly market per weekly day; with more than one they take turns week by week.
    const week = Math.floor(dayIndex / 7);
    today = EBAY_WEEKLY_MARKETS[((week % w) + w) % w];
  } else if (r > 0) {
    today = EBAY_ROTATING_MARKETS[((dayIndex % r) + r) % r];
  }
  if (!today) return always;

  // ── THE ROTATING MARKET GOES FIRST, NOT LAST (2026-08-23) ──────────────────
  // Appending it — the obvious reading of "always-markets, then today's extra" —
  // reintroduces exactly the systematic starvation the day-rotation above exists
  // to prevent, and does so at the worst possible target. The last market in this
  // array is the one discarded whole when the budget latches (see the header
  // note), so appending would make the rotating market the FIRST casualty on
  // every single overspend.
  //
  // That is worse than it sounds, because the loss is not symmetric. AU and US
  // run daily: dropping one costs it ~24 extra hours. A rotating market only
  // comes round every `r` days, so dropping it on its one day costs it ~2×72h —
  // and since the same market would be last on every one of its turns, a market
  // near the budget edge could go unpriced indefinitely while its store rows
  // stayed fresh, which reads as "eBay has no listings here" rather than as a
  // quota problem.
  //
  // First claim to the least-frequently-refreshed market inverts that: the
  // casualty is always one of the daily markets, which lose the least by being
  // skipped, and which one it is still alternates by day via `offset` above —
  // the 2026-08-05 fix, intact.
  return [...us, today, ...others];
}

// EBAY_CA_RETAILER moved to constants.ts (2026-08-20) so sealed-import.ts can
// share it without an import cycle — see the note there. Since 2026-11-10 the
// singles rows under it are a real EBAY_CA search (EBAY_ALWAYS_MARKETS).

/**
 * Every Riftbound product a SHOPIFY store lists, de-duplicated across its
 * overlapping collections. Extracted from importPrices' loop when WooCommerce
 * became a second platform — the loop now picks a fetcher and knows nothing else
 * about how either platform is read.
 */
async function fetchShopifyStoreProducts(store: RetailerInfo): Promise<ShopifyProduct[]> {
  // Auto-discover the store's Riftbound collections, then union in the handles
  // configured in retailers.ts AND the conventional BinderPOS ones.
  //
  // THE CONVENTIONAL HANDLES ARE NOT BELT-AND-BRACES. Sitemap discovery misses
  // BinderPOS singles collections routinely — four of the nine deepest eurozone
  // singles catalogues were invisible to it while serving 250 cards at
  // /collections/riftbound-single (see CONVENTIONAL_SINGLES_HANDLES). Since a
  // missing handle here reads exactly like "this store has no Riftbound stock",
  // the failure was silent and cost real coverage. Two extra 404s per store is
  // the entire price of never repeating it.
  const discovered = await discoverRiftboundCollections(store.base);
  const handles = Array.from(
    new Set([...discovered, ...(store.collections ?? []), ...CONVENTIONAL_SINGLES_HANDLES]),
  );

  const products: ShopifyProduct[] = [];
  const seen = new Set<string>();
  const configured = new Set([...discovered, ...(store.collections ?? [])]);
  for (const handle of handles) {
    const { products: got, failed } = await fetchCollection(store, handle);
    // A collection we KNOW holds this store's singles could not be read. The
    // caller deletes the store's rows before writing the new ones, so returning
    // the partial set would publish a store with most of its stock missing —
    // on 2026-09-22 that took Wolf Den (640 -> 0) and Hobbiesville US
    // (1,172 -> 1) off every card page for a day while both feeds were healthy.
    // Returning [] instead keeps yesterday's rows, and store-health's 30h
    // "stale" alert still fires if it keeps happening.
    if (failed && configured.has(handle)) {
      console.warn(`  ⚠ ${store.name}: could not read /collections/${handle} — keeping this store's existing rows for this run.`);
      return [];
    }
    for (const p of got) {
      if (seen.has(p.handle)) continue; // de-dup across overlapping collections
      seen.add(p.handle);
      products.push(p);
    }
  }
  return products;
}

/**
 * The same, for a WOOCOMMERCE store, via the WordPress Store API.
 *
 * Returns the SHOPIFY product shape deliberately. Everything downstream —
 * resolveCardId, MULTI_CARD, conditionRank, the write side — is shared, and the
 * cheapest way to keep it shared is to make the adapter responsible for speaking
 * the shape the rest of the file already speaks. A parallel Woo-flavoured
 * pipeline would have to re-implement every one of those and would drift.
 *
 * NOTE ON ?country=: there is no equivalent here, and none is needed. Shopify
 * Markets serves a different price per visitor country, which is why the Shopify
 * fetcher must force one; a WooCommerce shop has ONE price list and states its
 * currency on every product (see lib/woocommerce.ts). The probe checks that
 * currency matches the market before a store is ever added.
 */
async function fetchWooStoreProducts(store: RetailerInfo): Promise<ShopifyProduct[]> {
  const allowed = await robotsAllows(store.base);
  if (!allowed("/wp-json/wc/store/v1/products")) {
    console.warn(`${store.name}: robots.txt disallows the WooCommerce Store API — skipping.`);
    return [];
  }
  const categories = await discoverWooRiftboundCategories(store.base, store.collections ?? []);
  const products: ShopifyProduct[] = [];
  const seen = new Set<number>();
  for (const [i, id] of categories.entries()) {
    if (i > 0) await sleep(REQUEST_DELAY_MS);
    for (const p of await fetchWooCategory(store.base, id)) {
      if (seen.has(p.id)) continue; // de-dup across overlapping categories
      seen.add(p.id);
      products.push({ title: decodeEntities(p.name), handle: p.slug, variants: wooVariants(p), url: p.permalink });
    }
  }
  return products;
}

type EbayCard = { id: string; name: string; setCode: string; collectorNumber: string; isPromo: boolean; externalId?: string | null; tags?: string | null };

/** A card the way eBay titles are judged against it. One place, so a search and a stored row are held to the same rules. */
export function ebayIdentity(c: Omit<EbayCard, "id">, twoSignatures: ReadonlySet<string>): EbayCardIdentity {
  const [rawNum, total] = c.collectorNumber.split("/");
  return {
    name: c.name,
    setCode: c.setCode,
    number: rawNum.replace(/\*/g, ""),
    total: total ?? "",
    isSignature: c.collectorNumber.includes("*"),
    isPromo: c.isPromo,
    regional: regionalPrinting(c.externalId),
    metal: metalKindOf(c.tags),
    sharesSignatureName: twoSignatures.has(c.name.toLowerCase()),
    championStamp: isChampionStamped(c.tags),
  };
}

export async function refreshEbayMarkets(
  cards: EbayCard[],
  /** TCGplayer's US market price per card (tcgplayerUsValues): the caller has read it for its value floor. */
  tcgValues: ReadonlyMap<string, number>,
): Promise<number> {
  // Applied HERE rather than in the callers' `orderBy` so no caller can forget
  // it: both the scheduled importer and scripts/refresh-ebay.ts go through this
  // function, and a third one would too.
  const priorityCodes = pricePrioritySetCodes();
  cards = orderCardsForEbay(cards, priorityCodes);
  if (priorityCodes.length) {
    const n = cards.filter((c) => priorityCodes.includes(c.setCode)).length;
    console.log(
      `eBay queue: ${n} ${priorityCodes.join("/")} card(s) at the front of ${cards.length} ` +
        `(launch-window priority, expires ${PRICE_PRIORITY_WINDOW_DAYS}d after release); ` +
        `popularity order preserved within each group.`,
    );
  } else {
    console.log(`eBay queue: ${cards.length} cards in popularity order (no set in its launch window).`);
  }
  // Each market has its own retailer key so eBay AU + US rows for the same card never
  // collide on the unique [cardId, retailer, condition, isFoil] key.
  //
  // ── QUOTA BUDGET: WHY THREE MARKETS A DAY, NOT FIVE ─────────────────────────
  // Every market costs ~1 Browse call per SEARCHED card, and the searched
  // catalogue is ~350 cards, not the ~1.1k this note used to assume (the value
  // floor in eBayWorthSearching is what cut it — see the figures there, read off
  // a real production run). The real spendable budget is
  // `liveRemaining − QUOTA_RESERVE` ≈ 4,400 on a clean day.
  //
  // A DAY is a full catalogue pass plus a chase pass (they alternate across the
  // 07:00/19:00 runs — chaseDue is gated on `!ebayDue`, so exactly one of them
  // fires per invocation), plus the sealed sweep. Both eBay passes now walk the
  // SAME day's market list, so a market costs ~(catalogue + chase) per day, not
  // ~catalogue.
  //
  // At three markets that is ~48% of the spendable budget. Five daily markets
  // would be ~78% — which fits, and the rotation is a deliberate headroom choice
  // rather than an arithmetic necessity; see the note on EBAY_ALWAYS_MARKETS for
  // why that headroom is worth buying with staleness (the catalogue constant is
  // measured at a floor that has since dropped, and a set launch inflates it).
  //
  // AU and US refresh daily (largest market, and the default one). UK, SG and EU
  // take turns one per day, so a run searches 3 markets rather than 4 — LESS
  // than before EU existed. Each rotating market is at most ~72h stale, which is
  // the real cost of this design and the number to watch if a market's prices
  // start looking wrong.
  //
  // 2026-11-10 (owner): CA joined the daily markets as a real EBAY_CA search
  // (it was derived from the US pass, at no cost) and SG dropped to one day in
  // seven, in the rotating slot. A day is now FOUR markets: US, AU, CA and one of
  // UK/EU/SG. The keyset was shared with MTG Compare (1,500 a day) until MTG moved
  // to the Cyberpunk app (2026-12-09); the budget test still models Rift's day
  // against what was left after that share, so the plan has 1,500 of headroom.
  const ALWAYS = EBAY_ALWAYS_MARKETS;
  const ROTATING = EBAY_ROTATING_MARKETS;
  const ALL = [...ALWAYS, ...ROTATING, ...EBAY_WEEKLY_MARKETS];

  // EBAY_ONLY_MARKET=SG restricts the pass to one marketplace (~1k calls) — used
  // for new-market rollouts, or to refresh a rotating market off-cycle. It bypasses
  // the rotation entirely, so `EBAY_ONLY_MARKET=CA` works on an SG day.
  const onlyMarket = (process.env.EBAY_ONLY_MARKET || "").toUpperCase();
  let markets: typeof ALL;
  if (onlyMarket) {
    markets = ALL.filter((m) => m.country === onlyMarket);
    console.log(`EBAY_ONLY_MARKET=${onlyMarket} — restricting the eBay pass to ${markets.length} market(s).`);
  } else {
    const dayIndex = ebayDayIndex();
    // Built by ebayMarketsForDay rather than assembled here. This line used to
    // be its own copy of the same expression, which meant the pure function the
    // budget tests assert against was NOT the one production ran — the two could
    // drift silently, and the ordering fix below would have landed only in the
    // tested copy. One source of truth for both.
    markets = ebayMarketsForDay(dayIndex);
    console.log(
      `eBay market rotation: ${markets.map((m) => m.country).join(" → ")} ` +
        `(search order; the LAST market is the one dropped if the budget runs out. ` +
        `${ALWAYS.map((m) => m.country).join("/")} daily, priority rotating by Sydney day` +
        // Guarded because the rotation can legitimately be empty (it was, between
        // 2026-08-08 and 2026-08-23). Without this the line printed a dangling
        // ", alternate by Sydney day" with nothing named in front of it.
        (ROTATING.length
          ? `; ${ROTATING.map((m) => m.country).join("/")} one per day (each every ${ROTATING.length}d)`
          : "") +
        (EBAY_WEEKLY_MARKETS.length
          ? `; ${EBAY_WEEKLY_MARKETS.map((m) => m.country).join("/")} once a week in that slot`
          : "") +
        `; use EBAY_ONLY_MARKET=<code> to refresh one off-cycle).`
    );
  }
  // Check the live quota and set a spend budget (leaves a reserve) so this can never
  // exhaust eBay's 5,000/day limit, however many times the importer runs. Singles leave
  // SEALED_EBAY_HOLD calls for the sealed pass that runs next (sealed first, owner 2026-11-19).
  await primeEbayBudget({ hold: SEALED_EBAY_HOLD });
  let written = 0;
  // Cards the pass actually queried (before the budget/quota cut it off). Used to
  // tell "no eBay listing because none exist" apart from "we never got to check".
  const checkedIds = new Set<string>();
  const twoSignatures = signatureNamesInTwoSets(cards);
  for (const mkt of markets) {
    if (isEbayRateLimited()) break;
    console.log(`eBay ${mkt.country}: searching ${cards.length} cards…`);
    // Reference value per card = cheapest tracked STORE price in this market (eBay
    // excluded). Stores are imported before this pass, so it's current. Lets
    // searchEbayLowest drop mismatched listings priced far above the card's value.
    const storeLows = await prisma.retailerPrice
      .groupBy({ by: ["cardId"], where: { country: mkt.country, inStock: true, NOT: { retailer: { startsWith: "ebay" } } }, _min: { priceCents: true } })
      .catch(() => [] as { cardId: string; _min: { priceCents: number | null } }[]);
    const refByCard = new Map<string, number>();
    for (const s of storeLows) if (s._min.priceCents != null) refByCard.set(s.cardId, s._min.priceCents);

    const rows: Prisma.RetailerPriceCreateManyInput[] = [];
    // "eBay Ad" carousel rows for the card page — captured for free from the same
    // Browse API call above (see searchEbayLowest's captureAdListings param).
    const adRows: Prisma.EbayAdListingCreateManyInput[] = [];
    // Graded (slabbed) listings, captured free from the same calls — the Browse
    // response always contained them, the price path just discarded them.
    const gradedRows: Prisma.EbayGradedListingCreateManyInput[] = [];
    // Cards THIS market queried. Deliberately separate from the run-wide
    // `checkedIds`, which accumulates across markets — clearing this market's
    // carousel must only ever touch cards this market actually reached.
    const queriedThisMarket = new Set<string>();
    for (const c of cards) {
      if (isEbayRateLimited()) break;
      checkedIds.add(c.id); // we have budget and are about to query this card
      queriedThisMarket.add(c.id);
      const captured: EbayResult[] = [];
      const gradedFound: EbayResult[] = [];
      const r = await searchEbayLowest(
        {
          ...ebayIdentity(c, twoSignatures),
          marketplace: mkt.marketplace,
          referenceCents: refByCard.get(c.id),
          marketUsdCents: tcgValues.get(c.id),
        },
        captured,
        undefined,
        gradedFound
      );
      gradedRows.push(...gradedRowsFor(gradedFound, c.id, mkt.country, mkt.currency));
      captured.forEach((l, i) => {
        adRows.push({
          cardId: c.id,
          country: mkt.country,
          rank: i,
          priceCents: l.priceCents,
          shippingCents: l.shippingCents,
          currency: mkt.currency,
          url: l.url,
          title: l.title,
          imageUrl: l.imageUrl ?? null,
        });
      });
      // The budget can run out INSIDE the call (its own spend() check), meaning this
      // card was never actually queried — don't leave it stamped as checked.
      if (!r && isEbayRateLimited()) { checkedIds.delete(c.id); queriedThisMarket.delete(c.id); break; }
      if (!r) continue;
      rows.push({
        cardId: c.id,
        retailer: mkt.retailer,
        retailerName: "eBay",
        title: r.title,
        url: r.url,
        condition: r.condition ?? null,
        isFoil: /foil/i.test(r.title),
        priceCents: r.priceCents,
        shippingCents: r.shippingCents,
        currency: mkt.currency,
        country: mkt.country,
        inStock: true,
      });
    }
    // A market is only safe to REPLACE wholesale if the pass actually covered every
    // card. If the Browse budget ran out partway through (isEbayRateLimited), `rows`
    // holds a PARTIAL result — and the old code's `rows.length > 0` check happily
    // deleted every existing row for this retailer and wrote the partial set back,
    // silently shrinking that market's eBay coverage with no error and no warning.
    // (This became reachable once the pass grew past 4 markets: 5 markets × ~1.1k
    // cards ≈ 5.5k calls against a real budget of 5000 − QUOTA_RESERVE.) A partial
    // refresh is worth less than a complete stale one, so treat truncation exactly
    // like the 0-results case: keep what's there and say so loudly.
    const truncated = isEbayRateLimited();
    if (rows.length > 0 && !truncated) {
      await prisma.retailerPrice.deleteMany({ where: { retailer: mkt.retailer } });
      await prisma.retailerPrice.createMany({ data: rows });
      written += rows.length;
    } else if (truncated) {
      console.warn(
        `eBay ${mkt.country}: budget ran out after ${rows.length} of ${cards.length} cards — ` +
          `NOT replacing rows (a partial set would shrink coverage). Keeping existing rows. ` +
          `Run this market on its own with EBAY_ONLY_MARKET=${mkt.country} to refresh it fully.`
      );
    } else {
      console.warn(`eBay ${mkt.country}: 0 results (rate-limited?) — keeping existing rows.`);
    }
    // Replace the carousel for every card this market actually QUERIED — not
    // just the ones that came back with listings.
    //
    // THE BUG THIS FIXES: the delete list used to be derived from `adRows`, i.e.
    // only cards that produced listings on this run. A card we queried and got
    // NOTHING for was therefore never cleared, so its carousel kept yesterday's
    // listings — forever, since every later run also produced no adRows for it
    // and so never cleared it either. Meanwhile the PRICE rows for that card
    // were correctly dropped (they are replaced wholesale per retailer). The
    // result is the state a user reported: a card page showing "no in-stock
    // listings" and "no live eBay price" directly above an eBay carousel headed
    // "LIVE LISTINGS ON EBAY" — with affiliate links to listings that may have
    // sold weeks ago. Stale is worse than empty here, because the carousel
    // claims to be live.
    //
    // Scoped to cards queried IN THIS MARKET (not the run-wide `checkedIds`), so
    // a budget that runs out partway through still cannot wipe the carousel for
    // cards this market never reached.
    const queriedIds = [...queriedThisMarket];
    for (let i = 0; i < queriedIds.length; i += 1000) {
      await prisma.ebayAdListing.deleteMany({
        where: { country: mkt.country, cardId: { in: queriedIds.slice(i, i + 1000) } },
      });
    }
    if (adRows.length > 0) await prisma.ebayAdListing.createMany({ data: adRows });

    // Graded slabs, scoped to the same reached-cards set and for the same reason:
    // a budget that ran out partway must not clear the graded panel for cards
    // this market never looked at. skipDuplicates because the strict and broad
    // queries can surface one listing twice within a run.
    for (let i = 0; i < queriedIds.length; i += 1000) {
      await prisma.ebayGradedListing.deleteMany({
        where: { country: mkt.country, cardId: { in: queriedIds.slice(i, i + 1000) } },
      });
    }
    if (gradedRows.length > 0) {
      await prisma.ebayGradedListing.createMany({ data: gradedRows, skipDuplicates: true });
      console.log(`eBay graded ${mkt.country}: ${gradedRows.length} slabs across ${queriedIds.length} cards (0 extra Browse calls).`);
    }

    // ── CANADA USED TO BE DERIVED FROM THE US PASS HERE (until 2026-11-10) ───
    // The US rows were copied to `ebay_ca`, converted to CAD with postage nulled
    // and labelled "eBay US". Canada is now its own EBAY_CA search in
    // EBAY_ALWAYS_MARKETS, written by this loop like every market. No derived
    // fallback is kept: on a day Canada's pass does not complete, yesterday's
    // real Canadian rows stay (the truncation guard above), which beats a
    // converted US listing with unknown postage. Before Canada's first completed
    // pass the last derived rows simply stay until it replaces them wholesale.
  }
  // Sweep carousel rows for cards this pass no longer covers.
  //
  // The per-market delete above is scoped to the cards a market actually
  // QUERIED — deliberately, so a truncated run can't wipe the carousel for
  // cards it never reached. The side effect is that a card which LEAVES the
  // search set is never cleared by it again, because it is never queried again.
  // Dropping Common/Uncommon base prints (see eBayWorthSearching) moves ~45% of
  // the catalogue into exactly that state at once, so without this they would
  // keep serving their last captured listings indefinitely.
  //
  // Expressed as an age sweep rather than a NOT IN over the skipped ids: it is a
  // small bounded delete instead of a ~600-id exclusion, and it self-heals any
  // other way a card can fall out of the set (renamed, deleted, de-prioritised).
  // 7 days is well clear of the rotating markets' ~48h cycle, so a market that
  // simply had a slow week is never swept.
  const staleAdCutoff = new Date(Date.now() - 7 * 24 * 3600 * 1000);
  const sweptAds = await prisma.ebayAdListing.deleteMany({ where: { updatedAt: { lt: staleAdCutoff } } });
  if (sweptAds.count > 0) console.log(`eBay carousel: swept ${sweptAds.count} rows not refreshed in 7 days.`);
  // The graded rows likewise. Pages stop showing one after 72 hours; without this
  // 400 of them stayed in the table and the public file, some from August.
  const sweptSlabs = await prisma.ebayGradedListing.deleteMany({ where: { updatedAt: { lt: staleAdCutoff } } });
  if (sweptSlabs.count > 0) console.log(`eBay graded: swept ${sweptSlabs.count} rows not refreshed in 7 days.`);

  // Stamp every card the pass reached so the card page can distinguish a genuine
  // "no eBay listing" from a budget-skipped one. Done in chunks to avoid a giant IN.
  if (checkedIds.size > 0) {
    const ids = [...checkedIds];
    const now = new Date();
    for (let i = 0; i < ids.length; i += 1000) {
      await prisma.card.updateMany({ where: { id: { in: ids.slice(i, i + 1000) } }, data: { ebayCheckedAt: now } });
    }
  }
  console.log(`eBay singles: spent ${ebaySpentThisRun()} Browse calls this run (checked ${checkedIds.size} cards).`);
  return written;
}

/**
 * The SECOND daily refresh: promos, Signature prints and overnumbered prints
 * only (see isTwiceDailyPrinting).
 *
 * A separate function rather than a reuse of refreshEbayMarkets, and that is not
 * a style choice — it is the one thing that would have silently destroyed data.
 * refreshEbayMarkets replaces a market's rows WHOLESALE:
 *
 *     await prisma.retailerPrice.deleteMany({ where: { retailer: mkt.retailer } });
 *     await prisma.retailerPrice.createMany({ data: rows });
 *
 * Handing it a 150-card subset would therefore delete every eBay row in that
 * market and write back only the subset — silently dropping ~600 cards' prices
 * twice a day, with no error and no warning. This pass scopes its delete to the
 * cardIds it actually refreshed, exactly as the ad-carousel write already
 * does.
 *
 * Returns the number of price rows written.
 */
export async function refreshEbayChasePrintings(markets: EbayMarketCfg[]): Promise<number> {
  if (!isEbayEnabled() || isEbayRateLimited()) return 0;

  const all = await prisma.card.findMany({
    orderBy: [{ searchCount: "desc" }, { viewCount: "desc" }],
    select: {
      id: true, name: true, setCode: true, collectorNumber: true, isPromo: true, tags: true,
      rarity: true, variant: true, externalId: true,
    },
  });
  // Both filters: a printing must be twice-daily-worthy AND still pass the
  // catalogue rule. They agree today (promos are force-kept and signature /
  // overnumbered resolve to Showcase), but stacking them means a later change to
  // either cannot quietly reintroduce a card the other excludes.
  const tcgValues = await tcgplayerUsValues();
  const cards = all
    .filter(isTwiceDailyPrinting)
    .filter((c) => eBayWorthSearching(c, tcgValues.get(c.id)));
  if (cards.length === 0) return 0;
  console.log(
    `eBay chase set: ${cards.length} promo/signature/overnumbered printings ` +
      `at or above $${(EBAY_MIN_VALUE_USD_CENTS / 100).toFixed(0)} TCGplayer US ` +
      `(of ${all.filter(isTwiceDailyPrinting).length} such printings in total).`,
  );

  const twoSignatures = signatureNamesInTwoSets(all);
  let written = 0;
  for (const mkt of markets) {
    if (isEbayRateLimited()) break;
    const storeLows = await prisma.retailerPrice
      .groupBy({
        by: ["cardId"],
        where: { country: mkt.country, inStock: true, NOT: { retailer: { startsWith: "ebay" } } },
        _min: { priceCents: true },
      })
      .catch(() => [] as { cardId: string; _min: { priceCents: number | null } }[]);
    const refByCard = new Map<string, number>();
    for (const s of storeLows) if (s._min.priceCents != null) refByCard.set(s.cardId, s._min.priceCents);

    const rows: Prisma.RetailerPriceCreateManyInput[] = [];
    const adRows: Prisma.EbayAdListingCreateManyInput[] = [];
    const gradedRows: Prisma.EbayGradedListingCreateManyInput[] = [];
    const reached = new Set<string>();

    for (const c of cards) {
      if (isEbayRateLimited()) break;
      reached.add(c.id);
      const captured: EbayResult[] = [];
      const gradedFound: EbayResult[] = [];
      const status = { ok: true };
      const r = await searchEbayLowest(
        {
          ...ebayIdentity(c, twoSignatures),
          marketplace: mkt.marketplace,
          referenceCents: refByCard.get(c.id),
          marketUsdCents: tcgValues.get(c.id),
        },
        captured,
        undefined,
        gradedFound,
        status,
      );
      // A card whose search never COMPLETED must leave `reached`, because
      // `reached` is the delete scope below. searchEbayLowest returns null for
      // both "no listing exists" and "the call failed", and treating a transient
      // 5xx as the former deletes a live price — twice a day, on the most
      // valuable cards on the site. Only a completed search may clear a row.
      if (!status.ok) {
        reached.delete(c.id);
        if (isEbayRateLimited()) break; // budget gone — stop, keep what's stored
        continue; // transient failure on one card — try the rest
      }
      gradedRows.push(...gradedRowsFor(gradedFound, c.id, mkt.country, mkt.currency));
      captured.forEach((l, i) => {
        adRows.push({
          cardId: c.id, country: mkt.country, rank: i,
          priceCents: l.priceCents, shippingCents: l.shippingCents, currency: mkt.currency,
          url: l.url, title: l.title, imageUrl: l.imageUrl ?? null,
        });
      });
      if (!r) continue; // searched successfully, genuinely no listing — row clears
      rows.push({
        cardId: c.id,
        retailer: mkt.retailer,
        retailerName: "eBay",
        title: r.title,
        url: r.url,
        condition: r.condition ?? null,
        isFoil: /foil/i.test(r.title),
        priceCents: r.priceCents,
        shippingCents: r.shippingCents,
        currency: mkt.currency,
        country: mkt.country,
        inStock: true,
      });
    }

    const reachedIds = [...reached];
    if (reachedIds.length === 0) continue;

    // SCOPED to the cards this pass refreshed. Every delete below carries the
    // cardId filter — that is the whole safety property of this function.
    for (let i = 0; i < reachedIds.length; i += 1000) {
      const slice = reachedIds.slice(i, i + 1000);
      await prisma.retailerPrice.deleteMany({ where: { retailer: mkt.retailer, cardId: { in: slice } } });
      await prisma.ebayAdListing.deleteMany({ where: { country: mkt.country, cardId: { in: slice } } });
      await prisma.ebayGradedListing.deleteMany({ where: { country: mkt.country, cardId: { in: slice } } });
    }
    if (rows.length > 0) {
      await prisma.retailerPrice.createMany({ data: rows });
      written += rows.length;
    }
    if (adRows.length > 0) await prisma.ebayAdListing.createMany({ data: adRows });
    if (gradedRows.length > 0) await prisma.ebayGradedListing.createMany({ data: gradedRows, skipDuplicates: true });
    console.log(
      `eBay chase ${mkt.country}: refreshed ${reachedIds.length} promo/signature/overnumbered printings ` +
        `(${rows.length} priced, ${gradedRows.length} slabs).`,
    );
  }
  return written;
}

type StoredEbayRow = { id: string; cardId: string; title: string; priceCents: number; shippingCents: number | null; currency: string };

/**
 * Would a search today refuse this row, stored by an earlier one? Its title has to
 * be this card in this printing, and a raw copy's price with postage at least a
 * quarter of the card's market price.
 *
 * A regional printing is left to its own search: that one also reads the seller's
 * country, which a stored row does not keep.
 */
export function storedEbayRowRefused(
  row: Omit<StoredEbayRow, "id" | "cardId">,
  card: EbayCardIdentity,
  marketUsdCents: number | undefined,
  { slab = false } = {},
): boolean {
  if (card.regional) return false;
  const item = { title: row.title, price: { value: "1" } };
  if (!cardIdentityStages(card, { allowGraded: slab }).every((s) => s.pred(item))) return true;
  return !slab && implausiblyCheap(row.priceCents + (row.shippingCents ?? 0), row.currency, marketUsdCents, conditionInTitle(row.title));
}

/**
 * Stored eBay rows that the rules no longer accept go at the next import, not at
 * the card's next search: the UK and Europe are searched every second day,
 * Singapore once a week.
 *
 * What a title says by itself (a slab, an empty case) Postgres finds: the patterns
 * are lib/ebay.ts's own, with \b written \y and the rest spelled the same way.
 * What depends on the card (the winner's stamp, one name with two signature prints,
 * a price far under the card's) the search's own rules judge here. For that every
 * eBay price row is read (about 220 KB), and of the listing tiles and the slabs
 * only those of a card another printing's listing can pass for.
 */
export async function clearRefusedEbayRows(
  cards: readonly EbayCard[],
  tcgUs: ReadonlyMap<string, number>,
  db: Pick<typeof prisma, "$executeRaw" | "retailerPrice" | "ebayAdListing" | "ebayGradedListing"> = prisma,
): Promise<number> {
  const pg = (re: RegExp) => re.source.replaceAll("\\b", "\\y");
  const slab = pg(GRADED_SLAB);
  const accessory = pg(CARD_ACCESSORY);
  let gone = 0;
  gone += await db.$executeRaw`
    DELETE FROM "RetailerPrice" WHERE "retailer" LIKE 'ebay%' AND ("condition" = ANY(${[...GRADED_CONDITIONS]}) OR "title" ~* ${slab})`;
  gone += await db.$executeRaw`DELETE FROM "EbayAdListing" WHERE "title" ~* ${slab} OR "title" ~* ${accessory}`;
  gone += await db.$executeRaw`DELETE FROM "EbayGradedListing" WHERE "title" ~* ${accessory}`;

  const twoSignatures = signatureNamesInTwoSets(cards);
  const identity = new Map(cards.map((c) => [c.id, ebayIdentity(c, twoSignatures)]));
  const refused = (rows: StoredEbayRow[], opts?: { slab: boolean }) => {
    const ids = rows.filter((r) => identity.has(r.cardId) && storedEbayRowRefused(r, identity.get(r.cardId)!, tcgUs.get(r.cardId), opts)).map((r) => r.id);
    return { where: { id: { in: ids } } };
  };
  const select = { id: true, cardId: true, title: true, priceCents: true, shippingCents: true, currency: true };
  const alike = { cardId: { in: cards.filter((c) => { const i = identity.get(c.id)!; return i.isPromo || i.metal || (i.isSignature && i.sharesSignatureName); }).map((c) => c.id) } };
  gone += (await db.retailerPrice.deleteMany(refused(await db.retailerPrice.findMany({ where: { retailer: { startsWith: "ebay" } }, select })))).count;
  gone += (await db.ebayAdListing.deleteMany(refused(await db.ebayAdListing.findMany({ where: alike, select })))).count;
  gone += (await db.ebayGradedListing.deleteMany(refused(await db.ebayGradedListing.findMany({ where: alike, select }), { slab: true }))).count;
  return gone;
}

// ── Title → card resolution (extracted to module scope so it's independently
// testable — see scripts/test-parsing.ts — without needing a live DB) ──────────
export type CardLite = {
  id: string;
  name: string;
  setCode: string;
  collectorNumber: string;
  rarity: string;
  variant: string | null;
  isPromo: boolean;
  /** Names the few regional printings (lib/regional-printings.ts); a card without one is an ordinary card. */
  externalId?: string | null;
  /** Comma-separated: what tells two promos of one name apart ("metal,best of", "champion"). */
  tags?: string | null;
};

export interface CardIndex {
  byNum: Map<string, string[]>;
  byNumAny: Map<string, string[]>;
  byName: Map<string, CardLite[]>;
  starIds: Set<string>;
  overIds: Set<string>;
  promosByName: Map<string, CardLite[]>;
  promosByNum: Map<string, CardLite[]>;
  /** Card id → name, for the number-only path's "does the title name a different card?" check. */
  nameById?: Map<string, string>;
  /** Every distinct lead name ("jax", "azir", "master yi") as its word list. */
  leadNames?: string[][];
  /** Korea-only and China-only printings: a shop's title is one of these only when it carries that printing's own number. */
  regionalIds?: Set<string>;
}

// Build the lookup structures resolveCardId() needs from a flat card list (base +
// promo rows together, same shape as `prisma.card.findMany`). Pure function, no DB
// access — same logic previously inlined at the top of importPrices().
// A card name's LEAD — the part before the comma, i.e. the champion for a
// champion card ("Jax, Grandmaster at Arms" → ["jax"]) or the whole name
// otherwise — as whole words. Words, not a substring of a squashed string, so a
// two-letter lead like "vi" cannot be "found" inside "vindictive".
function leadWords(name: string): string[] {
  return name.split(",")[0].toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
}

export function buildCardIndex(allCardRows: readonly CardLite[]): CardIndex {
  // Base (non-promo) pool drives the normal matching, unchanged.
  const cards = allCardRows.filter((c) => !c.isPromo);
  // Promo pool: a promo shares the base card's number, so it's matched ONLY when a
  // listing title explicitly says "promo" (etc.) — see PROMO_HINT below.
  const promoRows = allCardRows.filter((c) => c.isPromo);
  const promosByName = new Map<string, CardLite[]>();
  const promosByNum = new Map<string, CardLite[]>();
  // A Korea-only or China-only printing (lib/regional-printings.ts) shares its name with the English card, so a name
  // never picks it: "Ahri - Nine-Tailed Fox (Overnumbered)" is the English 303 every shop sells, not the Korean 303a.
  // Only its own number does (303a, 174a*, 076b). The Korean launch Jinx is numbered 030 like the English card, so
  // no shop title can name it and it takes no shop's price.
  const regionalIds = new Set(allCardRows.filter((c) => regionalPrinting(c.externalId)).map((c) => c.id));
  const push = <T>(m: Map<string, T[]>, k: string, v: T) => {
    const arr = m.get(k);
    if (arr) arr.push(v);
    else m.set(k, [v]);
  };
  for (const c of promoRows) {
    const nk = numKey(c.collectorNumber.split("/")[0]);
    if (regionalIds.has(c.id) && !/[a-z]$/.test(nk)) continue;
    push(promosByName, nameKey(c.name), c);
    push(promosByNum, `${c.setCode}|${nk}`, c);
  }

  const byNum = new Map<string, string[]>();
  const byNumAny = new Map<string, string[]>();
  const byName = new Map<string, CardLite[]>();
  // Track which card ids are Signature ("*") or Overnumbered so number-only
  // matches can be constrained to the right print type.
  const starIds = new Set<string>();
  const overIds = new Set<string>();
  const nameById = new Map<string, string>();
  for (const c of cards) {
    nameById.set(c.id, c.name);
    const nk = numKey(c.collectorNumber.split("/")[0]);
    push(byNum, `${c.setCode}|${nk}`, c.id);
    push(byNumAny, nk, c.id);
    push(byName, nameKey(c.name), c);
    const [d, tt] = c.collectorNumber.split("/");
    if (c.collectorNumber.includes("*")) starIds.add(c.id);
    else if (parseInt(d, 10) > parseInt(tt ?? "0", 10)) overIds.add(c.id);
  }

  const leadSeen = new Set<string>();
  const leadNames: string[][] = [];
  for (const name of nameById.values()) {
    const w = leadWords(name);
    const k = w.join(" ");
    if (w.length && !leadSeen.has(k)) { leadSeen.add(k); leadNames.push(w); }
  }
  return { byNum, byNumAny, byName, starIds, overIds, promosByName, promosByNum, nameById, leadNames, regionalIds };
}

// The collector-number TOTAL uniquely identifies the set, so a title like
// "Existential Dread - 134/219" (no set code) is unambiguously UNL — never the
// OGN card numbered 134/298. This is authoritative and prevents cross-set bleed.
function setFromTotal(total?: string): string | null {
  switch (parseInt(total ?? "", 10)) {
    case 298: return "OGN";
    case 221: return "SFD";
    case 219: return "UNL";
    case 24: return "OGS";
    case 166: return "VEN";
    // RADIANCE — RESOLVED 2026-09-19, and both earlier guesses were wrong. This
    // used to claim 114 AND 180, hedging between "Riot announced 180 cards" and
    // "Vendetta's 166 was its base run with Showcase numbered above it, so
    // 180 - 66 Showcase = 114", with a note to prune the loser once a real card
    // appeared. One has: the Neeko spoiler (prisma/manual-cards.json) is printed
    // "RAD - 167/167 - EN", so the denominator is 167 and neither guess was it.
    // Both are pruned rather than left as free extras — a total that maps to a
    // set it is not is a silent misroute waiting for whichever future set
    // actually prints 114 or 180, and this case list is authoritative precisely
    // because every entry in it is a number seen on a card.
    case 167: return "RAD";
    // Legacy: every card shown so far is printed x/239, Wanderer's Seal as 239/239 (2026-12-22).
    case 239: return "LGC";
    default: return null;
  }
}

/** The number shops print on three promos we number otherwise: TCGplayer's for two K/DA Couture cards, and its first one for the Arcane box's Viktor. */
const SHOP_NUMBERS: Record<string, string> = {
  "tcg-732654": "139a/166", // Akali, Rogue Assassin (KDC 004/005)
  "tcg-732655": "164a/167", // Packed Amphitheater (KDC 005/005)
  "tcg-678054": "246a/298", // Viktor, Leader (246b/298)
};

/** What a title says when it means this promo and not another of the same name and number. None: it is the ordinary one. */
function promoLabels(c: CardLite): string[] {
  const labels = (c.tags ?? "").toLowerCase().split(",").map((t) => t.trim()).filter((t) => t && t !== "metal" && t !== "organized play");
  // No shop calls the Prize Wall metal foil (0 of 752 titles on 22 December 2026), so "(Metal) … Foil" is the Best Of one.
  if (labels.includes("best of")) labels.push("foil");
  // An alternate art numbered like the plain promo (Teemo, Swift Scout 263/298) carries no letter to tell it by.
  if (!labels.length && c.rarity === "Showcase" && /^\d+(\/|$)/.test(c.collectorNumber)) labels.push("alternate art", "alt art", "showcase");
  return labels;
}

/**
 * The one promo in `pool` a promo title can mean, or null. One name can be several promos: Kai'Sa's 247/298 is an ordinary
 * promo (US$33) and two metal ones (thousands), Teemo's 197 and 197b are US$2 and US$1,260. Until 2026-12-22 the first in
 * database order took them all, so 244 ordinary listings stood on metal cards ("Garen (Metal) (Best Of)", from US$4.55).
 */
function pickPromo(
  pool: readonly CardLite[] | undefined,
  title: string,
  num: ReturnType<typeof parseNumber>,
  set: string | null,
  regionalIds: Set<string> | undefined,
): string | null {
  let cand = (pool ?? []).filter((c) => {
    if (!titleFitsMetal(title, metalKindOf(c.tags))) return false;
    // A set named in the title must be the card's when no "/total" says it: Unleashed's "R02b" is not Vendetta's.
    const inSet = !set || c.setCode === set;
    if (!num) return inSet && !regionalIds?.has(c.id);
    // The title's number is the printing's: another number, or the same one out of another total, is another card.
    return [c.collectorNumber, SHOP_NUMBERS[c.externalId ?? ""]].some((printedAs) => {
      const [own, total] = (printedAs ?? "").split("/");
      return numKey(own) === num.key && (num.total && total ? parseInt(total, 10) === parseInt(num.total, 10) : inSet);
    });
  });
  // Neither the number nor the set told them apart ("Teemo Scout Promo": 197 or 197b?).
  const printed = (c: CardLite) => `${numKey(c.collectorNumber.split("/")[0])}/${c.collectorNumber.split("/")[1] ?? c.setCode}`;
  if (new Set(cand.map(printed)).size > 1) return null;
  if (cand.length > 1) {
    const said = title.toLowerCase().replace(/\s+/g, " ").replace(/non[- ]?foil/g, "");
    const named = cand.filter((c) => promoLabels(c).some((l) => said.includes(l)));
    cand = named.length ? named : cand.filter((c) => !promoLabels(c).length);
  }
  return cand.length === 1 ? cand[0].id : null;
}

export function resolveCardId(p: ShopifyProduct, idx: CardIndex): string | null {
  const { byNum, byNumAny, byName, starIds, overIds, promosByName, promosByNum } = idx;
  const t = p.title;
  // Riftbound's Chinese release shares our cards' collector numbers but trades
  // far cheaper, and this matcher had NO language check at all — unlike the
  // TCGplayer and eBay sources, which each learned this the hard way (see
  // FOREIGN_LANG's own comment). A store that also stocks the Chinese print
  // under the same collection matched it as the English card's own listing,
  // so its price (often a fraction of the real one) could win as "cheapest"
  // for a completely different, English-only product. Checked FIRST, before
  // any other signal in the title gets a chance to match.
  if (isForeignLanguageTitle(t)) return null;
  // Never match a multi-card listing (playset/lot/bundle) to a single card — its
  // price is for the whole group, not one card.
  if (MULTI_CARD.test(t)) return null;
  // A bracket/paren qualifier that names something NOT in our own vocabulary,
  // on a listing with no collector number at all, is the same shape as the
  // foreignTotal guard below — positive evidence of another product, not a
  // missing signal to ignore. Found 2026-09-26 via a wrong-price report:
  // GG Legends listed "Falling Star [Gothic]" at US$0.49 (every real listing
  // of Falling Star OGN 029/298 prices US$10-22) — cleanProductName() DISCARDS
  // bracket contents outright, so "[Gothic]" (not a set, condition, or
  // print-variant word — nothing Riftbound calls a card) never got a chance to
  // block the name match. Narrow like foreignTotal: only a BARE name match (no
  // number anywhere in the title) is blocked, so a listing that also states a
  // real collector number is unaffected even if it carries an odd bracket note.
  const bracketNote = t.match(/[[(]([^\])]+)[\])]/)?.[1];
  const unrecognisedBracket = !!bracketNote && !new RegExp(STOP.source, "i").test(bracketNote) && !/\d/.test(bracketNote);
  const num = parseNumber(t);
  if (unrecognisedBracket && !num) return null;
  // Only a real signal in the title (an explicit number/total, or a set-name
  // hint) counts as "confident" — the "OGN" tail is a fallback default for the
  // number-only path below, NOT evidence the listing is actually OGN, so it must
  // never be used to pick between same-named cards from different sets.
  const confidentSetCode =
    num?.setCode ?? setFromTotal(num?.total) ?? SET_FROM_TITLE.find(([re]) => re.test(t))?.[1] ?? null;
  const setCode = confidentSetCode ?? "OGN";

  // A "/total" THAT BELONGS TO NO RIFTBOUND SET IS EVIDENCE THE LISTING IS
  // ANOTHER GAME'S CARD — not a missing signal to paper over with a default.
  //
  // Reported 2026-09-10 via the portfolio feedback form: "random listings from
  // 'Hobby Collectors Australia' are completely throwing off some card prices".
  // That store's mixed-game singles collection is named
  // `all-singles-one-piece-pokemon-riftbound` — which the /riftbound/i handle
  // filter in discoverRiftboundCollections happily accepted — and it holds 676
  // Pokémon and One Piece singles and ZERO Riftbound ones. 461 of those titles
  // carry an "NNN/NNN" collector number, so parseNumber() read one, setFromTotal
  // declined the foreign denominator, confidentSetCode came back null, and
  // `setCode` fell through to the "OGN" default. The number-only path then
  // matched purely on the numerator: "Armarouge 015/091 Scarlet and Violet
  // Paldean Fates" was priced as Captain Farron (OGN 015/298) at A$1.00 — and
  // since that is far below any real price it won "cheapest", cratering the
  // card's headline price, its history, and every portfolio holding it.
  //
  // A real Riftbound single always prints its set's own total (298, 221, 219,
  // 166, 24, RAD's). So when the title states a total and it is NOT one of ours,
  // and nothing else in the title names a Riftbound set, the listing is not our
  // card and no amount of numerator agreement makes it one.
  //
  // NARROW ON PURPOSE. This only blocks the NUMBER paths; a NAME match is
  // independent evidence and keeps working (no Pokémon card is called "Captain
  // Farron"), and an explicit set code or set-name hint still overrides — so a
  // genuine Riftbound listing that mistypes its denominator, or a set whose
  // total we have not learned yet, is unaffected. The cost of a false positive
  // here is one unmatched listing; the cost of the default was a wrong price on
  // a real card's page.
  const foreignTotal =
    !!num?.total &&
    setFromTotal(num.total) == null &&
    !num.setCode &&
    !SET_FROM_TITLE.some(([re]) => re.test(t));

  // Promo listing → resolve against the PROMO pool only (a promo shares the base
  // card's number, so a promo-marked listing must never price the base card).
  // "Metal" says promo as plainly: no ordinary card is printed on metal.
  if (PROMO_HINT.test(t) || saysMetal(t)) {
    const promoName = nameKey(cleanProductName(t).replace(PROMO_WORDS, " "));
    const byNameHit = pickPromo(promosByName.get(promoName), t, num, confidentSetCode, idx.regionalIds);
    if (byNameHit) return byNameHit;
    if (num) {
      // Same rule as below: a foreign denominator means this is not our card.
      // The NAME match above is independent evidence and is left alone.
      if (foreignTotal) return null;
      // A number needs its set, from the total or the title. A rune-cycle number
      // has no total and every set prints R01–R06, in base, "a" and "b" prints:
      // an Organized-Play rune listing that names no set (or names Unleashed,
      // whose "b" runes we hold as ordinary Showcase cards rather than promos)
      // is left unmatched; a promo we cannot place is not a promo we should price.
      if (!confidentSetCode) return null;
      return pickPromo(promosByNum.get(`${confidentSetCode}|${num.key}`), t, num, confidentSetCode, idx.regionalIds);
    }
    return null;
  }
  // NOTE: "Foil" is NOT an alt-art signal — nearly every listing (incl. base
  // cards) says Foil. Only these markers (or a lettered number like 039a) mean
  // an alt-art/special printing.
  const isAlt =
    /showcase|signature|overnumbered|alternate\s*art|alt\s*art/i.test(t) ||
    /\d+[a-z]/.test(num?.key ?? "");

  // Special-print signals in the title. Signature ("*"/signed) and Overnumbered
  // (number beyond the set count) are SEPARATE cards from the base/alt printings
  // and must never be mixed with them — nor with each other.
  const titleSig = /\bsignature\b|\bsigned\b/i.test(t) || /\d\s*\*/.test(t);
  const titleOver = !titleSig && /\bovernumber\w*/i.test(t);
  const isStar = (c: CardLite) => c.collectorNumber.includes("*");
  const isOverCard = (c: CardLite) => {
    if (isStar(c)) return false;
    const [d, tt] = c.collectorNumber.split("/");
    return parseInt(d, 10) > parseInt(tt ?? "0", 10);
  };
  const pickByNum = <T extends { collectorNumber: string }>(arr: T[]): T | undefined =>
    num ? arr.find((c) => numKey(c.collectorNumber.split("/")[0]) === num.key) : undefined;

  // 1) name match, disambiguated by special-print → number → variant.
  // A regional printing is a candidate only under its own number (buildCardIndex says why).
  let cand = byName
    .get(nameKey(cleanProductName(t)))
    ?.filter((c) => !idx.regionalIds?.has(c.id) || (!!num && numKey(c.collectorNumber.split("/")[0]) === num.key));
  if (cand && cand.length) {
    // A PLAIN listing (no Showcase/Signature/Overnumbered signal) can never be
    // for a chase print, and the fallback at the bottom of this block already
    // refuses to pick one. So a chase printing in ANOTHER set must not make the
    // name ambiguous either. Added 2026-09-26 with Radiance's HEARTSTEEL
    // over-numbered reprints (Sett, Kingpin RAD 183/167, Aphelios, Exalted
    // 179/167…): without this, the new RAD row made every bare "Sett, Kingpin"
    // listing span two sets and fall to the set check below, which a title
    // with no number or set name cannot pass, so it matched nothing and the
    // OGN card lost prices it had carried since launch. A base-numbered
    // reprint in another set is untouched, so it still needs set evidence, and
    // a listing whose own collector number names the chase print keeps it.
    if (!isAlt && !titleSig && !titleOver) {
      const plain = cand.filter((c) => !isStar(c) && !isOverCard(c));
      const numNamesChase = !!num && !pickByNum(plain) && !!pickByNum(cand);
      if (plain.length && !numNamesChase) cand = plain;
    }
    // A name can legitimately repeat across sets — e.g. a VEN pre-release reveal
    // (no collector number yet) sharing a name with its later-catalogued printing
    // in another set. Never let a same-named card from the WRONG set win just
    // because it happened to come first in DB order: narrow to the set we have
    // real evidence for, or leave the listing unmatched rather than mis-attach a
    // real price to the wrong printing.
    const distinctSets = new Set(cand.map((c) => c.setCode));
    if (distinctSets.size > 1) {
      if (!confidentSetCode) return null;
      const bySet = cand.filter((c) => c.setCode === confidentSetCode);
      if (!bySet.length) return null;
      cand = bySet;
    }
    // A Signature listing belongs ONLY to a "*" card of that name. If we don't
    // have one, leave it unmatched rather than mis-attaching to a sibling.
    if (titleSig) {
      const sigs = cand.filter(isStar);
      if (!sigs.length) return null;
      return (pickByNum(sigs) ?? sigs[0]).id;
    }
    // Likewise an Overnumbered listing belongs only to an overnumbered card.
    if (titleOver) {
      const overs = cand.filter(isOverCard);
      if (!overs.length) return null;
      return (pickByNum(overs) ?? overs[0]).id;
    }
    // A PLAIN listing (no special-print signal) that carries an explicit collector
    // number must not be forced onto a same-named candidate whose number disagrees.
    // That candidate is a DIFFERENT, not-yet-catalogued printing sharing this name —
    // e.g. a store's ordinary Rare print of a Legend whose only row in our DB today
    // is its Signature/chase entry ("Kennen, Heart of the Tempest" 155/166 Rare vs.
    // our sole 197*/166 Signature row). Without this guard the very next line
    // (cand.length === 1 → return cand[0].id) mis-attached the Rare print's $1.10
    // price to the Signature card's page. Trust the number over the name here: keep
    // only candidates it actually matches, or leave the listing unmatched rather
    // than mis-attach its price.
    if (num) {
      const byNumMatch = cand.filter((c) => numKey(c.collectorNumber.split("/")[0]) === num.key);
      if (byNumMatch.length) cand = byNumMatch;
      else return null;
    }
    if (cand.length === 1) return cand[0].id;
    const exact = pickByNum(cand);
    if (exact) return exact.id;
    // A plain (non-special) listing must never resolve to a "*" Signature or an
    // overnumbered chase card — those only match explicit special-print titles.
    const pool = cand.filter((c) => !isStar(c) && !isOverCard(c));
    const search = pool.length ? pool : cand;
    if (isAlt && !num) {
      // "Alternate art" with no number names the LETTERED printing (109a), not a
      // special-art card numbered outside the set (SP3/005): the two are
      // different cards at different prices, and catalogue order must never pick
      // between them. One lettered printing wins; several, or none while two
      // other specials remain, is ambiguous and stays unmatched.
      const specials = search.filter((c) => c.variant || c.rarity === "Showcase");
      const lettered = specials.filter((c) => /^\d+[a-z]\//.test(c.collectorNumber));
      if (lettered.length === 1) return lettered[0].id;
      if (lettered.length > 1 || specials.length > 1) return null;
    }
    const v = search.find((c) => (isAlt ? c.variant || c.rarity === "Showcase" : !c.variant && c.rarity !== "Showcase"));
    if (v) return v.id;
    return search[0].id;
  }

  // 2) number-only match (name didn't resolve — e.g. store titles like
  // "Vayne - Hunter — Signature - 223*/221" where the number/keywords pollute the
  // name). The number key is print-aware: numKey("223*") = "223s" maps only to the
  // signature card, so a starred number routes correctly. For special prints we
  // CONSTRAIN the hit to the matching print type, so a signature title whose number
  // is written WITHOUT the star (e.g. "225/221 (Signature)") won't wrongly grab the
  // plain overnumbered sibling — it stays unmatched instead.
  if (num) {
    // The path the Pokémon listings came in through — matching on the numerator
    // alone with `setCode` standing in as "OGN". See foreignTotal above.
    if (foreignTotal) return null;
    // A TITLE THAT NAMES A DIFFERENT CARD OVERRULES THE NUMBER (2026-09-24).
    // Reported via the wrong-card form: Azir, Emperor of the Sands (SFD 247/221)
    // showed Sweets and Geeks at US$60 — and the listing was "Jax - Grandmaster
    // At Arms (Overnumbered)". The store had put Azir's number on a Jax card
    // (Jax's overnumbered is 245). The name lookup above missed on the store's
    // wording, so this path trusted the number alone and filed a Jax price under
    // Azir.
    //
    // POSITIVE EVIDENCE ONLY. A title that names NO card ("134/219",
    // "[Foil] 134/298 - Riftbound single") still resolves by number — that is
    // what this path is for, and price-import.test.ts pins it. What is refused
    // is a title that names some OTHER card in the catalogue while never naming
    // the one the number points at. Cost of a false positive: one unmatched
    // listing, against a wrong price on a real card's page.
    const titleWords = new Set(t.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
    const hasAll = (ws: string[]) => ws.length > 0 && ws.every((w) => titleWords.has(w));
    const names = (id: string | null | undefined): string | null => {
      if (!id) return null;
      const name = idx.nameById?.get(id);
      if (!name || !idx.leadNames) return id; // index built without names — old behaviour
      const own = leadWords(name);
      if (hasAll(own)) return id;
      const ownKey = own.join(" ");
      const namesAnother = idx.leadNames.some((ws) => ws.join(" ") !== ownKey && hasAll(ws));
      return namesAnother ? null : id;
    };
    const setHit = byNum.get(`${setCode}|${num.key}`) ?? [];
    const anyHit = byNumAny.get(num.key) ?? [];
    const hits = setHit.length ? setHit : anyHit;
    if (titleSig) {
      return names(hits.find((id) => starIds.has(id)));
    }
    if (titleOver) {
      return names(hits.find((id) => overIds.has(id)));
    }
    // Plain listing: prefer a plain (non-special) card of that number.
    const plainSet = setHit.filter((id) => !starIds.has(id) && !overIds.has(id));
    if (plainSet.length) return names(plainSet[0]);
    const plainAny = anyHit.filter((id) => !starIds.has(id) && !overIds.has(id));
    if (plainAny.length === 1) return names(plainAny[0]);
    if (setHit.length) return names(setHit[0]);
  }
  return null;
}

export async function importPrices(): Promise<ImportSummary> {
  const allCardRows = await prisma.card.findMany({
    select: { id: true, name: true, setCode: true, collectorNumber: true, rarity: true, variant: true, isPromo: true, externalId: true, tags: true },
  });
  const idx = buildCardIndex(allCardRows);

  const summary: ImportSummary = { stores: [], totalMatched: 0, totalUnmatched: 0, cardsPriced: 0 };

  // IMPORT_ONLY_COUNTRY=SG restricts the run to one market's stores — used by the
  // preview build to populate a new market's prices in the PREVIEW database quickly
  // (minutes, not the full multi-market crawl). External per-market sources (eBay,
  // TCGplayer, Cardmarket, sealed) are skipped in this mode; the scheduled full
  // import owns those. The lowest-price/history recompute below still covers every
  // market (it reads the DB, not this run's scrapes), so nothing is clobbered.
  const onlyCountry = (process.env.IMPORT_ONLY_COUNTRY || "").toUpperCase();
  if (onlyCountry) console.log(`IMPORT_ONLY_COUNTRY=${onlyCountry} — restricting to ${onlyCountry} stores.`);

  // A store removed from RETAILERS is never visited by the loop below, so its
  // rows would otherwise sit on card pages indefinitely. Idempotent and indexed
  // on `retailer`; a no-op once the rows are gone.
  // The shared scam denylist (TCGEmpire scam sweep, owner 2026-11-16): denied stores are skipped and their rows purged.
  // Best-effort: a failed fetch denies nothing.
  const deny = await loadDenylist();
  const denied = deniedKeys(RETAILER_LIST, deny);
  if (denied.length) console.log(`Shared scam denylist: skipping and purging ${denied.join(", ")}.`);
  if (DECOMMISSIONED_RETAILERS.length || denied.length) {
    const where = { retailer: { in: [...DECOMMISSIONED_RETAILERS, ...denied] } };
    const purged = await prisma.retailerPrice.deleteMany({ where });
    const purgedSealed = await prisma.sealedListing.deleteMany({ where });
    if (purged.count || purgedSealed.count) {
      console.log(
        `Purged ${purged.count} card + ${purgedSealed.count} sealed rows from decommissioned stores (${DECOMMISSIONED_RETAILERS.join(", ")}).`,
      );
    }
  }

  // Stores now tracked for sealed only (lib/sealed-stores.ts): their card rows
  // go, their sealed rows stay. Idempotent like the purge above.
  if (SINGLES_RETIRED_RETAILERS.length) {
    const purged = await prisma.retailerPrice.deleteMany({ where: { retailer: { in: [...SINGLES_RETIRED_RETAILERS] } } });
    if (purged.count) console.log(`Purged ${purged.count} card rows from stores now tracked for sealed only (${SINGLES_RETIRED_RETAILERS.join(", ")}).`);
  }

  // Shops whose own pages say they take no online orders or post none (lib/closed-shops.ts): their feeds still say in stock.
  const closed = await closedStoreKeys(RETAILER_LIST, "singles");

  // TCGplayer's US market per card (yesterday's), for the too-cheap guard
  // (lib/price-sanity.ts). Unreadable = no guard this run, never no import.
  const tcgUs = await tcgplayerUsValues().catch(() => new Map<string, number>());
  // A metal prize card TCGplayer has no price for is still judged (price-sanity.ts METAL_REF_USD_CENTS).
  for (const c of allCardRows) if (!tcgUs.has(c.id) && metalKindOf(c.tags)) tcgUs.set(c.id, METAL_REF_USD_CENTS);
  let tooCheap = 0;

  for (const store of RETAILER_LIST) {
    if (denied.includes(store.key)) continue;
    const cc = store.country ?? "AU";
    if (onlyCountry && cc !== onlyCountry) continue;
    // Currency guard (lib/offer-currency.ts): a store that charges in another
    // currency than its market's is never written — RetailerPrice has no
    // currency column, so its market IS its currency.
    if (!offerCurrencyOk(store.key, cc)) {
      console.warn(`Skipped ${store.key}: charges ${storeCurrency(store.key)}, not ${cc}'s currency.`);
      continue;
    }
    const products =
      store.platform === "woocommerce"
        ? await fetchWooStoreProducts(store)
        : store.platform === "cardhive"
          ? await fetchCardHiveProducts(store.base, allCardRows)
          : store.platform === "googlefeed"
            ? await fetchGoogleFeedStoreProducts(store)
          : store.platform === "squarespace"
            ? [] // sealed only (lib/squarespace.ts); never the Shopify path, which would read nothing
          : store.platform === "bigcommerce" || store.platform === "shopware"
            ? await fetchHtmlStoreProducts(store, store.collections ?? [])
            : await fetchShopifyStoreProducts(store);
    if (!products.length) {
      // Keeping the rows is right for ONE bad run and wrong for a store that has
      // stopped selling Riftbound: E4 Cards' 138 listings were still on card
      // pages 202h after their last successful fetch. Past STORE_ROWS_MAX_AGE_H
      // a price is no longer a price anyone can buy at.
      const expired = await prisma.retailerPrice.deleteMany({
        where: { retailer: store.key, lastSeen: { lt: new Date(Date.now() - STORE_ROWS_MAX_AGE_H * 3600_000) } },
      });
      if (expired.count) {
        console.warn(`  ⚠ ${store.name}: no products for ${STORE_ROWS_MAX_AGE_H}h+ — expired ${expired.count} stale rows.`);
      }
      summary.stores.push({ name: store.name, products: 0, priced: 0, matched: 0, unmatched: 0 });
      continue;
    }

    await prisma.retailerPrice.deleteMany({ where: { retailer: store.key } });

    const rows = new Map<string, any>();
    let matched = 0;
    let unmatched = 0;
    // Sample a few unmatched titles per store. WHY: the per-store summary only ever
    // printed COUNTS, so a store that returns a big healthy-looking catalogue but
    // matches none of it is indistinguishable from a store with no stock — both just
    // read "0 cards priced". That's how Bento Gaming sat at "964 products → 0 priced,
    // 964 unmatched" on the CA launch with nothing in the log to explain why. The
    // TCGplayer importer already samples its unmatched titles for exactly this
    // reason; this gives the Shopify path the same diagnostic.
    const unmatchedSample: string[] = [];
    for (const p of products) {
      const cardId = p.cardId !== undefined ? p.cardId : resolveCardId(p, idx);
      if (!cardId) {
        unmatched++;
        if (unmatchedSample.length < 5) unmatchedSample.push(p.title.slice(0, 70));
        continue;
      }
      matched++;
      // Prefer in-stock variants. If none are available but the store still LISTS
      // the card with a price, record it as out-of-stock so the card page can show
      // "Store had it — currently sold out" (useful demand/availability signal).
      const priced = p.variants.filter((v) => parseFloat(v.price) > 0 && !isGradedVariant(v.title));
      if (!priced.length) continue;
      const avail = priced.filter((v) => v.available);
      const inStock = avail.length > 0 && !closed.has(store.key);
      const pool = avail.length > 0 ? avail : priced;
      // Best available CONDITION first (NM over LP over …), then cheapest within that
      // condition — so the price matches the listing's headline, not a played copy.
      const best = pool.reduce((a, b) => {
        const ra = conditionRank(a.title);
        const rb = conditionRank(b.title);
        if (ra !== rb) return ra < rb ? a : b;
        return parseFloat(a.price) <= parseFloat(b.price) ? a : b;
      });
      const priceCents = Math.round(parseFloat(best.price) * 100);
      // The variant's label, or a played/damaged label from the PRODUCT title
      // when the variant names none (lib/condition.ts listingCondition).
      const condition = listingCondition(p.title, best.title);
      if (implausiblyCheap(priceCents, currencyOf(cc), tcgUs.get(cardId), condition)) {
        tooCheap++;
        continue;
      }
      const prev = rows.get(cardId);
      // Keep the best listing per store+card: in-stock beats out-of-stock, then
      // better condition, then cheaper beats dearer — a store's separate
      // "Heavily Played" product must not displace its NM one by being cheaper.
      if (prev) {
        if (prev.inStock && !inStock) continue;
        if (prev.inStock === inStock) {
          const pr = conditionRank(prev.condition ?? "");
          const r = conditionRank(condition ?? "");
          if (pr < r || (pr === r && prev.priceCents <= priceCents)) continue;
        }
      }
      rows.set(cardId, {
        cardId,
        retailer: store.key,
        retailerName: store.name,
        title: p.title,
        // The priced variant on the URL, for an in-stock Shopify row only: the buy
        // link opens checkout with exactly this copy (lib/checkout-link.ts).
        url: inStock && isShopify(store) && !p.url ? withShopifyVariant(productUrl(store.base, p), best.id) : productUrl(store.base, p),
        condition,
        isFoil: /foil/i.test(p.title),
        priceCents,
        // Derived from the market registry, not a hand-maintained ternary chain —
        // the old chain's `else` was "AUD", so any market added without editing it
        // would have silently stamped Australian-dollar rows in the DB.
        currency: currencyOf(cc),
        country: cc,
        inStock,
      });
    }
    await prisma.retailerPrice.createMany({ data: Array.from(rows.values()) });
    summary.stores.push({ name: store.name, products: products.length, priced: rows.size, matched, unmatched });
    // Only shout when the ratio says something is actually wrong: a real catalogue
    // came back but little/none of it resolved. A handful of unmatched titles is
    // normal everywhere (sealed and accessories slip into singles collections).
    if (unmatchedSample.length && unmatched > 20 && unmatched > matched) {
      console.warn(
        `  ⚠ ${store.name}: ${unmatched} of ${products.length} products unmatched (only ${matched} matched) — ` +
          `sample: ${unmatchedSample.join(" | ")}`
      );
    }
    summary.totalMatched += matched;
    summary.totalUnmatched += unmatched;
  }
  if (tooCheap) console.log(`Too-cheap guard: dropped ${tooCheap} store listings under a quarter of TCGplayer's market (lib/price-sanity.ts).`);

  // Confirm each card's displayed (cheapest) price against the live product page,
  // since the collection feed can lag it. In single-market mode only that market's
  // rows are verified (the others weren't rescraped this run).
  const corrected = await verifyCheapestListings(onlyCountry || undefined, tcgUs);
  if (corrected) console.log(`Verified cheapest listings — corrected ${corrected} stale prices.`);

  // Best-effort: the next search of each market replaces these rows anyway.
  const refused = await clearRefusedEbayRows(allCardRows, tcgUs).catch(() => 0);
  if (refused) console.log(`eBay: removed ${refused} stored rows today's rules refuse (a graded copy, an accessory, another printing, a price far under the card's).`);

  // ---- eBay AU + US (optional; only when EBAY_CLIENT_ID/SECRET are set) ---------
  // eBay covers EVERY searched card per market, but only ONCE a day, and NEVER on
  // a deploy (push). A run searches 3 markets — AU and US daily plus one of
  // UK/SG/EU — at ~350 cards each, so ≈ 1k calls; primeEbayBudget() reads the LIVE
  // remaining quota and reserves QUOTA_RESERVE, so this can never exhaust eBay's
  // ~5,000/day Browse limit — it just stops early, dropping the last market(s) in
  // the array (see refreshEbayMarkets for why that loser rotates rather than
  // always being the same market).
  // Cards are ordered by search demand so the most-wanted are covered first if the
  // quota is ever hit.
  //  - ebayDue:     last eBay refresh was > 20h ago (so it runs ~once a day).
  //  - ebayAllowed: the workflow sets EBAY_REFRESH=false for push/deploy runs.
  // Staleness is asked PER MARKET, not across all eBay rows at once.
  //
  // This used to be a single findFirst ordered by lastSeen desc over every
  // `ebay*` retailer, i.e. "did ANY market refresh recently?" — which is the
  // wrong question, and it turned a one-run miss into a multi-day outage. A run
  // where AU wrote rows and US was dropped by the budget still stamps a fresh
  // lastSeen (RetailerPrice.lastSeen defaults to now()), so the next run reads
  // "not due" and skips eBay entirely. The starved market therefore could not be
  // repaired by the second daily run; it stayed stale until AU itself aged out.
  //
  // Asking per market means a market that missed its turn is due again on the
  // very next run — which, combined with the alternating search order in
  // ebayMarketsForDay, is what actually lets it recover. Running more often is
  // safe: primeEbayBudget re-reads the LIVE remaining quota each run, so a
  // same-day retry spends only what today's limit actually has left.
  const alwaysRetailers = EBAY_ALWAYS_MARKETS.map((m) => m.retailer);
  const lastPerMarket = await prisma.retailerPrice.groupBy({
    by: ["retailer"],
    where: { retailer: { in: alwaysRetailers } },
    // BOTH aggregates, because the two passes need opposite questions answered.
    //
    // _min = "how stale is the OLDEST row?". The full pass replaces a market's
    // rows wholesale, so this is precisely the full pass's own timestamp, and a
    // chase write cannot move it (it never touches the other ~600 rows). That is
    // what stops a nightly chase run masking a stale catalogue.
    //
    // _max = "when did ANYTHING here last refresh?" — which any write advances,
    // including the chase pass's own. That is what stops the chase pass firing
    // repeatedly, and it is a bug I shipped: gating chase on _min made it a latch
    // the chase pass could not clear, so it stayed due for the whole 10-20h
    // window. There are now TWO daily invocations of this import —
    // .github/workflows/refresh-prices.yml at 07:00 and 19:00. A vercel.json cron
    // used to run it a THIRD time at 18:00; that was removed (2026-08-24) because
    // it double-fired an hour before the 19:00 GitHub run — ~420 wasted Browse
    // calls, and each primeEbayBudget() also cleared a rate-limit latch the
    // morning pass had set. With it gone the chase pass simply moves to 19:00
    // (see chaseCutoff below), which is where the 20h/10h gate always intended it.
    _min: { lastSeen: true },
    _max: { lastSeen: true },
  });
  const oldestPerMarket = new Map(lastPerMarket.map((r) => [r.retailer, r._min.lastSeen]));
  const newestPerMarket = new Map(lastPerMarket.map((r) => [r.retailer, r._max.lastSeen]));
  const HOUR = 60 * 60 * 1000;
  const fullCutoff = Date.now() - 20 * HOUR;
  // 10h after the LAST eBay write of any kind. With the full pass at 07:00, the
  // 19:00 GitHub run sees a 12h-old write (> 10h) and correctly runs the chase
  // pass — exactly once a day, opposite the full pass. (Before the 18:00 Vercel
  // cron was removed, chase fired there instead and the 19:00 run no-opped on a
  // 1h-old write; same once-a-day chase, one fewer wasteful full import.)
  const chaseCutoff = Date.now() - 10 * HOUR;
  // EBAY_FORCE=1 bypasses the once-a-day gate, e.g. to push out an eBay matching fix
  // (like the Chinese-listing exclusion) the same day instead of waiting ~20h.
  const ebayForced = process.env.EBAY_FORCE === "1";
  const olderThan = (stamps: Map<string, Date | null>, cutoff: number) =>
    alwaysRetailers.filter((r) => {
      const seen = stamps.get(r);
      return !seen || seen.getTime() < cutoff; // never written counts as stale
    });
  const staleMarkets = olderThan(oldestPerMarket, fullCutoff);
  const ebayDue = ebayForced || staleMarkets.length > 0;
  // Only when the full pass is NOT running: it already refreshes these printings,
  // so running both in one invocation would query them twice for nothing.
  const chaseDue = !ebayDue && olderThan(newestPerMarket, chaseCutoff).length > 0;
  if (staleMarkets.length > 0 && !ebayForced) {
    console.log(`eBay due: ${staleMarkets.join(", ")} last refreshed >20h ago.`);
  }
  const ebayAllowed = process.env.EBAY_REFRESH !== "false" && !onlyCountry;
  if (isEbayEnabled() && ebayDue && ebayAllowed) {
    const ebayCards = await prisma.card.findMany({
      orderBy: [
        { searchCount: "desc" },
        { viewCount: "desc" },
        // Value, as the tiebreak among cards with no recorded demand yet — which
        // is every card of a set that launched this week, so for a launch set
        // this is effectively THE sort. AU first (the baseline market), then US:
        // stores in one market list a new set before the other, and a chase card
        // priced in only one of them would otherwise tie at null with the bulk
        // and land in the tail. Prisma has no COALESCE in orderBy, so this is
        // expressed as successive keys, which gives the same ordering.
        { lowestPriceCents: { sort: "desc", nulls: "last" } },
        { lowestPriceCentsUs: { sort: "desc", nulls: "last" } },
      ],
      select: {
        id: true, name: true, setCode: true, collectorNumber: true, isPromo: true, tags: true,
        // Needed only to compute effective rarity for the filter below.
        rarity: true, variant: true,
        // lib/regional-printings.ts keys on it.
        externalId: true,
      },
    });
    // Value floor reference. Read once for the whole pass — TCGplayer is imported
    // AFTER this block, so these are yesterday's figures; that is fine for a
    // threshold (a card does not cross the floor and back inside a day) and it
    // avoids reordering the import for a filter.
    const tcgValues = await tcgplayerUsValues();
    const ebayTargets = ebayCards.filter((c) => eBayWorthSearching(c, tcgValues.get(c.id)));
    const skipped = ebayCards.length - ebayTargets.length;
    const belowFloor = ebayCards.filter((c) => {
      const v = tcgValues.get(c.id);
      return v != null && v < EBAY_MIN_VALUE_USD_CENTS;
    }).length;
    // Counted on the KEPT set, not the whole catalogue: a Common with no
    // TCGplayer price was dropped on rarity, and reporting it as "kept" would
    // overstate what the unknown-value rule is costing.
    const noValue = ebayTargets.filter((c) => tcgValues.get(c.id) == null).length;
    console.log(
      `eBay catalogue: ${ebayTargets.length} of ${ebayCards.length} cards searched — ` +
        `${skipped} skipped (${belowFloor} under $${(EBAY_MIN_VALUE_USD_CENTS / 100).toFixed(0)} TCGplayer US, ` +
        `rest Common/Uncommon base prints); ${noValue} kept with no TCGplayer price (unknown ≠ cheap). ` +
        `~${skipped * 3} calls/day saved.`,
    );
    const n = await refreshEbayMarkets(ebayTargets, tcgValues);
    // Named off the real lists rather than a hand-typed string: the previous
    // literal still said "AU/US/UK/SG/CA" and would have gone on saying it
    // after the rotation change, misreporting which markets a run covered.
    // CA is appended separately — it is derived from the US pass, not searched.
    summary.stores.push({
      name: `eBay (${EBAY_ALWAYS_MARKETS.map((m) => m.country).join("/")} daily` +
        `${EBAY_ROTATING_MARKETS.length ? ` + ${EBAY_ROTATING_MARKETS.map((m) => m.country).join("/")} rotating` : ""}` +
        `, CA derived)`,
      products: ebayTargets.length,
      priced: n,
      matched: n,
      unmatched: 0,
    });
  } else if (chaseDue && isEbayEnabled() && ebayAllowed) {
    // The evening pass: promo / Signature / overnumbered printings only. These
    // are thin markets — often one or two live listings — so a single sale moves
    // the cheapest price outright, and they are the most expensive cards we
    // track, which makes a stale figure on one the most costly kind of wrong.
    await primeEbayBudget({ hold: SEALED_EBAY_HOLD });
    try {
      // The SAME market set the catalogue pass used today, not
      // EBAY_ALWAYS_MARKETS. Those were the same list until 2026-08-23; once UK
      // and SG moved into the rotation they stopped being, and passing the
      // always-list here would have quietly frozen UK/SG/EU chase prices — the
      // thinnest and most volatile on the site — at whatever the catalogue pass
      // last wrote, while the rest of those markets kept moving. Same dayIndex
      // as that pass, so the evening run refreshes the market the morning run
      // priced rather than a different one.
      const n = await refreshEbayChasePrintings(ebayMarketsForDay(ebayDayIndex()));
      summary.stores.push({ name: "eBay chase (2nd daily)", products: n, priced: n, matched: n, unmatched: 0 });
    } catch (e) {
      console.warn("eBay chase pass failed:", e);
    }
  }

  // ---- TCGplayer (US market price) ---------------------------------------------
  // TCGplayer is the dominant US marketplace. We add its MARKET price (not the
  // lowest listing, which is often a different-language card) as a US source.
  // Isolated so a TCGplayer hiccup never fails the rest of the import.
  try {
    if (!onlyCountry || onlyCountry === "US") {
      // byCountry.US specifically, NOT `written` — `written` sums rows across
      // all five currency markets (US/UK/SG/AU/CA), which all reuse the SAME
      // underlying product fetch. Reporting that sum under a "TCGplayer (US)"
      // label used to make this line read as ~5x the real US coverage (e.g.
      // 2,155 when only 431 US cards actually got a fresh price), masking the
      // exact truncated-fetch failure refreshTcgplayerPrices()'s own guard now
      // catches — see its comment.
      const { byCountry } = await refreshTcgplayerPrices();
      const us = byCountry.US ?? 0;
      if (us > 0) summary.stores.push({ name: "TCGplayer (US)", products: us, priced: us, matched: us, unmatched: 0 });
    }
  } catch (e) {
    console.warn("TCGplayer import failed:", e);
  }

  // ---- Cardmarket (UK + EU fallback price) -------------------------------------
  // Zero-config: auto-fetches Cardmarket's own public product-list/price-guide
  // JSON on every run (see cardmarket.ts's header for the 2026-09-04 support
  // confirmation that resolved its licence gate, the verified public URLs, and
  // why matching is scoped to unambiguous single-print cards).
  //
  // Writes TWO rows per card: an EUR→GBP conversion for UK, and the SAME figure
  // unconverted for EU — Cardmarket quotes in euro, so for the eurozone this is
  // the one reference source with no FX rate in the middle. Both are FALLBACKS
  // (UK_FALLBACK_RETAILERS / EU_FALLBACK_RETAILERS): a marketplace aggregate
  // across many sellers must never undercut a real store's in-stock listing.
  //
  // Worth more to EU than to UK, which is why the gate is worth resolving: the UK
  // has 28 tracked stores and TCGplayer, while the EU has eleven stores for a
  // whole continent because European singles trading happens on Cardmarket and
  // CardTrader rather than on shop websites. Isolated so it never fails the import.
  try {
    if (!onlyCountry || onlyCountry === "UK" || onlyCountry === "EU") {
      const r = await refreshCardmarketPrices(tcgUs);
      if (!r.skipped && r.written > 0) {
        summary.stores.push({ name: "Cardmarket (UK+EU)", products: r.written, priced: r.written, matched: r.written, unmatched: 0 });
      } else if (r.skipped) {
        console.log(`Cardmarket: skipped (${r.reason}).`);
      }
    }
  } catch (e) {
    console.warn("Cardmarket import failed:", e);
  }

  // ---- CardTrader (EU singles, from EU sellers, in euro) -----------------------
  // A second, independent EU source alongside Cardmarket above. CardTrader's API
  // is open to any account holder, so it needs only CARDTRADER_API_TOKEN; unlike
  // Cardmarket it is not a marketplace-aggregate fallback (see below).
  //
  // NOT a fallback retailer, unlike Cardmarket/TCGplayer-*: each row is one real
  // in-stock listing from one identified EU seller quoted in euro, so it can carry
  // the EU "from" price the way a Shopify store's listing carries the UK's. That
  // matters most here — the comment above notes the EU has eleven stores for a
  // whole continent, and measured against the live API, CardTrader prices 99.6% of
  // Unleashed and 95.1% of Origins from EU sellers alone.
  //
  // Isolated like every other source so it can never fail the whole import.
  try {
    if (!onlyCountry || onlyCountry === "EU") {
      const r = await refreshCardTraderPrices();
      if (!r.skipped && r.written > 0) {
        summary.stores.push({ name: "CardTrader (EU)", products: r.written, priced: r.written, matched: r.written, unmatched: 0 });
      } else if (r.skipped) {
        console.log(`CardTrader: skipped (${r.reason}).`);
      }
    }
  } catch (e) {
    console.warn("CardTrader import failed:", e);
  }

  // Recompute each card's lowest live price PER MARKET from IN-STOCK listings only,
  // so the catalogue "from" price never reflects a sold-out listing. (Out-of-stock
  // rows still exist and are shown on the card page, just not used for the headline.)
  // Converted reference prices (TCGplayer-AU/UK/SG, Cardmarket — see
  // AU/UK/SG_FALLBACK_RETAILERS) are EXCLUDED here entirely, not just deprioritized:
  // they aren't real local retailers (e.g. TCGplayer doesn't operate as an AU
  // store), so a "$X from" badge backed by one would promise a price the card page
  // then refuses to show as a store (computeMarket in lib/market-rows.ts excludes
  // them from the comparison too). A card with no real local listing gets null here
  // — "no price yet" — rather than a misleading converted figure.
  // EVERY market uses the SAME exclusion list the card page's computeMarket()
  // applies (isFallbackRetailer, backed by ALL_FALLBACK_RETAILERS) rather than
  // its own per-market list. Naming one list per market is what let CA drift:
  // the comment here used to say "CA has no converted-reference source of its
  // own (no tcgplayer_ca)", but refreshTcgplayerPrices() iterates TCG_CA and
  // writes a converted tcgplayer_ca row for essentially the whole catalogue, so
  // /browse and the "cheapest cards" strip advertised a Canadian "from" price
  // that the card page then refused to show as a store. The read side already
  // filtered country-agnostically; the write side asking the same question the
  // same way is what stops the next added market repeating it. "tcgplayer" (US)
  // is deliberately NOT in that list — it is a real buyable store there.
  const [pricedAuReal, pricedUs, pricedSgReal, pricedUkReal, pricedCa, pricedEu] = await Promise.all([
    prisma.retailerPrice.groupBy({ by: ["cardId"], where: { inStock: true, country: "AU", retailer: { notIn: [...ALL_FALLBACK_RETAILERS] } }, _min: { priceCents: true } }),
    prisma.retailerPrice.groupBy({ by: ["cardId"], where: { inStock: true, country: "US", retailer: { notIn: [...ALL_FALLBACK_RETAILERS] } }, _min: { priceCents: true } }),
    prisma.retailerPrice.groupBy({ by: ["cardId"], where: { inStock: true, country: "SG", retailer: { notIn: [...ALL_FALLBACK_RETAILERS] } }, _min: { priceCents: true } }),
    prisma.retailerPrice.groupBy({ by: ["cardId"], where: { inStock: true, country: "UK", retailer: { notIn: [...ALL_FALLBACK_RETAILERS] } }, _min: { priceCents: true } }),
    prisma.retailerPrice.groupBy({ by: ["cardId"], where: { inStock: true, country: "CA", retailer: { notIn: [...ALL_FALLBACK_RETAILERS] } }, _min: { priceCents: true } }),
    // EU_FALLBACK_RETAILERS is empty today (no permitted EUR reference source —
    // see constants.ts), so this exclusion is a no-op for EU right now. It is
    // written anyway, identically to every other market, because the failure it
    // prevents is silent: the day a reference row appears it would otherwise set
    // lowestPriceCentsEu and present a converted aggregate as a buyable price.
    prisma.retailerPrice.groupBy({ by: ["cardId"], where: { inStock: true, country: "EU", retailer: { notIn: [...ALL_FALLBACK_RETAILERS] } }, _min: { priceCents: true } }),
  ]);
  const lowAuReal = new Map(pricedAuReal.map((r) => [r.cardId, r._min.priceCents ?? null]));
  const lowUs = new Map(pricedUs.map((r) => [r.cardId, r._min.priceCents ?? null]));
  const lowSgReal = new Map(pricedSgReal.map((r) => [r.cardId, r._min.priceCents ?? null]));
  const lowUkReal = new Map(pricedUkReal.map((r) => [r.cardId, r._min.priceCents ?? null]));
  const lowCa = new Map(pricedCa.map((r) => [r.cardId, r._min.priceCents ?? null]));
  const lowEu = new Map(pricedEu.map((r) => [r.cardId, r._min.priceCents ?? null]));
  // Diff-based update: write each card STRAIGHT to its new lowest only when it
  // changed. We must NOT reset every card to null first (the old approach) — that
  // briefly showed "No price yet" for the whole catalogue on every import/deploy
  // while the per-card repopulation loop caught up. Now each card transitions
  // old → new atomically and is never transiently null.
  const existing = await prisma.card.findMany({
    select: {
      id: true,
      lowestPriceCents: true,
      lowestPriceCentsUs: true,
      lowestPriceCentsUk: true,
      lowestPriceCentsSg: true,
      lowestPriceCentsCa: true,
      lowestPriceCentsEu: true,
    },
  });
  let changed = 0;
  for (const c of existing) {
    // Real listings only — a converted reference price (TCGplayer-AU/UK/SG,
    // Cardmarket) is never surfaced as THE card's price: it isn't a real local
    // retailer, so a browse-grid "$X from" badge backed by it would promise a
    // price the card page then can't show (computeMarket excludes these rows
    // from the comparison entirely — see lib/market-rows.ts). Reference prices
    // stay queryable for the Deal Finder via AU/UK/SG_FALLBACK_RETAILERS directly.
    const nAu = lowAuReal.get(c.id) ?? null;
    const nUs = lowUs.get(c.id) ?? null;
    const nUk = lowUkReal.get(c.id) ?? null;
    const nSg = lowSgReal.get(c.id) ?? null;
    const nCa = lowCa.get(c.id) ?? null;
    const nEu = lowEu.get(c.id) ?? null;
    if (
      nAu !== c.lowestPriceCents ||
      nUs !== c.lowestPriceCentsUs ||
      nUk !== c.lowestPriceCentsUk ||
      nSg !== c.lowestPriceCentsSg ||
      nCa !== c.lowestPriceCentsCa ||
      nEu !== c.lowestPriceCentsEu
    ) {
      await prisma.card.update({
        where: { id: c.id },
        data: {
          lowestPriceCents: nAu,
          lowestPriceCentsUs: nUs,
          lowestPriceCentsUk: nUk,
          lowestPriceCentsSg: nSg,
          lowestPriceCentsCa: nCa,
          lowestPriceCentsEu: nEu,
        },
      });
      changed++;
    }
  }
  console.log(`Lowest recompute: ${changed} cards changed (no null-reset window).`);
  summary.cardsPriced = lowAuReal.size;

  // Snapshot today's GLOBAL lowest price per card for the price-over-time
  // chart: the cheapest price found in ANY tracked market that day, converted
  // to USD cents. One point per card per Sydney day, in that day's file under
  // data/price-history/cards (lib/price-history-store.ts); a same-day re-run
  // replaces the day's file, so the last import of the day wins.
  //
  // CHANGED 2026-09-05 from one row per TRACKED MARKET (AU/US/UK/SG) to one
  // GLOBAL point: every reader resolves through historySource() in
  // price-history.ts, which maps EVERY market to this one series and converts
  // the stored USD figure back to that market's own currency on read. Live
  // current prices per market (Card.lowestPriceCents*, above) are unaffected —
  // only the HISTORY archive is consolidated.
  //
  // CHANGED 2026-10-03 from a weekly row set in the Neon history project to a
  // DAILY file in this repository. The weekly gate was that database's cost
  // control; a file costs nothing to read. refresh-prices.yml commits the file
  // to main after the import (scripts/publish-price-history.sh) and the next
  // release ships it. No history-database Card rows are needed any more either
  // (the old ensureHistoryCards step): the files have no foreign key, which
  // also retires the failure where one card with a stale duplicate slug
  // rejected a whole day's batch.
  try {
    const day = sydneyDay();
    const points: [string, number][] = [];
    for (const c of existing) {
      // Convert each tracked market's own lowest price to USD cents, then take
      // the actual minimum across whichever markets have a price today — the
      // cheapest this card is available ANYWHERE, in one common currency.
      const usdCandidates: number[] = [];
      for (const [country, cents] of [
        ["AU", lowAuReal.get(c.id) ?? null],
        ["US", lowUs.get(c.id) ?? null],
        ["UK", lowUkReal.get(c.id) ?? null],
        ["SG", lowSgReal.get(c.id) ?? null],
      ] as [Country, number | null][]) {
        if (cents != null) usdCandidates.push(convertCents(cents, currencyOf(country), "USD"));
      }
      if (usdCandidates.length === 0) continue;
      points.push([c.id, Math.min(...usdCandidates)]);
    }
    const written = writeCardHistoryDay(day, points);
    console.log(
      written
        ? `Price history: recorded ${written.count} GLOBAL points (USD) for ${day.toISOString().slice(0, 10)} in ${written.file}.`
        : "Price history: no card had a price today — the day's file was left as it was.",
    );
  } catch (e) {
    console.warn("Price-history snapshot failed:", e);
  }

  // GRADED SLABS (2026-10-09, lib/graded-history.ts): the cheapest live slab per
  // card and grade, as its own public day file. Reads the whole (small, at most
  // six rows per card per market) EbayGradedListing table, which is allowed in
  // an import (db.ts rule 4), so the evening chase pass and the morning
  // catalogue pass both land in the one file for the day. Never fails the import.
  try {
    const fresh = new Date(Date.now() - 72 * 3600_000);
    const slabs = await prisma.ebayGradedListing.findMany({
      where: { updatedAt: { gte: fresh } },
      select: { cardId: true, priceCents: true, currency: true, grader: true, grade: true },
    });
    const written = writeGradedHistoryDay(sydneyDay(), gradedSnapshot(slabs));
    if (written) console.log(`Graded history: ${written.count} card/grade points in ${written.file}.`);
  } catch (e) {
    console.warn("Graded-history snapshot failed:", e);
  }

  // Snapshot today's cumulative demand counters (search/view) alongside the price
  // history — the daily diff is the demand-velocity signal the rise predictor uses.
  // Self-guarded; never fails the import.
  const demandRows = await snapshotDemand();
  if (demandRows) console.log(`Demand snapshot: ${demandRows} cards.`);

  // Also refresh sealed / non-single products (booster boxes, packs, …). Isolated
  // in try/catch so a hiccup here never fails the singles import. Skipped in
  // single-market mode (the scheduled full import owns sealed).
  try {
    if (!onlyCountry) {
      const n = await importSealed();
      console.log(`Sealed products: ${n} listings.`);
    }
  } catch (e) {
    console.warn("Sealed import failed:", e);
  }

  return summary;
}
