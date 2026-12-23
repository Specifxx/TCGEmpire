// eBay AU price source (scaffold) — uses eBay's official Browse API.
//
// To switch on, set in .env:
//   EBAY_CLIENT_ID=...     (App ID / Client ID from developer.ebay.com)
//   EBAY_CLIENT_SECRET=... (Cert ID / Client Secret)
//   (the eBay Partner Network campaign is hard-coded in lib/affiliate.ts)
//
// Until those are set, isEbayEnabled() is false and searchEbayLowest() returns null,
// so nothing breaks. eBay listings are free-text and noisier than store feeds, so
// treat results as a secondary signal (lowest Buy-It-Now, AU marketplace).

import { titleFitsMetal, type MetalKind } from "./metal-cards";
import { implausiblyCheap, METAL_REF_USD_CENTS } from "./price-sanity";
import { alertConditionRank, listingCondition } from "./condition";
import { EBAY_CAMPAIGN_ID, ebayAffiliateUrl } from "./affiliate";
import { titleInRegion, type RegionalPrinting } from "./regional-printings";
// constants.ts imports nothing at all, so this cannot create a cycle. Using its
// isCrystalRose() rather than re-testing /^sp\d/ here keeps one definition of
// what a Crystal Rose printing IS — the same reason classifySealed is shared.
import { isCrystalRose } from "./constants";
import { FOREIGN_LANG } from "./scrape-http";

const TOKEN_URL = "https://api.ebay.com/identity/v1/oauth2/token";
const SEARCH_URL = "https://api.ebay.com/buy/browse/v1/item_summary/search";
// eBay marketplace per country (results priced in that marketplace's currency).
// EU maps to EBAY_ES (Spain) — eBay has no pan-European marketplace, so a single
// EUR site front has to stand for the market. Spain is the anchor country the
// whole EU market resolves to (see country.ts's EU_ANCHOR_ISO). eBay serves the
// same inventory across its site fronts under different domains/currencies (see
// the SG note in affiliate.ts), so this chooses the CURRENCY and the domain a
// buyer lands on, not which listings exist.
export const EBAY_MARKETPLACE: Record<string, string> = { AU: "EBAY_AU", US: "EBAY_US", UK: "EBAY_GB", SG: "EBAY_SG", CA: "EBAY_CA", EU: "EBAY_ES" };
const DEFAULT_MARKETPLACE = "EBAY_AU";
/** Each marketplace's own currency, for Browse's `price` filter (which is invalid without `priceCurrency`). */
export const EBAY_MARKETPLACE_CURRENCY: Record<string, string> = {
  EBAY_AU: "AUD",
  EBAY_US: "USD",
  EBAY_GB: "GBP",
  EBAY_SG: "SGD",
  EBAY_CA: "CAD",
  EBAY_ES: "EUR",
};

// ---- Local sellers, stated postage (visitor feedback, 2026-10-31) -------------
// A WargameCompare visitor found eBay rows from overseas sellers whose postage made "a lot of wasted clicks". Every
// search now asks for items DELIVERED to the market's country; on the four single-country marketplaces it also asks
// for items LOCATED there. eBay Spain stands for the whole EU, so its search keeps any EU seller (sellerIsLocal drops
// the rest), and eBay Singapore has almost no local Riftbound sellers, so SG keeps any seller who ships there, priced
// delivered. A regional (Chinese/Korean) printing is only sold from its own region: it keeps any seller too. The buyer's
// country and a central postcode go in contextualLocation so shippingOptions carry the real postage, and the price path
// keeps no listing whose postage eBay does not state.
export const EBAY_BUYER: Record<string, { country: string; zip: string }> = {
  EBAY_AU: { country: "AU", zip: "2000" },
  EBAY_US: { country: "US", zip: "64101" },
  EBAY_GB: { country: "GB", zip: "B1 1AA" },
  EBAY_SG: { country: "SG", zip: "238801" },
  EBAY_CA: { country: "CA", zip: "M5V 2T6" },
  EBAY_ES: { country: "ES", zip: "28013" },
};
const LOCAL_ONLY = new Set(["EBAY_AU", "EBAY_US", "EBAY_GB", "EBAY_CA"]);
const EU_COUNTRIES = new Set(["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE"]);

/** The Browse filter terms that keep a search to sellers who deliver to (and, where it applies, are in) the market. */
export function locationFilters(marketplace: string, anySeller = false): string[] {
  const b = EBAY_BUYER[marketplace];
  if (!b) return [];
  return [`deliveryCountry:${b.country}`, ...(!anySeller && LOCAL_ONLY.has(marketplace) ? [`itemLocationCountry:${b.country}`] : [])];
}

/** Is the listing's seller local to the marketplace's buyer? (A listing that names no location passes: the search asked.) */
export function sellerIsLocal(it: any, marketplace: string, anySeller = false): boolean {
  const c = String(it?.itemLocation?.country ?? "").toUpperCase();
  if (!c || anySeller) return true;
  if (marketplace === "EBAY_ES") return EU_COUNTRIES.has(c);
  if (LOCAL_ONLY.has(marketplace)) return c === EBAY_BUYER[marketplace]?.country;
  return true;
}

/** X-EBAY-C-ENDUSERCTX: our campaign (when set) and the buyer's location, so eBay quotes postage to it. */
export function endUserContext(marketplace: string): string {
  const b = EBAY_BUYER[marketplace];
  return [
    ...(EBAY_CAMPAIGN_ID ? [`affiliateCampaignId=${EBAY_CAMPAIGN_ID}`] : []),
    ...(b ? [`contextualLocation=${encodeURIComponent(`country=${b.country},zip=${b.zip}`)}`] : []),
  ].join(",");
}

/** Does eBay state the listing's postage (free counts)? A "calculated" or missing one is a cost the row would hide. */
export const postageStated = (it: any): boolean => shippingFromItem(it) != null;

// eBay image renditions (B3-17, 2026-09-23). The Browse API hands back .../s-l225.jpg, and s-lNNN sizes the LONGEST edge,
// so a portrait card photo is 169px wide - upscaled in every tile and 3x short on a retina phone. Measured live:
// s-l225 169x225, s-l300 225x300, s-l500 375x500. Widths assume a portrait photo; a landscape one only errs toward a
// larger file. A URL without the pattern passes through untouched (and gets no srcset).
// Up here, not at the end: tests/ebay-auctions.test.ts pattern-matches this file from searchEbayAuctions to EOF.
const EBAY_RENDITION = /\/s-l\d+\.(jpg|jpeg|webp|png)/i;
export const ebayImg = (u: string, px: 225 | 300 | 500): string => u.replace(EBAY_RENDITION, `/s-l${px}.$1`);
export const ebaySrcSet = (u: string): string | undefined =>
  EBAY_RENDITION.test(u) ? `${ebayImg(u, 225)} 169w, ${ebayImg(u, 300)} 225w, ${ebayImg(u, 500)} 375w` : undefined;

export function isEbayEnabled(): boolean {
  return !!(process.env.EBAY_CLIENT_ID && process.env.EBAY_CLIENT_SECRET);
}

// Set when the Browse API returns 429 (daily quota exceeded) OR our own budget is
// spent. Importers check this to abort the eBay pass early.
let rateLimited = false;
export function isEbayRateLimited(): boolean {
  return rateLimited;
}

// ---- Quota-aware budget ------------------------------------------------------
// eBay's Browse API allows 5,000 calls/day. We must never exhaust it (that 429s the
// rest of the run and any other usage). Before an eBay pass we ask eBay how many
// calls are actually left today and only spend down to a reserve — so even if the
// importer runs several times a day (schedule delays, deploys, manual runs) the
// quota can never hit zero.
const QUOTA_RESERVE = Number(process.env.EBAY_QUOTA_RESERVE ?? 600); // always leave this many
const FALLBACK_BUDGET = Number(process.env.EBAY_MAX_CALLS ?? 2200); // used only if the live count can't be read (covers ~1 full run)
let spendable = Infinity; // Browse calls we may still make this run
let spentThisRun = 0;

// Live remaining Browse-API calls for today (null if it can't be read). Uses the
// Developer Analytics API, which has its own separate limit (doesn't cost Browse quota).
async function fetchRemaining(): Promise<number | null> {
  const token = await getToken();
  if (!token) return null;
  try {
    const res = await fetch(
      "https://api.ebay.com/developer/analytics/v1_beta/rate_limit/?api_context=buy&api_name=Browse",
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!res.ok) return null;
    const data: any = await res.json();
    for (const grp of data.rateLimits ?? []) {
      for (const r of grp.resources ?? []) {
        if (r.name === "buy.browse") return r.rates?.[0]?.remaining ?? null;
      }
    }
  } catch {
    /* ignore — fall back to the fixed budget */
  }
  return null;
}

// Call once at the start of an eBay pass. Sets how many calls we may spend so we
// stop with QUOTA_RESERVE to spare, regardless of how often the importer runs.
//
// `reserve` overrides QUOTA_RESERVE for one caller. Only the auction sweep uses
// it (AUCTION_QUOTA_RESERVE in lib/ebay-auctions.ts): the price import spends
// down to the full reserve by design, and a sweep held to the same line found
// a budget of 0 and stored nothing (2026-10-31, DECISIONS.md "The auction sweep
// spends from the reserve").
//
// `hold` (SEALED FIRST, owner 2026-11-19: "everything goes to sealed products first … singles have TCGplayer and
// store prices") is a further number of calls the SINGLES passes leave untouched for the sealed pass that runs after
// them in the same workflow, so a growing card catalogue can never spend the calls sealed needs. It is only the
// singles' cut: the sealed pass primes with no hold and spends it.
export const SEALED_EBAY_HOLD = Math.max(0, Number(process.env.EBAY_SEALED_HOLD ?? 500) || 0);
/** The spendable calls for a pass: live remaining minus the reserve and any hold; the fallback budget when unknown. */
export function budgetFromRemaining(remaining: number | null, reserve: number, hold = 0, fallback = FALLBACK_BUDGET): number {
  if (remaining == null) return Math.max(0, fallback - hold);
  return Math.max(0, remaining - reserve - hold);
}
export async function primeEbayBudget(
  opts: { reserve?: number; hold?: number } = {},
): Promise<{ remaining: number | null; budget: number }> {
  rateLimited = false;
  spentThisRun = 0;
  const reserve = opts.reserve ?? QUOTA_RESERVE;
  const hold = Math.max(0, opts.hold ?? 0);
  const remaining = await fetchRemaining();
  spendable = budgetFromRemaining(remaining, reserve, hold);
  if (spendable <= 0) rateLimited = true;
  console.log(
    `eBay quota: ${remaining ?? "unknown"}/5000 remaining today → budget ${spendable} calls this run (reserve ${reserve}${hold ? `, ${hold} held for sealed` : ""}).`
  );
  return { remaining, budget: spendable };
}

export function ebaySpentThisRun(): number {
  return spentThisRun;
}

// Account for one Browse API call; flips the rate-limit flag when the budget runs
// out so importer loops stop early. Returns false when we must NOT make the call.
function spend(): boolean {
  if (spendable <= 0) {
    rateLimited = true;
    return false;
  }
  spendable--;
  spentThisRun++;
  return true;
}

let cachedToken: { value: string; expires: number } | null = null;

async function getToken(): Promise<string | null> {
  if (!isEbayEnabled()) return null;
  if (cachedToken && cachedToken.expires > Date.now() + 30_000) return cachedToken.value;

  const basic = Buffer.from(`${process.env.EBAY_CLIENT_ID}:${process.env.EBAY_CLIENT_SECRET}`).toString("base64");
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials&scope=https%3A%2F%2Fapi.ebay.com%2Foauth%2Fapi_scope",
  });
  if (!res.ok) return null;
  const data = await res.json();
  cachedToken = { value: data.access_token, expires: Date.now() + (data.expires_in ?? 7200) * 1000 };
  return cachedToken.value;
}

export interface EbayResult {
  // eBay's listing id. Optional because most consumers (the price row, the ad
  // carousel) key on card+retailer and never needed it; the graded table keys on
  // it so a refresh updates a slab rather than duplicating it.
  itemId?: string;
  priceCents: number;
  shippingCents: number | null; // actual listing shipping (null if not provided)
  url: string;
  title: string;
  condition?: string;
  imageUrl?: string | null; // listing image (used for sealed product thumbnails)
}

function shippingFromItem(item: any): number | null {
  const opt = item?.shippingOptions?.[0];
  if (!opt) return null;
  const v = opt.shippingCost?.value;
  if (v == null) return null;
  return Math.round(parseFloat(v) * 100); // 0 = free shipping (eBay states it)
}

// Titles that mean a bundle/lot/non-English/sealed/non-card/graded listing — never
// a raw single. NOTE: "starter"/"deck" alone are NOT here — they appear in real card
// names (e.g. "Annie, Dark Child — Starter"); only the sealed-PRODUCT phrases
// ("starter deck", "structure deck", "precon") and graded slabs are excluded, since
// those trade far above a raw single and were leaking in as wrong prices.
// Split in two, because "not a raw single" and "not the same PRODUCT" are
// different claims and only one of them is always true.
//
// NOT_A_SINGLE: a lot, a sealed product, an accessory, a proxy — never the card,
// under any buying option.
const NOT_A_SINGLE =
  /\b(lot|lots|bundle|joblot|job lot|playset|complete set|full set|master set|set of|bulk|pick your|choose your|your choice|all epic|all rare|all common|all uncommon|all cards|sealed|booster|pack|box|starter deck|structure deck|preconstructed|precon|intro deck|challenger deck|deck box|proxy|custom|chinese|japanese|korean|\d+\s*cards|x\s*\d+|keychain|key ?ring|keyring|novelty|sticker|plush|playmat|sleeves?|toploader|top ?loader|binder|lanyard|badge|poster|magnet|funko|pin badge)\b/i;

// Made for the card, sold under the card's whole name, and with no card in it: a
// printed frame or a display case for a slab, "ART ONLY", "NO CARD", at S$26
// beside slabs worth thousands. 65 of the 1,931 rows under "Graded" on 22 Dec
// 2026. No Riftbound card is itself sold as "extended art": sellers write
// alternate art, overnumbered or signature.
export const CARD_ACCESSORY = /\b(?:extended art|art only|no card|card not incl\w*|display case|arte extendido|solo arte|sin tarjeta)\b/i;

// A RANGE of collector numbers — "SP1-SP6", "R01-R06" — which only ever describes
// several cards sold together. Found from a real live listing, "Riftbound Vendetta
// Crystal Rose Skin Set SP1-SP6 KaiSa Sona Ahri Sett Ezreal Lux": the whole
// six-card treatment in one lot, whose "Skin Set" wording none of NOT_A_SINGLE's
// set/lot phrases catch, and which then matched Kai'Sa on the literal "SP1".
//
// Both sides must carry the SAME letter prefix, which is what keeps it precise:
// it fires on "SP1-SP6" and "R01-R06", and deliberately NOT on "SP3-006" (one
// card written with a hyphen instead of a slash) or on prose like "1-2 day
// shipping" — either of which would otherwise drop a legitimate single.
const NUMBER_RANGE = /\b([a-z]{1,3})\d{1,3}\s*[-–—]\s*\1\d{1,3}\b/i;

// GRADED: a slab IS the card, but it is not comparable to a raw one — it trades
// far above, so it leaked into the price table as a wrong "cheapest". That makes
// it correct to exclude from PRICE rows and wrong to exclude everywhere: no
// tracked store lists slabs at all, so for graded copies eBay is the only market
// there is. searchEbayLowest's captureGraded therefore splits them out into
// EbayGradedListing rows; the price path still drops them, exactly as before.
//
// TWO SIGNS, EITHER IS ENOUGH (2026-12-22). 36 of 1,500 eBay price rows were slabs:
// "ACE 10", "TAG 10", "PCG 9", "Beckett 9.5", "PSA10" with no space, or a title
// that says nothing at all. eBay asks the seller and prints the answer as the
// item's condition, so all 36 carried eBay's own "Graded" label (isGradedItem).
// The label is not enough alone: 54 of 4,943 past auction lots said "Ungraded"
// under a title naming PSA or BGS and a grade, nearly all real slabs.
const MAIN_GRADERS = "PSA|BGS|CGC|SGC";
// Ordinary words in other titles, so a grade has to follow them.
const OTHER_GRADERS = "Beckett|ACE|TAG|PCG|AGS|GRAAD";
// "PSA GEM MINT 10", "CGC Pristine 10", "ACE Mint 9", "Beckett Graded 9.5".
const GRADE_WORDS = "(?:(?:graded|gem|mint|mt|pristine)\\s*)*";
// Half grades exist only below 10 (BGS/CGC use .5 increments; nothing grades
// 10.5), so the alternation is ordered 10 first and the fractional branch is
// restricted to 1-9 — written the other way round, `1` would match the leading
// digit of `10` and every PSA 10 slab would be recorded as a PSA 1.
const GRADE_NUMBER = "10(?:\\.0)?|[1-9](?:\\.5)?";
export const GRADED_SLAB = new RegExp(
  `\\b(?:${MAIN_GRADERS})(?=\\b|\\d)|\\b(?:graded|gem mint|beckett)\\b` +
    `|\\b(?:${OTHER_GRADERS})\\s*[-–]?\\s*${GRADE_WORDS}(?:${GRADE_NUMBER})\\b|\\bgrade\\s*(?:${GRADE_NUMBER})\\b`,
  "i",
);

export function isGradedListing(title: string): boolean {
  return GRADED_SLAB.test(title ?? "");
}

// eBay's condition for a graded card: id 2750, or its name in the language of the
// eBay site the listing was made on. A raw card reads "Ungraded", "Nicht
// bewertet", "Non gradée", "Sin clasificar", or no more than "New".
const GRADED_CONDITION_ID = "2750";
export const GRADED_CONDITIONS = ["Graded", "Gradée", "Gradé", "Bewertet", "Valutata", "Valutato", "Clasificada", "Clasificado"] as const;
const GRADED_CONDITION = new RegExp(`^\\s*(?:${GRADED_CONDITIONS.join("|")})\\s*$`, "i");

/** Is this listing a slab, by its title or by eBay's own label? */
export function isGradedItem(it: { title?: string | null; condition?: string | null; conditionId?: string | number | null }): boolean {
  return String(it?.conditionId ?? "") === GRADED_CONDITION_ID || GRADED_CONDITION.test(it?.condition ?? "") || isGradedListing(it?.title ?? "");
}

// "PSA 10 CANDIDATE", "Potential PSA 10", "possible PSA 10": a raw card whose
// seller hopes for a grade. It stood under "Graded" as a PSA 10 slab. Not "worthy":
// "Fiora, Worthy" is a card's name.
const HOPES_FOR_A_GRADE = /\b(?:candidate|potential(?:ly)?|possible|possibly|contender)\b/i;

/** A raw card sold on the grade it might get. eBay's own "Graded" label says otherwise and wins. */
export function onlyHopesForAGrade(it: { title?: string | null; condition?: string | null; conditionId?: string | number | null }): boolean {
  return HOPES_FOR_A_GRADE.test(it?.title ?? "") && !isGradedItem({ condition: it?.condition, conditionId: it?.conditionId });
}

export interface ParsedGrade {
  grader: string | null; // "PSA" | "BGS" | "CGC" | "SGC", or a smaller house: "ACE", "TAG", "PCG", "AGS", "GRAAD"
  grade: number | null; // 10, 9.5, 9, …
}

// The grader must sit IMMEDIATELY before the number, with only spaces, a dash or
// the grade's own name between. That ordering is what separates a real grade from
// a number that happens to be nearby: "1 of 10 PSA graded" and "PSA graded, see
// photos" both contain a grader and a digit, and neither states a grade.
const GRADE_RE = new RegExp(`\\b(${MAIN_GRADERS}|${OTHER_GRADERS})\\s*[-–]?\\s*${GRADE_WORDS}(${GRADE_NUMBER})\\b`, "i");
const GRADER_ONLY_RE = new RegExp(`\\b(${MAIN_GRADERS}|Beckett)(?=\\b|\\d)`, "i");
// "ACE 10 (NOT PSA)" is an ACE slab.
const NEGATED_GRADER = new RegExp(`\\bnot\\s+(?:a\\s+)?(?:${MAIN_GRADERS}|Beckett)\\b`, "gi");
/** Beckett's slabs carry the name BGS (Beckett Grading Services). */
const houseOf = (said: string) => (/^beckett$/i.test(said) ? "BGS" : said.toUpperCase());

/**
 * Pull the grader and numeric grade out of an eBay title.
 *
 * Returns the grader alone when a slab word appears with no grade after it —
 * the listing IS graded, we just cannot say to what, and the UI shows "Graded"
 * rather than inventing a number. Guessing here would be worse than the gap:
 * a wrong grade on a slab misvalues the card by a wide margin.
 */
export function parseGrade(title: string): ParsedGrade {
  const t = (title ?? "").replace(NEGATED_GRADER, " ");
  const m = GRADE_RE.exec(t);
  if (m) return { grader: houseOf(m[1]), grade: parseFloat(m[2]) };
  const g = GRADER_ONLY_RE.exec(t);
  return { grader: g ? houseOf(g[1]) : null, grade: null };
}

// The same exclusion for a REGIONAL printing (lib/regional-printings.ts), minus
// the language words, which are what its listings must say, and "sealed", which
// for a promo handed out in a sealed sleeve ("[Sealed] Korea Exclusive Yasuo
// Promo Card") describes the card, not a booster product. "booster", "pack" and
// "box" still exclude, so a Korean pack listing can never pass as the promo.
const NOT_A_SINGLE_REGIONAL = new RegExp(NOT_A_SINGLE.source.replace("sealed|", "").replace("chinese|japanese|korean|", ""), "i");

// Foreign-language / non-English printings that NOT_A_SINGLE's English word-list
// misses — see FOREIGN_LANG's own definition (scrape-http.ts) for the full
// history and why it is shared with every other price source now (TCGplayer,
// and the ~100 general store feeds price-import.ts scrapes), not kept as this
// file's own separate copy.

// A listing that is (or is very likely) a non-English printing — by title language or
// by shipping from mainland China (overwhelmingly the Simplified-Chinese print when an
// English-market search returns it). Hong Kong and elsewhere are kept (more mixed).
function isForeignListing(it: any): boolean {
  if (FOREIGN_LANG.test(it?.title ?? "")) return true;
  if ((it?.itemLocation?.country ?? "") === "CN") return true;
  return false;
}

// The T1 Signature Edition ships in three languages, sold only via a Riot Merch
// Store drawing — so unlike every other sealed search, the Chinese and Korean
// editions are real, distinct, wanted products, not a foreign-printing false
// positive to reject. This is the REQUIRE-side inverse of FOREIGN_LANG above:
// narrower per language on purpose (a Korean search accepting a Chinese listing
// just because both are "foreign" would silently mix two different resale
// markets under one price). See the `language` param on searchEbaySealed.
export const LANGUAGE_SIGNAL: Record<"CN" | "KR", RegExp> = {
  CN: /[㐀-鿿]|\b(chinese|simplified|traditional|chs|cht|mandarin|cantonese)\b/i,
  KR: /[가-힯]|\b(korean|kor)\b/i,
};

function median(nums: number[]): number {
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Return the cheapest listing AFTER discarding gross low-price outliers — the
// signature of a foreign printing that escaped the title/location filters. We drop
// the cheapest while it's < 40% of the median price (computed in dollars), requiring
// >= 4 listings and a median >= $5 so it never mis-fires on cheap cards or thin data.
// `items` must already be sorted cheapest-first.
function pruneCheapOutliers(items: any[]): any | undefined {
  let arr = items;
  while (arr.length >= 4) {
    const prices = arr.map((it) => parseFloat(it.price.value));
    const med = median(prices);
    if (med >= 5 && prices[0] / med < 0.4) arr = arr.slice(1);
    else break;
  }
  return arr[0];
}

// A promo printing (organized-play / prerelease / "GG EZ" etc.) shares the base
// card's collector number, so the ONLY way to tell a promo listing from the base
// listing is wording like this. Used to route promo listings to the promo card and
// keep them OUT of the base card's price.
const PROMO_HINT = /\bpromo\b|promotional|pre-?release|gg\s*ez|organi[sz]ed\s*play|nexus\s*night|judge\s*promo/i;

// THE WINNER'S COPY OF AN EVENT PROMO (2026-12-23). A Summoner Skirmish promo comes
// plain, stamped "Top 8", and, for the winner alone, stamped "Champion": one name,
// one number, three prices (Illaoi US$1.40 plain, US$41 for the winner's). Shops and
// TCGplayer write "(Champion)"; eBay sellers write what these patterns read. Without
// them 15 of the 27 eBay prices on the winner's pages were another copy's: Kayle's,
// worth US$35, stood at €4.90 for a Top 8 one.
// A bare "Champion" is the card's type ("Jayce Man of Progress Champion 084/221").
const CHAMPION_STAMP = /\(\s*champion(?:\s+promo)?\s*\)|\bchampion[\s-]*(?:stamp(?:ed)?|promo|skirmish|foil)\b|\bskirmish\s+champion\b|\bcampe[oó]na?\s+promo\b/i;

/** Is this card the winner's stamped copy of an event promo (tag "champion", prisma/manual-cards.json)? */
export function isChampionStamped(tags: string | null | undefined): boolean {
  return (tags ?? "").toLowerCase().split(",").some((t) => t.trim() === "champion");
}

// Set-name keywords used to confirm the set when a title gives the number without
// the full "/total" (e.g. "SFD (141)").
const SET_NAMES: Record<string, string> = {
  // "Spiritforge" too: sellers drop the last letter.
  OGN: "origins", OGS: "proving\\s*grounds", SFD: "spirit\\s*forged?", UNL: "unleashed", VEN: "vendetta",
  // "(?<!astral\\s)" for the same reason lib/price-import.ts carries it: Pokémon's
  // "Astral Radiance" is a real set and eBay is full of it, so a bare /radiance/
  // here would let an Astral Radiance listing CONFIRM a Riftbound card's set and
  // price it. Riftbound Radiance is never called "Astral Radiance".
  RAD: "(?<!astral\\s)radiance",
  // Only ever asked about an LGC card's own listing (setMentioned(title, "LGC")),
  // whose eBay search already says Riftbound, so the bare word is enough here.
  LGC: "\\blegacy\\b",
  REC: "\\breckoning\\b",
};

function delivered(it: any): number {
  return parseFloat(it.price.value) + (parseFloat(it.shippingOptions?.[0]?.shippingCost?.value ?? "0") || 0);
}

function setMentioned(title: string, setCode: string): boolean {
  if (new RegExp(`\\b${setCode}\\b`, "i").test(title)) return true;
  const name = SET_NAMES[setCode];
  return name ? new RegExp(name, "i").test(title) : false;
}

// Confirm the title is THIS exact card by its collector number — letter-aware so
// base "238" never matches alt "238a"/overnumbered, tolerant of leading zeros.
// Strong: matches "238/219". Fallback: number token + the set is named in the title.
//
// PREFIX-AWARE. Some cards number outside the set's regular 1..total range with a
// LEADING letter instead of (or as well as) a trailing variant one: Crystal Rose
// is "SP1".."SP6", the rune cycle is "R01A".."R06B", Nexus Night promos are
// "NN1", the Panda Teemo promo is "WB25". A prior version stripped every letter
// out via `number.replace(/[^0-9]/g, "")` and grabbed "the first letter it saw"
// for the trailing-variant slot — for "SP3" that grabbed the leading "S" as if it
// were a variant suffix, and the match regex required a WORD BOUNDARY directly
// before the digit (`\b0*3`), which "SP3" can never satisfy: "P" and "3" are both
// word characters, so there is no boundary between them. The result was that a
// real listing titled "... SP3/006 ..." could never match, however it was worded
// — this is why Crystal Rose and every other prefixed-number card showed no
// price despite real eBay/store listings existing for them.
function numberMatches(title: string, number: string, total: string, setCode: string): boolean {
  // <leading letters><digits, leading zeros optional><one trailing letter>. A
  // number with no digits at all (e.g. "P" for a Buff//Buff-style card) fails to
  // match and correctly returns false below, same as before this fix.
  const parsed = number.match(/^([a-z]*)0*(\d+)([a-z]?)$/i);
  if (!parsed) return false;
  const [, rawPrefix, digits, rawSuffix] = parsed;
  const n = parseInt(digits, 10);
  const letter = rawSuffix.toLowerCase();
  // Letters only (guaranteed by the regex above), so no regex-special characters
  // to escape — still built via a literal alternative rather than interpolated
  // raw, in case a future collector-number format introduces one.
  const prefix = rawPrefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // The prefix (if any) IS the boundary: "SP3" must match "SP3", not the bare "3"
  // that a plain `0*3` would also match inside an unrelated "OGN 123/298". Either
  // way the token is preceded by \b once, applied where it is actually needed.
  //
  // A HYPHEN between prefix and digits is tolerated ("SP-3" alongside "SP3").
  //
  // WHITESPACE IS NOT, and that is deliberate: "SP" is also the standard condition
  // abbreviation for Slightly Played, so allowing "SP 3" made ordinary stock
  // wording collide with the card number — "…Ahri Inquisitive 119/298 NM/SP 3
  // available" matched VEN SP3, i.e. a cheap Origins base copy would have been
  // published as the price of the chase print. Single-letter prefixes were worse
  // still ("Gold Token T 3" → SFD t03). A hyphen has no such second meaning, and
  // it is bounded to one so "SP - - 3" cannot creep back in.
  // Prefixed numbers only; an unprefixed one keeps its exact previous behaviour.
  const numToken = prefix ? `${prefix}-?0*${n}` : `0*${n}`;

  // A card with NO printed total (the rune cycle "R01B", promos numbered without
  // one) has no "N/total" to confirm, and must not get this check: with total ""
  // the pattern read "N/<anything>", so "Riftbound Fury Rune (R01b) (R01b/299)
  // Unleashed" — another set's rune — passed as VEN's R01B and was the cheapest
  // UK price on its page (wrong-card report, 2026-09-27). Such a card falls
  // through to the set-named check below, like any number given without a total.
  if (total) {
    const full = title.match(new RegExp(`\\b${numToken}([a-z]?)\\s*\\*?\\s*/\\s*${total}\\b`, "i"));
    if (full) return (full[1] || "").toLowerCase() === letter;
  }

  // Two different rune numbers in one title ("Fury Purple Chaos Rune … R01b
  // R05b") is a lot of two runes, priced as one.
  if (/^r$/i.test(rawPrefix)) {
    const runes = new Set([...title.matchAll(/\bR-?0*(\d)([ab]?)\b/gi)].map((m) => `${m[1]}${m[2].toLowerCase()}`));
    if (runes.size > 1) return false;
  }

  if (setMentioned(title, setCode)) {
    // A BARE NUMBER MUST NOT BE HALF OF SOMEONE ELSE'S "N/M" (2026-09-24).
    // Reported via the wrong-card form: Vi, Piltover Enforcer's overnumbered
    // 229/219 (~US$70) showed eBay at US$1.99. The listing was "Riftbound: League
    // of Legends Unleashed - Vi - Piltover Enforcer #187/229 - FOIL" — the
    // ordinary 187, with the seller's denominator mistyped as 229. The full
    // "229/219" check above correctly failed; this fallback then found "229"
    // after the slash and, because "Unleashed" names the set, accepted a US$2
    // base copy as the chase print in six eBay markets. A token touching a
    // slash is one side of a stated collector number, and not ours.
    const tok = title.match(new RegExp(`(?<!/\\s*)\\b${numToken}([a-z]?)\\b(?!\\s*/)`, "i"));
    if (tok) return (tok[1] || "").toLowerCase() === letter;
  }
  return false;
}

// Does the title actually name this card? Every meaningful token of the card
// name must appear. This is the identity check that lets the number requirement
// be relaxed for signatures below — WITHOUT it, "any Riftbound signature" would
// match any signature card, which is far worse than no price at all.
function nameMatches(title: string, name: string): boolean {
  const t = ` ${title.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  const tokens = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);
  if (!tokens.length) return false;
  return tokens.every((w) => t.includes(` ${w} `));
}

// A seller saying the card is NOT the signature print ("non-signature",
// "not signature", "no signature", "unsigned", "non sig"). Without this, the bare
// word "signature" inside the negation read as a signature listing: a plain
// overnumbered copy was offered as the signature's price, and the real plain
// overnumbered lost the listing. Stripped before the keyword test below.
const NEGATED_SIGNATURE = /\b(?:non|not|no|without)[\s-]*(?:a\s+|the\s+)?(?:signature|signed|sig)\b|\bunsigned\b/gi;

// Is this listing a Signature print? ("223*" or signature/signed keywords)
export function titleIsSignature(title: string, n: number): boolean {
  const said = title.replace(NEGATED_SIGNATURE, " ");
  return (
    /\bsignature\b|\bsigned\b|\bautograph|\bsig\b/i.test(said) ||
    new RegExp(`\\b0*${n}\\s*\\*`).test(said)
  );
}

/**
 * LOW-PRICE GUARD against the card's own reference value (2026-12-16).
 *
 * Reported via the inbox: Ziggs, Hexplosives Expert (RAD 169*\/167, Signature)
 * showed eBay AU at A$159.70 while every AU store and TCGplayer sat at A$900+.
 * The listing's title said "169*\/167 Overnumbered Signature" word for word, so
 * no title rule could see it; the seller was selling a different printing.
 * pruneCheapOutliers needs four listings and AU had two, and the only reference
 * guard rejected prices ABOVE the store value, never below.
 *
 * `referenceCents` is the cheapest in-stock non-eBay price in the same market
 * (stores plus TCGplayer's own row there), so it is already the low end of the
 * real market. A listing far under it is a different printing (the plain
 * overnumbered, a store display card, a "Signature Gear" card, a foreign print),
 * not a bargain. Measured on the 16 Dec export: 1,481 eBay rows with a reference,
 * the guard drops about 25, and every legitimate cheap listing sits well above
 * the line.
 *
 * Thresholds: 35% of the reference for any card, 50% for a chase printing
 * (signature, overnumbered, a lettered alt), where a lookalike is worth a
 * fraction of the real card. Never applied under a reference of 1,000 cents
 * (cheap cards trade at a few cents and stores' minimums say little about them).
 * Only ever drops a listing: a card with no reference is not judged.
 */
export const LOW_GUARD_MIN_REF_CENTS = 1000;
export const LOW_GUARD_RATIO = 0.35;
export const LOW_GUARD_RATIO_CHASE = 0.5;

/** Signature, overnumbered (number above the set total) or a lettered alt print. */
export function isChasePrinting(card: { number: string; total: string; isSignature: boolean }): boolean {
  if (card.isSignature) return true;
  const m = card.number.match(/^([a-z]*)0*(\d+)([a-z]?)$/i);
  // Prefixed numbers (SP3, the rune cycle R01A/R01B, NN1) are their own series:
  // a rune's A/B letter is an ordinary art pair, not a chase print.
  if (!m || m[1]) return false;
  if (m[3]) return true;
  const total = parseInt(card.total, 10);
  return Number.isFinite(total) && total > 0 && parseInt(m[2], 10) > total;
}

/** True when a listing's delivered price is too far under the reference to be this card. */
export function tooCheapForReference(deliveredCents: number, referenceCents: number | null | undefined, chase: boolean): boolean {
  if (!referenceCents || referenceCents < LOW_GUARD_MIN_REF_CENTS) return false;
  return deliveredCents < referenceCents * (chase ? LOW_GUARD_RATIO_CHASE : LOW_GUARD_RATIO);
}

// Does this listing name the Crystal Rose treatment? The VEN SP1–SP6 alt-arts are
// the Wild Rift "Crystal Rose" skin line, and that phrase is how sellers label
// them when they don't type the SP number — which, measured against real listings,
// is often. Hyphen/slash tolerated ("crystal-rose"); the two words must be
// adjacent, so a title merely containing "crystal" (a Crystal Rose-unrelated card
// name) or "rose" cannot trip it.
function titleIsCrystalRose(title: string): boolean {
  return /\bcrystal[\s\-/]*rose\b/i.test(title);
}

// Does the title state an ordinary <number>/<total> collector number?
//
// The treatment-name fallbacks below identify a card by NAME plus a printing word
// when the seller gives no number. A seller who DID give a number has already told
// us which printing it is, and it must win — otherwise "Riftbound Origins Ahri
// Inquisitive 119/298 Epic — not the Crystal Rose version" is read as the Crystal
// Rose card because the words "Crystal Rose" appear in it, and a $9 Origins base
// copy gets published as the price of the ~$90 chase print. Nothing downstream
// catches that: the reference guard only rejects prices ABOVE the store low, and
// pruneCheapOutliers needs several surviving listings before it will drop one.
const STATES_A_COLLECTOR_NUMBER = /\b\d{1,3}[a-z]?\s*\*?\s*\/\s*\d{2,4}\b/i;

// The same number without its total, as slab titles give it: "#181*", "224*",
// "#SFD-233". Three digits, with a star or a "#": "#2" and "RANK #1" are not one.
const NUMBER_WITHOUT_TOTAL = /#\s*(?:[a-z]{2,3}[\s-]*)?(\d{3})[a-z]?\b|\b(\d{3})[a-z]?\s?\*/gi;

const numbersStated = (title: string) => [...title.matchAll(NUMBER_WITHOUT_TOTAL)].map((m) => Number(m[1] ?? m[2]));

/** Does the title state a collector number that is not `n`? One with a total has already been compared by numberMatches. */
function statesAnotherNumber(title: string, n: number): boolean {
  if (STATES_A_COLLECTOR_NUMBER.test(title)) return true;
  const said = numbersStated(title);
  return said.length > 0 && !said.includes(n);
}

/** A name with a signature print in two sets: the title has to say which one it is, by its set or its number, and name no other set. */
function tellsSignatureApart(title: string, setCode: string, n: number): boolean {
  if (Object.keys(SET_NAMES).some((code) => code !== setCode && setMentioned(title, code))) return false;
  return setMentioned(title, setCode) || numbersStated(title).includes(n);
}

/**
 * DIAGNOSTIC ONLY: run a raw Browse search and report how many items came back.
 *
 * searchEbayLowest bakes in one query shape and one buyingOptions filter. When
 * it returns nothing, the funnel can prove the FILTERS are innocent but cannot
 * say which part of the QUERY is at fault — and Browse ANDs every keyword, so
 * any single token can silently zero the result set. This runs a candidate query
 * verbatim so the difference between variants localises the culprit.
 *
 * Not used by the importer. Costs one Browse call per invocation.
 */
export async function probeEbayQuery(opts: {
  q: string;
  marketplace: string;
  fixedPriceOnly?: boolean;
}): Promise<{ ok: boolean; count: number; titles: string[] }> {
  const token = await getToken();
  if (!token) return { ok: false, count: 0, titles: [] };
  const params = new URLSearchParams({ q: opts.q, limit: "20" });
  if (opts.fixedPriceOnly !== false) params.set("filter", "buyingOptions:{FIXED_PRICE}");
  try {
    const res = await fetch(`${SEARCH_URL}?${params}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "X-EBAY-C-MARKETPLACE-ID": opts.marketplace,
      },
    });
    if (!res.ok) return { ok: false, count: 0, titles: [] };
    const data: any = await res.json();
    const items: any[] = data.itemSummaries ?? [];
    // NO price sort and EVERY title returned. Sorting cheapest-first and sampling
    // the head is what hid the answer last time: a $3,600 chase card sorts to the
    // very end, so the sample showed only cheap look-alikes and implied the
    // expensive listing did not exist.
    return {
      ok: true,
      count: items.length,
      titles: items.map((i) => `${String(i.title ?? "")}  [${i?.price?.value ?? "?"} ${i?.price?.currency ?? ""}]`),
    };
  } catch {
    return { ok: false, count: 0, titles: [] };
  }
}

/** One filter stage in searchEbayLowest's funnel — see the `funnel` param. */
export interface EbayFunnelStage {
  stage: string;
  kept: number;
  dropped: number;
  samples: string[];
}

/** The card identity a listing has to match. */
export interface EbayCardIdentity {
  name: string;
  setCode: string;
  number: string;
  total: string;
  isSignature: boolean;
  isPromo?: boolean;
  /** Set only for a card that IS a foreign-language printing (lib/regional-printings.ts). */
  regional?: RegionalPrinting;
  /** Set only for a metal Prize Wall / Best Of card (lib/metal-cards.ts). */
  metal?: MetalKind | null;
  /** Another card of the same name is a signature print too (signatureNamesInTwoSets). */
  sharesSignatureName?: boolean;
  /** The winner's stamped copy of an event promo (isChampionStamped). */
  championStamp?: boolean;
}

/**
 * Names that carry a signature print in more than one set, lower case. Until
 * Radiance there was one signature print per name; Yone, Blademaster and
 * Aphelios, Exalted now have one in Spiritforged and one in Radiance.
 */
export function signatureNamesInTwoSets(cards: Iterable<{ name: string; setCode: string; collectorNumber: string }>): Set<string> {
  const sets = new Map<string, Set<string>>();
  for (const c of cards) {
    if (!c.collectorNumber.includes("*")) continue;
    const name = c.name.toLowerCase();
    (sets.get(name) ?? sets.set(name, new Set()).get(name)!).add(c.setCode);
  }
  return new Set([...sets].filter(([, s]) => s.size > 1).map(([name]) => name));
}

/**
 * The identity filter: does this listing describe THIS exact card and printing?
 *
 * Returned as named stages rather than one boolean so `searchEbayLowest` keeps
 * its per-stage funnel instrumentation — every one of these is a place a real
 * listing can silently disappear, and "0 results" looks identical whether eBay
 * returned nothing or we rejected everything it returned.
 *
 * It is ALSO the single definition of card identity, shared with the graded
 * pass (`allowGraded`). A slab is a different CONDITION of the card, not a
 * different card: a lot, a Chinese printing, a promo where we wanted the base
 * print or a signature where we wanted the plain overnumbered is exactly as
 * wrong in a slab as it is raw. Two copies of these rules would drift, and the
 * widget's copy would drift silently — nobody checks a widget as closely as the
 * price table.
 */
export function cardIdentityStages(
  card: EbayCardIdentity,
  // Keep graded slabs. Only searchEbayLowest's captureGraded path sets this: a
  // slab is genuinely this card, just not comparable to a raw copy — see
  // GRADED_SLAB. Those rows never become price rows, so there is nothing for it
  // to distort, and slabs are the one tier our store comparison cannot cover.
  opts: { allowGraded?: boolean } = {},
): { stage: string; pred: (it: any) => boolean }[] {
  const n = parseInt(card.number.replace(/[^0-9]/g, ""), 10);
  const notThisProduct = card.regional ? NOT_A_SINGLE_REGIONAL : NOT_A_SINGLE;
  return [
    { stage: "has price", pred: (it) => Boolean(it?.price?.value) },
    {
      stage: opts.allowGraded
        ? "not excluded (lots/bundles/etc; graded kept)"
        : "not excluded (lots/bundles/etc)",
      // NUMBER_RANGE is tested separately rather than folded into the regex
      // above: it carries a backreference (\1, "same prefix both sides"), and
      // alternating it into NOT_A_SINGLE's source would renumber that group and
      // silently break it. It applies on BOTH paths — a multi-card lot is not a
      // single under any buying option, graded or otherwise.
      pred: (it) => {
        const title = it.title ?? "";
        return !notThisProduct.test(title) && !CARD_ACCESSORY.test(title) && !NUMBER_RANGE.test(title) && (opts.allowGraded || !isGradedItem(it));
      },
    },
    // Non-English (Chinese etc.) printings share collector numbers with our
    // English cards but trade much cheaper, so they leak in as the "cheapest".
    // A REGIONAL printing (lib/regional-printings.ts) inverts this: the foreign
    // listing is the only listing there is, so it must be in THIS card's language
    // and name THIS printing. Every other card keeps the guard unchanged.
    card.regional
      ? {
          stage: `in ${card.regional.language} and names this printing`,
          pred: (it: any) => {
            const title = it.title ?? "";
            const r = card.regional!;
            const located = r.language === "CN" && (it?.itemLocation?.country ?? "") === "CN";
            return (titleInRegion(title, r.language) || located) && r.match.test(title);
          },
        }
      : { stage: "not foreign printing", pred: (it: any) => !isForeignListing(it) },
    {
      // The collector number is the identity check for a base card. For a
      // SIGNATURE print it is too strict alone: a card NAME has one signature
      // printing (two of them have two since Radiance: sharesSignatureName), and
      // sellers of a $500+ chase card very often title it just "<Champion, Title> Signature"
      // with no collector number AND no set code — name + "signature" is already
      // a stronger identity than a bare number, so requiring the set on top
      // rejects exactly the listings this fallback exists to catch.
      //
      // setMentioned() USED to be required here too. It silently made this
      // fallback nearly unreachable: Soraka, Wanderer; Sett, The Boss; Master Yi,
      // Wuju Master; Ivern, Green Father and Akali, Rogue Assassin all sat at
      // "No price yet" in every market but the ones sourced from TCGplayer/a real
      // store — not because no eBay listing existed (real AU listings for every
      // one of them were confirmed directly on eBay), but because "Riftbound
      // Soraka, Wanderer Signature" never says "SFD" or "Spiritforged", so the
      // fallback demanded something the very listings it was built for don't say.
      // Base cards are untouched: numberMatches (checked first) still requires
      // the real number for everything that isn't a signature.
      // CRYSTAL ROSE gets the same treatment, for the same reason and with the
      // same safety argument. There are exactly six (VEN SP1–SP6), one per card
      // name, and sellers routinely title them "<Champion, Title> Crystal Rose"
      // with no SP number at all — measured against real listings, which is how
      // this was found: those titles matched NOTHING and the card stayed unpriced
      // even after the number-parsing and query bugs were fixed.
      //
      // WHY THIS IS COLLISION-SAFE, checked against the live catalogue rather
      // than assumed — and it needed checking, because every one of the six names
      // is REUSED across printings (Ahri, Inquisitive alone exists as OGN 119,
      // OGN 119a, SFD 227, SFD 227* and VEN SP3). The discriminator is the
      // "crystal rose" marker, and only ONE printing per name carries it:
      //   • a Crystal Rose listing cannot match the OGN/SFD printings — none of
      //     them is a Crystal Rose card, so none gets this branch, and each still
      //     demands its own collector number, which such a listing doesn't carry;
      //   • a non-Crystal-Rose listing cannot match SP3 — this branch requires
      //     the marker, and the plain printings' listings don't say it.
      // The real "Crystal Rose Sona, Harmonious playmat" is already dropped by
      // NOT_A_SINGLE's `playmat`, so the marker can't pull in merchandise.
      stage: `collector number matches ${card.number}/${card.total}${
        card.isSignature ? " (or named signature print)" : ""
      }${isCrystalRose(card.setCode, card.number) ? " (or named Crystal Rose print)" : ""}`,
      pred: (it) => {
        const title = it.title ?? "";
        if (numberMatches(title, card.number, card.total, card.setCode)) return true;
        // A regional printing's own `match` already named it (stage above). A title
        // with no number is accepted; one stating a different number is not.
        if (card.regional) return !STATES_A_COLLECTOR_NUMBER.test(title);
        // Both name-based fallbacks are for listings that give NO number. If the
        // title states one and numberMatches already rejected it above, the seller
        // has identified a different printing — believe them, not the keyword.
        if (statesAnotherNumber(title, n)) return false;
        if (card.isSignature && card.sharesSignatureName && !tellsSignatureApart(title, card.setCode, n)) return false;
        if (card.isSignature && titleIsSignature(title, n) && nameMatches(title, card.name)) return true;
        return (
          isCrystalRose(card.setCode, card.number) &&
          titleIsCrystalRose(title) &&
          nameMatches(title, card.name)
        );
      },
    },
    // Signature ("*") and plain overnumbered share a number — keep them apart.
    {
      stage: `signature flag === ${card.isSignature}`,
      // A regional printing is told apart by language and its own match, not by
      // the word "signature" (the Korea-only Ahri carries a printed signature but
      // no "*"; sellers call it either).
      pred: (it) => !!card.regional || titleIsSignature(it.title ?? "", n) === card.isSignature,
    },
    // Promo and base share a number too. A promo card matches ONLY promo-marked
    // listings; a base card ONLY non-promo ones.
    // A metal card is a promo whose sellers say "metal", rarely "promo": it is
    // matched on that word (and its kind) instead of the promo hint. Every other
    // card refuses a metal listing, which would otherwise price a $1 base card at
    // a metal card's thousands (lib/metal-cards.ts).
    {
      stage: card.metal ? `metal (${card.metal})` : "not a metal card",
      pred: (it) => titleFitsMetal(it.title ?? "", card.metal),
    },
    {
      stage: `promo flag === ${!!card.isPromo}`,
      pred: (it) => !!card.metal || PROMO_HINT.test(it.title ?? "") === !!card.isPromo,
    },
    {
      stage: card.championStamp ? "names the champion stamp" : "not a champion-stamped promo",
      pred: (it) => !card.isPromo || !!card.metal || CHAMPION_STAMP.test(it.title ?? "") === !!card.championStamp,
    },
  ];
}

/** Composite of {@link cardIdentityStages} — for callers that don't need a funnel. */
export function listingMatchesCard(it: any, card: EbayCardIdentity): boolean {
  return cardIdentityStages(card).every((s) => s.pred(it));
}

/**
 * The played or damaged condition a seller wrote in the title: "Lightly Played",
 * "DAMAGED", or a bare "LP". Capitals only for the short ones, and never "SP",
 * which is a card number here (SP1 to SP6). eBay's own label for a raw card is
 * "Ungraded" and no more, so without this a damaged US$800 Teemo read as Near Mint.
 */
export function conditionInTitle(title: string): string | null {
  return listingCondition(title, null) ?? /\b(?:LP|MP|HP|DMG)\b/.exec(title)?.[0] ?? null;
}

function mapEbayItem(it: any): EbayResult {
  return {
    itemId: it?.itemId ? String(it.itemId) : undefined,
    priceCents: Math.round(parseFloat(it.price.value) * 100),
    shippingCents: shippingFromItem(it),
    url: ebayAffiliateUrl(it.itemAffiliateWebUrl ?? it.itemWebUrl),
    title: it.title,
    condition: conditionInTitle(it.title ?? "") ?? it.condition,
    imageUrl: it.image?.imageUrl ?? it.thumbnailImages?.[0]?.imageUrl ?? null,
  };
}

/** The Browse `q` for a card. `withGame` appends "Riftbound" (see the note in
 *  searchEbayLowest about why that word is a fallback boundary, not a constant). */
function buildQuery(
  card: { name: string; number: string; isSignature: boolean; isPromo?: boolean; regional?: RegionalPrinting; metal?: MetalKind | null },
  withGame: boolean,
): string {
  // A regional printing is searched the way its sellers title it. One query, so
  // the no-"Riftbound" fallback below never runs for it.
  if (card.regional) return card.regional.query;
  // Metal cards are titled "<Name> Metal (Prize Wall)", often without a number.
  if (card.metal) return `${card.name} metal${withGame ? " Riftbound" : ""}`;
  const num = card.isSignature ? "" : ` ${queryNumberToken(card.number)}`;
  return `${card.name}${num}${card.isSignature ? " signature" : ""}${card.isPromo ? " promo" : ""}${withGame ? " Riftbound" : ""}`;
}

/**
 * The collector-number keyword to put in the Browse `q`.
 *
 * Browse ANDs every keyword, so this token has to be one a seller would actually
 * type. For an ordinary number that is the digits: a card numbered 042 is listed
 * as "042/166", which tokenises to "042", and searching "042" finds it.
 *
 * For a LETTER-PREFIXED number it is not. Stripping "SP3" to its digits asks eBay
 * for the token "3", and a listing titled "… Crystal Rose SP3/006 …" contains no
 * bare "3" — so the search returned ZERO ITEMS and every downstream filter,
 * including the prefix-aware identity match added alongside this, never saw a
 * candidate to judge. That is why Crystal Rose (SP1–SP6) stayed unpriced in the
 * text-searched markets even after the matching fix: two independent bugs on the
 * same cards, and fixing only the filter left the search itself empty-handed.
 * The rune cycle (R01A–R06B) had the same shape, asking for "01".
 *
 * So: keep the prefix. "SP3" stays "SP3", "R01A" stays "R01A" — exactly how the
 * number is printed and how sellers write it. Unprefixed numbers are untouched.
 */
export function queryNumberToken(number: string): string {
  const trimmed = number.trim();
  return /^[a-z]/i.test(trimmed) ? trimmed.toUpperCase() : trimmed.replace(/[^0-9]/g, "");
}

// Lowest legitimate single-card AU listing for a specific card. Requires the
// listing title to actually contain the card's name (rejects bundles/lots/wrong
// cards) and excludes obvious multi-card/non-English listings.
export async function searchEbayLowest(
  card: {
    name: string;
    setCode: string;
    number: string;
    total: string;
    isSignature: boolean;
    isPromo?: boolean;
    regional?: RegionalPrinting;
    metal?: MetalKind | null;
    sharesSignatureName?: boolean;
    championStamp?: boolean;
    marketplace?: string; // "EBAY_AU" (default) | "EBAY_US"
    // The card's known value in this market (cheapest tracked STORE price, cents). When
    // present, listings priced absurdly above it are dropped as mismatches — a promo,
    // signature, graded slab or sealed deck that slipped past the keyword/number checks
    // (e.g. a $1,986 "Annie" leaking onto a $10 starter card). A legit cheaper listing
    // can still win, so this never blanks a card that has a real eBay single.
    referenceCents?: number;
    // TCGplayer's US market price for the card, US cents: the same figure a shop's
    // price is held to (lib/price-sanity.ts), and the only one there is where no shop
    // in this market has the card.
    marketUsdCents?: number;
  },
  // Optional output array: if provided, filled with the top few (already
  // legit-filtered) listings for the card page's "eBay Ad" carousel — a side
  // effect of this SAME search, so the carousel costs zero extra Browse API
  // calls/quota beyond what this pass already spends for the price comparison.
  captureAdListings?: EbayResult[],
  // Diagnostic sink. When supplied, records how many listings survived each
  // filter stage (and a sample of what was dropped) so "0 results" can be
  // attributed to a specific stage instead of guessed at. See
  // scripts/diagnose-card.ts.
  funnel?: EbayFunnelStage[],
  // Optional output array for GRADED (slabbed) listings, filled from this SAME
  // search at zero extra quota.
  //
  // It is free because the graded exclusion was never an API filter — the Browse
  // request has only ever sent buyingOptions, and the exclusion is applied to the
  // items eBay already returned. So the slabs are sitting in the response we paid for
  // and were simply being discarded.
  //
  // Behaviour-neutral for prices BY CONSTRUCTION: when this is supplied the
  // identity pass keeps graded listings, then they are partitioned OUT before
  // anything price-related runs. Every downstream step — the reference-value
  // guard, the delivered() sort, pruneCheapOutliers' median, captureAdListings
  // and the returned best — sees exactly the set it would have seen with the
  // graded exclusion applied at the filter stage instead. Nothing price-shaped
  // ever observes a slab.
  captureGraded?: EbayResult[],
  // Out-param distinguishing "searched, found nothing" from "the search never
  // completed". Both return null, and a caller that deletes rows for cards it
  // searched MUST tell them apart: treating a transient 5xx as "no listing"
  // deletes a live price. Defaults to ok:true and is set false only when the
  // call genuinely did not run.
  status?: { ok: boolean }
): Promise<EbayResult | null> {
  if (status) status.ok = true;
  const token = await getToken();
  if (!token) {
    if (status) status.ok = false;
    return null;
  }

  // ── WHY THERE ARE TWO QUERIES ────────────────────────────────────────────
  // Browse ANDs every keyword, so each token is another chance to miss a real
  // listing. "Riftbound" looks like a harmless guard against noise; measured, it
  // is the single biggest false negative in this search. The two live eBay AU
  // listings for Akali, Rogue Assassin (Signature) are titled:
  //   "VEN Akali Rogue Assassin Signature Overnumbered 189/166 Foil - NM -"
  //   "Akali Rogue Assassin VEN 189*/166 Signature Overnumbered Rare Foil ..."
  // Both name the card, the set and the printing. Neither says "Riftbound" — so
  // the search returned zero, the card showed no AU price for days, and it read
  // as "no listings exist" rather than as a bug.
  //
  // Dropping the word outright is not safe either: for a card whose name is
  // ordinary English it is what keeps the result window full of Riftbound cards
  // instead of unrelated tat, and `limit` is finite. So it is a FALLBACK — the
  // broad query runs only when the strict one found nothing, which costs one
  // extra Browse call on exactly the cards that would otherwise be unpriced, and
  // nothing at all on the ones already working.
  const queries = [buildQuery(card, true), buildQuery(card, false)];
  const marketplace = card.marketplace ?? DEFAULT_MARKETPLACE;
  const params = new URLSearchParams({
    // Include the collector number so the exact card ranks into the result window —
    // otherwise expensive chase cards (e.g. overnumbered) get pushed past the limit
    // by cheap noise (keychains, bundles). For Signature prints, also add the word
    // "signature"; for promos add "promo" so the promo printing surfaces.
    // THE NUMBER IS OMITTED FOR SIGNATURE PRINTS, on purpose. Browse `q` ANDs its
    // keywords, so every token is a chance to miss a real listing. Including the
    // collector number is right for base cards (it ranks the exact printing into
    // the window ahead of cheap noise) but wrong for signatures: sellers of a
    // $3,000 chase card routinely title it "Riftbound Akali Rogue Assassin
    // Signature" with no number at all. Requiring "189" then returns literally
    // nothing — measured: eBay AU returned 0 items for this card while two real
    // listings were live on the site. A signature is unique per card per set, so
    // name + "signature" is enough to find it; identity is still enforced by the
    // filters below.
    q: queries[0],
    filter: ["buyingOptions:{FIXED_PRICE}", ...locationFilters(marketplace, !!card.regional)].join(","),
    sort: "price",
    limit: "100",
  });
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    "X-EBAY-C-MARKETPLACE-ID": marketplace,
  };
  const ctx = endUserContext(marketplace);
  if (ctx) headers["X-EBAY-C-ENDUSERCTX"] = ctx;

  if (!spend()) return null; // budget exhausted — don't make the call

  let res: Response;
  try {
    res = await fetch(`${SEARCH_URL}?${params}`, { headers });
  } catch {
    if (status) status.ok = false; // network failure — not an answer
    return null;
  }
  if (res.status === 429) {
    rateLimited = true; // daily quota hit — stop the pass
    if (status) status.ok = false;
    return null;
  }
  if (!res.ok) {
    if (status) status.ok = false; // 5xx/4xx — not an answer
    return null;
  }
  const data = await res.json();
  let items: any[] = data.itemSummaries ?? [];

  // Strict query found nothing — retry once without the game name. See the note
  // above: sellers routinely omit "Riftbound" from a chase-card title.
  if (items.length === 0 && queries[1] !== queries[0] && spend()) {
    const retry = new URLSearchParams(params);
    retry.set("q", queries[1]);
    try {
      const res2 = await fetch(`${SEARCH_URL}?${retry}`, { headers });
      if (res2.status === 429) rateLimited = true;
      else if (res2.ok) items = (await res2.json())?.itemSummaries ?? [];
    } catch {
      /* keep the empty result */
    }
  }

  // ── CRYSTAL ROSE NEEDS A SECOND, DIFFERENTLY-SHAPED QUERY ─────────────────
  // The queries above all pin the collector number, and Browse ANDs every
  // keyword — so a listing titled "Ahri, Inquisitive — Crystal Rose — Riftbound
  // Vendetta" is never RETURNED, and the treatment fallback in
  // cardIdentityStages never gets to accept it. Relaxing only the filter left
  // these cards exactly as unpriced as before; this is what makes that fix
  // reachable.
  //
  // A MERGE, not a fallback-on-empty. The two title shapes are largely disjoint —
  // store-style listings give "SP3/006" and no treatment words, collector-style
  // listings give "Crystal Rose" and no number — so whichever query runs second
  // still has to contribute. The existing retry above only fires on zero results
  // and would never run when the numbered query found something.
  //
  // Bounded cost: there are exactly six Crystal Rose cards, so this is 6 extra
  // Browse calls per market per run, against a budget in the thousands. It is
  // spend()-gated like every other call, so it can never overrun the quota.
  if (isCrystalRose(card.setCode, card.number) && !isEbayRateLimited() && spend()) {
    const alt = new URLSearchParams(params);
    alt.set("q", `${card.name} crystal rose`);
    try {
      const res3 = await fetch(`${SEARCH_URL}?${alt}`, { headers });
      if (res3.status === 429) rateLimited = true;
      else if (res3.ok) {
        const extra: any[] = (await res3.json())?.itemSummaries ?? [];
        // Dedupe on itemId (falling back to the URL) so a listing returned by
        // both queries isn't counted twice into the cheapest/median maths.
        const key = (it: any) => String(it?.itemId ?? it?.itemWebUrl ?? "");
        const seen = new Set(items.map(key));
        for (const it of extra) {
          const k = key(it);
          if (k && !seen.has(k)) {
            seen.add(k);
            items.push(it);
          }
        }
      }
    } catch {
      /* keep whatever the numbered query found */
    }
  }

  // FUNNEL INSTRUMENTATION. Every filter below is a place a real listing can
  // silently disappear, and "0 results" looks identical whether eBay returned
  // nothing or we rejected everything it returned. Without per-stage counts the
  // only way to tell them apart is to guess — which is exactly how a user ended
  // up reporting live eBay listings we swore did not exist. `funnel` records the
  // survivor count after each stage plus a sample of what each stage dropped.
  const drop = (stage: string, kept: any[], before: any[]) => {
    if (!funnel) return kept;
    const lost = before.filter((b) => !kept.includes(b));
    funnel.push({
      stage,
      kept: kept.length,
      dropped: lost.length,
      samples: lost.slice(0, 3).map((it) => String(it.title ?? "").slice(0, 90)),
    });
    return kept;
  };

  let cur: any[] = items;
  if (funnel) funnel.push({ stage: "eBay returned", kept: items.length, dropped: 0, samples: [] });
  // Identity stages come from cardIdentityStages() so every eBay pass applies
  // the identical rules — see its doc comment. Each is still recorded separately
  // in the funnel, which is what makes "0 results" attributable to a stage.
  //
  // With captureGraded, slabs are allowed THROUGH the identity pass (they are
  // genuinely this card) and removed immediately after, in their own funnel
  // stage. The stage is named either way so the diagnostic output states which
  // mode ran rather than silently reporting different numbers for the same card.
  for (const { stage, pred } of cardIdentityStages(card, { allowGraded: Boolean(captureGraded) })) {
    cur = drop(stage, cur.filter(pred), cur);
  }
  if (captureGraded) {
    const graded = cur.filter((it) => isGradedItem(it));
    captureGraded.push(...graded.filter((it) => !onlyHopesForAGrade(it)).map(mapEbayItem));
    // Partition, not a copy: from here the price pipeline sees a set with no
    // slabs in it — identical to what the graded exclusion would have produced.
    cur = drop("graded split out (price path excludes slabs)", cur.filter((it) => !graded.includes(it)), cur);
  }
  // Sanity guard: a single can legitimately cost a bit more on eBay than in a
  // store, but not 8×+. A listing that far above the card's store value (and over
  // an absolute floor so cheap-card noise isn't over-filtered) is a mismatch.
  cur = drop("local seller, postage stated", cur.filter((it) => sellerIsLocal(it, marketplace, !!card.regional) && postageStated(it)), cur);
  cur = drop(
    "not absurdly above store value",
    cur.filter((it) => {
      const ref = card.referenceCents;
      if (!ref || ref <= 0) return true; // no reference — can't judge
      const price = delivered(it);
      return !(price > ref * 8 && price > 4000);
    }),
    cur,
  );
  const chase = isChasePrinting(card);
  cur = drop(
    `not far below store value (${Math.round((chase ? LOW_GUARD_RATIO_CHASE : LOW_GUARD_RATIO) * 100)}% floor)`,
    cur.filter((it) => !tooCheapForReference(Math.round(delivered(it) * 100), card.referenceCents, chase)),
    cur,
  );
  // And the quarter rule every shop's price has to pass, on the price without postage: that is
  // the one lists, charts and "lowest price" show. A promo Jayce worth US$33 at US$2.02 plus
  // US$24.17 postage was the first price on its page. A metal prize card nobody has priced has
  // a floor of its own there: US$2.50 for the metal Kai'Sa was an ordinary card.
  const marketUsd = card.marketUsdCents ?? (card.metal ? METAL_REF_USD_CENTS : null);
  const currency = EBAY_MARKETPLACE_CURRENCY[marketplace] ?? "USD";
  cur = drop(
    "not under a quarter of TCGplayer's market price",
    cur.filter((it) => !implausiblyCheap(Math.round(parseFloat(it.price.value) * 100), currency, marketUsd, conditionInTitle(it.title ?? ""))),
    cur,
  );
  // A damaged or heavily played copy is this card's price only while nothing better is on sale.
  const sound = cur.filter((it) => alertConditionRank(conditionInTitle(it.title ?? "")) < 3);
  if (sound.length > 0) cur = drop("damaged or heavily played, with better copies on sale", sound, cur);
  const valid = cur.sort((a, b) => delivered(a) - delivered(b));

  // Final safety net for a foreign printing that slipped past the title/location
  // filters (e.g. a Chinese card with an all-English title from a non-CN seller).
  // Such listings are priced FAR below the genuine English market, so we drop the
  // cheapest listing while it's a gross outlier — under 40% of the median price —
  // and there are enough comparison listings for the median to be trustworthy. This
  // only bites on clear outliers ($40 among $100s), never on normally-priced cards.
  const best = pruneCheapOutliers(valid);

  if (captureAdListings) {
    captureAdListings.push(...valid.slice(0, 4).map(mapEbayItem));
  }

  if (!best) return null;
  return mapEbayItem(best);
}

// Keyword each sealed product type must appear as in an eBay title.
const SEALED_TYPE_KW: Record<string, RegExp> = {
  "Booster Box": /booster\s*box|booster\s*display|display\s*box/i,
  // A BARE `\bcase\b` until 2026-09-20, which is how "x1 Riftbound: Origins
  // Booster Box New & Sealed English FRESHLY FROM A CASE" — one box, at one
  // box's price — was published as the cheapest OGN Booster CASE on eBay US
  // (US$469 against a real case at ~US$1,095). Reported as "Its actually just a
  // single box, not a case". The word has to describe the PRODUCT, not appear
  // anywhere in the title: a case is a case OF something, or N boxes.
  "Booster Case": /booster\s*case|display\s*case|box\s*case|sealed\s*case|case\s*of\s*\d|\d\s*x?\s*booster\s*box/i,
  "Booster Pack": /booster\s*pack/i,
  // Two more types classifySealed() has returned for a while with no keyword —
  // the same omission the note below this table describes, found by the same
  // evidence (an OGN|Sleeved Booster row holding a plain "Origins Booster Pack"
  // listing). `!kw || kw.test(…)` means a missing type is searched with NO title
  // filter at all.
  "Sleeved Booster": /sleeved\s*booster/i,
  "Sleeved Booster (Art Set)": /sleeved\s*booster/i,
  // `vault` since 2026-09-24: bare "Radiance Vault" titles are the Vault Bundle
  // and now group under Bundle (classifySealed), so they must pass its filter.
  Bundle: /bundle|gift|\bvault\b/i,
  "T1 Signature Edition": /t1|worlds\s*champion/i,
  "T1 Player Bundle": /t1|worlds\s*champion/i,
  // Riot's 2026 drawing products (lib/riot-drawings.ts): the product's own name,
  // which a listing of a single card pulled from the box rarely carries whole.
  "K/DA Couture Collection": /couture/i,
  "Worlds 2026 Edition": /worlds\s*2026|2026\s*worlds/i,
  "Proving Grounds": /proving\s*grounds/i,
  "Promo Pack": /nexus\s*night|promo\s*pack/i,
  "Starter Set": /starter|two[-\s]?player/i,
  Tin: /\btin\b/i,
  // Two product types classifySealed() has returned for a while with NO keyword
  // here, which is not a harmless omission: the filter below is `!kw || kw.test(…)`,
  // so a type missing from this table is searched with NO title filter at all and
  // takes eBay's cheapest result for a bare "Riftbound <name>" query — exactly the
  // accessory/part-lot noise the table exists to reject. Both are Radiance's
  // headline SKUs ("Radiance Vault", "Showdown Deck - Radiance Evelynn vs
  // Seraphine"), so this would have bitten on launch week.
  Vault: /\bvault\b/i,
  "Bundle Case": /(?:vault|bundle)\s*(?:bundle\s*)?case/i,
  "Showdown Decks": /showdown\s*decks?/i,
  "Showdown Decks Display": /showdown\s*decks?/i,
};
// Accessories and non-product listings that share a sealed product's keywords — a
// "booster box PROTECTOR", "acrylic display CASE", "EMPTY box", a single art/code
// card, etc. These are the main source of absurd low "sealed" prices (a $22 Origins
// "booster box" that's really a display-box protector), so exclude them outright.
//
// Split from the language-word exclusion below (rather than one combined literal)
// so the T1 CN/KR searches can drop ONLY the language exclusion and keep every
// other guard — see SEALED_EXCLUDE_EBAY_BASE and the `language` param on
// searchEbaySealed further down.
//
// `jumbo` and `slim` (2026-09-20) are NOT accessories — they are DIFFERENT
// PRODUCTS, and they are here because two wrong-price reports landed on the same
// day naming them:
//
//   "Riftbound League Of Legends Spiritforged Jumbo Booster Box Factory Sealed"
//     eBay AU A$123.56, against a real AU market of A$215-320. Reported as
//     "Chinese version".
//   "Riftbound League of Legends TCG: Unleashed Slim Booster Box (CHN)"
//     eBay AU A$156.00, against a real AU market of A$199-280.
//
// The second is caught by FOREIGN_LANG now that it knows "CHN"; the first says
// nothing about language at all. What both DO say is that they are a Jumbo or a
// Slim box — and neither is a SKU this site tracks. Our sealed types are Booster
// Box / Display / Case / Pack / Sleeved Booster, so a listing that names itself
// a different box is not the product the search asked for, whatever language it
// is in. That is the claim being made here, and it is the one the titles
// support; nothing below asserts which market those boxes come from. Checked
// against every real sealed title in the database on the day (~200 across six
// markets): not one legitimate English listing uses either word.
const SEALED_EXCLUDE_EBAY_BASE =
  /\bsingle\b|proxy|art\s*book|concept\s*art|\bKDA-\d{3}|sleeve|playmat|\bempty\b|\bcard\b|\d+\s*\/\s*\d+|toploader|binder|protector|acrylic|magnetic|\bfits\b|storage|box\s*only|no\s*(?:cards?|packs?)|\bopened\b|\bstand\b|\bholder\b|divider|topper|spacer|\binsert\b|figure|plush|keychain|key\s*ring|sticker|lanyard|poster|wallpaper|digital|code\s*card|art\s*card|\bjumbo\b|\bslim\b|\bdelgad[ao]s?\b/i;
// "art book" / "concept art" / a KDA-### card number (2026-11-05): the first
// K/DA Couture Collection pass took a "K/DA Couture Art Book Concept Art
// Collection" (eBay SG) and "K/DA Akali Couture Collection KDA-004s-005" (a single
// card, eBay UK) as the US$150 box. The box's own cards are numbered KDA-00N.
// A listing calling itself Chinese/Japanese/Korean is (almost always) a foreign
// printing of an English product being searched for — excluded by default. The T1
// Signature Edition's CN/KR seeds are the one deliberate exception: for those two
// searches, THIS is the listing being searched for, not noise. See `language` below.
const SEALED_EXCLUDE_LANGUAGE_WORDS = /chinese|japanese|korean/i;
// The game's own name is not a "card" listing. `\\bcard\\b` exists to drop a single
// card or an art/code card titled with a box's words, but sellers very often
// spell the game out: "Riftbound League of Legends Trading Card Game Origins
// Booster Box" was thrown away for saying "Card" (2026-11-01, the AU Origins box
// with no eBay row). Only the phrase is blanked; every other word is still tested.
export function sealedExclusionText(title: string): string {
  return title.replace(/\b(?:trading\s+)?card\s+game\b/gi, " ");
}
export const SEALED_EXCLUDE_EBAY = new RegExp(
  `${SEALED_EXCLUDE_EBAY_BASE.source}|${SEALED_EXCLUDE_LANGUAGE_WORDS.source}`,
  "i",
);

// Per-type minimum plausible price (AUD cents) for an eBay sealed listing. A real
// booster box is never $22 — anything below the floor is an accessory/empty/mis-listed
// item that escaped the keyword filter. The floor is the LARGER of this absolute
// minimum and half the trusted (store/TCGplayer) reference price, so it adapts per
// product yet still bites when no reference exists (e.g. the Nexus Night seeds).
const SEALED_MIN_CENTS: Record<string, number> = {
  "Booster Box": 4000,
  "Booster Case": 12000,
  "Booster Display": 4000,
  "Proving Grounds Case": 5000,
  "Box Set": 1500,
  Bundle: 1500,
  // Riot's published English RRPs are US$360 (Signature Edition) and US$70 (Player
  // Bundle) — the highest-priced Riftbound products there have ever been, and both
  // drawing-only, so eBay will carry plenty of accessory/part-lot listings using the
  // product's name. Floors sit well under RRP (these WILL be resold under/over it and
  // the floor's job is only to reject the obviously-not-the-product listing), but far
  // above the generic 300c default that would have let a $5 promo card through.
  "T1 Signature Edition": 15000,
  "T1 Player Bundle": 3000,
  // The same idea for Riot's 2026 drawing products (US$150 and US$80 at the
  // Merch Store): a single K/DA Legend or the Yasuo promo on its own sells for
  // far less than the box, and these keep a loose card out of the box's row.
  "K/DA Couture Collection": 6000,
  "Worlds 2026 Edition": 3500,
  // The Pre-Rift Event Kit is the STORE's kit: 16 player kits plus a 24-pack display (Riot's US MSRP US$480; TCGplayer
  // US$440-1,900 for every set, universetcg EUR 605, Canadian stores CA$929-2,228). Stores and eBay sellers also call
  // one player kit or an event seat an "Event Kit" (2026-11-28, data/public/sealed-listings.json of 27 Nov: 36 of 59 rows
  // at 30-150 in their own currency, e.g. "Riftbound: Legacy Pre-Rift Event Kit" US$49.99 and "(Preorder) Legacy -
  // Pre-Rift Event Kit [LGC]" US$29.99 beside TCGplayer's US$1,199 on /sealed/lgc-pre-rift-event-kit), so the page's
  // "from" price was a player kit's. 150 in the market's own currency is under half the MSRP in every market (GBP 150 is
  // about US$190, half the MSRP US$240) and above every player kit but one (an out-of-stock A$151.51). It only refuses.
  "Pre-Rift Event Kit": 15000,
  "Pre-Rift Kit": 800,
  "Proving Grounds": 800,
  "Starter Set": 800,
  Tin: 800,
  "Champion Deck": 800,
  "Sleeved Booster (Art Set)": 800,
  "Nexus Night Pack": 200,
  "Promo Pack": 200,
  "Sleeved Booster": 200,
  "Booster Pack": 300,
  // Radiance's own SKUs. No Riot RRP has been published for either, so these are
  // deliberately LOW absolute floors whose only job is to reject the obviously-
  // not-the-product listing (an empty Vault box, a single card pulled from one).
  // The real floor is the larger of this and half the trusted store/TCGplayer
  // reference, and pre-order stores already give us that reference — see
  // sealedFloorCents() below and trustedRef in lib/sealed-import.ts.
  Vault: 2000,
  // Six Vault Bundles; the half-of-reference rule does the real work.
  "Bundle Case": 10000,
  "Showdown Decks": 800,
  "Showdown Decks Display": 4000,
};
// "Champion Deck (Fiora) Display" carries the champion's name, so it has no key
// above: a display of decks is held to the Showdown display's floor. L'Atelier
// TCG (2026-10-29) titles ONE deck "Champion Deck Display: Fiora" at C$30.12;
// under the 300c default that single deck would have priced the display.
const CHAMPION_DECK_DISPLAY = /^Champion Deck\b.*\bDisplay$/;
const CHAMPION_DECK_DISPLAY_MIN_CENTS = 4000;

// The minimum price an eBay sealed listing must clear to be trusted: the larger of the
// per-type floor and 50% of the known reference (when we have one) — a live store/
// TCGplayer price where one exists, otherwise the published MSRP (see msrp.ts and
// sealed-import.ts's trustedRef) for a product with no current stockist at all.
export function sealedFloorCents(productType: string, referenceCents?: number | null): number {
  const absolute = SEALED_MIN_CENTS[productType] ?? (CHAMPION_DECK_DISPLAY.test(productType) ? CHAMPION_DECK_DISPLAY_MIN_CENTS : 300);
  const relative = referenceCents && referenceCents > 0 ? Math.round(referenceCents * 0.5) : 0;
  return Math.max(absolute, relative);
}

// Lowest legitimate AU eBay listing for a sealed product (booster box, pack, …).
// `referenceCents` is the trusted price for this product (when known) — a live store/
// TCGplayer price, or the published MSRP when no store carries it (see trustedRef in
// sealed-import.ts) — listings priced implausibly below it (or below the per-type
// floor) are dropped as accessories / mis-listings / undisclosed foreign printings.
// A Booster Case is SIX booster boxes (every store title on 2026-11-07 says 6; 144 packs). An eBay seller wrote to MTG Compare
// (2026-11-07) that a 120-pack sleeved case was a six-box case's cheapest offer there; the same shape here would be a "Case of 4",
// "x2" cases or a sleeved display. A listing whose stated counts are none of a case's is another product. Only stated counts are
// read ("6x", "x6", "case of 6", "6 Boxes", "6-Box", "144 Packs"); a decimal ("Set 2.5") is never a count. Silence passes.
const CASE_X = /(?<![\d.])\b(\d{1,2})\s*x\b(?!\s*\d)|\bx\s*(\d{1,2})\b/g;
const CASE_NAMED = /\bcase\s+(?:of|de|da|von)\s+(\d{1,2})\b|(?<![\d.])\b(\d{1,2})\s*(?:(?:booster|sealed)\s+){0,2}(?:boxes|displays|cajas|boîtes|displays)\b|(?<![\d.])\b(\d{1,2})-(?:box|display)\b/g;
const CASE_PACKS = /\b(\d{2,3})\s*(?:x\s*)?(?:(?:sleeved|booster)\s*)*(?:packs?|boosters)\b/g;
export function wrongBoosterCaseQuantity(title: string): boolean {
  const t = title.toLowerCase();
  if (/\bsleeved\b/.test(t)) return true;
  const stated = [...t.matchAll(CASE_X), ...t.matchAll(CASE_NAMED)].map((m) => Number(m.slice(1).find((g) => g !== undefined))).filter((n) => n > 1);
  if (stated.length && !stated.includes(6)) return true;
  const packs = [...t.matchAll(CASE_PACKS)].map((m) => Number(m[1])).filter((n) => n >= 40);
  return packs.length > 0 && !packs.includes(144);
}

// THE LISTING MUST BE ONE OF THE PRODUCT (2026-11-22). The 21 Nov sealed export held eBay rows that were real Riftbound
// listings of another product, filed under the group searched for:
//   • another champion's deck: "… Set 1 Origins Jinx Champion Deck" (eBay AU) as the Lee Sin deck's cheapest. A Champion
//     Deck's type names its champion, and no keyword filtered it, so any "Riftbound … Champion Deck" passed;
//   • a deck out of its box: "BRICK ONLY … Champion Deck (Viktor)";
//   • more than one: "Nexus Night Packs bundle of 10" (eBay US, US$95) as one Nexus Night Pack and as the Unleashed Bundle,
//     "Nexus Night Kit - 47 Sealed Packs 1 Open pack" (US$249.95) as one pack, "Set of 2 … Starter Decks" as one Starter
//     Set, "Starter Set 1000 cartas" (a card lot);
//   • a slab by a smaller grader: "ARCANE BOX SET JINX - REBEL PCG 9.5".
// Each rule only refuses, and each was checked against every other title of that type in the export (none refused).
// Champion names: longest first so "Viktor"/"Vex" win before the short "Vi". Shared with classifySealed.
export const SEALED_DECK_CHAMPIONS =
  /\b(Lee[\s-]*Sin|Tryn?damere|Viktor|Victor|Rumble|Fiora|Fiona|Garen|Annie|Ashe|Lux|Master\s*Yi|Shyvana|Vayne|Jinx|Jynx|Vex|Vi)\b/i;
// A champion as shops misspell it is one champion, one deck: "Trydamere" (zatugames UK, 2026-11-25), and from the 22 Dec 2026 export "Victor"
// (EU and CA), "Jynx" (EU and US) and "(fiona)" (US), each on a page of its own or on the set's nameless deck page.
const CHAMPION_SPELLINGS: Readonly<Record<string, string>> = { trydamere: "tryndamere", victor: "viktor", jynx: "jinx", fiona: "fiora" };
export const flatName = (s: string): string => {
  const flat = s.toLowerCase().replace(/[^a-z]/g, "");
  return CHAMPION_SPELLINGS[flat] ?? flat;
};
// One unit of these is a single pack or a single deck: a stated count of more than one is another product.
const ONE_PACK_OR_DECK = /^(?:Booster Pack|Nexus Night Pack|Promo Pack|Sleeved Booster|Champion Deck(?: \([^)]+\))?|Trial Deck(?: \([^)]+\))?)$/;
// One unit of these is one item, though its title may list what is inside ("Bundle (10 boosters)").
const ONE_ITEM = /^(?:Bundle|Box Set|Starter Set|Tin|Proving Grounds(?: 2nd Edition)?|Vault)$/;
const NUM_WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10, twelve: 12 };
const countOf = (s: string) => NUM_WORDS[s.toLowerCase()] ?? Number(s);
const GROUP_OF = /\b(?:set|bundle|lot|pack|bulk|case|box)\s+of\s+(\d{1,3}|two|three|four|five|six|ten|twelve)\b/gi;
const TIMES = /(?<![\d.])\b(\d{1,3})\s*x\b(?!\s*\d)|\bx\s*(\d{1,3})\b/gi;
const PLURAL_UNITS = /(?<![\d.])\b(\d{1,3})\s+(?:sealed\s+)?(?:(?:booster|nexus\s+night|promo|champion)\s+)?(?:packs|boosters|decks)\b/gi;
const SMALL_GRADER = /\bpcg\s*\d/i;
const LOOSE_DECK = /\bbrick\s*only\b/i;
const OPENED_PACK = /\bopen\s+(?:packs?|box)\b/i;
const CARD_LOT = /\b\d{3,}\s*(?:total\s+)?(?:cards|cartas|karten|cartes|carte)\b/i;
// For a product of one set, a listing that names two sets is several products or a pick of one (22 Dec 2026): "2 Booster Boxes Vendetta &
// Origins 741 total cards" (S$92.25, opened) was the cheapest Vendetta box in Singapore, "Pre-Rift Kits Spiritforged Unleashed Vendetta" the
// Spiritforged kit in Australia.
const SET_WORDS = /\b(origins|spirit\s?forged|unleashed|vendetta|radiance|legacy|reckoning)\b/gi;
/** Does a title name two sets or more? Pure. */
export function namesSeveralSets(title: string): boolean {
  return new Set([...title.matchAll(SET_WORDS)].map((m) => flatName(m[1]))).size > 1;
}

// PART OF A PRODUCT (22 Dec 2026, every title from that day's data/public/sealed-listings.json read by eye). A deck sold without the booster
// that comes in its box ("… Champion Deck - Jinx - (No Booster Pack)", US$19.99, "(Deck Only, No Pack)", CA$13.95), the Worlds Bundle without
// its promo card ("… Limited Edition No Teemo!", US$500), and ONE of the four decks of the Proving Grounds box, sold from the box by shops and
// eBay sellers alike ("Riftbound Garen Deck Sealed Proving Grounds", CA$54.99; "Proving Grounds - Garen Deck - Sealed", GBP 21.50). Each was
// its product's cheapest price somewhere. A Proving Grounds title that names some of the four champions and nothing that means the whole box
// is one deck; one that names all four, or a box, set or four decks, is the box.
const WITHOUT_A_PART = /\bno\s+(?:booster|packs?|promo|teemo)\b|\bdecks?\s+only\b|\bwithout\s+(?:the\s+)?(?:booster|packs?|promo)\b/i;
// A CASE FOR THE BOX (23 Dec 2026): "Estuche de acrílico adecuado para League of Legends Riftbound Proving Grounds Box inglés" (eBay, EUR 35.99),
// an empty acrylic case, was the first price on Europe's Proving Grounds page. The lists above know "acrylic" in English only, and eBay's Spanish,
// Italian, German and French sites translate it; "made for <the game>" says the same thing in each language.
const CASE_FOR_IT =
  /\bacr(?:yl|[ií]lic)|\b(?:suitable|adecuad[oa]s?|apt[oa]s?|adatt[oaie]|adapt[ée]e?s?|passend|geeignet|[ck]ompatib(?:le|ile|el)s?)\s+\S{1,5}\s+(?:league\s*of\s*legends|riftbound|lol)\b/i;
const PROVING_GROUNDS_DECKS = /\b(annie|garen|lux|master\s*yi?)\b/gi;
const PROVING_GROUNDS_WHOLE = /\bbox\b|\bcoffret\b|\bstarter\s*set\b|\b(?:4|four)\s+(?:champion\s+)?(?:boards|decks|starter)\b/i;

/** Why a title names only a part of a sealed product, or a product without one of its parts, or null when nothing in it says so. Shops and
 *  eBay. Pure; refuses only. */
export function partOfSealedProduct(title: string): string | null {
  if (WITHOUT_A_PART.test(title)) return "incomplete";
  if (CASE_FOR_IT.test(title)) return "a case for it";
  if (/proving\s*grounds/i.test(title) && !PROVING_GROUNDS_WHOLE.test(title)) {
    const named = new Set([...title.matchAll(PROVING_GROUNDS_DECKS)].map((m) => flatName(m[1])));
    if (named.size > 0 && named.size < 4) return "one deck of the box";
  }
  return null;
}

// Same export: a box opened on a stream for its buyer ("[LIVE] [Rip&Ship] … Booster Box VENDETTA", EUR 120; "… SELLADO EN VIVO", EUR 119.90),
// a set of oversized battlefield cards on the Proving Grounds page (EUR 30), a 48-pack Nexus Night kit as one pack (EUR 429.90), and the T1
// Player Bundle as the Worlds 2025 Bundle (EUR 156).
const OPENED_LIVE = /\[\s*live\s*\]|\brip\s*(?:&|and|n)\s*ship\b|\ben\s+vivo\b|\blive\s+(?:opening|rip|break)\b/i;
const OVERSIZED = /\bover\s*-?\s*sized?\b/i;
const PACK_KIT = /\bkit\b|\bbox\b/i;
const T1_PRODUCT = /\bt1\b|\bworlds\s*champion\b/i;

/** Why an eBay title is not ONE of `productType` (of the set `setCode`, when it has one), or null when nothing in it says so. Pure; refuses only. */
export function wrongSealedEbayProduct(title: string, productType: string, setCode?: string | null): string | null {
  const t = title ?? "";
  if (SMALL_GRADER.test(t)) return "graded";
  if (LOOSE_DECK.test(t)) return "brick only";
  if (OPENED_PACK.test(t) || OPENED_LIVE.test(t)) return "opened";
  if (CARD_LOT.test(t)) return "card lot";
  if (OVERSIZED.test(t)) return "oversized cards";
  const part = partOfSealedProduct(t);
  if (part) return part;
  if (productType === "Nexus Night Pack" && PACK_KIT.test(t)) return "a kit of packs";
  if (productType === "Bundle" && T1_PRODUCT.test(t)) return "the T1 collection";
  if (setCode && namesSeveralSets(t)) return "several sets";
  const champ = productType.match(/^(?:Champion|Trial) Deck \(([^)]+)\)(?: Display)?$/)?.[1];
  // Only a real champion: TCGplayer-derived groups such as "Champion Deck (Set 1)" or "(Eng)" name none, and keep eBay.
  if (champ && new RegExp(`^(?:${SEALED_DECK_CHAMPIONS.source})$`, "i").test(champ)) {
    const target = flatName(champ);
    const named = new Set([...t.matchAll(new RegExp(SEALED_DECK_CHAMPIONS.source, "gi"))].map((m) => flatName(m[1])));
    const says = named.has(target) || new RegExp(`\\b${champ.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s*")}\\b`, "i").test(t);
    if (!says) return "another champion";
    if ([...named].some((n) => n !== target)) return "another champion";
  }
  // A set's generic Champion Deck group (store titles that name no champion: "Origins Champion Deck") is searched as
  // "Riftbound Origins Champion Deck", and eBay answered with one champion's deck ("… Origins Jinx Champion Deck",
  // "Unleashed Champion Deck (Vi)"): 16 such rows on 5 sets' generic pages in the 22 Nov export, each a product the
  // champion's own group already prices. A deck display ("Champion Deck Display: Zed vs.") is not one deck either.
  if (productType === "Champion Deck") {
    if (SEALED_DECK_CHAMPIONS.test(t)) return "a champion's own deck";
    if (/\bdisplay\b/i.test(t)) return "a display";
  }
  // OGN|Box Set (Fire and Dice's "Arcane Box Set - Origins: Promos") took two eBay booster boxes (EUR 449, GBP 208.70):
  // a title that says booster box or display and never "box set" is the set's booster box.
  if (productType === "Box Set" && /booster\s*(?:box|display)|display\s*box/i.test(t) && !/box\s*set/i.test(t)) return "a booster box";
  const single = ONE_PACK_OR_DECK.test(productType);
  if (single || ONE_ITEM.test(productType)) {
    const counts = [...t.matchAll(GROUP_OF)].map((m) => countOf(m[1]));
    if (single) {
      counts.push(...[...t.matchAll(TIMES)].map((m) => Number(m[1] ?? m[2])));
      counts.push(...[...t.matchAll(PLURAL_UNITS)].map((m) => Number(m[1])));
    }
    if (counts.some((n) => n > 1)) return "more than one";
  }
  return null;
}

export async function searchEbaySealed(
  name: string,
  productType: string,
  setCode: string | null,
  referenceCents?: number | null,
  // Which eBay marketplace to search. Defaults to AU only so existing callers
  // keep their behaviour; the sealed importer now passes one per market.
  // Prices come back in THAT marketplace's currency, which is what makes the
  // resulting row storable against a market — SealedListing has no currency
  // column, so the country IS the currency.
  marketplace: string = DEFAULT_MARKETPLACE,
  // Set ONLY by the T1 Signature Edition's Chinese/Korean seeds (see T1_SEEDS in
  // sealed-import.ts). Every other caller omits this and keeps the default
  // "reject anything foreign-looking" behaviour below — it exists because that
  // default behaviour, correct for every other sealed product, would reject the
  // CN/KR editions themselves: SEALED_EXCLUDE_EBAY normally drops any title
  // containing "chinese"/"japanese"/"korean", and isForeignListing() drops any
  // CJK title or mainland-China seller location. For these two searches that is
  // the listing being searched for, not noise, so both are swapped for the
  // opposite check — REQUIRE the language signal instead of excluding it.
  language?: "CN" | "KR",
): Promise<EbayResult | null> {
  const token = await getToken();
  if (!token) return null;
  const kw = SEALED_TYPE_KW[productType];

  // THE FLOOR GOES INTO THE QUERY (2026-11-01, owner: "eBay should have a price
  // row here, there are tons of Origins boxes on eBay"). The search is sorted
  // cheapest first and reads 50 results (200 since 2026-12-17), and the floor below was applied only
  // AFTER them: for a product with a big cheap halo (Origins: packs, singles and
  // accessories that all say "Origins Booster Box") the 50 cheapest were all under
  // the floor, so no market ever got an Origins box row while dozens of real boxes
  // sat on the next pages. Asking eBay for item prices at or above the same floor
  // makes those 50 the cheapest PLAUSIBLE listings. The post-filter stays.
  const floor = sealedFloorCents(productType, referenceCents);
  const currency = EBAY_MARKETPLACE_CURRENCY[marketplace];
  const params = new URLSearchParams({
    q: `Riftbound ${name}`,
    filter: [
      "buyingOptions:{FIXED_PRICE}",
      ...locationFilters(marketplace, !!language),
      ...(currency && floor > 0 ? [`price:[${(floor / 100).toFixed(2)}]`, `priceCurrency:${currency}`] : []),
    ].join(","),
    sort: "price",
    // 200 results, Browse's ceiling, not 50 (2026-12-17, "double eBay clicks"): still ONE call. Radiance's US reference is
    // US$84.95, so the floor is US$42.48, and the 50 cheapest US listings above it were all packs, singles and accessories
    // that the filters below rightly refuse: no US eBay row on a box 75 US stores sell, while 100+ real US-seller boxes sat
    // at US$100-150 on the next pages (same for Legacy's box and other cheap-halo products). A wider window changes no
    // filter: every listing still has to pass every check below.
    limit: String(EBAY_MAX_LIMIT),
  });
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    "X-EBAY-C-MARKETPLACE-ID": marketplace,
  };
  const ctx = endUserContext(marketplace);
  if (ctx) headers["X-EBAY-C-ENDUSERCTX"] = ctx;

  if (!spend()) return null; // budget exhausted — don't make the call

  let res: Response;
  try {
    res = await fetch(`${SEARCH_URL}?${params}`, { headers });
  } catch {
    return null;
  }
  if (res.status === 429) {
    rateLimited = true;
    return null;
  }
  if (!res.ok) return null;
  const data = await res.json();
  const items: any[] = data.itemSummaries ?? [];

  const setName = setCode ? (SET_NAMES[setCode] ?? setCode) : null;
  const valid = items
    .filter((it) => it?.price?.value)
    .filter((it) => sellerIsLocal(it, marketplace, !!language) && postageStated(it))
    // "Riftbound" is required in every other search, but a CN/KR reseller's title
    // very often keeps the Latin-script team name ("T1") while dropping or
    // translating the English game name — so a language search also accepts a
    // bare "T1", still narrow (T1 is the whole reason this product is findable
    // at all) and still backstopped by the language/keyword/floor filters below.
    .filter((it) => (language ? /riftbound|\bt1\b/i : /riftbound/i).test(it.title ?? ""))
    .filter((it) => !kw || kw.test(it.title ?? ""))
    .filter((it) => !setName || new RegExp(setName.replace(/\s+/g, "\\s*"), "i").test(it.title ?? "") || !setCode)
    // Every OTHER exclusion in SEALED_EXCLUDE_EBAY_BASE still applies for a
    // language search (proxy/sleeve/empty/accessory/…) — only the language-word
    // branch is dropped, since that's exactly what CN/KR are searching for.
    .filter((it) => !(language ? SEALED_EXCLUDE_EBAY_BASE : SEALED_EXCLUDE_EBAY).test(sealedExclusionText(it.title ?? "")))
    // A graded slab is a single card in a case, never the sealed product (2026-11-20: a PSA 9 Teemo at US$1,264.95 on
    // the Origins Nexus Night Pack page, a PSA 10 Poro on the Secret Garden Box's). A language search drops it too.
    .filter((it) => !isGradedListing(it.title ?? ""))
    .filter((it) => (language ? LANGUAGE_SIGNAL[language].test(it.title ?? "") : !isForeignListing(it)))
    // Price-sanity: drop anything below the per-type / reference floor (the $22
    // "booster box" accessory class).
    .filter((it) => Math.round(parseFloat(it.price.value) * 100) >= floor)
    // A case of another quantity (a "Case of 4", two cases, a sleeved display) is not the six-box case.
    .filter((it) => productType !== "Booster Case" || !wrongBoosterCaseQuantity(it.title ?? ""))
    // Another champion's deck, a loose deck, a lot or a bundle of several, an opened pack, a small grader's slab.
    .filter((it) => !wrongSealedEbayProduct(it.title ?? "", productType, setCode))
    .sort((a, b) => delivered(a) - delivered(b));

  // Secondary net for a low outlier that cleared the floor (e.g. a mis-listed item in
  // a thin result set): drop the cheapest while it's a gross outlier vs the median.
  const best = pruneCheapOutliers(valid);
  if (!best) return null;
  return {
    priceCents: Math.round(parseFloat(best.price.value) * 100),
    shippingCents: shippingFromItem(best),
    url: ebayAffiliateUrl(best.itemAffiliateWebUrl ?? best.itemWebUrl),
    title: best.title,
    condition: best.condition,
    imageUrl: best.image?.imageUrl ?? best.thumbnailImages?.[0]?.imageUrl ?? null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// AUCTIONS (the /auctions board). Every search above this line sends
// `buyingOptions:{FIXED_PRICE}`, so auctions have never been in any response
// this file has paid for — they are not scavengeable the way graded slabs were
// (see captureGraded), and need their own call with the opposite filter.
//
// WHAT MAKES THIS CHEAP, given that a per-card auction pass was deleted on
// 2026-08-20 for costing ~960 Browse calls/day: it is not per-card. Nothing
// here names a card. One call asks for "live Riftbound auctions, soonest
// first" and gets up to `limit` of them — Browse's documented maximum is 200 —
// so the entire auction pool of a marketplace fits in one or two calls instead
// of one call per printing. See the header on EbayAuctionListing in
// prisma/schema.prisma for why the two shapes are not comparable, and
// AUCTION_PAGE_CAP in lib/ebay-auctions.ts for the arithmetic.
//
// Parameters verified against eBay's own Browse API OpenAPI spec (Baseline
// v1.20.4) rather than assumed, because a silently-wrong sort or filter name
// here returns a plausible-looking page of the wrong listings:
//   • sort=endingSoonest  — "Returned items are sorted based on the date/time
//     on which their listing is scheduled to end."
//   • filter=buyingOptions:{AUCTION}  — auctions are NOT returned by default.
//   • limit max 200; offset must be 0 or a multiple of limit.
//   • currentBidPrice {value,currency}, bidCount, itemEndDate (UTC
//     yyyy-MM-ddThh:mm:ss.sssZ) are all "returned for auction items" only.
// ─────────────────────────────────────────────────────────────────────────────

/** Browse's documented ceiling for `limit` on item_summary/search. */
export const EBAY_MAX_LIMIT = 200;

// Things that are never a Riftbound collectible, even at auction.
//
// DELIBERATELY NOT `NOT_A_SINGLE`: that list exists to protect the PRICE table,
// where a lot, a booster box or a sealed deck is the wrong product to quote for
// a single card. On an auctions board they are the opposite of noise — a sealed
// Origins box or a bulk lot going to the wire is exactly the kind of auction
// someone opens this page to find. Only genuinely-not-the-hobby items and
// counterfeits are dropped here.
// Exported for tests/ebay-auctions.test.ts, which asserts on real titles rather
// than on this pattern's source — same reason GRADED_SLAB and LANGUAGE_SIGNAL
// are exported. Grepping the source cannot tell "box" (a booster box, wanted)
// from "deck box" (an empty accessory, not wanted); running it against titles
// can.
export const AUCTION_JUNK =
  /\b(proxy|proxies|orica|custom made|fan made|fan-made|replica|fake|counterfeit|reprint set|keychain|key ?ring|keyring|sticker|plush|poster|magnet|lanyard|pin badge|sleeves?|toploader|top ?loader|binder|playmat|deck ?box|funko|digital code|code card|download)\b/i;

export interface EbayAuctionResult {
  itemId: string;
  title: string;
  url: string;
  imageUrl: string | null;
  /** The live high bid (or the opening price when there are no bids yet). */
  currentBidCents: number;
  /** The marketplace's own currency — never converted at import time. */
  currency: string;
  bidCount: number;
  endsAt: Date;
  /** Set only when the auction also carries a Buy It Now. */
  buyItNowCents: number | null;
  condition: string | null;
  /** From parseGrade on the title — grader with a null grade means "graded, to
   *  an unstated number", which the board shows as such rather than guessing. */
  grader: string | null;
  grade: number | null;
}

/**
 * A timestamp in the exact shape eBay's filter reference uses —
 * `2018-11-14T07:47:48Z`, no milliseconds.
 *
 * toISOString() emits `.000Z`, which the documented examples never show. Rather
 * than find out whether the parser tolerates it on a filter whose failure mode
 * is "silently returns everything", this trims to the documented form.
 */
function ebayInstant(ms: number): string {
  return `${new Date(ms).toISOString().slice(0, 19)}Z`;
}

function centsOf(amount: any): number | null {
  const v = amount?.value;
  if (v == null) return null;
  const n = parseFloat(v);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

/**
 * One page of live Riftbound auctions on one marketplace, soonest-ending first.
 *
 * Returns `ok: false` for anything that is not an answer (no token, budget
 * spent, network error, 429, 5xx) so the caller can tell "this market has no
 * auctions" from "we never got to ask" — the same distinction searchEbayLowest's
 * `status` out-param exists for, and the reason the importer never deletes rows
 * on a failed sweep.
 */
export async function searchEbayAuctions(opts: {
  marketplace: string;
  /** Keyword query. One word on purpose — Browse ANDs keywords, and every extra
   *  token drops real auctions (the same false-negative measured in
   *  searchEbayLowest's two-query note). */
  query?: string;
  offset?: number;
  limit?: number;
  /** Only lots scheduled to end within this many hours from now. */
  endsWithinHours?: number;
  /** Minimum price, in `currency`'s cents. Requires `currency` — eBay's price
   *  filter is invalid without priceCurrency alongside it. For an auction the
   *  filtered `price` is the CURRENT BID, so this asks "already at or above",
   *  not "will sell for at least". */
  minPriceCents?: number;
  /** ISO 4217 code for minPriceCents. Must be the marketplace's own currency —
   *  the caller converts (see usdCentsToCountry in lib/fx.ts). */
  currency?: string;
}): Promise<{ items: EbayAuctionResult[]; ok: boolean }> {
  const token = await getToken();
  if (!token) return { items: [], ok: false };

  const limit = Math.min(opts.limit ?? EBAY_MAX_LIMIT, EBAY_MAX_LIMIT);
  const now = Date.now();

  // Filter syntax verified against eBay's Buy API field-filters reference, not
  // recalled — each of these three fails differently and quietly when wrong:
  //   • buyingOptions:{AUCTION}          auctions are not returned without it
  //   • itemEndDate:[from..to]           "only items scheduled to end within
  //                                       the specified date-time range"
  //   • price:[N] + priceCurrency:XXX    "[N]" alone means AT OR ABOVE N, and
  //                                       the reference states the price filter
  //                                       "must be used with the priceCurrency
  //                                       filter" — omitting it is an error,
  //                                       not a default.
  // Values are comma-separated in one `filter` parameter. URLSearchParams
  // percent-encodes them, which is what the reference asks for.
  const filters = ["buyingOptions:{AUCTION}"];
  // Sellers who deliver to (and, on the single-country sites, are in) the market (visitor feedback, 2026-10-31).
  filters.push(...locationFilters(opts.marketplace));
  if (opts.endsWithinHours != null) {
    // Both bounds given explicitly. The reference documents the two-bound form
    // and an open-ended one; spelling out `now` costs nothing and says exactly
    // what is meant — lots closing between this instant and the horizon.
    filters.push(`itemEndDate:[${ebayInstant(now)}..${ebayInstant(now + opts.endsWithinHours * 3600_000)}]`);
  }
  if (opts.minPriceCents != null && opts.currency) {
    // Whole units, not cents: the reference's own examples are `price:[10]`.
    filters.push(`price:[${(opts.minPriceCents / 100).toFixed(2)}]`);
    filters.push(`priceCurrency:${opts.currency}`);
  }

  const params = new URLSearchParams({
    q: opts.query ?? "Riftbound",
    filter: filters.join(","),
    sort: "endingSoonest",
    limit: String(limit),
    offset: String(opts.offset ?? 0),
  });
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    "X-EBAY-C-MARKETPLACE-ID": opts.marketplace,
  };
  const ctx = endUserContext(opts.marketplace);
  if (ctx) headers["X-EBAY-C-ENDUSERCTX"] = ctx;

  if (!spend()) return { items: [], ok: false }; // budget exhausted — don't call

  let res: Response;
  try {
    res = await fetch(`${SEARCH_URL}?${params}`, { headers });
  } catch {
    return { items: [], ok: false };
  }
  if (res.status === 429) {
    rateLimited = true;
    return { items: [], ok: false };
  }
  if (!res.ok) return { items: [], ok: false };

  const data = await res.json();
  const raw: any[] = data.itemSummaries ?? [];

  // The horizon, re-checked locally as well as sent to eBay. Not belt-and-braces
  // for its own sake: `itemEndDate` is the one filter here whose failure mode is
  // "returns everything", and a board whose whole promise is "closing within
  // N hours" must not quietly become a board of everything if a filter name
  // drifts. Deliberately NOT done for price — re-comparing money would mean
  // re-deriving the currency locally, and getting THAT wrong is a worse bug than
  // the one it guards against.
  const horizon = opts.endsWithinHours != null ? now + opts.endsWithinHours * 3600_000 : null;

  const items: EbayAuctionResult[] = [];
  for (const it of raw) {
    const title: string = it?.title ?? "";
    if (!it?.itemId || !title) continue;
    // `q` is keyword-matched rather than title-only, so require the game name in
    // the title — the same precision guard searchEbaySealed uses. An auction that
    // omits it would not have come back from this query anyway; what this drops
    // is the description-matched noise that did.
    if (!/riftbound/i.test(title)) continue;
    if (AUCTION_JUNK.test(title)) continue;
    if (isForeignListing(it)) continue;

    // currentBidPrice is the auction-specific field; `price` carries the same
    // amount for an auction and is the fallback if eBay omits the former.
    const bid = centsOf(it.currentBidPrice) ?? centsOf(it.price);
    if (bid == null) continue;
    const currency: string | null = it.currentBidPrice?.currency ?? it.price?.currency ?? null;
    if (!currency) continue;

    // No end date means no countdown, and a countdown is the entire product
    // here — skip rather than render a lot whose clock we cannot show. Already-
    // ended lots are dropped too: endingSoonest puts them first if eBay is mid-
    // close, and a board led by dead auctions is worse than a shorter board.
    const endsAt = it.itemEndDate ? new Date(it.itemEndDate) : null;
    if (!endsAt || Number.isNaN(endsAt.getTime()) || endsAt.getTime() <= now) continue;
    if (horizon != null && endsAt.getTime() > horizon) continue;

    const options: string[] = Array.isArray(it.buyingOptions) ? it.buyingOptions : [];
    if (!options.includes("AUCTION")) continue; // belt-and-braces against a filter change

    const { grader, grade } = parseGrade(title);
    items.push({
      itemId: String(it.itemId),
      title,
      url: ebayAffiliateUrl(it.itemAffiliateWebUrl ?? it.itemWebUrl),
      imageUrl: it.image?.imageUrl ?? it.thumbnailImages?.[0]?.imageUrl ?? null,
      currentBidCents: bid,
      currency,
      bidCount: Number.isFinite(it.bidCount) ? Number(it.bidCount) : 0,
      endsAt,
      buyItNowCents: options.includes("FIXED_PRICE") ? centsOf(it.price) : null,
      condition: it.condition ?? null,
      grader,
      grade,
    });
  }
  return { items, ok: true };
}

const ITEM_URL = "https://api.ebay.com/buy/browse/v1/item";

/**
 * One listing by its legacy id (Browse getItem), for the member-featured check
 * (lib/featured/check.ts). Budgeted like every other call here: run it after
 * primeEbayBudget. `item` is eBay's JSON, null when eBay no longer lists it
 * (404); ok:false means no answer (budget, 429, network) and changes nothing.
 */
export async function getEbayItem(itemId: string, marketplace: string): Promise<{ ok: boolean; item: any | null }> {
  if (!/^\d{9,15}$/.test(itemId)) return { ok: false, item: null };
  const token = await getToken();
  if (!token) return { ok: false, item: null };
  if (!spend()) return { ok: false, item: null };
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, "X-EBAY-C-MARKETPLACE-ID": marketplace };
  let res: Response;
  try {
    res = await fetch(`${ITEM_URL}/${encodeURIComponent(`v1|${itemId}|0`)}`, { headers });
  } catch {
    return { ok: false, item: null };
  }
  if (res.status === 429) {
    rateLimited = true;
    return { ok: false, item: null };
  }
  if (res.status === 404) return { ok: true, item: null };
  if (!res.ok) return { ok: false, item: null };
  return { ok: true, item: await res.json() };
}
