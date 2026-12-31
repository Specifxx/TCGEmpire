// SEALED RANKING: "popular set first, then case, box, bundle" (owner, 2026-12-18: "we need boxes and cases everywhere"; plan
// strategy/boxes-cases-plan-2026-12-18.md, S0 and S1; DECISIONS.md "Boxes and cases programme"). The SAME FILE in every card
// repo (Rift, Dex, MTG, and each site moved onto the Dex engine): pure, no React, no network, no database. Each site maps its own
// products to RankItem; this file never names a game.
//
// The rule, for every surface of the programme (search, rails, phone strip, guide box, list order):
//   1. sets ranked by demand: the sum of their sealed products' popularity (views + clicks × CLICK_WEIGHT, the site's own
//      demand.json through home-rank.ts), times a set boost (a new set or open pre-order, where the site has one);
//   2. inside a set, in order: the CASE, the BOOSTER BOX or display, then the set's big product (bundle, ETB, collection, Commander
//      deck display); packs, single decks and inserts only to reach a surface's minimum;
//   3. a product is emitted ONLY with a live paid row (TCGplayer's own in-stock listing, an eBay listing we hold, or for an eBay arm a
//      tagged search): a case with no live row is skipped, never shown dead.
// The takeover keeps its own order (cases first network-wide, lib/takeover-sealed.ts): another thread owns it.
//
// caseMaths (S1): "boxes per case" ONLY from the product's own title ("6 Booster Box Case", "Case of 12", "12-Box Case",
// "(6 Boxes)"). No number in the title, no per-box figure: the case price alone. Never invented.

/** 0 case, 1 booster box / display, 2 big product (bundle, ETB, collection…), 3 the rest. */
export type SealedTier = 0 | 1 | 2 | 3;
export type SealedTierName = "case" | "box" | "bundle" | "other";

export interface TierOptions {
  /** Types (lower-case words) that count as the BOX tier on this site (Dex: "elite trainer box", "etb"). */
  boxAlso?: readonly string[];
}

const has = (t: string, words: readonly string[]) => words.some((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(t));

/** The tier of a product type or name. Pure. */
export function sealedTier(typeOrName: string, opts: TierOptions = {}): SealedTier {
  const t = typeOrName.toLowerCase();
  if (/\bbulk runes\b|\binsert\b|\bsleeves?\b|\bplaymat\b|\bbinder\b|\bdeck box\b/.test(t)) return 3;
  // A "Booster Display Case" is a sealed case (every Magic and Riftbound one is named so); until 31 Dec 2026 it was read as a storage case.
  if (/\bcase\b/.test(t) && !/\b(?:carrying|storage|acrylic|magnetic|protective) (?:display )?case\b|\bcase (?:fresh|files?)\b|\bfresh from (?:the )?case\b/.test(t)) return 0;
  if (opts.boxAlso && has(t, opts.boxAlso)) return 1;
  if (/\bbooster box\b|\bdisplay\b|\bbooster display\b|\bhobby box\b/.test(t)) return 1;
  if (/\bbundle\b|\bbox set\b|\bcollection\b|\bkit\b|\belite trainer box\b|\betb\b|\bgift box\b|\bproving grounds\b|\bstarter set\b|\bcommander deck display\b|\bedition\b|\bchampion'?s box\b|\btin display\b/.test(t))
    return 2;
  return 3;
}

export const TIER_NAMES: readonly SealedTierName[] = ["case", "box", "bundle", "other"];

/** The `sealed_tier` value a buy_click carries ("single" is the caller's). Pure. */
export const tierName = (typeOrName: string, opts: TierOptions = {}): SealedTierName => TIER_NAMES[sealedTier(typeOrName, opts)];

export interface RankItem {
  /** The set the product belongs to; null = a set of its own. */
  set: string | null;
  /** Product type (or name, when the site keeps no type). */
  type: string;
  /** Popularity: views + clicks × CLICK_WEIGHT (home-rank's demandOf). 0 when unknown. */
  pop: number;
  /** Has a live paid row (rule 3). */
  live: boolean;
}

export interface OrderOptions extends TierOptions {
  limit: number;
  /** Fill with tier-3 products up to this many when the case/box/bundle tiers fall short. */
  min?: number;
  /** A set's multiplier (new set, open pre-order). Default 1. */
  setBoost?: (set: string) => number;
  /** Only these tiers (e.g. [0, 1] for "case and box"). */
  tiers?: readonly SealedTier[];
  /** Put this set first whatever its demand (page context: the set being viewed). */
  firstSet?: string | null;
  /** Leave these out (the product being viewed). */
  skip?: (index: number) => boolean;
}

/** Sets ranked by summed popularity × boost, highest first; ties keep first-seen order. Pure. */
export function rankSets(items: readonly RankItem[], setBoost?: (set: string) => number): string[] {
  const score = new Map<string, number>();
  const first = new Map<string, number>();
  items.forEach((it, i) => {
    const s = it.set ?? `\u0000${i}`;
    score.set(s, (score.get(s) ?? 0) + Math.max(0, it.pop || 0));
    if (!first.has(s)) first.set(s, i);
  });
  return [...score.keys()]
    .map((s) => ({ s, v: (score.get(s) ?? 0) * (setBoost && !s.startsWith("\u0000") ? setBoost(s) : 1), i: first.get(s)! }))
    .sort((a, b) => b.v - a.v || a.i - b.i)
    .map((r) => r.s);
}

/** "Popular set first, then case, box, bundle", live paid rows only. Returns the items (not copies), at most `limit`. Pure. */
export function orderSealed<T>(items: readonly T[], get: (t: T) => RankItem, opts: OrderOptions): T[] {
  const rows = items
    .map((t, i) => ({ t, i, r: get(t) }))
    .filter((x) => x.r.live && !(opts.skip && opts.skip(x.i)))
    .map((x) => ({ ...x, tier: sealedTier(x.r.type, opts), set: x.r.set ?? `\u0000${x.i}` }));
  const sets = rankSets(
    rows.map((x) => x.r),
    opts.setBoost,
  );
  // rankSets keys set-less items by their index in `rows`; re-key them to match.
  const keyOf = (x: (typeof rows)[number], j: number) => (x.r.set ?? `\u0000${j}`);
  const pos = new Map(sets.map((s, k) => [s, k]));
  const want = (tier: SealedTier) => (opts.tiers ? opts.tiers.includes(tier) : tier < 3);
  const sorted = rows
    .map((x, j) => ({ ...x, sp: x.r.set && opts.firstSet && x.r.set === opts.firstSet ? -1 : (pos.get(keyOf(x, j)) ?? 1e9) }))
    .sort((a, b) => a.sp - b.sp || a.tier - b.tier || b.r.pop - a.r.pop || a.i - b.i);
  const main = sorted.filter((x) => want(x.tier));
  let out = main;
  if (opts.min && main.length < opts.min) {
    const extra = sorted.filter((x) => !want(x.tier));
    out = [...main, ...extra.slice(0, opts.min - main.length)];
  }
  return out.slice(0, opts.limit).map((x) => x.t);
}

/** Page context first (W4): up to `n` case/box products of the page's own set move to the front, case then box, skipping the
 *  product being viewed; the rest keep their order. Pure. */
export function pinContext<T>(items: readonly T[], get: (t: T) => { set: string | null; type: string }, ctx: { set: string | null; self?: (t: T) => boolean; n?: number }, opts: TierOptions = {}): T[] {
  const rest = ctx.self ? items.filter((t) => !ctx.self!(t)) : [...items];
  if (!ctx.set) return rest;
  const pinned = rest
    .map((t, i) => ({ t, i, g: get(t) }))
    .filter((x) => x.g.set === ctx.set && sealedTier(x.g.type, opts) <= 1)
    .sort((a, b) => sealedTier(a.g.type, opts) - sealedTier(b.g.type, opts) || a.i - b.i)
    .slice(0, ctx.n ?? 2)
    .map((x) => x.t);
  return [...pinned, ...rest.filter((t) => !pinned.includes(t))];
}

/** How many boxes (or packs, displays…) the product's own title says the case holds, or null. Pure. */
export function caseCount(title: string): number | null {
  const t = title.toLowerCase();
  // Most specific first; a set code ("OP-13", "EB-02") is never a count, nor a volume or a name's own number before "Booster Box Case"
  // ("Vol.2 - Booster Box Case", "TEKKEN 8 Booster Box Case": read as 2 and 8 boxes until 2026-12-31).
  const pats = [
    /\bcase\s+of\s+(\d{1,2})\b/,
    /\((\d{1,2})\s+(?:booster\s+)?(?:box(?:es)?|displays?|bundles?)\)/,
    /\bcase\s*\((\d{1,2})\s*(?:x|boxes|ct)?\)/,
    /(?<![a-z0-9]-)(?<![a-z0-9])(\d{1,2})(?:\s+|-)?(?:box(?:es)?|displays?|bundles?)\s+(?:booster\s+)?case\b/,
    /(?<![a-z0-9]-)(?<![a-z0-9])(\d{1,2})[\s-]*(?:ct|count|pack)\s+(?:display\s+)?case\b/,
  ];
  for (const p of pats) {
    const m = t.match(p);
    if (m) {
      const n = Number(m[1]);
      if (n >= 2 && n <= 24) return n;
    }
  }
  return null;
}

export interface CaseMaths {
  casePriceCents: number;
  /** From the case's title only, else null. */
  count: number | null;
  /** casePrice / count, rounded down to the cent, else null. */
  perBoxCents: number | null;
  /** The case costs less per box than the box's price shown (only with a count). Never call it "cheapest". */
  saves: boolean;
}

/** The case of a box as the price list shows it. Null without both prices. Pure. */
export function caseMaths(box: { priceCents: number | null | undefined }, kase: { priceCents: number | null | undefined; title: string }): CaseMaths | null {
  if (!kase.priceCents || kase.priceCents <= 0) return null;
  const count = caseCount(kase.title);
  const perBoxCents = count ? Math.floor(kase.priceCents / count) : null;
  const saves = !!(perBoxCents && box.priceCents && box.priceCents > 0 && perBoxCents < box.priceCents);
  return { casePriceCents: kase.priceCents, count, perBoxCents, saves };
}
