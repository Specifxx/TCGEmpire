// TCGplayer as a US price source.
//
// TCGplayer is the dominant US marketplace, so its prices belong in the US (and a
// GBP-converted UK reference) comparison.
//
// TWO NUMBERS PER CARD, SINCE 2026-09-23. The US comparison row ("tcgplayer") is
// the CHEAPEST IN-STOCK ENGLISH NEAR-MINT LISTING of the matching printing, with
// that listing's real shipping — a price a buyer can actually pay, like every
// store row beside it. The MARKET PRICE — TCGplayer's own English fair-market
// aggregate — is written separately under TCGPLAYER_MARKET_RETAILER for the
// consumers that want a stable value rather than one seller's ask (the eBay value
// floor, the Deal Finder's TCGplayer benchmark, Box EV, the overseas reference
// block), and the converted UK/SG/AU/CA reference rows stay on market too.
//
// WHY THIS USED TO BE MARKET-ONLY, and why that no longer holds. The lowest
// listing was once frequently a foreign-language (Simplified Chinese) copy that a
// seller listed under the English product, and the unfiltered search preview
// tagged every listing with the product LINE's language — so that cheap Chinese
// listing leaked in as our "cheapest" (the Dazzling Aurora bug), and market price
// was adopted to sidestep it. The real fix came later: searchBody() now asks
// TCGplayer to filter the listing preview itself (`listingSearch` language:
// ["English"]), so the preview is English-only at the source. Re-checked against
// live data on 2026-09-23: the largest gaps below market were all bulk commons
// at pennies from high-volume English sellers, not mislabelled imports.
//
// We still drop obviously foreign products and, when an English + Chinese print
// share a collector number, keep the one with the higher market price (the
// English print).
//
// Data comes from TCGplayer's public search API (the same endpoint the website
// uses). Products are matched to our cards by collector number + set, reusing
// the importer's exact numKey/setFromTotal logic so a Signature/alt-art print is
// never collapsed onto its base card.
import { metalKindOf } from "@/lib/metal-cards";
import { regionalPrinting } from "@/lib/regional-printings";
import { prisma } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { TCGPLAYER_AU_RETAILER,
  TCGPLAYER_CA_RETAILER, TCGPLAYER_EU_RETAILER, TCGPLAYER_MARKET_RETAILER, TCGPLAYER_SG_RETAILER, TCGPLAYER_UK_RETAILER } from "@/lib/constants";
import { USD_TO } from "@/lib/fx";
import { isForeignLanguageTitle } from "@/lib/scrape-http";

const SEARCH_URL = "https://mp-search-api.tcgplayer.com/v1/search/request?q=&isList=false";
const PRODUCT_LINE = "riftbound-league-of-legends-trading-card-game";
const PAGE_SIZE = 50;

// Mirror of price-import.ts numKey: strip leading zeros, lowercase any letter
// suffix, and mark a Signature print ("*") with a trailing "s" so 223*/221 and
// 223/221 stay distinct. Exported so scripts share ONE implementation — private
// copies in scripts/ silently drifted (that's how VEN went missing from the
// script's setFromTotal and Vendetta variants stopped being created).
export function numKey(seg: string): string {
  const m = seg.match(/^0*(\d+)([a-z]*)/i);
  const base = m ? m[1] + m[2].toLowerCase() : seg.toLowerCase();
  return seg.includes("*") ? `${base}s` : base;
}

// Set code from the "/NNN" denominator (authoritative, prevents cross-set bleed).
export function setFromTotal(total?: string): string | null {
  switch (parseInt(total ?? "", 10)) {
    case 298: return "OGN";
    case 221: return "SFD";
    case 219: return "UNL";
    case 24: return "OGS";
    case 166: return "VEN";
    // Radiance — see the twin switch in lib/price-import.ts. This claimed 114 AND
    // 180 while no Radiance card had been seen; the Neeko spoiler is printed
    // "167/167", so both guesses are pruned and the printed number stands.
    // isSetlessNumber() is built on this function, so without an entry here every
    // Radiance collector number reads as "setless".
    case 167: return "RAD";
    // Legacy: every card shown so far is printed x/239, Wanderer's Seal as 239/239 (2026-12-22).
    case 239: return "LGC";
    default: return null;
  }
}

// Set code from a TCGplayer setName — the ONLY set signal for printings whose
// collector number doesn't carry a "/NNN" denominator. That's the whole rune
// cycle from SFD onward: they're numbered "R01".."R06" (plus "a"/"b" Showcase
// variants like "R04a"/"R06b") with no set in the number, and the same R-number
// is reused by every set, so the number alone is ambiguous and name alone is too
// ("Mind Rune" exists in every set). setName disambiguates both.
export function setCodeFromSetName(setName?: string): string | null {
  const s = (setName ?? "").toLowerCase();
  if (/proving\s*grounds/.test(s)) return "OGS";
  if (/spiritforged|spirit\s*forged/.test(s)) return "SFD";
  if (/unleashed/.test(s)) return "UNL";
  if (/vendetta/.test(s)) return "VEN";
  // Pokémon's "Astral Radiance" reaches this function too (the sealed importer
  // shares it), and it must never be typed as Riftbound's Radiance — see
  // FOREIGN_RADIANCE in lib/sealed-import.ts, which drops those titles outright.
  // Excluded here as well so the set signal is wrong in neither layer.
  if (/radiance/.test(s) && !/astral/.test(s)) return "RAD";
  // Legacy (2026-10-25). Safe as a bare word here, unlike in a store title:
  // this reads TCGplayer's setName inside the Riftbound product line only
  // (fetchTcgplayerSealed / fetchTcgplayerProducts), where "Legacy" is the set.
  if (/\blegacy\b/.test(s)) return "LGC";
  // The Reckoning (Set 7, 2026-11-05), the same way: inside the Riftbound
  // product line "Reckoning" can only be the set.
  if (/\breckoning\b/.test(s)) return "REC";
  if (/origins/.test(s)) return "OGN";
  return null;
}

// True for a collector number that carries no set information of its own — i.e.
// anything without a "/NNN" denominator we recognise ("R04a", "NN1", "WB25").
// These can only be placed with an external set signal (see setCodeFromSetName).
export function isSetlessNumber(collectorNumber: string): boolean {
  const total = collectorNumber.split("/")[1];
  return setFromTotal(total) == null;
}

// A single marketplace listing from the search response's per-product preview.
export type TcgListing = {
  price: number; // item price (excludes shipping)
  languageId: number; // 1 = English
  quantity: number;
  condition?: string;
  // "Normal" | "Foil". One PRODUCT's preview can mix printings. (Scuttle Crab,
  // cited for this on 2026-09-23 as a non-foil product listing only foils, is a
  // Rare: foil is its only printing. See wantedPrinting.)
  printing?: string;
  // The listing's own shipping in USD, as TCGplayer quotes it for a US buyer.
  shippingPrice?: number;
  // "standard" | "custom". A CUSTOM listing is a seller's own photo listing,
  // titled and described by the seller, and the field TCGplayer filters
  // language on is NOT what it holds: sampled live 2026-11-07, 212 of the 213
  // Riftbound singles whose cheapest "English" listing was custom were Chinese
  // copies titled "CHINESE - Last Rites" and the like (the Last Rites, SFD
  // 150/221 wrong-price report: US$23 Chinese listing quoted, cheapest real
  // English copy US$32.80). Never quoted; see isQuotableListing.
  listingType?: string;
};

/**
 * Whether a preview listing may be quoted at all: a standard listing. The
 * search already asks for standard listings only (searchBody), so this is the
 * second lock, for an API that ignores or renames the filter. A listing with
 * no listingType (older payloads, fixtures) is accepted.
 */
export function isQuotableListing(l: Pick<TcgListing, "listingType">): boolean {
  return (l.listingType ?? "standard").toLowerCase() !== "custom";
}

export type TcgProduct = {
  productId: number;
  productName: string;
  productUrlName: string;
  setUrlName: string;
  productLineUrlName: string;
  setName: string;
  marketPrice: number | null;
  lowestPrice: number | null;
  foilOnly: boolean;
  sealed: boolean;
  // rarityDbName: TCGplayer's rarity ("Common" … "Showcase", "Promo", "None").
  customAttributes?: { number?: string; rarityDbName?: string };
  listings?: TcgListing[];
};

// The cheapest in-stock ENGLISH Near-Mint listing in the search preview, or null if
// none. Listings come back cheapest-first, and the preview is already English-only
// (see searchBody), so this is the actual lowest price a buyer pays for a clean
// English copy — far better than the all-language lowest (Chinese etc.) and more
// useful than the algorithmic market price. Near-Mint keeps it comparable + honest
// (our TCGplayer rows are labelled NM).
export function englishNmLowest(p: TcgProduct): number | null {
  const ls = (p.listings ?? []).filter(
    (l) => l.languageId === 1 && isQuotableListing(l) && (l.quantity ?? 0) > 0 && /near mint/i.test(l.condition ?? "")
  );
  return ls.length ? Math.min(...ls.map((l) => l.price)) : null;
}

// The listing the US comparison row quotes: the cheapest in-stock ENGLISH
// NEAR-MINT copy OF THE MATCHING PRINTING, or null when the preview has none.
//
// Printing matters because one TCGplayer product can list both printings, and
// its preview is sorted by price across them — so an unfiltered minimum can
// price a regular card at a foil copy (or the reverse). The listing has to be
// the printing the product IS: see wantedPrinting below.
// A listing with no `printing` field is accepted rather than dropped, so an API
// change that omits it degrades to the old behaviour instead of blanking rows.
/**
 * The cheapest in-stock ENGLISH listing of a SEALED product (condition
 * "Unopened", so no Near Mint filter), or null. Sealed products carry no
 * printing, so there is nothing to match there either. Used by the sealed
 * importer for the same reason cheapestEnglishNm() prices singles: the
 * comparison is "what would I pay", and TCGplayer's market price answers a
 * different question — for an unreleased set it is a few early presale sales,
 * and a product with none (a Sleeved Booster, a Vault Bundle Case) had no row
 * at all. See DECISIONS.md, 2026-09-24.
 */
export function cheapestEnglishSealed(p: TcgProduct): TcgListing | null {
  const ls = (p.listings ?? []).filter((l) => l.languageId === 1 && isQuotableListing(l) && (l.quantity ?? 0) > 0 && l.price > 0);
  if (!ls.length) return null;
  return ls.reduce((a, b) => (b.price < a.price ? b : a));
}

// Riftbound prints every Rare, Epic and Showcase foil, and TCGplayer marks NO
// Riftbound product `foilOnly` (probed live 2026-10-26: 0 of 1,840). Taking the
// printing from `foilOnly` alone therefore wanted a "Normal" listing of every
// foil card, found none, and quoted market price for all ~880 of them from
// 2026-09-23 to 2026-10-26 — the Kayn, Unleashed signature report (market
// $332.50, cheapest English NM listing $500). Their previews were 97% Foil; the
// few "Normal" listings are sellers' mislabels and are not quoted.
const FOIL_RARITIES = new Set(["rare", "epic", "showcase"]);
const NORMAL_RARITIES = new Set(["common", "uncommon"]);

/**
 * Which printing a product's listings must be to be quoted. Commons and
 * uncommons are normal (their foils are a separate finish). A product of any
 * other rarity (Promo, unknown) is quoted only when every English listing in
 * its preview agrees on one printing; mixed, it stays "normal", as before.
 */
export function wantedPrinting(p: TcgProduct): "foil" | "normal" {
  if (p.foilOnly) return "foil";
  const rarity = (p.customAttributes?.rarityDbName ?? "").toLowerCase();
  if (FOIL_RARITIES.has(rarity)) return "foil";
  if (NORMAL_RARITIES.has(rarity)) return "normal";
  const printings = new Set(
    (p.listings ?? []).filter((l) => l.languageId === 1 && isQuotableListing(l) && l.printing != null).map((l) => l.printing!.toLowerCase()),
  );
  return printings.size === 1 && printings.has("foil") ? "foil" : "normal";
}

export function cheapestEnglishNm(p: TcgProduct): TcgListing | null {
  const want = wantedPrinting(p);
  const ls = (p.listings ?? []).filter(
    (l) =>
      l.languageId === 1 &&
      isQuotableListing(l) &&
      (l.quantity ?? 0) > 0 &&
      /near mint/i.test(l.condition ?? "") &&
      (l.printing == null || l.printing.toLowerCase() === want),
  );
  if (!ls.length) return null;
  return ls.reduce((a, b) => (b.price < a.price ? b : a));
}

// Lowest English listing of ANY condition — used only when the preview has no English
// Near-Mint copy. English-only (languageId 1), so a foreign-language listing can never
// count. Returns null when the product has NO in-stock English listing at all, which
// is the signal we use to skip non-English / unavailable products entirely.
export function englishAnyLowest(p: TcgProduct): number | null {
  const ls = (p.listings ?? []).filter((l) => l.languageId === 1 && isQuotableListing(l) && (l.quantity ?? 0) > 0);
  return ls.length ? Math.min(...ls.map((l) => l.price)) : null;
}

// A non-English (e.g. Simplified Chinese / Japanese / Korean) printing. It shares our
// cards' collector numbers but is a different product, so it must never be priced as
// our card. CJK characters in the product/set name, or an explicit language word, are
// dead giveaways. (Defence-in-depth: the English-listing requirement below already
// drops these, since their English-filtered listing preview is empty.)
//
// Shared with every other price source (see FOREIGN_LANG's own comment for why
// this file's own copy — CJK range only, a narrower word list, no short region
// codes like "cht"/"jp" — had already drifted from eBay's before this import
// existed, and price-import.ts's ~100 general store feeds had no check of their
// own at all).
export function isNonEnglishProduct(p: TcgProduct): boolean {
  return isForeignLanguageTitle(`${p.productName ?? ""} ${p.setName ?? ""}`);
}

// TCGplayer's "Riftbound Organized Play Promotional Cards" set \u2014 event-exclusive
// metal reprints (Prize Wall, Best Of, \u2026) that Riot gives out at tournaments, NOT
// a booster-pack pull. Its products reuse the SAME collector number as the real
// card they depict (a metal "Ahri, Nine-Tailed Fox" is still numbered 255/298),
// so byKey/setFromTotal matching below can't tell a promo apart from the base
// card by number alone \u2014 and once matched to the same cardId, the "when two
// products collide, keep the higher market price" rule (built for the English-
// vs-Chinese-duplicate case) picked the promo's four-figure metal-card price
// over the real card's every time, turning e.g. a $0.34 common into a "$4,400
// rare" on /tools/box-ev. Detected by setName, not productName: the SET carries
// the signal ("Riftbound Organized Play Promotional Cards"), not the card name.
const PROMO_SET_RE = /organized\s*play|promotional\s*cards?/i;
export function isPromoProduct(p: TcgProduct): boolean {
  return PROMO_SET_RE.test(p.setName ?? "");
}

// The other half of the same problem, on OUR side of the match. A promo CARD
// (manual-cards.json, isPromo: true) frequently reuses a real base card's own
// collector number — same reason a promo PRODUCT does (see isPromoProduct's
// doc comment above) — so it must never populate byKey/bySetlessNum below,
// or it silently collides with the base card's own entry there.
//
// FOUND LIVE: riftcompare.com/card/teemo-swift-scout-ogn-263-298-promo (a
// manual alternate-art promo, OGN 263/298) was showing TCGplayer product
// 653061 — the BASE "Origins - Teemo, Swift Scout" listing — instead of its
// own alt-art promo listing (670598). Root cause: both cards key to the same
// "OGN|263" in byKey, and whichever of the two happened to be LAST in
// prisma.card.findMany()'s (unordered) result silently overwrote the other's
// entry — so the base product's price landed on the promo card, and the real
// base card lost its own price entirely as the same-shaped side effect.
//
// Excluding every promo card from byKey/bySetlessNum here means NONE of them
// get a number-based match any more (matching isPromoProduct's own choice for
// promo PRODUCTS) — so PROMO_PRODUCT_OVERRIDES below is what gives a promo
// card WITH a verified TCGplayer listing its price back, the same way an
// externalId does for a card we created directly from TCGplayer. A promo card
// with no pin here still gets a price: see the fallback pass in
// buildTcgplayerRows, below the main product-matching loop, which clones
// whatever price its base sibling resolved to rather than showing nothing —
// an explicit product decision to trade a small risk of a wrong price for
// full coverage, made after this same fix originally left every unpinned
// promo card with no TCGplayer price at all.
//
// Manually-verified TCGplayer product IDs for specific promo cards, keyed by
// the CARD's OWN, ALREADY-LIVE externalId from manual-cards.json — never a
// NEW externalId. scripts/add-manual-cards.ts upserts a manual card by
// matching its externalId; renaming the one already in the database would
// make that lookup miss, orphaning the real (already-indexed, already-linked)
// row and creating a genuine duplicate under the new id instead of fixing
// anything. Seeding this map is the only change needed on the pricing side —
// see how it feeds into byExternal below.
const PROMO_PRODUCT_OVERRIDES: Record<string, number> = {
  // Not a promo: TCGplayer numbers its signed Jarvan IV 179*/167, which is Aphelios's number (ours, and the card's, is
  // 176*). By number it was one more price for Aphelios's page and none for Jarvan's (US$288 on 21 December 2026).
  "spoiler-rad-176s-jarvan-iv-exemplar-of-demacia": 724641, // Radiance: Jarvan IV, Exemplar of Demacia (Signature)
  "promo-ogn-263-teemo-swift-scout-altart": 670598, // riftbound-promotional-cards, alternate art
  // 2026-11-20 (owner: "a lot of these cards ... we just haven't been updating"):
  // every promo card of ours that no TCGplayer product landed on, pinned to its
  // own product. 102 by the product image the card already shows (its imageUrl
  // IS that product's tcgplayer-cdn picture, so the pairing was made when the
  // card was created and only the link was missing); the rest by hand, each the
  // ONE plain promo product carrying that card's own number (the Champion and
  // Top 8 prize copies are separate printings in manual-cards.json, not pins).
  // Listed by scripts/collab-cards.ts.
  // 2026-12-22, by the product pictures: 662882 is the Origins-stamped promo with the
  // base card's art, our ogn-202-p; TCGplayer's other "Jinx, Rebel 202/298" (678052)
  // is printed 202b/298 with the Arcane art and is its own card in manual-cards.json.
  "ogn-202-p": 662882, // Organized Play Promotional Cards: Jinx, Rebel 202/298
  "promo-rad-015-akali-skirmish1-top8": 735907, // Organized Play Promotional Cards: Akali, Brash (Top 8) 015/167
  "unl-087-p": 702632, // Judge Promotional Cards: Blue Sentinel 087/219
  "ogn-111-p": 668439, // Judge Promotional Cards: Heimerdinger, Inventor 111/298
  "sfd-059-p": 692372, // Judge Promotional Cards: Svellsongur 059/221
  "ogn-255-p": 662891, // Organized Play Promotional Cards: Ahri, Nine-Tailed Fox 255/298
  "ogs-017-p": 680247, // Organized Play Promotional Cards: Annie, Dark Child 017/024
  "ogs-001-p": 680296, // Organized Play Promotional Cards: Annie, Fiery 001/024
  "ogs-010-p": 680416, // Organized Play Promotional Cards: Annie, Stubborn 010/024
  "unl-001-p": 694605, // Organized Play Promotional Cards: Arena Kingpin 001/219
  "unl-169-p": 692931, // Organized Play Promotional Cards: Ashe, Focused 169/219
  "ven-002-p": 709727, // Organized Play Promotional Cards: Blade Twirler 002/166
  "sfd-013-p": 680282, // Organized Play Promotional Cards: Blast Corps Cadet 013/221
  "ogn-001-p": 662914, // Organized Play Promotional Cards: Blazing Scorcher 001/298
  "ogn-067-p": 668450, // Organized Play Promotional Cards: Blitzcrank, Impassive 067/298
  "sfd-118a-p": 682465, // Organized Play Promotional Cards: Boneshiver 118a/221
  "ogn-128-p": 662910, // Organized Play Promotional Cards: Challenge 128/298
  "sfd-064-p": 680343, // Organized Play Promotional Cards: Cloth Armor 064/221
  "ven-048-p": 709733, // Organized Play Promotional Cards: Cloud Drake 048/166
  "ogn-083-p": 662911, // Organized Play Promotional Cards: Consult the Past 083/298
  "ogn-210-p": 662917, // Organized Play Promotional Cards: Daring Poro 210/298
  "ogn-253-p": 662895, // Organized Play Promotional Cards: Darius, Hand of Noxus 253/298
  "ogs-024-p": 680270, // Organized Play Promotional Cards: Decisive Strike 024/024
  "ogn-058-p": 662921, // Organized Play Promotional Cards: Discipline 058/298
  "sfd-095-p": 680380, // Organized Play Promotional Cards: Doran's Blade 095/221
  "sfd-124-p": 680423, // Organized Play Promotional Cards: Doran's Ring 124/221
  "sfd-033-p": 680326, // Organized Play Promotional Cards: Doran's Shield 033/221
  "unl-061-p": 694608, // Organized Play Promotional Cards: Downstage Dramatics 061/219
  "unl-093-p": 694617, // Organized Play Promotional Cards: Dragonsoul Sage 093/219
  "ven-004-p": 709728, // Organized Play Promotional Cards: Dune Surfer 004/166
  "sfd-153-p": 680443, // Organized Play Promotional Cards: Eye of the Herald 153/221
  "sfd-101-p": 680367, // Organized Play Promotional Cards: Fae Dragon 101/221
  "ven-026-p": 709730, // Organized Play Promotional Cards: Field Musicians 026/166
  "ogs-022-p": 680263, // Organized Play Promotional Cards: Final Spark 022/024
  "ogs-011-p": 692371, // Organized Play Promotional Cards: Flash 011/024
  "ven-071-p": 709736, // Organized Play Promotional Cards: Fretful Feline 071/166
  "sfd-067-p": 680334, // Organized Play Promotional Cards: Frostcoat Cub 067/221
  "ogs-013-p": 680441, // Organized Play Promotional Cards: Garen, Commander 013/024
  "ogs-023-p": 680266, // Organized Play Promotional Cards: Garen, Might of Demacia 023/024
  "ogs-007-p": 680360, // Organized Play Promotional Cards: Garen, Rugged 007/024
  "sfd-007-p": 680286, // Organized Play Promotional Cards: Gem Jammer 007/221
  "ven-050-p": 709734, // Organized Play Promotional Cards: Grumpy Rockbear 050/166
  "ven-101-p": 709741, // Organized Play Promotional Cards: Gust Monk 101/166
  "unl-075-p": 694610, // Organized Play Promotional Cards: Gustwalker 075/219
  "sfd-137-p": 680411, // Organized Play Promotional Cards: Harpoon Squad 137/221
  "ogs-020-p": 680260, // Organized Play Promotional Cards: Highlander 020/024
  "ven-118-p": 709742, // Organized Play Promotional Cards: Horns of the Dragon 118/166
  "ven-125-p": 709744, // Organized Play Promotional Cards: Hungry Wolf 125/166
  "unl-065-p": 694609, // Organized Play Promotional Cards: Icevale Archer 065/219
  "sfd-084-p": 704486, // Organized Play Promotional Cards: Jayce, Man of Progress 084/221
  "ogn-251-p": 662894, // Organized Play Promotional Cards: Jinx, Loose Cannon 251/298
  "ogn-247-p": 662896, // Organized Play Promotional Cards: Kai'Sa, Daughter of the Void 247/298
  "sfd-156-p": 680437, // Organized Play Promotional Cards: Laurent Duelist 156/221
  "ogn-078-p": 662884, // Organized Play Promotional Cards: Lee Sin, Ascetic 078/298
  "ogn-257-p": 662892, // Organized Play Promotional Cards: Lee Sin, Blind Monk 257/298
  "ogn-261-p": 662889, // Organized Play Promotional Cards: Leona, Radiant Dawn 261/298
  "unl-058-p": 705530, // Organized Play Promotional Cards: Lillia, Protector of Dreams 058/219
  "sfd-022-p": 685264, // Organized Play Promotional Cards: Long Sword (Top 8) 022/221
  "unl-156-p": 694620, // Organized Play Promotional Cards: Loyal Poro 156/219
  "unl-125-p": 694611, // Organized Play Promotional Cards: Lunar Boon 125/219
  "ogs-014-p": 680439, // Organized Play Promotional Cards: Lux, Crownguard 014/024
  "ogs-006-p": 680339, // Organized Play Promotional Cards: Lux, Illuminated 006/024
  "ogs-021-p": 680262, // Organized Play Promotional Cards: Lux, Lady of Luminosity 021/024
  "ogs-009-p": 680376, // Organized Play Promotional Cards: Master Yi, Honed 009/024
  "ogs-004-p": 680323, // Organized Play Promotional Cards: Master Yi, Meditative 004/024
  "ogs-019-p": 680257, // Organized Play Promotional Cards: Master Yi, Wuju Bladesman 019/024
  "manual-ven-069b166-promo": 709987, // Organized Play Promotional Cards: Mel, Newly Awakened 069b/166
  "ogn-267-p": 662887, // Organized Play Promotional Cards: Miss Fortune, Bounty Hunter 267/298
  "ogn-193-p": 668440, // Organized Play Promotional Cards: Miss Fortune, Buccaneer 193/298
  "unl-127-p": 694612, // Organized Play Promotional Cards: Mister Root 127/219
  "unl-047-p": 694616, // Organized Play Promotional Cards: Mosstomper 047/219
  "unl-036-p": 694615, // Organized Play Promotional Cards: Mutated Mouser 036/219
  "ogn-171-p": 662920, // Organized Play Promotional Cards: Mystic Poro 171/298
  "sfd-037-p": 680311, // Organized Play Promotional Cards: Navori Scout 037/221
  "ven-029-p": 709731, // Organized Play Promotional Cards: Ol' Poro 029/166
  "ogn-135-p": 662913, // Organized Play Promotional Cards: Pakaa Cub 135/298
  "ven-058-p": 709735, // Organized Play Promotional Cards: Patched Porobot 058/166
  "unl-178a-p": 709101, // Organized Play Promotional Cards: Poppy, Defender of the Meek (Alternate Art) 178a/219
  "unl-178-p": 696702, // Organized Play Promotional Cards: Poppy, Defender of the Meek 178/219
  "ogn-013-p": 662908, // Organized Play Promotional Cards: Pouty Poro 013/298
  "sfd-076-p": 680336, // Organized Play Promotional Cards: Production Surge 076/221
  "ven-082-p": 709738, // Organized Play Promotional Cards: Profiteer 082/166
  "ogn-103-p": 662923, // Organized Play Promotional Cards: Ravenbloom Student 103/298
  "unl-120-p": 696823, // Organized Play Promotional Cards: Rengar, Trophy Hunter 120/219
  "ven-076-p": 709737, // Organized Play Promotional Cards: Repair Specialist 076/166
  "ogn-092-p": 662916, // Organized Play Promotional Cards: Riptide Rex 092/298
  "ven-041-p": 708201, // Organized Play Promotional Cards: Riven, Shattered 041/166
  "unl-016-p": 694607, // Organized Play Promotional Cards: Scorchclaw 016/219
  "sfd-098-p": 680354, // Organized Play Promotional Cards: Sea Monkey 098/221
  "sfd-009-p": 680301, // Organized Play Promotional Cards: Serrated Dirk 009/221
  "ogn-269-p": 662885, // Organized Play Promotional Cards: Sett, The Boss 269/298
  "ven-013-p": 709729, // Organized Play Promotional Cards: Shadow Assassin 013/166
  "unl-137-p": 694613, // Organized Play Promotional Cards: Sinister Poro 137/219
  "unl-039-p": 694614, // Organized Play Promotional Cards: Soul Sword 039/219
  "ven-123-p": 709743, // Organized Play Promotional Cards: Soulspinner 123/166
  "ven-097-p": 709739, // Organized Play Promotional Cards: Spiderling 097/166
  "ogn-183-p": 662906, // Organized Play Promotional Cards: Stacked Deck 183/298
  "ogn-052-p": 662907, // Organized Play Promotional Cards: Stalwart Poro 052/298
  "unl-107-p": 694619, // Organized Play Promotional Cards: Stare Down 107/219
  "ogn-177-p": 662918, // Organized Play Promotional Cards: Stealthy Pursuer 177/298
  "sfd-048-p": 680319, // Organized Play Promotional Cards: Stellacorn Herder 048/221
  "ogn-137-p": 662915, // Organized Play Promotional Cards: Stormclaw Ursine 137/298
  "ogs-018-p": 680254, // Organized Play Promotional Cards: Tibbers 018/024
  "ven-037-p": 709732, // Organized Play Promotional Cards: Tomb-Raider Barbara 037/166
  "ven-099-p": 709740, // Organized Play Promotional Cards: Tornado Warrior 099/166
  "sfd-130-p": 680406, // Organized Play Promotional Cards: Treasure Hunter 130/221
  "ogn-034-p": 668441, // Organized Play Promotional Cards: Tryndamere, Barbarian 034/298
  "unl-160-p": 694621, // Organized Play Promotional Cards: Ultrasoft Poro 160/219
  "unl-168-p": 694622, // Organized Play Promotional Cards: Undying Loyalty 168/219
  "sfd-167-p": 680434, // Organized Play Promotional Cards: Unsung Hero 167/221
  "unl-009-p": 694606, // Organized Play Promotional Cards: Upstage Comedy 009/219
  "ogn-218-p": 662912, // Organized Play Promotional Cards: Vanguard Captain 218/298
  "ogn-229-p": 662909, // Organized Play Promotional Cards: Vengeance 229/298
  "ogn-265-p": 662888, // Organized Play Promotional Cards: Viktor, Herald of the Arcane 265/298
  "ogn-246-p": 662881, // Organized Play Promotional Cards: Viktor, Leader 246/298
  "ogn-024-p": 662922, // Organized Play Promotional Cards: Void Seeker 024/298
  "ogn-249-p": 662897, // Organized Play Promotional Cards: Volibear, Relentless Storm 249/298
  "unl-100-p": 694618, // Organized Play Promotional Cards: Voracious Gromp 100/219
  "ogn-055-p": 662919, // Organized Play Promotional Cards: Wielder of Water 055/298
  "sfd-086-p": 685265, // Organized Play Promotional Cards: World Atlas 086/221
  "ogn-259-p": 662890, // Organized Play Promotional Cards: Yasuo, Unforgiven 259/298
  "unl-056-p": 696822, // Organized Play Promotional Cards: Yuumi, Magical Cat 056/219
  "unl-086-p": 705529, // Organized Play Promotional Cards: Zilean, Time Mage 086/219
  "ogn-066-p": 659765, // Promotional Cards: Ahri, Alluring (Launch Exclusive) 066/298
  "promo-rad-110a-lulu-nexus-night": 726827, // Promotional Cards: Lulu, Whimsical 110a/167
  "ven-041a-p": 710699, // Promotional Cards: Riven, Shattered 041a/166
  "ogn-197-p": 659766, // Promotional Cards: Teemo, Scout 197/298
  "manual-t1s-001-ambessa": 716012, // T1 2025 Worlds Champion Bundles: Ambessa, The Wolf (T1 Worlds Champion Signature Edition Bundle) T1S 001/005
  "manual-t1s-003s-galio-signature": 716022, // T1 2025 Worlds Champion Bundles: Galio, Indefatigable (T1 Worlds Champion Signature Edition Bundle) (Serial Numbered) T1S 003/005
  "manual-t1s-003-galio": 716021, // T1 2025 Worlds Champion Bundles: Galio, Indefatigable (T1 Worlds Champion Signature Edition Bundle) T1S 003/005
  "manual-t1s-004-miss-fortune": 716026, // T1 2025 Worlds Champion Bundles: Miss Fortune, Buccaneer (T1 Worlds Champion Signature Edition Bundle) T1S 004/005
  "manual-t1s-005-seraphine": 716035, // T1 2025 Worlds Champion Bundles: Seraphine, Not Alone (T1 Worlds Champion Signature Edition Bundle) T1S 005/005
  "manual-t1s-002-xin-zhao": 716016, // T1 2025 Worlds Champion Bundles: Xin Zhao, Vigilant (T1 Worlds Champion Signature Edition Bundle) T1S 002/005
};

function searchBody(from: number, productTypeName?: string[]) {
  const term: Record<string, string[]> = { productLineName: [PRODUCT_LINE] };
  if (productTypeName) term.productTypeName = productTypeName;
  return {
    algorithm: "sales_synonym_v2",
    from,
    size: PAGE_SIZE,
    filters: { term, range: {}, match: {} },
    listingSearch: {
      context: { cart: {} },
      // language:["English"] makes the per-product `listings` preview English-only, so
      // we can take the actual lowest ENGLISH price without foreign-language (e.g.
      // Chinese) listings corrupting it. listingType "standard" drops sellers'
      // custom photo listings, where Chinese copies sit under "English" (2026-11-07,
      // see TcgListing.listingType); with it the preview is still three listings.
      filters: { term: { sellerStatus: "Live", channelId: 0, language: ["English"], listingType: "standard" }, range: { quantity: { gte: 1 } }, exclude: { channelExclusion: 0 } },
    },
    context: { cart: {}, shippingCountry: "US", userProfile: {} },
    settings: { useFuzzySearch: true, didYouMean: {} },
    // A unique key, so no product moves between pages while they are read (see fetchTcgplayerProducts).
    sort: { field: "product-id", order: "asc" },
  };
}

async function fetchPage(from: number, productTypeName?: string[]): Promise<{ items: TcgProduct[]; total: number }> {
  const res = await fetch(SEARCH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Origin: "https://www.tcgplayer.com",
      Referer: "https://www.tcgplayer.com/",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36",
    },
    body: JSON.stringify(searchBody(from, productTypeName)),
  });
  if (!res.ok) throw new Error(`TCGplayer search ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data: any = await res.json();
  const r = data?.results?.[0];
  return { items: (r?.results ?? []) as TcgProduct[], total: r?.totalResults ?? 0 };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// A single page failure (403/502/a transient network blip — all observed in
// production, e.g. workflow run 33685886911 dying on page 0 with a 403, and
// run 33636059799 dying on page 10 with a 502) used to be immediately fatal to
// that page: page 0 had no retry at all, and the pagination loop below gave up
// on the WHOLE fetch the instant any later page errored once. Both are common
// on TCGplayer's public search endpoint and neither is a "the catalogue is
// this small" signal — retrying the SAME page a few times, with backoff,
// resolves the transient case without losing any coverage. What retries still
// can't fix — a sustained block for the rest of a run — is caught downstream:
// refreshTcgplayerPrices() compares the resulting row count against what is
// already in the database and refuses to overwrite a complete prior catalogue
// with a truncated one (see its own comment), so a bad run degrades to "stale
// but complete", never "silently missing most of the catalogue".
async function fetchPageRetrying(
  from: number,
  productTypeName?: string[],
  attempts = 4,
): Promise<{ items: TcgProduct[]; total: number }> {
  for (let i = 0; ; i++) {
    try {
      return await fetchPage(from, productTypeName);
    } catch (e) {
      if (i >= attempts - 1) throw e;
      console.warn(`TCGplayer page from=${from} attempt ${i + 1}/${attempts} failed:`, (e as Error).message);
      await sleep(1000 * 2 ** i); // 1s, 2s, 4s
    }
  }
}

// Fetch every Riftbound card product (paginated), excluding sealed products.
//
// A page that still fails after fetchPageRetrying()'s own retries stops the
// fetch here and returns whatever was collected so far. This function does NOT
// know or claim that is the full catalogue — the caller that WRITES the result
// (refreshTcgplayerPrices) is the one responsible for not treating a short
// list as if the catalogue actually shrank; see that function's own guard.
//
// THE PAGES ARE ASKED FOR IN PRODUCT ORDER. TCGplayer's own order shifts from
// one request to the next, so a product could slide over a page edge while the
// pages were read: one was sent twice, another never. In the two weeks to
// 22 December 2026 that cost one to five cards a day their TCGplayer price
// (Jinx 301*, Kai'Sa 299, Volibear 300*). DexCompare and MTG Compare have read
// the same search by product id since September and get every product once.
// Products are also counted by id, and while some of the total are unseen the
// pages are read once more, stopping as soon as every one has been seen.
export async function fetchTcgplayerProducts(): Promise<TcgProduct[]> {
  const { items, total } = await fetchPageRetrying(0);
  const seen = new Map(items.map((p) => [p.productId, p]));
  try {
    for (let round = 0; round < 2; round++) {
      for (let from = round ? 0 : PAGE_SIZE; from < total && seen.size < total; from += PAGE_SIZE) {
        await sleep(250);
        const page = (await fetchPageRetrying(from)).items;
        if (page.length === 0) break;
        for (const p of page) if (!seen.has(p.productId)) seen.set(p.productId, p);
      }
    }
  } catch (e) {
    console.warn(`TCGplayer gave up after retries with ${seen.size} of ${total} products:`, (e as Error).message);
  }
  if (seen.size < total) console.warn(`TCGplayer: ${total - seen.size} of ${total} products never came back.`);
  return [...seen.values()].filter((p) => !p.sealed);
}

// Fetch the SEALED product catalogue (booster boxes/cases, packs, Champion Decks,
// Nexus Night promo packs, Pre-Rift kits, …) — a separate product type from cards.
// Same retry-then-give-up shape as fetchTcgplayerProducts() above, same reason.
export async function fetchTcgplayerSealed(): Promise<TcgProduct[]> {
  const PT = ["Sealed Products"];
  const first = await fetchPageRetrying(0, PT);
  const out: TcgProduct[] = [...first.items];
  for (let from = PAGE_SIZE; from < first.total; from += PAGE_SIZE) {
    await sleep(250);
    try {
      const pg = await fetchPageRetrying(from, PT);
      if (pg.items.length === 0) break;
      out.push(...pg.items);
    } catch (e) {
      console.warn(`TCGplayer sealed page from=${from} gave up after retries:`, (e as Error).message);
      break;
    }
  }
  return out;
}

export function tcgProductUrl(p: TcgProduct): string {
  const slug = `${p.productLineUrlName ?? "riftbound-league-of-legends-trading-card-game"}-${p.setUrlName ?? ""}-${p.productUrlName ?? ""}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `https://www.tcgplayer.com/product/${p.productId}/${slug}`;
}

// TCGplayer product image CDN.
export function tcgImageUrl(productId: number): string {
  return `https://tcgplayer-cdn.tcgplayer.com/product/${productId}_in_1000x1000.jpg`;
}

export type TcgMatchResult = {
  total: number;
  matched: number;
  rows: Prisma.RetailerPriceCreateManyInput[];
  unmatchedSamples: string[];
};

// TCGplayer is a US marketplace priced in USD. We surface it as a source in both the
// US market (as-is) and the UK market (converted to GBP — the user explicitly wants
// TCGplayer there). UK rows use a separate retailer key so they never collide with US
// rows on the unique [cardId, retailer, condition, isFoil] key.
export interface TcgMarket {
  retailer: string;
  country: string;
  currency: string;
  fx: number; // multiplier applied to the USD figure
  // "listing": the cheapest English NM listing of the matching printing, falling
  //   back to market price only when there is none. Used by the ONE buyable row.
  // "market": TCGplayer's market price, falling back to that listing only for a
  //   brand-new product with no market price yet. Every reference row.
  basis: "listing" | "market";
}
// Approximate USD→GBP rate for the UK conversion, from the shared FX table
// (lib/fx.ts). Exact FX isn't critical for a "reference price" comparison.
export const USD_TO_GBP = USD_TO.GBP;
export const TCG_US: TcgMarket = { retailer: "tcgplayer", country: "US", currency: "USD", fx: 1, basis: "listing" };
// The US MARKET price, as a reference row — see TCGPLAYER_MARKET_RETAILER.
export const TCG_US_MARKET: TcgMarket = { retailer: TCGPLAYER_MARKET_RETAILER, country: "US", currency: "USD", fx: 1, basis: "market" };
// UK, SG, CA and EU quote the BUYABLE US price converted (basis "listing"),
// since 2026-10-02: they are comparison rows now, not references (constants.ts,
// THE RULE). Australia stays a market-price reference.
export const TCG_UK: TcgMarket = { retailer: TCGPLAYER_UK_RETAILER, country: "UK", currency: "GBP", fx: USD_TO_GBP, basis: "listing" };
// Singapore reference price (TCGplayer ships internationally; SGD-converted).
export const TCG_SG: TcgMarket = { retailer: TCGPLAYER_SG_RETAILER, country: "SG", currency: "SGD", fx: USD_TO.SGD, basis: "listing" };
// AU reference price (AUD-converted), never drawn or compared (see AU_FALLBACK_RETAILERS): Australian visitors see the US row's
// own US$ price as a display-only pinned row (2026-12-28, constants.ts THE RULE). A real buy source for the Deal Finder.
export const TCG_AU: TcgMarket = { retailer: TCGPLAYER_AU_RETAILER, country: "AU", currency: "AUD", fx: USD_TO.AUD, basis: "market" };
// Canada reference price (CAD-converted). CA was the only tracked market with no
// TCGplayer row — see the note on CA_FALLBACK_RETAILERS in constants.ts.
export const TCG_CA: TcgMarket = { retailer: TCGPLAYER_CA_RETAILER, country: "CA", currency: "CAD", fx: USD_TO.CAD, basis: "listing" };
// The EU had no TCGplayer row at all until 2026-10-02.
export const TCG_EU: TcgMarket = { retailer: TCGPLAYER_EU_RETAILER, country: "EU", currency: "EUR", fx: USD_TO.EUR, basis: "listing" };

/**
 * What one product's row quotes for one market, and whether anyone can buy at it.
 *
 * basis "listing" (the ONE buyable row, US "tcgplayer"): the cheapest English
 * NM listing, with that listing's own shipping. With NO such listing the row
 * still carries the market aggregate — the card page and the coverage count
 * keep a figure — but it is written inStock: FALSE (2026-09-25). Written
 * in-stock, the aggregate set lowestPriceCentsUs and fired US "now in stock"
 * and drop alerts at a price nobody could check out at; the market figure
 * itself lives in the tcgplayer_market reference row.
 *
 * basis "market" (every reference row): the aggregate, falling back to the
 * listing only for a (usually brand-new) product with no market price yet.
 */
export function tcgQuote(
  mkt: Pick<TcgMarket, "basis" | "fx">,
  market: number | null,
  listing: Pick<TcgListing, "price" | "shippingPrice"> | null,
): { price: number | null; shippingCents: number | null; inStock: boolean } {
  const useListing = mkt.basis === "listing" ? listing != null : market == null && listing != null;
  const price = useListing ? listing!.price : market;
  const shippingCents =
    useListing && listing!.shippingPrice != null && listing!.shippingPrice >= 0
      ? Math.round(listing!.shippingPrice * 100 * mkt.fx)
      : null;
  // IN STOCK whenever there is a price (owner, 2026-10-02: "if we can't get the
  // lowest English card from TCGplayer … use the last sold TCGplayer price").
  // With no English Near-Mint listing, the buyable row quotes TCGplayer's market
  // price — its figure from recent sales — and stays a row in the comparison,
  // where until today it was written out of stock and vanished from it.
  return { price, shippingCents, inStock: price != null };
}

// Match products to cards and build RetailerPrice rows (no DB writes — caller
// decides). Exported separately so a dry-run can inspect the match quality.
/** The card fields the TCGplayer matcher reads. */
export type TcgMatchCard = { id: string; setCode: string; collectorNumber: string; externalId: string | null; isPromo: boolean; tags: string | null };

// `opts.cards` lets a read-only audit (scripts/coverage-audit.ts) run this exact
// matcher over the public snapshot instead of the database; `opts.unmatched`
// collects EVERY priced product no card took, not just the log's sample, and
// `opts.matchedIds` every card id a product landed on.
export async function buildTcgplayerRows(
  mkt: TcgMarket = TCG_US,
  products?: TcgProduct[],
  opts: { cards?: TcgMatchCard[]; unmatched?: TcgProduct[]; matchedIds?: Set<string> } = {},
): Promise<TcgMatchResult> {
  const items = products ?? (await fetchTcgplayerProducts());
  const cards =
    opts.cards ?? (await prisma.card.findMany({ select: { id: true, setCode: true, collectorNumber: true, externalId: true, isPromo: true, tags: true } }));
  const byKey = new Map<string, string>();
  const byExternal = new Map<string, string>();
  // Set-less numbers (the "R04a"-style rune printings, "NN1", "WB25"…) keyed by the
  // card's OWN setCode. Their number can't yield a set, so they never land in byKey
  // and used to be priceable only via externalId — which works for cards we created
  // from TCGplayer but silently missed every rune added any other way (manual-cards
  // .json, the official-gallery importer). Matched below against the product's setName.
  const bySetlessNum = new Map<string, string>();
  // A promo card that ends up with no price of its own (no externalId match, no
  // PROMO_PRODUCT_OVERRIDES pin) still gets a best-effort one from the fallback
  // pass below `best`'s construction — recorded here, while collectorNumber is
  // already split out, as (promo card id, the SAME key its base sibling would
  // occupy in byKey/bySetlessNum).
  const promoFallbackKeys: { cardId: string; key: string; setless: boolean }[] = [];
  for (const c of cards) {
    // Cards we created FROM TCGplayer carry externalId "tcg-<productId>" — price them
    // directly by that link (their numbers, e.g. promo runes "R03a", don't parse to a set).
    if (c.externalId) byExternal.set(c.externalId, c.id);
    const [num, total] = c.collectorNumber.split("/");
    const sc = setFromTotal(total);
    // Promo cards never populate byKey/bySetlessNum — see the long comment on
    // PROMO_PRODUCT_OVERRIDES above for why (they reuse a base card's number,
    // and a plain map .set() here silently lets one steal or lose the other's
    // entry). A promo card can still be priced from here on: its own
    // "tcg-<productId>" link, a PROMO_PRODUCT_OVERRIDES entry, or — lacking
    // either — the base-sibling fallback below, keyed by what's recorded here.
    if (c.isPromo) {
      // Never for a metal card (lib/metal-cards.ts): its base sibling is the same
      // card at a thousandth of the price, so a metal card with no listing of its
      // own shows no TCGplayer price rather than the base card's.
      if (metalKindOf(c.tags)) continue;
      // Nor for a Korea-only or China-only promo (lib/regional-printings.ts): TCGplayer does not sell it, and the
      // English card with its number is another card. The Korean launch Jinx showed that card's 11 cents.
      if (regionalPrinting(c.externalId)) continue;
      promoFallbackKeys.push({ cardId: c.id, key: sc ? `${sc}|${numKey(num)}` : `${c.setCode}|${numKey(num)}`, setless: !sc });
      continue;
    }
    if (sc) byKey.set(`${sc}|${numKey(num)}`, c.id);
    else bySetlessNum.set(`${c.setCode}|${numKey(num)}`, c.id);
  }
  // A set-less PROMO printing whose number no base card uses ("R06b", Vendetta's and
  // Radiance's Nexus Night "b" runes) can take the set's own product by number: the
  // key is unclaimed, so there is no base sibling to steal from or collide with.
  // Without this, TCGplayer's "Order Rune (R06b)" in set Vendetta ($5.57, 2026-11-18)
  // matched nothing and those pages showed no TCGplayer price at all.
  for (const f of promoFallbackKeys) {
    if (f.setless && !bySetlessNum.has(f.key)) bySetlessNum.set(f.key, f.cardId);
  }
  // Seed byExternal with the verified promo-product pins: for each override, if
  // the card it names is actually in the database (found via its OWN, unchanged
  // externalId), register the product's id under the exact same "tcg-<id>" key
  // the loop above already uses for TCGplayer-created cards — the product-match
  // loop below needs no separate lookup path for this.
  // A pinned product is that card's whatever number TCGplayer prints on it, so the pin is asked before the number.
  const pinned = new Map<number, string>();
  for (const [cardExternalId, productId] of Object.entries(PROMO_PRODUCT_OVERRIDES)) {
    const cardId = byExternal.get(cardExternalId);
    if (!cardId) continue;
    byExternal.set(`tcg-${productId}`, cardId);
    pinned.set(productId, cardId);
  }

  const unmatchedSamples: string[] = [];

  // Best (English) product per card+printing. Several products can share a collector
  // number — crucially an English print AND a Simplified-Chinese print. We keep the one
  // with the higher MARKET price (the English print — a Chinese print's market is far
  // lower). That tie-break stays on market price whatever this market row quotes:
  // it is choosing WHICH PRODUCT, and market price is the stable signal for that.
  //
  // What each row then quotes depends on `mkt.basis` — see TcgMarket. Both numbers
  // are computed here from the same product so the listing row and the market row
  // for one card always describe the same TCGplayer product.
  const best = new Map<string, { market: number; price: number; shippingCents: number | null; inStock: boolean; derived?: true; p: TcgProduct }>();

  for (const p of items) {
    if (isNonEnglishProduct(p)) continue; // drop obvious foreign-language products
    const numStr = p.customAttributes?.number;
    const [num, total] = (numStr ?? "").split("/");
    // Organized Play promo reprints reuse a real card's collector number but are
    // a different physical product (see isPromoProduct's doc comment) — never
    // resolve them via number+set, only via an explicit externalId link, exactly
    // like the set-less runes a few lines below.
    const sc = isPromoProduct(p) ? null : setFromTotal(total);
    // Match by our own pin first, then by set+number; then by externalId (our TCGplayer-created cards);
    // finally, for set-less numbers ("R04a" runes), by the product's own setName —
    // the only set signal such a printing has.
    const setlessSet = sc ? null : setCodeFromSetName(p.setName);
    const cardId =
      pinned.get(Number(p.productId)) ??
      (sc ? byKey.get(`${sc}|${numKey(num)}`) : undefined) ??
      byExternal.get(`tcg-${p.productId}`) ??
      (setlessSet && num ? bySetlessNum.get(`${setlessSet}|${numKey(num)}`) : undefined);
    const market = p.marketPrice && p.marketPrice > 0 ? p.marketPrice : null;
    const { price, shippingCents, inStock } = tcgQuote(mkt, market, cheapestEnglishNm(p));
    if (!cardId) {
      if (opts.unmatched && price && price > 0) opts.unmatched.push(p);
      if (price && price > 0 && unmatchedSamples.length < 25) {
        unmatchedSamples.push(`${p.productName} ${numStr ?? "?"} $${price}`);
      }
      continue;
    }
    opts.matchedIds?.add(cardId);
    if (price == null || price <= 0) continue;
    const key = `${cardId}|${p.foilOnly ? "true" : "false"}`;
    const prev = best.get(key);
    // When collector numbers collide, the higher market price is the English print.
    const marketForCompare = market ?? price;
    if (!prev || marketForCompare > prev.market) best.set(key, { market: marketForCompare, price, shippingCents, inStock, p });
  }

  // Best-effort fallback: a promo card that got no price of its own above (no
  // externalId match, no PROMO_PRODUCT_OVERRIDES pin) clones whatever price its
  // base sibling resolved to, rather than showing nothing. Explicit product
  // call, made after the fix for riftcompare.com/card/teemo-swift-scout-
  // ogn-263-298-promo removed ALL promo pricing that lacked a pin: the trade
  // is a small risk of a wrong price/link (a promo variant showing its base
  // card's TCGplayer listing) in exchange for full TCGplayer coverage on every
  // promo card. Runs strictly after `best` is fully resolved and only ever
  // ADDS a promo card's own key — the base card's slot stays keyed to the base
  // card's own id, set only in the cards loop above, so this can never
  // reintroduce the collision that loop exists to prevent.
  for (const { cardId: promoId, key, setless } of promoFallbackKeys) {
    const baseCardId = setless ? bySetlessNum.get(key) : byKey.get(key);
    if (!baseCardId) continue;
    for (const foil of ["false", "true"]) {
      const promoSlot = `${promoId}|${foil}`;
      if (best.has(promoSlot)) continue; // already has its own verified price
      const baseBest = best.get(`${baseCardId}|${foil}`);
      // derived: the site shows the clone, but it is the BASE card's price and
      // link, so the alert run must never fire or name a store on it.
      if (baseBest) best.set(promoSlot, { ...baseBest, derived: true });
    }
  }

  const rows: Prisma.RetailerPriceCreateManyInput[] = [];
  for (const [key, b] of best) {
    const isFoil = key.endsWith("|true");
    const cardId = key.slice(0, key.lastIndexOf("|"));
    rows.push({
      cardId,
      retailer: mkt.retailer,
      retailerName: "TCGplayer",
      title: b.p.productName,
      url: tcgProductUrl(b.p),
      condition: "NM",
      isFoil,
      priceCents: Math.round(b.price * 100 * mkt.fx),
      // Known only when the row quotes a specific listing; a market aggregate
      // has no postage of its own, and a fabricated estimate is worse than none.
      shippingCents: b.shippingCents,
      currency: mkt.currency,
      country: mkt.country,
      inStock: b.inStock,
      ...(b.derived ? { derived: true } : {}),
    });
  }
  return { total: items.length, matched: rows.length, rows, unmatchedSamples };
}

// A write that would shrink one market's row count by more than this is refused
// rather than trusted (see the guard below). TCGplayer's real catalogue only
// grows between refresh cycles — sets don't get de-listed — so any drop this
// large is far more likely a fetch cut short by fetchPageRetrying() giving up
// (a sustained block) than a genuine catalogue change. 0.85 leaves headroom for
// ordinary noise (a handful of products delisted/relisted) without masking the
// failure this exists to catch: production was observed at 431 rows against a
// prior 1,244 (35%) the day this guard was added.
const COVERAGE_DROP_FLOOR = 0.85;

// Replace all TCGplayer rows with a fresh pull, for the US (USD), UK (GBP), SG
// (SGD), AU (AUD) and CA (CAD) markets. Products are fetched ONCE and reused
// for all, so a fetch that was cut short (see fetchTcgplayerProducts's own
// comment) degrades every market identically, not just one.
//
// UNCONDITIONALLY DELETING AND REPLACING USED TO BE "SUCCESS" as long as
// rows.length > 0 — so a run that only reached page 9 of the catalogue before
// a transient block would happily DELETE a complete prior catalogue and
// replace it with ~30% of it. That is exactly how /tools/box-ev's coverage
// silently collapsed: it reads ONLY this table (see box-ev.ts's own header for
// why), so a degraded TCGplayer refresh shows up there as most pools going
// "understated" — CI never sees it, nothing errors, the site just quietly
// gets worse. Same principle as scripts/migrate-history.ts's "copied nothing
// is NOT success" guard: a write that would shrink coverage by more than a
// card game's real catalogue could plausibly shrink in one refresh cycle is
// refused rather than trusted, and the existing (older but complete) rows are
// kept until a run that isn't truncated comes along to replace them.
export async function refreshTcgplayerPrices(): Promise<{ written: number; byCountry: Record<string, number> }> {
  const products = await fetchTcgplayerProducts();
  let written = 0;
  const byCountry: Record<string, number> = {};
  for (const mkt of [TCG_US, TCG_US_MARKET, TCG_UK, TCG_SG, TCG_AU, TCG_CA, TCG_EU]) {
    const { total, matched, rows, unmatchedSamples } = await buildTcgplayerRows(mkt, products);
    console.log(`TCGplayer ${mkt.country}: ${total} products, ${matched} matched, ${rows.length} rows.`);
    if (unmatchedSamples.length && mkt === TCG_US) {
      console.log(`TCGplayer unmatched (sample): ${unmatchedSamples.slice(0, 8).join(" | ")}`);
    }
    if (rows.length === 0) {
      console.warn(`TCGplayer ${mkt.country}: 0 rows built — keeping existing rows.`);
      continue;
    }
    const existing = await prisma.retailerPrice.count({ where: { retailer: mkt.retailer } });
    if (existing > 0 && rows.length < existing * COVERAGE_DROP_FLOOR) {
      console.warn(
        `::warning::TCGplayer ${mkt.country}: refusing to replace ${existing} existing rows with only ` +
          `${rows.length} (under ${Math.round(COVERAGE_DROP_FLOOR * 100)}% of existing) — almost certainly a ` +
          `truncated fetch, not real catalogue shrinkage. Keeping the existing rows; the next run will retry.`,
      );
      continue;
    }
    await prisma.retailerPrice.deleteMany({ where: { retailer: mkt.retailer } });
    await prisma.retailerPrice.createMany({ data: rows });
    written += rows.length;
    // byCountry.US is the BUYABLE row's coverage — that is what the importer's
    // "TCGplayer (US)" summary line reports. The market reference row is also
    // country US and must not overwrite it with its own count.
    if (mkt !== TCG_US_MARKET) byCountry[mkt.country] = rows.length;
  }
  return { written, byCountry };
}
