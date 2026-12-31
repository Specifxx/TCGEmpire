// The pack opener's maths: no React, no imports, so tests can pin it. The SAME FILE on every card site that opens packs
// (Rip the Box, RiftCompare, OP Compare, MTG Compare, DexCompare...): change all of them. Each site turns its own data into
// a `RipSource` (see the site's adapter); everything here works on that.

export interface RipCard {
  id: string;
  /** "" for a cheap card the site sends no name for: it is drawn as a plain card. */
  name: string;
  /** Market price in the smallest unit of the site's currency. */
  cents: number;
  img?: string | null;
  imgLg?: string | null;
}
export interface RipPool {
  /** What a reader calls it: "Epic", "Illustration Rare". */
  label: string;
  foil?: boolean;
  /** Rare to pull but nothing to look at (a showcase common): only its price can make it a hit. */
  plain?: boolean;
  cards: RipCard[];
}
/** `w`: the chance this slot holds a card of `pool`. A slot is one card, so its picks add up to 1. */
export interface RipPick { pool: string; w: number }
export interface RipSlot { label: string; picks: RipPick[] }
export interface RipProduct {
  key: string;
  name: string;
  /** The word in a sentence: "box", "bundle". */
  unit: string;
  packs: number;
  /** What it costs today, or null when nobody sells it yet. */
  price: number | null;
}
export interface RipSource {
  /** Where this visitor's own numbers are kept (site + set). */
  id: string;
  game: string;
  set: string;
  /** The wrapper's two colours. Our own design, never the publisher's art. */
  look: [string, string];
  /** Whose opener this is, on the card backs and the back of the wrapper. Three short words at most. */
  brand: { back: string[]; site: string };
  pools: Record<string, RipPool>;
  slots: RipSlot[];
  products: RipProduct[];
  /** Where our own total starts counting: a dollar when left out, 0 on a site whose box value counts every card. */
  floor?: number;
}

/** One visitor's own numbers. Anything left out is ours. */
export interface Edits {
  /** Copies of a pool per pack, on average (0.25 = 1 in 4 packs). */
  odds?: Record<string, number>;
  packs?: Record<string, number>;
  price?: Record<string, number>;
  /** Cards under this count as nothing. */
  floor?: number;
  /** What they would sell a card for, as a share of its market price (1 = all of it). */
  sell?: number;
}

/** Cards under a dollar are bulk: they list at cents and nobody buys them one at a time. */
export const BULK = 100;
export const edited = (e: Edits | null | undefined): boolean =>
  !!e && (Object.keys(e.odds ?? {}).length > 0 || Object.keys(e.packs ?? {}).length > 0 || Object.keys(e.price ?? {}).length > 0 || e.floor != null || e.sell != null);

/** Copies of each pool one pack holds on average. */
export function copies(slots: RipSlot[]): Record<string, number> {
  const o: Record<string, number> = {};
  for (const s of slots) for (const p of s.picks) o[p.pool] = (o[p.pool] ?? 0) + p.w;
  return o;
}

/** One change to a visitor's numbers; null puts ours back. Null comes out when nothing of theirs is left. */
export function change(e: Edits | null, k: "odds" | "packs" | "price", key: string, v: number | null): Edits | null {
  const part = { ...(e?.[k] ?? {}) };
  if (v == null) delete part[key];
  else part[key] = v;
  const n: Edits = { ...e, [k]: part };
  if (!Object.keys(part).length) delete n[k];
  return edited(n) ? n : null;
}

/** The pick a slot falls back to: its most common one. It takes whatever the others leave, so it is never typed in. */
export const fillerOf = (s: RipSlot): string => s.picks.reduce((a, b) => (b.w > a.w ? b : a), s.picks[0]).pool;

/** The pools a visitor may change, rarest first: the ones that are never a slot's fallback. A pool whose key starts with "-"
 *  (cards nobody can price) is never one of them. */
export function editable(slots: RipSlot[]): string[] {
  const fill = new Set(slots.map(fillerOf));
  const c = copies(slots);
  return Object.keys(c).filter((k) => !k.startsWith("-") && !fill.has(k) && c[k] > 0).sort((a, b) => c[a] - c[b]);
}

/** The most copies per pack a pool can have: every slot it can sit in holds it. */
export function mostCopies(slots: RipSlot[], pool: string): number {
  let sum = 0, top = 0;
  for (const s of slots) for (const p of s.picks) if (p.pool === pool) { sum += p.w; top = Math.max(top, p.w); }
  return top > 0 ? sum / top : 0;
}

/** The slots with the visitor's odds in them. Each slot still adds up to 1: the fallback takes what is left, and when the
 *  typed odds ask for more than one card in a slot they are scaled down together. */
export function applyOdds(slots: RipSlot[], odds: Record<string, number> | undefined): RipSlot[] {
  if (!odds || !Object.keys(odds).length) return slots;
  const base = copies(slots);
  const can = new Set(editable(slots));
  const ratio = (k: string) => {
    const want = odds[k];
    if (want == null || !Number.isFinite(want) || !can.has(k)) return 1;
    return Math.max(0, Math.min(want, mostCopies(slots, k))) / base[k];
  };
  return slots.map((s) => {
    if (!s.picks.some((p) => ratio(p.pool) !== 1)) return s;
    const fill = fillerOf(s);
    const total = s.picks.reduce((t, p) => t + p.w, 0);
    let rest = s.picks.map((p) => (p.pool === fill ? { ...p, w: 0 } : { ...p, w: p.w * ratio(p.pool) }));
    const sum = rest.reduce((t, p) => t + p.w, 0);
    if (sum > total) rest = rest.map((p) => ({ ...p, w: (p.w * total) / sum }));
    let left = Math.max(0, total - sum);
    return { ...s, picks: rest.map((p) => { if (p.pool !== fill) return p; const w = left; left = 0; return { ...p, w }; }) };
  });
}

/** What a card counts for with a bulk floor and a share of market. */
export const worth = (cents: number, floor = 0, sell = 1): number => (cents >= floor ? cents * sell : 0);

export function poolMean(pool: RipPool | undefined, floor = 0): number {
  if (!pool?.cards.length) return 0;
  return pool.cards.reduce((s, c) => s + worth(c.cents, floor), 0) / pool.cards.length;
}

/** The average value of one pack. */
export function packValue(src: Pick<RipSource, "pools">, slots: RipSlot[], floor = 0, sell = 1): number {
  const mean: Record<string, number> = {};
  let ev = 0;
  for (const s of slots) for (const p of s.picks) ev += p.w * (mean[p.pool] ??= poolMean(src.pools[p.pool], floor));
  return ev * sell;
}

/** The chance one pack holds at least one card of each pool. */
export function chances(slots: RipSlot[]): Record<string, number> {
  const o: Record<string, number> = {};
  for (const s of slots) for (const p of s.picks) o[p.pool] = 1 - (1 - (o[p.pool] ?? 0)) * (1 - p.w);
  return o;
}

/** base (no effect), foil (a foil printing), holo (a hit) or ultra (rarer than 1 in 20 packs, or a dear card). Drawing only. */
export type Tier = "base" | "foil" | "holo" | "ultra";
export function tierOf(cents: number, chance: number, foil = false): Tier {
  if (chance < 0.05 || cents >= 5000) return "ultra";
  if (chance < 0.3 || cents >= 1000) return "holo";
  return foil ? "foil" : "base";
}

/** mulberry32: a small seeded generator, so a shared box can be replayed. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Pull { card: RipCard; pool: string; slot: string }

/** Deal one pack. No card twice in a pack while its pool has another. */
export function deal(src: Pick<RipSource, "pools">, slots: RipSlot[], r: () => number): Pull[] {
  const out: Pull[] = [];
  const seen = new Set<string>();
  for (const slot of slots) {
    let x = r();
    let pick = slot.picks[slot.picks.length - 1];
    for (const p of slot.picks) {
      if (x < p.w) { pick = p; break; }
      x -= p.w;
    }
    const cards = src.pools[pick.pool]?.cards;
    const y = r();
    if (!cards?.length) continue;
    let i = Math.floor(y * cards.length);
    for (let k = 0; k < cards.length && seen.has(`${pick.pool}:${cards[i].id}`); k++) i = (i + 1) % cards.length;
    seen.add(`${pick.pool}:${cards[i].id}`);
    out.push({ card: cards[i], pool: pick.pool, slot: slot.label });
  }
  return out;
}

/** Everything a page or the opener needs once the visitor's numbers are in. */
export interface Applied {
  mine: boolean;
  slots: RipSlot[];
  floor: number;
  sell: number;
  products: RipProduct[];
}
export function applied(src: RipSource, e: Edits | null | undefined): Applied {
  return {
    mine: edited(e),
    slots: applyOdds(src.slots, e?.odds),
    floor: e?.floor ?? src.floor ?? BULK,
    sell: e?.sell ?? 1,
    products: src.products.map((p) => ({ ...p, packs: e?.packs?.[p.key] ?? p.packs, price: e?.price?.[p.key] ?? p.price })),
  };
}

/** The share of boxes whose pulls are worth the price or more, by opening `boxes` of them (same seed, same answer). */
export function beats(src: Pick<RipSource, "pools">, a: Pick<Applied, "slots" | "floor" | "sell">, packs: number, price: number, boxes = 2000, seed = 7): number {
  const r = rng(seed);
  // Flat tables: this runs on a phone.
  const vals: Record<string, number[]> = {};
  for (const s of a.slots) for (const p of s.picks) vals[p.pool] ??= (src.pools[p.pool]?.cards ?? []).map((c) => worth(c.cents, a.floor, a.sell));
  let wins = 0;
  for (let b = 0; b < boxes; b++) {
    let v = 0;
    for (let n = 0; n < packs; n++)
      for (const s of a.slots) {
        let x = r(), pool = s.picks[s.picks.length - 1].pool;
        for (const p of s.picks) { if (x < p.w) { pool = p.pool; break; } x -= p.w; }
        const c = vals[pool];
        if (c.length) v += c[Math.floor(r() * c.length)];
      }
    if (v >= price) wins++;
  }
  return wins / boxes;
}

/** Clean what storage or a shared link gives: only known pools and products, only sane numbers. Null when nothing is left. */
export function cleanEdits(src: RipSource, raw: unknown): Edits | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const pick = (o: unknown, keys: string[], min: number, max: number, whole = false) => {
    const out: Record<string, number> = {};
    if (o && typeof o === "object") for (const k of keys) {
      const v = Number((o as Record<string, unknown>)[k]);
      if ((o as Record<string, unknown>)[k] != null && Number.isFinite(v) && v >= min && v <= max) out[k] = whole ? Math.round(v) : v;
    }
    return Object.keys(out).length ? out : undefined;
  };
  const num = (v: unknown, min: number, max: number) => (v != null && Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : undefined);
  const prods = src.products.map((p) => p.key);
  const e: Edits = {
    odds: pick(r.odds, editable(src.slots), 0, 40),
    packs: pick(r.packs, prods, 1, 400, true),
    price: pick(r.price, prods, 0, 1e9, true),
    floor: num(r.floor, 0, 1e7),
    sell: num(r.sell, 0.01, 1),
  };
  for (const k of Object.keys(e) as (keyof Edits)[]) if (e[k] === undefined) delete e[k];
  return edited(e) ? e : null;
}

/** "1 in 24", "2.5 a pack". */
export function rateText(n: number): string {
  if (n <= 0) return "never";
  if (n >= 1) return `${trim(n)} a pack`;
  return `1 in ${trim(1 / n)}`;
}
export const trim = (n: number): string => (n >= 100 ? String(Math.round(n)) : String(Number(n.toFixed(n >= 10 ? 1 : 2))));
