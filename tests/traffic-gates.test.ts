import { test } from "node:test";
import assert from "node:assert/strict";
import { decide, median, GROWING, ADS_LINE, POPUP_LINE } from "../scripts/traffic-gates.mjs";

// Owner, 19 Dec 2026: ordinary ads at consistently 100 visitors a day, pop-ups at 200, flagships never gated.
test("lines are the owner's numbers", () => {
  assert.equal(ADS_LINE, 100);
  assert.equal(POPUP_LINE, 200);
});

test("flagships are never gated", () => {
  const names = ["riftcompare", "dexcompare", "mtgcompare", "tcgprices", "tcgcompare"];
  for (const re of Object.values(GROWING) as RegExp[]) for (const n of names) assert.equal(re.test(n), false, `${re} matches ${n}`);
});

test("YGO Compare is a growing site again, not a redirect (since 18 Dec 2026)", () => {
  assert.equal((GROWING as Record<string, RegExp>).ygo.test("ygocompare"), true);
});

test("on from the 7-day median, one spike is not consistent", () => {
  assert.equal(median([1, 2, 3, 4]), 2.5);
  const spike = [10, 10, 10, 10, 10, 10, 10, 20, 30, 40, 50, 60, 70, 2000];
  assert.equal(decide(spike, 100, false), false);
  const steady = [50, 50, 50, 50, 50, 50, 50, 120, 110, 90, 130, 105, 101, 99];
  assert.equal(decide(steady, 100, false), true);
});

test("once on, a quiet week does not flip it off; a real fall does", () => {
  const dip = [120, 130, 110, 125, 140, 115, 120, 90, 95, 85, 99, 80, 105, 92];
  assert.equal(decide(dip, 100, false), false);
  assert.equal(decide(dip, 100, true), true);
  const fall = [60, 70, 65, 60, 55, 70, 60, 50, 60, 70, 65, 60, 55, 50];
  assert.equal(decide(fall, 100, true), false);
});

test("a site younger than a week stays off", () => {
  assert.equal(decide([500, 500, 500], 100, false), false);
});
