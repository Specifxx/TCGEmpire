// ONE VIRTUAL PACK, DEALT (lib/pack-deal.ts, 2026-12-22). The simulator promises Riot's slots, Riot's odds and no card
// twice. These tests open packs and count, instead of reading the route's source: three things were wrong for months while
// the source looked right (Epics in 1 pack out of 2.3, a Showcase rune in every other Radiance pack, Radiance's Ultimate six
// times too often).
import test from "node:test";
import assert from "node:assert/strict";

import { poolOf, POOL_ORDER, type PoolKey } from "../src/lib/box-ev";
import { setByCode, SETS } from "../src/lib/constants";
import { CARDS_PER_PACK, EPIC_UPGRADE_PER_RARE_SLOT, FOIL_UPGRADE_CHANCE, PULL_RATES, slotCount } from "../src/lib/pack-composition";
import { canFillPack, dealPack, FULL_LIST_SHARE, listIsFull, newestFirst, openableSets, type DealCard } from "../src/lib/pack-deal";

/** The same packs on every run. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A small set with every kind of card a pack can hold. Small on purpose: repeats would show up at once. */
function smallSet(setCode: string, leaveOut: (c: DealCard) => boolean = () => false): DealCard[] {
  const total = setByCode(setCode)?.totalCards ?? 166;
  const cards: DealCard[] = [];
  let n = 0;
  const add = (count: number, rarity: string, over: Partial<DealCard> & { number?: (n: number) => string } = {}) => {
    const { number, ...rest } = over;
    for (let i = 0; i < count; i++) {
      n += 1;
      cards.push({
        id: `${setCode}-${n}`,
        setCode,
        collectorNumber: number ? number(n) : `${String(n).padStart(3, "0")}/${total}`,
        rarity,
        variant: null,
        isOvernumbered: false,
        isPromo: false,
        type: "Unit",
        ...rest,
      } as DealCard);
    }
  };
  add(9, "Common");
  add(6, "Uncommon");
  add(3, "Uncommon", { type: "Battlefield" });
  add(5, "Rare");
  add(3, "Rare", { type: "Legend" });
  add(4, "Epic");
  add(3, "Common", { type: "Rune" });
  add(2, "Showcase", { type: "Rune", variant: "a", number: (i) => `${String(i).padStart(3, "0")}a/${total}` });
  add(3, "Showcase", { variant: "a", number: (i) => `${String(i).padStart(3, "0")}a/${total}` });
  add(3, "Showcase", { type: "Legend", isOvernumbered: true, number: (i) => `${total + i}/${total}` });
  add(3, "Showcase", { type: "Legend", isOvernumbered: true, number: (i) => `${total + i}*/${total}` });
  add(2, "Epic", { isPromo: true });
  return cards.filter((c) => !leaveOut(c));
}

/** Open many packs of one set and count what came out of them. */
function open(rows: DealCard[], setCode: string, packs: number, seed = 7) {
  const random = seeded(seed);
  const pools = new Map<PoolKey, number>();
  const each: DealCard[][] = [];
  for (let i = 0; i < packs; i++) {
    const { cards } = dealPack(rows, setCode, random);
    each.push(cards);
    for (const c of cards) {
      const pool = poolOf(c)!;
      pools.set(pool, (pools.get(pool) ?? 0) + 1);
    }
  }
  return { each, perPack: (key: PoolKey) => (pools.get(key) ?? 0) / packs };
}

const near = (got: number, want: number, share: number, what: string) =>
  assert.ok(Math.abs(got - want) <= want * share, `${what}: ${got.toFixed(5)} a pack, expected about ${want.toFixed(5)}`);

test("the small set holds what these tests think it does", () => {
  const count = (setCode: string, key: PoolKey) => smallSet(setCode).filter((c) => poolOf(c) === key).length;
  assert.deepEqual(
    (["Common", "Uncommon", "Rare", "Epic", "AltArt", "Overnumbered", "Signature"] as const).map((k) => count("RAD", k)),
    [12, 9, 8, 4, 5, 3, 3], // the runes count by their own rarity here; dealPack keeps them apart
  );
  assert.equal(count("LGC", "Legend"), 3, "from Legacy an ordinary Legend is a pool of its own");
  assert.equal(count("LGC", "Battlefield"), 3);
  assert.equal(count("LGC", "Overnumbered"), 3, "its redrawn printing is still an over-number");
});

for (const [setCode, commons] of [["RAD", 7], ["LGC", 6]] as const) {
  test(`${setCode}: 14 cards, slot by slot, and no card twice`, () => {
    const legends = slotCount("legend", setCode);
    const { each } = open(smallSet(setCode), setCode, 3000);
    for (const cards of each) {
      assert.equal(cards.length, CARDS_PER_PACK);
      assert.equal(new Set(cards.map((c) => c.id)).size, CARDS_PER_PACK, "a card came up twice in one pack");
      const at = (from: number, n: number) => cards.slice(from, from + n);
      assert.ok(at(0, commons).every((c) => poolOf(c) === "Common" && c.type !== "Rune"), "the Common slots");
      assert.ok(at(commons, 3).every((c) => poolOf(c) === "Uncommon"), "the Uncommon slots");
      assert.equal(cards[commons + 3].type, "Rune", "the rune slot");
      if (legends) assert.ok(["Legend", "Battlefield"].includes(poolOf(cards[commons + 4])!), "the Legend-or-Battlefield slot");
      const hits = at(CARDS_PER_PACK - 3, 3).map((c) => POOL_ORDER.indexOf(poolOf(c)!));
      assert.deepEqual(hits, [...hits].sort((a, b) => a - b), "the best card of the pack turns over last");
      assert.ok(hits.filter((h) => h >= POOL_ORDER.indexOf("Rare")).length >= 2, "two slots are Rare or better");
      assert.ok(cards.every((c) => !c.isPromo), "a promo is not a pack pull");
    }
  });
}

test("Legends and Battlefields: from the Rare and Uncommon slots until Legacy, half and half from their own after it", () => {
  const before = open(smallSet("RAD"), "RAD", 4000).each;
  assert.ok(before.some((p) => p.some((c) => c.type === "Legend" && c.rarity === "Rare")), "Radiance's Legends sit with the Rares");
  assert.ok(before.some((p) => !p.some((c) => c.type === "Legend" || c.type === "Battlefield")), "and a pack can hold neither");

  const { each, perPack } = open(smallSet("LGC"), "LGC", 10000);
  near(perPack("Legend"), 0.5, 0.05, "Legends");
  near(perPack("Battlefield"), 0.5, 0.05, "Battlefields");
  for (const p of each) {
    assert.equal(p.filter((c) => ["Legend", "Battlefield"].includes(poolOf(c)!)).length, 1, "one a pack, never two and never none");
  }
});

test("an Epic turns up in Riot's 1 pack in 4, not in 1 of 2.3", () => {
  const { each, perPack } = open(smallSet("RAD"), "RAD", 20000);
  // Two rare-or-better slots at 1 in 8 each, plus the few the foil slot upgrades to.
  const fromFoil = FOIL_UPGRADE_CHANCE * EPIC_UPGRADE_PER_RARE_SLOT;
  assert.ok(perPack("Epic") > 0.25 && perPack("Epic") < 0.25 + fromFoil + 0.01, `${perPack("Epic")} Epics a pack`);
  assert.ok(each.some((p) => p.filter((c) => poolOf(c) === "Epic").length === 2), "Riot says two in one pack is possible");
});

test("the chase cards come up at exactly the rates the page publishes", () => {
  const rate = (key: string) => 1 / PULL_RATES.find((r) => r.key === key)!.onePerPacks!;
  const ultimate = (setCode: string, number: string) => ({ id: "ult", setCode, collectorNumber: number, rarity: "Ultimate", variant: null, isPromo: false, type: "Unit" }) as DealCard;
  // One roll decides the foil slot, rarest first, so each kind owns a stretch of that roll as wide as its rate. A random()
  // that always answers the same number lands every pack on that point, and the pack's last card says which stretch it is.
  const lastAt = (rows: DealCard[], setCode: string, roll: number) => poolOf(dealPack(rows, setCode, () => roll).cards.at(-1)!);
  const stretches = (rows: DealCard[], setCode: string, ultimateRate: number) => {
    let from = 0;
    for (const [pool, width] of [["Ultimate", ultimateRate], ["Signature", rate("signature")], ["Overnumbered", rate("overnumbered")], ["AltArt", rate("altart")]] as const) {
      const to = from + width;
      assert.equal(lastAt(rows, setCode, from + 1e-7), pool, `${setCode}: ${pool} starts at ${from}`);
      assert.equal(lastAt(rows, setCode, to - 1e-7), pool, `${setCode}: ${pool} runs to ${to}`);
      from = to;
    }
    assert.equal(lastAt(rows, setCode, from + 1e-7), "Epic", "past the last of them it is an ordinary foil");
  };
  // Unleashed's Ultimate has a Signature's odds; Radiance's is reported at 1 pack in 4,000.
  stretches([...smallSet("UNL"), ultimate("UNL", "238/219")], "UNL", rate("ultimate"));
  stretches([...smallSet("RAD"), ultimate("RAD", "184/167")], "RAD", 1 / 4000);
});

test("never two chase cards in one pack: they ride on the one foil slot", () => {
  const { each, perPack } = open(smallSet("RAD"), "RAD", 20000);
  near(perPack("AltArt"), 1 / 12, 0.1, "alternate arts");
  for (const p of each) assert.ok(p.filter((c) => ["AltArt", "Overnumbered", "Signature"].includes(poolOf(c)!)).length <= 1);
});

test("a set that prints no chase card of a kind never deals one", () => {
  // The point a Signature would own: with none printed, the next kind takes it, and nothing is left empty.
  const rows = smallSet("RAD", (c) => poolOf(c) === "Signature");
  assert.equal(poolOf(dealPack(rows, "RAD", () => 0.0005).cards.at(-1)!), "Overnumbered");
  assert.equal(open(rows, "RAD", 3000).perPack("Signature"), 0);
});

test("runes: only in their own slot, only basic ones, and a set without any deals a card less and says so", () => {
  const rows = smallSet("RAD");
  const random = seeded(3);
  for (let i = 0; i < 3000; i++) {
    const { cards, runeSlotDealt } = dealPack(rows, "RAD", random);
    const runes = cards.filter((c) => c.type === "Rune");
    assert.equal(runes.length, 1);
    assert.equal(runes[0].rarity, "Common", "Riot says a special rune comes up 'very rarely', with no number, so none is dealt");
    assert.equal(runeSlotDealt, true);
  }
  const without = dealPack(rows.filter((c) => c.type !== "Rune"), "RAD", random);
  assert.equal(without.cards.length, CARDS_PER_PACK - 1);
  assert.equal(without.runeSlotDealt, false);
});

test("a set part-way through import is not dealt as a pack of whatever there is", () => {
  assert.ok(canFillPack(smallSet("RAD"), "RAD"));
  assert.ok(canFillPack(smallSet("LGC"), "LGC"));
  for (const rarity of ["Common", "Uncommon", "Rare"]) {
    assert.equal(canFillPack(smallSet("RAD", (c) => c.rarity === rarity), "RAD"), false, `no ${rarity}s`);
  }
  // Legacy's packs need both halves of their new slot. An older set's packs have no such slot to fill.
  const noLegends = (c: DealCard) => c.type === "Legend" && c.rarity !== "Showcase";
  assert.equal(canFillPack(smallSet("LGC", noLegends), "LGC"), false);
  assert.equal(canFillPack(smallSet("LGC", (c) => c.type === "Battlefield"), "LGC"), false);
  assert.ok(canFillPack(smallSet("RAD", noLegends), "RAD"));
});

// ── Which sets can be opened ─────────────────────────────────────────────────

/** A set's whole numbered run, as a finished import leaves it. */
const wholeRun = (setCode: string, upTo = setByCode(setCode)!.totalCards!): DealCard[] =>
  Array.from({ length: upTo }, (_, i) => {
    const kind = [["Common", "Unit"], ["Common", "Unit"], ["Uncommon", "Battlefield"], ["Uncommon", "Unit"], ["Rare", "Legend"], ["Rare", "Unit"], ["Epic", "Unit"], ["Common", "Rune"]][i % 8];
    return { id: `${setCode}-${i}`, setCode, collectorNumber: `${String(i + 1).padStart(3, "0")}/${setByCode(setCode)!.totalCards}`, rarity: kind[0], variant: null, isPromo: false, type: kind[1] } as DealCard;
  });

test("listIsFull counts the numbered run only", () => {
  const legacy = setByCode("LGC")!;
  const need = Math.ceil(legacy.totalCards! * FULL_LIST_SHARE);
  assert.equal(listIsFull(legacy, wholeRun("LGC", need)), true);
  assert.equal(listIsFull(legacy, wholeRun("LGC", need - 1)), false);
  const chase = Array.from({ length: 60 }, (_, i) => ({ collectorNumber: `${240 + i}/239` })).concat([{ collectorNumber: "012a/239" }, { collectorNumber: "250*/239" }]);
  assert.equal(listIsFull(legacy, [...wholeRun("LGC", need - 1), ...chase]), false, "over-numbers and alternate arts are not the list");
  assert.equal(listIsFull(legacy, [...wholeRun("LGC", 100), ...wholeRun("LGC", 100), ...wholeRun("LGC", 100)]), false, "the same card twice is one card");
  assert.equal(listIsFull({ totalCards: undefined }, wholeRun("LGC")), false, "an unknown total is never full");
});

test("newest set first, so it is the one that opens", () => {
  const codes = newestFirst().map((s) => s.code);
  assert.equal(codes.length, SETS.length);
  assert.ok(codes.indexOf("LGC") < codes.indexOf("RAD") && codes.indexOf("RAD") < codes.indexOf("VEN") && codes.indexOf("VEN") < codes.indexOf("UNL"));
  assert.ok(codes.indexOf("UNL") < codes.indexOf("SFD") && codes.indexOf("SFD") < codes.indexOf("OGN"), "the three oldest sets carry no date");
});

test("an upcoming set's packs open by themselves the day its full card list is in", async () => {
  const before = new Date("2026-12-22T00:00:00Z");
  const asked: string[] = [];
  const cardsOf = (rows: DealCard[]) => async (code: string) => (asked.push(code), code === "LGC" ? rows : []);

  const now = await openableSets(cardsOf(wholeRun("LGC", 11)), before);
  assert.equal(now[0].code, "RAD", "eleven cards shown: Radiance is still the newest pack");
  assert.ok(!now.some((s) => s.code === "OGS"), "Proving Grounds is not sold in packs");
  assert.deepEqual(asked, ["LGC"], "released sets are not read to answer this, nor a set whose size is unknown");

  const [first] = await openableSets(cardsOf(wholeRun("LGC")), before);
  assert.deepEqual(first, { code: "LGC", name: "Legacy", slug: "legacy", upcomingOn: "2027-01-29" });

  const failed = await openableSets(async () => { throw new Error("no database"); }, before);
  assert.equal(failed[0].code, "RAD", "a read that fails leaves the set out, not the page down");
});

test("from its street date a set opens like any other, whatever the read says", async () => {
  const out = await openableSets(async () => [], new Date("2027-01-28T13:00:00Z")); // midnight in Sydney, 29 January
  assert.deepEqual(out[0], { code: "LGC", name: "Legacy", slug: "legacy", upcomingOn: null });
});
