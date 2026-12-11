import { test } from "node:test";
import assert from "node:assert/strict";
import { buildScoreboard, checkpointFor, focusGoogleClicks, scoreboardLines, TRAFFIC_CHECKPOINTS } from "../src/lib/hq/scoreboard";
import { buildWeeklyEmail } from "../src/lib/hq/weekly-email";

test("the checkpoint is the first on or after today, the last one after them all", () => {
  assert.equal(checkpointFor("2026-12-11").date, "2026-12-21");
  assert.equal(checkpointFor("2026-12-21").date, "2026-12-21");
  assert.equal(checkpointFor("2027-01-19").date, "2027-02-15");
  assert.equal(checkpointFor("2028-01-01").date, "2027-05-17");
});

test("visitors, Google clicks and the plan's numbers are judged against the checkpoint", () => {
  const s = buildScoreboard({ today: "2026-12-11", visitors: 30_687, googleClicks: 700, redditBuyClickers: 120, instagramFollowers: 500 });
  assert.equal(s.checkpointDate, "2026-12-21");
  const [v, g, r, i] = s.rows;
  assert.equal(v.met, true);
  assert.equal(v.hold, 31_000);
  assert.equal(g.met, true);
  assert.equal(r.met, false);
  assert.equal(i.met, false);
});

test("a measure with no source says so and is never a number", () => {
  const s = buildScoreboard({ today: "2026-12-11", visitors: null, googleClicks: null });
  for (const row of s.rows.slice(0, 2)) assert.equal(row.met, null);
  assert.equal(s.rows[2].actual, null);
  assert.equal(s.rows[3].actual, null);
  assert.match(s.rows[2].note, /Not read yet/);
  assert.match(s.rows[3].note, /Not read yet/);
  assert.ok(scoreboardLines(s).every((l) => !/NaN|undefined/.test(l)));
});

test("Instagram has no target at the last checkpoint", () => {
  const last = TRAFFIC_CHECKPOINTS[TRAFFIC_CHECKPOINTS.length - 1];
  assert.equal(last.instagramFollowers, null);
  const s = buildScoreboard({ today: "2027-05-10", visitors: 70_000, googleClicks: 1, instagramFollowers: 2000 }, TRAFFIC_CHECKPOINTS);
  assert.equal(s.rows[3].met, null);
});

test("focus Google clicks sum only Dex, MTG and RiftCompare", () => {
  const row = (key: string, last7: number | null) => ({ site: { key } as never, clicks: { last7, prev7: null } });
  assert.equal(focusGoogleClicks([row("rc", 300), row("mtg", 100), row("dex", 80), row("tcgp", 999)] as never), 480);
  assert.equal(focusGoogleClicks([row("rc", null), row("ky", 5)] as never), null);
});

test("the weekly email carries the scoreboard section in both parts", () => {
  const hq = { rows: [], totals: { sisters: { last7: null, prev7: null }, rift: { last7: null, prev7: null }, all: { last7: null, prev7: null } }, steps: [], gscEnd: null, collectedAt: null, earningsDays: ["2026-12-04", "2026-12-10"], costsConnected: false, amazon: null, errors: [] };
  const scoreboard = buildScoreboard({ today: "2026-12-11", visitors: 30_687, googleClicks: 560 });
  const mail = buildWeeklyEmail({ hq, riftChecks: [], money: { html: "", text: "" }, growthText: null, siteUrl: "https://riftcompare.com", today: "2026-12-11", scoreboard } as never);
  assert.match(mail.html, /Monday traffic scoreboard/);
  assert.match(mail.text, /MONDAY TRAFFIC SCOREBOARD \(CHECKPOINT 2026-12-21\)/);
  const without = buildWeeklyEmail({ hq, riftChecks: [], money: { html: "", text: "" }, growthText: null, siteUrl: "https://riftcompare.com", today: "2026-12-11" } as never);
  assert.doesNotMatch(without.text, /SCOREBOARD/);
});
