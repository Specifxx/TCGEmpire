// A Riftbound set in the shape the shared pack opener and its "Edit values" sheet read (components/rip).
// The simulator and the Box EV calculator build the SAME source (same id, same slots), so a visitor's own odds follow them from
// one to the other. Slots and rates are lib/pack-composition.ts and lib/box-ev.ts: Riot's, with our two inferences named there.
// Money is in the visitor's currency: TCGplayer's US market price at our rate, never rounded here, so the sheet's average is the
// calculator's to the cent.

import { DEFAULT_SPECIALS_PER_BOX, derivedRates, POOL_LABEL, POOL_ORDER, ULTIMATE_PER_PACK_BY_SET, type PoolKey } from "./box-ev";
import { USD_TO } from "./fx";
import { FOIL_UPGRADE_CHANCE, LEGEND_SHARE, PACKS_PER_BOX, slotCount } from "./pack-composition";
import type { RipCard, RipSlot, RipSource } from "@/components/rip/kit";

/** The foil slot's ordinary card, and the token or rune: real cards in the simulator, not counted by the calculator. */
export type RiftPool = PoolKey | "Foil" | "Rune";

/** One card as /api/games/pack-pool sends it. */
export interface PoolCardOut {
  id: string;
  slug: string | null;
  name: string;
  /** Collector number. */
  no: string;
  pool: PoolKey | "Rune";
  img: string;
  big: string | null;
  usd: number;
}

/** Wrapper colours, one pair per set in turn. Our own design: never Riot's art. */
const LOOKS: [string, string][] = [
  ["#0f6b53", "#f2c14e"], ["#1f3f8f", "#7fd6e8"], ["#8c2f39", "#f6b26b"], ["#5b2a86", "#e58fb1"], ["#a34a12", "#ffd86b"], ["#14535c", "#b6e36c"],
];

/** What our own numbers rest on, for the "Edit values" sheet. */
export const RIFT_ODDS_SOURCE = "Ours are Riot's published rates. Showcase and how often the plain foil upgrades are our estimates.";

/**
 * A set's pack, slot by slot. Every slot adds up to 1.
 *
 * The chase prints ride on the foil slot. What is left of it is an ordinary foil, or, FOIL_UPGRADE_CHANCE of the time, a Rare
 * or an Epic in the rare slots' own proportion. Riot's "1 Epic in 4 packs" is about the whole pack, so the rare slots
 * give up exactly what the foil slot adds. The calculator leaves the plain foil out (`plainFoil: false`), and there the rare slots carry it all.
 */
export function riftSlots(setCode: string, counts: ReadonlyMap<PoolKey, number>, opts: { plainFoil: boolean; rune?: boolean }): RipSlot[] {
  const has = (k: PoolKey) => (counts.get(k) ?? 0) > 0;
  const rates = derivedRates({
    counts: new Map(counts), packs: PACKS_PER_BOX, specialsPerBox: DEFAULT_SPECIALS_PER_BOX,
    ultimatePerPack: ULTIMATE_PER_PACK_BY_SET[setCode], setCode,
  });
  const n = (k: string) => slotCount(k, setCode);
  const many = (count: number, s: RipSlot): RipSlot[] => Array.from({ length: count }, () => ({ label: s.label, picks: s.picks.map((p) => ({ ...p })) }));

  const chase = (["Ultimate", "Signature", "Overnumbered", "AltArt", "Showcase"] as const).filter((k) => rates[k] > 0).map((k) => ({ pool: k as string, w: rates[k] }));
  const left = 1 - chase.reduce((t, p) => t + p.w, 0);
  const upgrade = opts.plainFoil && has("Rare") ? left * FOIL_UPGRADE_CHANCE : 0;
  const epic = has("Epic") ? rates.Epic / (n("rare") + upgrade) : 0;

  const rare = [...(epic > 0 ? [{ pool: "Epic", w: epic }] : []), { pool: "Rare", w: 1 - epic }];
  const foil = [
    ...chase,
    ...(upgrade > 0 ? rare.map((p) => ({ pool: p.pool, w: p.w * upgrade })) : []),
    { pool: "Foil", w: left - upgrade },
  ];
  return [
    ...many(n("common"), { label: "Common", picks: [{ pool: "Common", w: 1 }] }),
    ...many(n("uncommon"), { label: "Uncommon", picks: [{ pool: "Uncommon", w: 1 }] }),
    ...(opts.rune ? [{ label: "Rune", picks: [{ pool: "Rune", w: 1 }] }] : []),
    ...many(n("legend"), { label: "Legend or Battlefield", picks: [{ pool: "Legend", w: LEGEND_SHARE }, { pool: "Battlefield", w: 1 - LEGEND_SHARE }] }),
    ...many(n("rare"), { label: "Rare or better", picks: rare }),
    { label: "Foil", picks: foil },
  ];
}

export interface RiftRipSet {
  code: string;
  name: string;
  /** Per pool, each card's US price in cents (0 when unpriced). The calculator sends prices alone. */
  pools: Partial<Record<RiftPool, readonly { id?: string; name?: string; usd: number; img?: string; big?: string | null }[]>>;
  /** The box price in `currency`, or null. */
  priceCents: number | null;
  currency: string;
}

/** Cards by the slot they come out of. */
export function poolsOf(cards: readonly PoolCardOut[]): RiftRipSet["pools"] {
  const pools: Partial<Record<RiftPool, PoolCardOut[]>> = {};
  for (const c of cards) (pools[c.pool] ??= []).push(c);
  pools.Foil = [...(pools.Common ?? []), ...(pools.Uncommon ?? [])];
  return pools;
}

/** Plain cards; everything else in a Riftbound pack is a foil. */
const PLAIN = new Set<string>(["Common", "Uncommon", "Rune", "Legend", "Battlefield"]);

export function riftSource(set: RiftRipSet): RipSource {
  const fx = USD_TO[set.currency] ?? 1;
  const card = (c: { id?: string; name?: string; usd: number; img?: string; big?: string | null }, i: number): RipCard => ({
    id: c.id ?? String(i), name: c.name ?? "", cents: c.usd * fx, img: c.img ?? null, imgLg: c.big ?? c.img ?? null,
  });
  const simulator = !!set.pools.Foil;
  const keys = POOL_ORDER.filter((k) => set.pools[k]?.length);
  const label = (k: RiftPool) => (k === "Foil" ? "Foil common or uncommon" : k === "Rune" ? "Rune" : POOL_LABEL[k]);
  const pools: RipSource["pools"] = {};
  for (const k of [...keys, "Foil", "Rune"] as RiftPool[]) {
    if (k === "Rune" && !set.pools.Rune?.length) continue;
    pools[k] = { label: label(k), foil: !PLAIN.has(k), cards: (set.pools[k] ?? []).map(card) };
  }
  return {
    id: `rift:${set.code}:${set.currency}`,
    game: "Riftbound",
    set: set.name,
    look: LOOKS[[...set.code].reduce((t, c) => t + c.charCodeAt(0), 0) % LOOKS.length]!,
    brand: { back: ["Rift", "Compare"], site: "riftcompare.com" },
    pools,
    slots: riftSlots(set.code, new Map(keys.map((k) => [k, set.pools[k]!.length])), { plainFoil: simulator, rune: !!set.pools.Rune?.length }),
    products: [{ key: "box", name: "Booster box", unit: "box", packs: PACKS_PER_BOX, price: set.priceCents }],
    // The calculator counts every card, so the simulator does too.
    floor: 0,
  };
}
