import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { joinPoints, parseTimeRows, type SiteSeries } from "../src/lib/analytics/series";
import { VISIT_METRICS, compareVisits, networkBoard, visitsBoard } from "../src/lib/earnings/traffic";

test("the Web Analytics API's time rows are read as days; junk rows are skipped", () => {
  const rows = parseTimeRows({
    version: 1,
    data: [
      { timestamp: "2026-10-30T00:00:00.000Z", pageviews: 220, visitors: 180 },
      { timestamp: "2026-10-31T00:00:00.000Z", count: 12, visitors: "9" },
      { timestamp: "nope", pageviews: 5 },
      null,
    ],
  });
  assert.deepEqual(rows, [
    { t: "2026-10-30", pageviews: 220, visitors: 180, count: 0 },
    { t: "2026-10-31", pageviews: 0, visitors: 9, count: 12 },
  ]);
  assert.deepEqual(parseTimeRows({ error: "x" }), []);
  assert.deepEqual(parseTimeRows(null), []);
});

test("visits and buy clicks join by bucket, and two projects of one site add up", () => {
  const pts = joinPoints(
    [
      { t: "2026-10-31", visitors: 10, pageviews: 30 },
      { t: "2026-10-30", visitors: 5, pageviews: 8 },
      { t: "2026-10-31", visitors: 1, pageviews: 2 },
    ],
    [{ t: "2026-10-31", count: 3 }, { t: "2026-10-29", count: 1 }],
  );
  assert.deepEqual(pts, [
    { t: "2026-10-29", visitors: 0, pageviews: 0, clicks: 1 },
    { t: "2026-10-30", visitors: 5, pageviews: 8, clicks: 0 },
    { t: "2026-10-31", visitors: 11, pageviews: 32, clicks: 3 },
  ]);
});

const site = (key: string, daily: [string, number, number][]): SiteSeries => ({
  key,
  label: key.toUpperCase(),
  projects: [key],
  daily: daily.map(([t, visitors, clicks]) => ({ t, visitors, pageviews: visitors * 2, clicks })),
  weekly: [],
});

test("every range's columns add up to the days in it, with a gap for a day nobody came and today still filling", () => {
  const today = "2030-06-30";
  const sites = [site("rc", [["2030-06-27", 100, 10], ["2030-06-30", 40, 2]]), site("gundam", [["2030-06-27", 5, 1], ["2030-05-01", 7, 0]])];
  sites[0].weekly = [{ t: "2029-12-31", visitors: 300, pageviews: 600, clicks: 9 }, { t: "2030-06-24", visitors: 90, pageviews: 200, clicks: 12 }];
  const b = visitsBoard(sites, VISIT_METRICS, today, today);
  assert.deepEqual(b["7d"].map((c) => [c.label, c.n.visitors, c.filling]), [
    ["2030-06-27", { rc: 100, gundam: 5 }, false],
    ["2030-06-28", {}, false],
    ["2030-06-29", {}, false],
    ["2030-06-30", { rc: 40 }, true],
  ]);
  assert.deepEqual(b["1d"].map((c) => c.n.clicks), [{ rc: 2 }]);
  assert.equal(b["90d"].length, 9, "weeks from the first counted one on");
  assert.equal(b["90d"].reduce((n, c) => n + (c.n.visitors.gundam ?? 0), 0), 12);
  assert.deepEqual([b.all[0].label, b.all.length, b.all[0].n.clicks, b.all.at(-1)!.n.pageviews], ["2029-12", 7, { rc: 9 }, { rc: 200 }], "12 months come from the weekly counts");
  assert.deepEqual(visitsBoard([], ["clicks"], today, today)["30d"], []);
});

test("the networks' newest three days are still filling, and a change compares finished days only", () => {
  const today = "2030-06-30";
  const days = ["2030-06-26", "2030-06-27", "2030-06-28", "2030-06-30"].map((day) => ({ day, network: "ebay" as const, clicks: 3, orders: 1 }));
  assert.deepEqual(networkBoard([...days, { day: "2030-06-27", network: "amazon", clicks: 2, orders: 0 }], today)["7d"].map((c) => [c.n.clicks.ebay ?? 0, c.n.clicks.amazon ?? 0, c.filling]), [
    [3, 0, false],
    [3, 2, false],
    [3, 0, true],
    [0, 0, true],
    [3, 0, true],
  ]);
  const sites = [site("rc", [["2030-06-22", 50, 5], ["2030-06-23", 10, 1], ["2030-06-29", 30, 3], ["2030-06-30", 999, 9]])];
  const c = compareVisits(sites, "7d", today)!;
  assert.deepEqual([c.now.visitors, c.before.visitors, c.now.clicks], [{ rc: 40 }, { rc: 50 }, { rc: 4 }]);
  assert.equal(compareVisits(sites, "90d", today), null);
});

test("the analytics page uses Vercel's public Web Analytics API, never the dashboard's internal one, and gates on admin", () => {
  const lib = readFileSync("src/lib/analytics/vercel.ts", "utf8");
  assert.match(lib, /\/v1\/query\/web-analytics\/visits\/aggregate/);
  assert.match(lib, /\/v1\/query\/web-analytics\/events\/aggregate/);
  assert.match(lib, /eventName eq 'buy_click'/);
  assert.doesNotMatch(lib, /vercel\.com\/api\/web-analytics|insights|_vercel\/insights/);
  assert.doesNotMatch(lib, /@\/lib\/db|prisma/);
  // The page is the earnings dashboard's Visitors view since 2026-12-22, behind that page's gate; the old address lands there.
  assert.match(readFileSync("src/app/admin/analytics/page.tsx", "utf8"), /redirect\(`\/admin\/earnings/);
  // A plain view reads the stored copy and never calls Vercel: only Refresh, or no copy at all, asks.
  const load = lib.slice(lib.indexOf("export async function loadAnalytics"), lib.indexOf("const COUNTS_TTL_MS"));
  assert.doesNotMatch(load, /listProjects|await get\(/);
  assert.match(load, /if \(fresh \|\| !stored\)/);
  // The browser's parts never see a token: they import only the pure modules.
  for (const f of ["ClicksBoard", "VisitorsBoard", "SplitCard"]) assert.doesNotMatch(readFileSync(`src/components/admin/earnings/${f}.tsx`, "utf8"), /analytics\/vercel|process\.env|fetch\(/);
});

test("ranges are read in windows under Vercel's caps (62 days by day, 26 weeks by week), with no gap or overlap", async () => {
  const { queryWindows, dedupeRows } = await import("../src/lib/analytics/series");
  const days = queryWindows("2026-08-05", "2026-11-02", 60);
  assert.deepEqual(days, [
    ["2026-08-05", "2026-10-03"],
    ["2026-10-04", "2026-11-02"],
  ]);
  const weeks = queryWindows("2025-11-03", "2026-11-02", 168);
  assert.equal(weeks.length, 3);
  assert.equal(weeks[0][0], "2025-11-03");
  assert.equal(weeks[2][1], "2026-11-02");
  for (let i = 1; i < weeks.length; i++) {
    const prev = new Date(`${weeks[i - 1][1]}T00:00:00Z`).getTime();
    assert.equal(new Date(`${weeks[i][0]}T00:00:00Z`).getTime() - prev, 86_400_000);
  }
  // A week both windows return is counted once.
  assert.deepEqual(
    dedupeRows([
      { t: "2026-05-04", pageviews: 10, visitors: 4, count: 0 },
      { t: "2026-05-04", pageviews: 30, visitors: 9, count: 2 },
      { t: "2026-04-27", pageviews: 5, visitors: 1, count: 0 },
    ]),
    [
      { t: "2026-04-27", pageviews: 5, visitors: 1, count: 0 },
      { t: "2026-05-04", pageviews: 30, visitors: 9, count: 2 },
    ],
  );
});
