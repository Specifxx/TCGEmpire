// The Riftbound pack the shared opener deals (lib/rip-source.ts): Riot's structure and rates, and the calculator's own numbers.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_SPECIALS_PER_BOX, derivedRates, type PoolKey } from "../src/lib/box-ev";
import { CARDS_PER_PACK, PACKS_PER_BOX } from "../src/lib/pack-composition";
import { poolsOf, riftSlots, riftSource, type PoolCardOut } from "../src/lib/rip-source";
import { applied, copies, deal, editable, packValue, rng } from "../src/components/rip/kit";

const sizes: [PoolCardOut["pool"], number][] = [
  ["Common", 60], ["Uncommon", 50], ["Rare", 40], ["Epic", 20], ["AltArt", 12], ["Overnumbered", 10], ["Signature", 10], ["Ultimate", 1], ["Rune", 6],
];
const cards = (legacy = false): PoolCardOut[] =>
  [...sizes, ...(legacy ? ([["Legend", 12], ["Battlefield", 12]] as [PoolCardOut["pool"], number][]) : [])].flatMap(([pool, n]) =>
    Array.from({ length: n }, (_, i) => ({ id: `${pool}${i}`, slug: null, name: `${pool} ${i}`, no: String(i), pool, img: "x", big: null, usd: 10 + i })));
const near = (a: number, b: number, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const counts = new Map(sizes.filter(([k]) => k !== "Rune") as [PoolKey, number][]);

test("every slot adds up to 1 and a pack is 14 cards, before Legacy and from it on", () => {
  for (const code of ["UNL", "RAD", "LGC"]) {
    const s = riftSource({ code, name: code, pools: poolsOf(cards(code === "LGC")), priceCents: null, currency: "USD" });
    assert.equal(s.slots.length, CARDS_PER_PACK, code);
    for (const slot of s.slots) near(slot.picks.reduce((t, p) => t + p.w, 0), 1);
    const pack = deal(s, s.slots, rng(3));
    assert.equal(new Set(pack.map((p) => p.card.id)).size, pack.length, "no card twice in a pack");
  }
});

test("the whole pack keeps Riot's 1 Epic in 4, foil upgrade included, and the chase rates are the calculator's", () => {
  for (const code of ["UNL", "RAD"]) {
    const want = derivedRates({ counts, packs: PACKS_PER_BOX, specialsPerBox: DEFAULT_SPECIALS_PER_BOX, ultimatePerPack: code === "RAD" ? 0.00025 : undefined, setCode: code });
    const sim = copies(riftSlots(code, counts, { plainFoil: true, rune: true }));
    near(sim.Epic, 0.25);
    for (const k of ["AltArt", "Overnumbered", "Signature", "Ultimate"] as const) near(sim[k], want[k]);
    // The calculator's own view leaves the plain foil out and reads exactly the numbers it always had.
    const calc = copies(riftSlots(code, counts, { plainFoil: false }));
    for (const [k, w] of Object.entries(want)) if (w > 0 && k !== "Legend" && k !== "Battlefield") near(calc[k] ?? 0, w);
  }
});

test("the simulator and the calculator share a visitor's numbers, and a missing plain foil is the only difference", () => {
  const all = poolsOf(cards());
  const sim = riftSource({ code: "UNL", name: "", pools: all, priceCents: 9000, currency: "USD" });
  const { Foil: _f, Rune: _r, ...rest } = all;
  const calc = riftSource({ code: "UNL", name: "", pools: rest, priceCents: 9000, currency: "USD" });
  assert.equal(sim.id, calc.id);
  assert.deepEqual(new Set(editable(sim.slots)), new Set(editable(calc.slots)));
  const mine = { odds: { Epic: 0.5 } };
  near(copies(applied(sim, mine).slots).Epic, copies(applied(calc, mine).slots).Epic, 1e-6);
  assert.ok(packValue(calc, calc.slots) < packValue(sim, sim.slots));
});

test("the pool is one public answer the CDN holds, and carries no market or visitor", () => {
  const route = readFileSync("src/app/api/games/pack-pool/route.ts", "utf8");
  assert.match(route, /public, s-maxage=21600, stale-while-revalidate=86400/);
  assert.doesNotMatch(route, /getCountry|cookies\(|headers\(\)/);
});
