// Winners & losers (owner, 2026-12-19; lib/winners.ts): one dated post a week of the biggest card price moves, from the card
// history files only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { editionIsos, editionIndexable, editionName, editionPath, isEditionIso, weekBefore, weekMoves } from "../src/lib/winners";

test("a week ends on a Thursday the history holds, with the Thursday before", () => {
  assert.equal(isEditionIso("2026-12-17"), true);
  assert.equal(isEditionIso("2026-12-18"), false);
  assert.equal(isEditionIso("2026-02-30"), false);
  assert.equal(isEditionIso("../etc"), false);
  assert.equal(weekBefore("2026-12-17"), "2026-12-10");
  assert.deepEqual(editionIsos(["2026-12-03", "2026-12-10", "2026-12-11", "2026-12-17", "2026-12-31"]), ["2026-12-17", "2026-12-10"]);
  assert.equal(editionName("2026-12-17"), "Week to 17 Dec 2026");
  assert.equal(editionPath("2026-12-17"), "/winners-losers/2026-12-17");
});

test("moves: both days priced, 10%+, no outlier jump, worth featuring", () => {
  const before = new Map([["up", 1000], ["down", 2000], ["small", 1000], ["cheap", 100], ["spike", 1000], ["crash", 10000], ["gone", 1000]]);
  const after = new Map([["up", 1500], ["down", 1500], ["small", 1050], ["cheap", 200], ["spike", 5000], ["crash", 1000]]);
  const m = weekMoves(before, after, { floor: 500 });
  assert.deepEqual(m.winners.map((x) => x.cardId), ["up"]);
  assert.deepEqual(m.losers.map((x) => x.cardId), ["down"]);
  assert.equal(m.winners[0].pct, 50);
  assert.equal(m.losers[0].pct, -25);
  assert.equal(m.compared, 6, "a card not priced on the Thursday is not compared");
  assert.equal(editionIndexable(m), false);
});

test("pages: ISR a day, 404 off a Thursday, noindex when thin, a real card photo as the preview", () => {
  const week = readFileSync("src/app/winners-losers/[week]/page.tsx", "utf8");
  const index = readFileSync("src/app/winners-losers/page.tsx", "utf8");
  for (const s of [week, index]) {
    assert.match(s, /export const revalidate = 86400;/);
    assert.doesNotMatch(s, /cookies\(|headers\(|getCountry\(|unstable_cache/);
  }
  assert.match(week, /if \(!isEditionIso\(week\)\) notFound\(\)/);
  assert.match(week, /e\.held && editionIndexable\(e\) \? \{\} : \{ robots: \{ index: false, follow: true \} \}/);
  assert.match(week, /cardImageForOg\(lead\.card\)/);
});
