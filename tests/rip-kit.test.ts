// The shared opener's maths (components/rip/kit.ts, the same file on every card site).
import test from "node:test";
import assert from "node:assert/strict";
import { applied, applyOdds, beats, cleanEdits, copies, deal, editable, mostCopies, packValue, rng, type RipSource } from "../src/components/rip/kit";

const card = (id: string, cents: number) => ({ id, name: id, cents });
const src: RipSource = {
  id: "t:one", game: "G", set: "One", look: ["#000", "#fff"], brand: { back: ["A"], site: "a" },
  pools: {
    common: { label: "Common", cards: [card("c1", 10), card("c2", 20), card("c3", 30)] },
    rare: { label: "Rare", cards: [card("r1", 100)] },
    epic: { label: "Epic", cards: [card("e1", 1000)] },
    chase: { label: "Chase", foil: true, cards: [card("x1", 10000), card("x2", 30000)] },
  },
  slots: [
    { label: "Common", picks: [{ pool: "common", w: 1 }] },
    { label: "Common", picks: [{ pool: "common", w: 1 }] },
    { label: "Rare", picks: [{ pool: "epic", w: 0.25 }, { pool: "rare", w: 0.75 }] },
    { label: "Foil", picks: [{ pool: "chase", w: 0.02 }, { pool: "epic", w: 0.1 }, { pool: "common", w: 0.88 }] },
  ],
  products: [{ key: "box", name: "Box", unit: "box", packs: 24, price: 10000 }],
};
const sums = (s: RipSource["slots"]) => s.map((x) => x.picks.reduce((t, p) => t + p.w, 0));
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test("with nothing edited every number is ours", () => {
  assert.equal(applyOdds(src.slots, undefined), src.slots);
  const a = applied(src, null);
  assert.equal(a.mine, false);
  assert.deepEqual([a.floor, a.sell, a.products[0].packs, a.products[0].price], [100, 1, 24, 10000]);
  near(packValue(src, a.slots, 100), 100 * 0.75 + 1000 * 0.35 + 20000 * 0.02);
});
test("a visitor may change every rarity that is not a slot's fallback, rarest first", () => {
  assert.deepEqual(editable(src.slots), ["chase", "epic"]);
});
test("their odds are met and every slot still holds one card", () => {
  const s = applyOdds(src.slots, { chase: 0.1, epic: 0.7 });
  sums(s).forEach((x) => near(x, 1));
  near(copies(s).chase, 0.1);
  near(copies(s).epic, 0.7);
  near(copies(applyOdds(src.slots, { chase: 0 })).chase, 0);
});
test("odds no pack has room for are scaled down, never past one card a slot", () => {
  const s = applyOdds(src.slots, { chase: 40, epic: 40 });
  sums(s).forEach((x) => near(x, 1));
  for (const x of s) for (const p of x.picks) assert.ok(p.w >= 0 && p.w <= 1);
  near(mostCopies(src.slots, "epic"), 1.4);
});
test("a pack has no card twice while its pool has another, and the same seed gives the same box", () => {
  const r = rng(5), r2 = rng(5);
  for (let i = 0; i < 400; i++) {
    const p = deal(src, src.slots, r);
    assert.deepEqual(p, deal(src, src.slots, r2));
    assert.equal(p.length, 4);
    const ids = p.filter((x) => x.pool === "common").map((x) => x.card.id);
    assert.equal(new Set(ids).size, ids.length);
  }
});
test("better odds, a lower price and a lower floor never make a box beat its price less often", () => {
  const at = (e: Parameters<typeof applied>[1]) => { const a = applied(src, e); return beats(src, a, a.products[0].packs, a.products[0].price!, 400); };
  assert.ok(at({ odds: { chase: 0.2 } }) > at(null));
  assert.ok(at({ price: { box: 100 } }) === 1);
  assert.ok(at({ sell: 0.5 }) <= at(null));
});
test("only sane numbers for known rarities come back from storage or a link", () => {
  assert.equal(cleanEdits(src, null), null);
  assert.equal(cleanEdits(src, { odds: { nope: 1, common: 2, chase: "x" }, packs: { box: 0 }, floor: -4, sell: 9 }), null);
  assert.deepEqual(cleanEdits(src, { odds: { chase: "0.5" }, packs: { box: 30 }, floor: 0 }), { odds: { chase: 0.5 }, packs: { box: 30 }, floor: 0 });
});
