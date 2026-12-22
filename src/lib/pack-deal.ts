// ONE VIRTUAL PACK, DEALT (2026-12-22). Pure: no database and no request, so the deal is tested by opening thousands of
// packs (tests/pack-deal.test.ts) instead of by reading the route's source.
//
// Slots and rates come from lib/pack-composition.ts; pools and chase rates from lib/box-ev.ts, so the simulator and the
// box calculator open the same pack. Moving the deal here put three things right that nobody had measured:
//   • an upgraded foil was ALWAYS an Epic, which made Epics about 1 in 2.3 packs against Riot's 1 in 4;
//   • the rune slot dealt Radiance's Showcase runes in half of its packs, against Riot's "very rarely";
//   • Radiance's Ultimate came up at a Signature's odds, about 1 pack in 720, against the 1 in 4,000 reported for it.
import {
  derivedRates,
  NO_BOOSTER_SETS,
  poolOf,
  POOL_ORDER,
  ULTIMATE_PER_PACK_BY_SET,
  type PoolCard,
  type PoolKey,
} from "./box-ev";
import { hasSetGallery, isPreorderSetCode, SETS, type SetInfo } from "./constants";
import { EPIC_UPGRADE_PER_RARE_SLOT, FOIL_UPGRADE_CHANCE, LEGEND_SHARE, PACKS_PER_BOX, slotCount } from "./pack-composition";

/** What the deal needs to know about a card. Rows carry more (name, picture, prices) and come back untouched. */
export interface DealCard extends PoolCard {
  id: string;
  type: string;
}

export interface DealtPack<T> {
  /** In reveal order: the bulk first, the best card of the pack last. */
  cards: T[];
  /** False when the set has no basic rune in our catalogue, so this pack is one card short of 14. */
  runeSlotDealt: boolean;
}

/** The set's cards by pack slot. Promos are not pack pulls and land nowhere. */
function sortIntoPools<T extends DealCard>(rows: readonly T[]): { runes: T[]; pool: (key: PoolKey) => T[] } {
  const byPool = new Map<PoolKey, T[]>();
  const runes: T[] = [];
  for (const c of rows) {
    const key = poolOf(c);
    if (!key) continue;
    if (c.type === "Rune") {
      // Runes carry an ordinary rarity, so they are kept out of every other slot. Their own slot holds the basic
      // printings only: Riot says a special alternate-art rune turns up "very rarely" and gives no number, and drawing
      // evenly from every rune we list would hand one out in half of all packs. The page says so.
      if (key === "Common") runes.push(c);
      continue;
    }
    const list = byPool.get(key);
    if (list) list.push(c);
    else byPool.set(key, [c]);
  }
  return { runes, pool: (key) => byPool.get(key) ?? [] };
}

/**
 * Can these cards fill every slot of this set's pack? A set part-way through import (a few chase prints and no commons
 * yet) can't, and must not be dealt as a pack of whatever there is.
 */
export function canFillPack(rows: readonly DealCard[], setCode: string): boolean {
  const { pool } = sortIntoPools(rows);
  const enough = (key: PoolKey, slot: string) => pool(key).length >= slotCount(slot, setCode);
  if (!enough("Common", "common") || !enough("Uncommon", "uncommon") || !enough("Rare", "rare")) return false;
  return slotCount("legend", setCode) === 0 || (pool("Legend").length > 0 && pool("Battlefield").length > 0);
}

/** Deal one pack. No card appears twice in it. `random` is replaced by a seeded one in the tests. */
export function dealPack<T extends DealCard>(rows: readonly T[], setCode: string, random: () => number = Math.random): DealtPack<T> {
  const { runes, pool } = sortIntoPools(rows);
  const used = new Set<string>();
  const draw = (from: readonly T[]): T[] => {
    const fresh = from.filter((c) => !used.has(c.id));
    if (!fresh.length) return [];
    const card = fresh[Math.floor(random() * fresh.length)];
    used.add(card.id);
    return [card];
  };
  const drawMany = (from: readonly T[], n: number): T[] => Array.from({ length: n }).flatMap(() => draw(from));

  // Riot: an Epic replaces a card in a rare slot, and two in one pack is possible, so each slot is rolled on its own.
  const rareOrEpic = (): T[] => draw(random() < EPIC_UPGRADE_PER_RARE_SLOT && pool("Epic").length ? pool("Epic") : pool("Rare"));

  // The chase prints ride on the foil slot, rarest first off ONE roll, so a pack never holds two of them. The rates are
  // the calculator's: Riot's published table, a set's own Ultimate rate, and 0 for a tier this set does not print.
  const counts = new Map<PoolKey, number>(POOL_ORDER.map((k) => [k, pool(k).length]));
  const rates = derivedRates({
    counts,
    packs: PACKS_PER_BOX,
    specialsPerBox: 0,
    ultimatePerPack: ULTIMATE_PER_PACK_BY_SET[setCode],
    setCode,
  });
  const foil = (): T[] => {
    let roll = random();
    for (const key of ["Ultimate", "Signature", "Overnumbered", "AltArt"] as const) {
      if (roll < rates[key]) return draw(pool(key));
      roll -= rates[key];
    }
    // No chase card: "most of the time" a common or uncommon. An upgrade is an Epic as often as a rare slot is.
    if (random() < FOIL_UPGRADE_CHANCE) return rareOrEpic();
    return draw([...pool("Common"), ...pool("Uncommon")]);
  };

  const bulk = [...drawMany(pool("Common"), slotCount("common", setCode)), ...drawMany(pool("Uncommon"), slotCount("uncommon", setCode))];
  const rune = draw(runes);
  const legend = slotCount("legend", setCode) ? draw(pool(random() < LEGEND_SHARE ? "Legend" : "Battlefield")) : [];
  const hits = [...Array.from({ length: slotCount("rare", setCode) }).flatMap(rareOrEpic), ...foil()];

  // The three cards a pack is opened for come last, the best of them last of all.
  const tier = (c: T) => POOL_ORDER.indexOf(poolOf(c)!);
  hits.sort((a, b) => tier(a) - tier(b));

  return { cards: [...bulk, ...rune, ...legend, ...hits], runeSlotDealt: rune.length > 0 };
}

// ── Which sets can be opened ─────────────────────────────────────────────────

/** How much of an upcoming set's numbered run we need, each card with a picture, before its packs open here. */
export const FULL_LIST_SHARE = 0.95;

/** Is (nearly) every numbered card of this set in our catalogue? False while the set's printed total is unknown. */
export function listIsFull(set: Pick<SetInfo, "totalCards">, rows: readonly Pick<PoolCard, "collectorNumber">[]): boolean {
  const total = set.totalCards;
  if (!total) return false;
  const seen = new Set<number>();
  for (const c of rows) {
    const m = /^(\d+)\/\d+$/.exec(c.collectorNumber);
    if (m && Number(m[1]) >= 1 && Number(m[1]) <= total) seen.add(Number(m[1]));
  }
  return seen.size >= total * FULL_LIST_SHARE;
}

/** SETS newest first. Our three oldest sets carry no date, so between two of those the later entry is the newer set. */
export function newestFirst(): SetInfo[] {
  return SETS.map((set, at) => ({ set, at }))
    .sort((a, b) => (b.set.releasedOn ?? "").localeCompare(a.set.releasedOn ?? "") || b.at - a.at)
    .map((x) => x.set);
}

export interface OpenableSet {
  code: string;
  name: string;
  slug: string;
  /** The street date of a set that is not out yet, so the page can say when; null once it is. */
  upcomingOn: string | null;
}

/**
 * The sets whose packs can be opened, newest first, so the first is the default.
 *
 * Every released set sold in booster packs. An upcoming set joins BY ITSELF once its full list is in the catalogue
 * (Riot's daily previews end about two weeks before the street date) and every slot of its pack can be filled: that is
 * when people want to open it and can't buy it yet.
 */
export async function openableSets(cardsOf: (setCode: string) => Promise<readonly DealCard[]>, now: Date = new Date()): Promise<OpenableSet[]> {
  const out: OpenableSet[] = [];
  for (const s of newestFirst()) {
    if (NO_BOOSTER_SETS.has(s.code)) continue;
    const upcoming = isPreorderSetCode(s.code, now);
    if (upcoming) {
      if (!s.totalCards || !hasSetGallery(s, now)) continue;
      // A read that fails leaves the set out for now; it must not take the page down.
      const rows = await cardsOf(s.code).catch(() => []);
      if (!listIsFull(s, rows) || !canFillPack(rows, s.code)) continue;
    }
    out.push({ code: s.code, name: s.name, slug: s.slug, upcomingOn: upcoming ? (s.releasedOn ?? null) : null });
  }
  return out;
}
