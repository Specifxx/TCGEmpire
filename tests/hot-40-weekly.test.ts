import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { changeWords, moveWords, weeklyHot40, WEEKLY_MIN_PICKS } from "../src/lib/hot-40-weekly";
import { JOBS } from "../src/lib/ops/checks";
import type { RisingSnapshotData, RisingSnapshotPick } from "../src/lib/rising-snapshot";

// The weekly Hot 40 link (2026-12-22): Rift's ranked list went up on Reddit five times between September and December and
// brought 2,368 phone visitors, each time only because a person had pressed the admin button that morning.

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const code = (p: string) => read(p).replace(/^\s*(\/\/|#).*$/gm, "");

const pick = (n: number, over: Partial<RisingSnapshotPick> = {}): RisingSnapshotPick => ({
  id: `c${n}`, slug: `card-${n}`, displayName: `Card ${n}`, setCode: "VEN", collectorNumber: String(n).padStart(3, "0"),
  imageThumbUrl: null, score: 90, priceCents: 1000 + n, currency: "USD", trend7: 0, trend30: 0, posPct: 0.5, listings: 3,
  spark: [], confidence: "High", vsLastWeekPct: 1.25, priceSignals: true, move: { kind: "same", by: 0, prev: n }, ebay: null, ...over,
});

const chart = (picks: RisingSnapshotPick[], over: Partial<RisingSnapshotData> = {}) =>
  weeklyHot40({
    title: "RiftCompare Hot 40: Card 1 remains at #1 (global, 27 December 2026)",
    url: "https://riftcompare.com/rising/abc",
    createdAt: new Date("2026-12-27T19:10:05Z"),
    data: {
      scope: "GLOBAL", generatedAt: "2026-12-27T19:10:05Z", picks, universeSize: 400, qualifying: 300, minPointsRequired: 5,
      version: 2, weekAgo: { asOf: "2026-12-20" }, ...over,
    },
  });

test("the post gets the first ten rows, worded, and the three biggest climbs on the whole chart", () => {
  const picks = Array.from({ length: 40 }, (_, i) => pick(i + 1));
  picks[1] = pick(2, { move: { kind: "up", by: 4, prev: 6 }, vsLastWeekPct: -3.04, priceCents: null });
  picks[2] = pick(3, { move: { kind: "new" }, vsLastWeekPct: null });
  picks[24] = pick(25, { move: { kind: "up", by: 212, prev: 237 } });
  picks[30] = pick(31, { move: { kind: "up", by: 2, prev: 33 } });
  picks[33] = pick(34, { move: { kind: "up", by: 9, prev: 43 } });
  picks[35] = pick(36, { move: { kind: "up", by: 5, prev: 41 } });
  const c = chart(picks);
  assert.equal(c.cards, 40);
  assert.equal(c.takenAt, "2026-12-27T19:10:05.000Z");
  assert.equal(c.comparedWith, "2026-12-20");
  assert.deepEqual(c.top.map((r) => r.place), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], "ten rows: the other thirty are what the link is for");
  assert.deepEqual(c.top[0], { place: 1, card: "Card 1", number: "VEN 001", price: "US$10.01", week: "+1.3%", move: "same" });
  assert.deepEqual(c.top[1], { place: 2, card: "Card 2", number: "VEN 002", price: null, week: "−3.0%", move: "up 4" });
  assert.deepEqual([c.top[2].week, c.top[2].move], [null, "new"], "nothing to compare with is a gap, never +0.0%");
  assert.deepEqual(c.climbers.map((r) => [r.place, r.move]), [[25, "up 212"], [34, "up 9"], [36, "up 5"]], "biggest first, never a climb of two");
});

test("the week's drops come along when the chart froze them, and a chart without movement says nothing about it", () => {
  const drop = {
    id: "d", slug: "d", displayName: "Falling Star", setCode: "OGN", collectorNumber: "029", imageThumbUrl: null,
    nowCents: 4200, refCents: 9900, pct: -57.6, currency: "USD",
  };
  assert.deepEqual(chart([pick(1)], { drops: [drop], dropsMarket: "US" }).drops, [
    { card: "Falling Star", number: "OGN 029", from: "US$99.00", now: "US$42.00", change: "−57.6%" },
  ]);
  const still = chart([pick(1, { move: null })], { weekAgo: null });
  assert.deepEqual([still.comparedWith, still.top[0].move, still.climbers, still.drops], [null, null, [], []]);
  assert.equal(moveWords({ kind: "down", by: 6, prev: 1 }), "down 6");
  assert.equal(changeWords(0), "+0.0%");
});

test("the weekly route is shut without CRON_SECRET, writes only on POST, and hands back a day-old chart instead of a second", () => {
  const src = code("src/app/api/cron/hot-40/route.ts");
  assert.match(src, /if \(!secret \|\| req\.headers\.get\("authorization"\) !== `Bearer \$\{secret\}`\)[\s\S]{0,120}status: 401/, "no secret set means shut, not open");
  assert.doesNotMatch(src, /export (const|async function) GET/);
  assert.ok(src.indexOf("status: 401") < src.indexOf("prisma.risingSnapshot.findFirst"), "the gate is before any read");
  assert.ok(src.indexOf("prisma.risingSnapshot.findFirst") < src.indexOf("mintRisingSnapshot("), "…and the look for a recent one before any mint");
  assert.match(src, /mintRisingSnapshot\("GLOBAL", \{ minPicks: WEEKLY_MIN_PICKS \}\)/);
  assert.ok(WEEKLY_MIN_PICKS >= 20 && WEEKLY_MIN_PICKS <= 40);
  // The job's log is public: a database error names its host.
  assert.doesNotMatch(src, /e instanceof Error|\.message/, "the reason goes to Vercel's log, not into the answer");
});

test("the job runs before Monday's posts are written, keeps the secret out of its log, and is watched", () => {
  const yml = read(".github/workflows/hot-40.yml");
  assert.match(yml, /cron: "10 19 \* \* 0"/, "Sunday 19:10 UTC: 6:10 AM on Monday in Sydney");
  const run = code(".github/workflows/hot-40.yml");
  assert.doesNotMatch(run, /echo[^\n]*\$CRON_SECRET/, "the secret is sent, never printed");
  assert.match(run, /git push -f "[^"]+" hot-40/, "its own branch, never main");
  assert.doesNotMatch(run, /\[deploy\]/);
  const job = JOBS.find((j) => j.file === "hot-40.yml");
  assert.ok(job && job.staleH >= 168 && job.scheduledSince, "the ops monitor hears a week without a chart");
});
