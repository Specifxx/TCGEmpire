// FOLDING STORE-TITLE SEALED PAGES INTO THE REAL PRODUCT (2026-12-14, DECISIONS.md "Store-title sealed pages fold into
// the real product"). A sealed row with no set code is grouped by its own title, cut to 40 letters (titleGroupKey), so
// every store that spells a product its own way made a page of its own: the 14 Dec export had 98 such groups of 218,
// all in the sitemap and self-canonical, among them seven pages of the Arcane Box Set, seven of the Worlds 2025 Bundle,
// six of the K/DA Couture Collection, "…Radiance Booster Display Box IN HAND", a "Randiance" typo and a "Spirtforged"
// one. They split one product's stores over many thin pages, and an AI answer or a search engine finds none of them
// complete. The read side (getAllSealedGroups) now folds such a group into the product's own page when every store
// title in it names one product, and the old URL 308s there (never a 404). This file is the pure part: the set-less
// products every store names differently, the typo-tolerant set words, and the slug fallback for an old URL whose rows
// are gone. Rules here may only fold into a page that exists; anything unsure keeps its page (noindexed, below).

/** A set-less product many stores sell under their own titles, and the ONE page it lives on. */
export interface FoldFamily {
  /** The page's group key: TCGplayer's own row's key, or Riot's drawing page (lib/riot-drawings.ts) where one exists. */
  groupKey: string;
  productType: string;
  /** The page's display name (a title group is otherwise named after its cheapest store's title). */
  name: string;
  /** Does a store title name this product? Checked on the raw title. */
  test: (title: string) => boolean;
  /** Does an old title slug (letters and digits, cut at 40) name it? */
  slug: (slug: string) => boolean;
}

// A case, a lot, several of a thing or another language is never the single product.
const SEVERAL = /\bcase\b|\blots?\b|\bset\s+of\s+\d|\b\d+\s*x\b|\bx\s*\d+\b|\(\s*\d+\s*(?:bundles|boxes)\s*\)/i;
const FOREIGN = /\b(?:chinese|chinesisch|korean|japanese|cn|kr|jp|juego|cartas|coffret|cadeau|fran[cç]ais|anglais|deutsch|italiano|espa[nñ]ol)\b/i;
const SLUG_SEVERAL = /case|lots?$|setof\d|\d+x(?!$)|x\d+|chinese|chinesisch|korean|japanese/;

export const FOLD_FAMILIES: readonly FoldFamily[] = [
  {
    groupKey: "riftboundleagueoflegendsarcaneboxset",
    productType: "Box Set",
    name: "Arcane Box Set",
    // "Arcane Box Set Promo Cards" is the promos alone; "Arcane Promo Box Set" is the box.
    test: (t) => /\barcane\b/i.test(t) && /\bbox\s*set\b/i.test(t) && !/\bpromo\s+cards?\b/i.test(t),
    slug: (s) => /arcane(?:promo)?boxset/.test(s) && !/promocards?/.test(s),
  },
  {
    groupKey: "riftboundworldsbundle2025",
    productType: "Bundle",
    name: "Worlds 2025 Bundle",
    // Not the T1 Player Bundle or Signature Edition (both "Worlds Champion"), not 2026's.
    test: (t) => /\bworlds?\b/i.test(t) && /\bbundle\b/i.test(t) && /\b2025\b|\bwcs25\b/i.test(t) && !/2026|\bt1\b|champion|signature/i.test(t),
    slug: (s) => /worlds?bundle2025|worlds?2025bundle|2025(?:riftbound)?worlds?bundle|wcs252025worldsbundle|worldsbundle2025/.test(s) && !/2026|t1|champion|signature/.test(s),
  },
  {
    groupKey: "t1worldschampionplayerbundle",
    productType: "T1 Player Bundle",
    name: "T1 Worlds Champion Player Bundle",
    test: (t) => /\bt1\b/i.test(t) && /player\s*bundle/i.test(t),
    // A slug is cut at 40 letters: "missfortunebuccaneert1worldschampionplay" was one card out of the bundle, a page until 22 Dec 2026.
    slug: (s) => /t1/.test(s) && /playerbund|championplay/.test(s),
  },
  {
    groupKey: "T1S|T1 Signature Edition|EN",
    productType: "T1 Signature Edition",
    name: "T1 2025 Worlds Champion Signature Edition",
    test: (t) => (/\bt1\b/i.test(t) || /worlds\s*champion/i.test(t)) && /signature\s*(?:bundle\s*)?edition/i.test(t) && !/player\s*bundle/i.test(t),
    // The pages of its single cards go here too now that the title rules refuse a card (22 Dec 2026): "missfortunebuccaneert1worldschampion-
    // sign" and the serial-numbered "02492025galiofakerriftboundxt12025worlds".
    slug: (s) => /t1/.test(s) && (/signature|championsign/.test(s) || /^[01]\d{3}2025[a-z]+riftboundxt1/.test(s)) && !/playerbund|championplay/.test(s),
  },
  {
    groupKey: "KDA|K/DA Couture Collection|EN",
    productType: "K/DA Couture Collection",
    name: "Riftbound x K/DA: Couture Collection",
    test: (t) => /couture\s*collection|\bk\s*\/?\s*da\b[\s\S]{0,30}?\bcouture\b/i.test(t),
    slug: (s) => /kdacouture|couturecollection/.test(s),
  },
  {
    groupKey: "W26|Worlds 2026 Edition|EN",
    productType: "Worlds 2026 Edition",
    name: "Riftbound x Worlds 2026 Edition",
    test: (t) => /worlds\s*2026\s*(?:edition|bundle)|2026\s*worlds\s*(?:edition|bundle)|worlds\s*bundle\s*2026/i.test(t),
    slug: (s) => /worlds2026(?:edition|bundle)|2026worlds(?:edition|bundle)|worldsbundle2026/.test(s),
  },
  {
    groupKey: "riftboundbulkrunescase",
    productType: "Bulk Runes Case",
    name: "Bulk Runes Case",
    test: (t) => /bulk\s*runes?\s*case/i.test(t),
    slug: (s) => /bulkrunes?case/.test(s),
  },
];

/** The family a store title names, or null (a lot, a case of several, another language or no family). Pure. */
export function foldFamily(title: string): FoldFamily | null {
  if (FOREIGN.test(title)) return null;
  const hits = FOLD_FAMILIES.filter((f) => f.test(title));
  if (hits.length !== 1) return null;
  // The Bulk Runes CASE is itself a case; every other family refuses several.
  if (hits[0].productType !== "Bulk Runes Case" && SEVERAL.test(title)) return null;
  return hits[0];
}

/** Every page key a family lives on: these pages are the targets, never folded themselves. */
export const FOLD_TARGET_KEYS: ReadonlySet<string> = new Set(FOLD_FAMILIES.map((f) => f.groupKey));

/** The display name of a family's page, or undefined. */
export function foldName(groupKey: string): string | undefined {
  return FOLD_FAMILIES.find((f) => f.groupKey === groupKey)?.name;
}

// Set words as stores misspell them. detectSet (sealed-import.ts) now carries the same spellings for new reads; these
// also cover Cardmarket, whose Riftbound-only catalogue titles a product "Legacy Booster Box" with no game word.
const LOOSE_SETS: readonly [RegExp, string][] = [
  [/\bra?n?diance\b/i, "RAD"],
  [/\bspiri?t\s*forged?\b/i, "SFD"],
  [/\borigins?\b/i, "OGN"],
];
const CARDMARKET_SETS: readonly [RegExp, string][] = [
  [/\blegacy\b/i, "LGC"],
  [/\breckoning\b/i, "REC"],
];

/** A set a title names only through a misspelling, or through Cardmarket's bare set word. Pure. */
export function looseSetCode(title: string, retailer: string): string | null {
  if (FOREIGN.test(title)) return null;
  const found = new Set(LOOSE_SETS.filter(([re]) => re.test(title)).map(([, c]) => c));
  if (retailer === "cardmarket") for (const [re, c] of CARDMARKET_SETS) if (re.test(title)) found.add(c);
  return found.size === 1 ? [...found][0] : null;
}

/** True for a group key made from a store's title (no "|"), the kind of page this file folds. */
export function isTitleGroupKey(groupKey: string): boolean {
  return !groupKey.includes("|");
}

/** Whether a sealed product page may be indexed: every set-coded or drawing page, the family pages and the set-less
 *  pages that are TCGplayer's own products. A page made from one store's title is live (its URL never 404s) but
 *  noindex and out of the sitemap: it is a copy or a one-store oddity, thin by design. */
export function sealedPageIndexable(groupKey: string): boolean {
  return !isTitleGroupKey(groupKey) || FOLD_TARGET_KEYS.has(groupKey) || INDEXED_TITLE_KEYS.has(groupKey);
}
// TCGplayer's own set-less products that are not a fold family (their key is TCGplayer's title): one page each.
const INDEXED_TITLE_KEYS: ReadonlySet<string> = new Set(["giftoftheriftbundle", "secretgardenbox"]);

/** Where an old title slug goes once its rows are gone (the read side's alias found nothing): a family's page, or
 *  null. Only for a slug with no hyphen (a title key); a lot, a case or another language goes nowhere. Pure. */
export function foldSlugTarget(slug: string): string | null {
  if (!/^[a-z0-9]+$/.test(slug)) return null;
  const hits = FOLD_FAMILIES.filter((f) => f.slug(slug));
  if (hits.length !== 1) return null;
  // A serial number in front ("10422025xinzhao…", card 1042 of 2025) is not "2025 x" of a thing.
  if (hits[0].productType !== "Bulk Runes Case" && SLUG_SEVERAL.test(slug.replace(/^[01]\d{3}2025(?=[a-z])/, ""))) return null;
  return hits[0].groupKey;
}
