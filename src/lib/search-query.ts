// One search box, and people type more than a name into it.
//
// THE BUG THIS CLOSES: `normalizeSearch` strips spaces and punctuation, so
// "akali overnumbered" became "akaliovernumbered" and was compared against
// `nameNormalized`, which is the NAME alone — no card has ever matched it. The
// same is true of "shen signature riftbound", "alt art jinx" and every other
// shape a collector actually types. The site had the filters for all of these
// (`sig=1`, `over=1`, `variant=alt` …), reachable only from the browse page's
// chips, and the search box could not reach them at all. A visitor who found a
// card page through Google and retyped the phrase they searched got nothing.
//
// So: split the raw string into the NAME part and the FILTER part before it
// touches the database. "akali overnumbered" is name "akali" plus `over=1`,
// which is precisely the query the browse chips would have built.
//
// ── WHAT IS DELIBERATELY NOT MAPPED ─────────────────────────────────────────
// Bare "over" and bare "alt" are NOT keywords. They are ordinary English and a
// plausible fragment of a card name, and turning a fragment into a filter
// silently removes results the visitor asked for — the failure mode that is
// hardest to notice, because the page looks like it worked. Only the unambiguous
// full forms map. Same reasoning for keeping the list short and hand-written
// rather than deriving it from the facet tables: a filter word has to be a word
// people mean as a filter, which is a judgement, not a schema fact.

import { aliasSlugsFor } from "@/lib/content/card-aliases";
import { SETS } from "@/lib/constants";
import { searchWords } from "@/lib/search-words";

/**
 * The CardQuery fields a typed phrase may fill in. Structurally a subset of
 * `CardQuery` in lib/cards.ts, declared here rather than imported from it
 * because cards.ts imports THIS module.
 */
export interface SearchQueryFilters {
  sig?: string;
  over?: string;
  ult?: string;
  promo?: string;
  variant?: string;
  rarity?: string;
  set?: string;
}

/**
 * Facet words that ALSO occur inside real card names, so they can never be
 * applied as a plain narrowing filter.
 *
 * Measured across the catalogue: "rune" appears in 31 card names (the cards are
 * literally called "Fury Rune" and "Rune Prison"), every domain word appears in
 * 5-6, and "legends" appears in one ("Hall of Legends"). A top-level filter
 * built from a word like that deletes results the visitor asked for and leaves a
 * page that looks like it worked — the worst failure mode a search box has.
 *
 * So these are kept apart from `filters` and applied by `buildCardWhere` as an
 * ALTERNATIVE rather than a constraint: the whole typed phrase is always tried
 * as a literal name first, and only then as "this name, of this kind". See
 * lib/cards.ts. `rune`, `runes` and `legends` are not mapped at all — no
 * alternative can rescue a word that is one card's entire name.
 */
export interface ScopedFilters {
  type?: string;
  domain?: string;
  rarity?: string;
}

export interface ParsedSearchQuery {
  /** What is left after the filter words are removed — possibly "". */
  name: string;
  filters: SearchQueryFilters;
  /** Facet words that must be applied as an alternative, never as a constraint. */
  scoped: ScopedFilters;
  /** Card slugs whose community nickname the whole raw query matches. */
  aliasSlugs: string[];
}

// Multi-word forms, stripped BEFORE single tokens so "alternate art" is not seen
// as the two unmapped tokens "alternate" and "art". Matched on a space-padded
// string, so each pattern is anchored to whole words.
// Half-typed and misspelt forms are read too ("alternater art", "alternate a", "overnum"): the dropdown searches as people type,
// and no card name contains "altern" or "overnu" (checked 2026-12-28).
const PHRASES: ReadonlyArray<readonly [RegExp, SearchQueryFilters]> = [
  [/ altern[a-z]*(?: a(?:rt?)?)? /g, { variant: "alt" }],
  [/ overnu[a-z]* /g, { over: "1" }],
  // A graded copy is still that card; its page has the graded prices ("yasuo psa 10"). No card name holds these words.
  [/ (?:psa|bgs|cgc|sgc)(?: ?(?:10|\d(?:\.5)?))? /g, {}],
  [/ (?:alternate|alt) art /g, { variant: "alt" }],
  // The Crystal Rose alt-arts are a Vendetta-only line (lib/constants.ts
  // isCrystalRose), so the set IS the filter — there is no "crystal rose" column.
  [/ crystal rose /g, { set: "VEN" }],
  [/ over numbered /g, { over: "1" }],
];

// Single tokens. `null` means "drop it": noise words that are true of every card
// on the site and would otherwise be searched as part of the name.
const TOKENS: Record<string, SearchQueryFilters | null> = {
  signature: { sig: "1" },
  sig: { sig: "1" },
  overnumbered: { over: "1" },
  // No card name contains "ultimate" (checked 2026-09-24), so it is a safe filter.
  ultimate: { ult: "1" },
  promo: { promo: "1" },
  promos: { promo: "1" },
  showcase: { rarity: "Showcase" },
  riftbound: null,
  card: null,
  foil: null, // in no card name (checked 2026-12-28)
};

// The ambiguous half. Singular AND plural where both are safe; nothing here is
// mapped unless its collision count across the catalogue is zero or the
// alternative-match shape in buildCardWhere covers it.
//
// DELIBERATELY ABSENT: `rune`/`runes` (31 name collisions — "Fury Rune", "Rune
// Prison") and `legends` (one, "Hall of Legends"). Adding either would mean a
// search for a card by its own name is answered by a filter.
const SCOPED_TOKENS: Record<string, ScopedFilters> = {
  legend: { type: "Legend" },
  unit: { type: "Unit" },
  units: { type: "Unit" },
  spell: { type: "Spell" },
  spells: { type: "Spell" },
  gear: { type: "Gear" },
  battlefield: { type: "Battlefield" },
  battlefields: { type: "Battlefield" },
  fury: { domain: "Fury" },
  calm: { domain: "Calm" },
  mind: { domain: "Mind" },
  body: { domain: "Body" },
  chaos: { domain: "Chaos" },
  order: { domain: "Order" },
  colorless: { domain: "Colorless" },
  common: { rarity: "Common" },
  uncommon: { rarity: "Uncommon" },
  rare: { rarity: "Rare" },
  epic: { rarity: "Epic" },
};

/**
 * Split a raw search string into a name and the filters it names.
 *
 * Hyphens and underscores become spaces first, so "over-numbered" and "alt-art"
 * are the same input as their spaced forms. That is safe for the name half:
 * everything downstream runs it through `normalizeSearch`, which drops those
 * characters anyway.
 */
export function parseSearchQuery(raw: string): ParsedSearchQuery {
  const aliasSlugs = aliasSlugsFor(raw ?? "");
  let work = ` ${(raw ?? "").toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim()} `;

  const filters: SearchQueryFilters = {};
  for (const [pattern, f] of PHRASES) {
    const re = new RegExp(pattern.source, "g");
    if (re.test(work)) {
      Object.assign(filters, f);
      work = work.replace(new RegExp(pattern.source, "g"), " ");
    }
  }

  const scoped: ScopedFilters = {};
  const kept: string[] = [];
  for (const token of work.split(" ").filter(Boolean)) {
    if (token in TOKENS) {
      const f = TOKENS[token];
      if (f) Object.assign(filters, f);
      continue;
    }
    if (token in SCOPED_TOKENS) {
      Object.assign(scoped, SCOPED_TOKENS[token]);
      continue;
    }
    kept.push(token);
  }

  return { name: kept.join(" "), filters, scoped, aliasSlugs };
}

/** What is left of a typed name once a collector number and a set are read out of it (`readPrinting`). */
export interface PrintingReading {
  /** Every one of these is in the card's name. */
  words: string[];
  /** The collector number starts with one of these. */
  numbers: string[];
  /** The number after the slash, when it was typed. */
  total: string | null;
  setCode: string | null;
}

// "303a", "#242", "(r04a)", "174*/167", "sp1": a number as it is printed on a card, with or without the size of the set.
const NUMBER = /^[#(]*([a-z]{0,2})(\d{1,3})([a-z]?)(\*?)(?:\/(\d{1,3}))?\)*$/;
const SET_BY_WORD = new Map(SETS.flatMap((s) => [s.code, s.slug].map((w) => [w.toLowerCase(), s.code] as const)));

/** The ways a number is stored: "27" is "027/298", and a letter is upper case in some sets and lower case in others. */
function storedNumbers(prefix: string, digits: string, letter: string, star: string): string[] {
  const forms = prefix ? [digits, digits.padStart(2, "0")] : [digits.padStart(3, "0")];
  const letters = letter ? [letter, letter.toUpperCase()] : [""];
  return [...new Set(forms.flatMap((d) => letters.map((l) => `${prefix.toUpperCase()}${d}${l}${star}`)))];
}

/** The set a search names and nothing else ("origins", "OGN", "spirit forged set"), for the link to its page. PURE. */
export function setNamed(raw: string): { code: string; name: string; slug: string } | null {
  const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const q = flat((raw ?? "").toLowerCase().replace(/\b(riftbound|set|cards?|list|prices?)\b/g, " "));
  if (q.length < 3) return null;
  const s = SETS.find((x) => [x.code, x.name, x.slug].some((w) => flat(w) === q));
  return s ? { code: s.code, name: s.name, slug: s.slug } : null;
}

/**
 * A name typed with the number or the set of the printing ("ahri 303a", "Teemo 307", "RAD 174a", "body rune (r04a) vendetta"),
 * which no card name contains. Null when it holds neither. Like the scoped words, an ALTERNATIVE only: buildCardWhere and
 * guidePredicate try the whole phrase first, so this adds cards and never takes one away. PURE.
 */
export function readPrinting(name: string): PrintingReading | null {
  const out: PrintingReading = { words: [], numbers: [], total: null, setCode: null };
  const left: string[] = [];
  // "ogn123" is "ogn 123", and "#123" says it is a number (2027-01-02).
  const tokens = name.toLowerCase().split(/\s+/).filter(Boolean).flatMap((t) => {
    const glued = /^([a-z]{3})(\d{1,3}[a-z]?\*?(?:\/\d{1,3})?)$/.exec(t);
    return glued && SET_BY_WORD.has(glued[1]) ? [glued[1], glued[2]] : [t];
  });
  const hashed = tokens.some((t) => /^\(?#\d/.test(t));
  for (const token of tokens) {
    const n = NUMBER.exec(token);
    if (n && !out.numbers.length) {
      out.numbers = storedNumbers(n[1], n[2], n[3], n[4]);
      out.total = n[5] ?? null;
    } else if (/^\d{1,3}$/.test(token) && out.numbers.length && !out.total) out.total = token; // "038 167"
    else if (!out.setCode && SET_BY_WORD.has(token)) out.setCode = SET_BY_WORD.get(token)!;
    else left.push(token);
  }
  // A number alone is the plain match on the collector number, unless the set or the set's size narrows it.
  if (!out.setCode && !(out.numbers.length && (left.length || out.total || hashed))) return null;
  out.words = searchWords(left.join(" "));
  // A word that carries no letters or digits ("-") says nothing; one that was dropped for being a single letter does.
  if (left.some((w) => /^[a-z0-9]$/.test(w) && !out.words.length)) return null;
  return out;
}
