// SEARCH GOES TO THE BOX (owner, 2026-12-18: "we need boxes and cases everywhere"; boxes and cases plan W3). A typed query that names
// a set ("origins", "SFD", "spiritforged booster box") or a sealed product type ("booster box", "case", "display", "bundle") is a
// shopper looking for sealed: the dropdown's FIRST rows become that set's case and box (lib/sealed-rank.ts order: popular set first,
// then case, box, bundle; only rows with a live paid listing, TCGplayer's or an eBay listing we hold), above the cards, in a
// "Boxes and cases" block (event `search_sealed` k=seen|click). Any other query keeps today's order. Pure; /api/search calls it on the
// matches it already made (no new read). From BX_START (Tue 22 Dec, weekend rhythm) on; before that, today's order.
import { SETS } from "./constants";
import { orderSealed } from "./sealed-rank";
import { BX_START } from "./bx-boot";

export interface BoxFirstGroup {
  name: string;
  productType: string;
  setCode: string | null;
  storeCount: number;
  listings: { retailer: string; priceCents: number; url: string; inStock: boolean }[];
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const TYPE_WORDS = /\b(booster box(es)?|boxes|box|cases?|displays?|bundles?|sealed)\b/;

/** The set the query names (by name, slug or code), or null. Pure. */
export function setOfQuery(q: string): string | null {
  const f = ` ${fold(q)} `;
  for (const s of SETS) {
    const names = [s.name, s.slug.replace(/-/g, " "), s.code].map(fold).filter((x) => x.length >= 3);
    if (names.some((n) => f.includes(` ${n} `) || (n.length >= 5 && f.includes(n)))) return s.code;
  }
  return null;
}

const live = (g: BoxFirstGroup) => g.listings.some((l) => (l.retailer === "tcgplayer" || l.retailer.startsWith("ebay")) && l.inStock && l.priceCents > 0 && !!l.url);

/** Reorder the sealed matches and say whether the case/box block leads the dropdown. Pure. */
export function boxFirst<G extends BoxFirstGroup>(matches: readonly G[], q: string, now: number = Date.now()): { sealed: G[]; lead: number } {
  if (now < Date.parse(BX_START) || matches.length === 0) return { sealed: [...matches], lead: 0 };
  const set = setOfQuery(q);
  const typed = TYPE_WORDS.test(fold(q));
  if (!set && !typed) return { sealed: [...matches], lead: 0 };
  const ranked = orderSealed(matches, (g) => ({ set: g.setCode, type: `${g.productType} ${g.name}`, pop: g.storeCount, live: live(g) }), {
    limit: 2,
    tiers: [0, 1],
    firstSet: set,
  });
  const leadRows = set ? ranked.filter((g) => g.setCode === set) : ranked;
  return { sealed: [...leadRows, ...matches.filter((g) => !leadRows.includes(g))], lead: leadRows.length };
}
