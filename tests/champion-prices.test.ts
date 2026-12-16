import assert from "node:assert/strict";
import test from "node:test";
import { championPrices } from "../src/lib/champion-prices";

test("separate Legend and Unit offers, skip missing prices and keep the exact card", () => {
  const cards = [
    { type: "Unit", us: 7 }, { type: "Legend", us: 151 }, { type: "Legend", us: 48 },
    { type: "Unit", us: null }, { type: "Legend", us: 0 }, { type: "Spell", us: 2 },
  ];
  const picks = championPrices(cards, c => c.us);
  assert.deepEqual(picks.map(x => [x.type, x.cents]), [["Legend", 48], ["Unit", 7]]);
  assert.equal(picks[0].card, cards[2]);
  assert.deepEqual(championPrices(cards, () => null), []);
  assert.equal(championPrices(cards.slice(0, 1), c => c.us)[0].type, "Unit");
});
