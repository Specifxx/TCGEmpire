import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { hourKey, hourlyBudget, isAnalyticsPath, retryAfterMs, BREAKER_DEFAULT_MS } from "../src/lib/analytics/vercel-budget";
import { mergeSeries, wholeLastDay } from "../src/lib/analytics/vercel";
import { analyticsBudgetSeverity } from "../src/lib/ops/checks";

// Owner, 2026-12-20: every project on /admin/analytics showed Vercel's 429 ("more than 400, try again in 60 minutes").
const h = (o: Record<string, string>) => ({ get: (k: string) => o[k.toLowerCase()] ?? null });

test("a 429's wait comes from Retry-After, x-ratelimit-reset, the message, else an hour", () => {
  const now = Date.parse("2026-12-20T20:00:00Z");
  assert.equal(retryAfterMs(h({ "retry-after": "120" }), "", now), 120_000);
  assert.equal(retryAfterMs(h({ "x-ratelimit-reset": String(now / 1000 + 900) }), "", now), 900_000);
  assert.equal(retryAfterMs(h({}), `{"message":"Too many requests - try again in 60 minutes (more than 400`, now), 3600_000);
  assert.equal(retryAfterMs(h({}), "Too many requests - try again in 1 hour", now), 3600_000);
  assert.equal(retryAfterMs(h({}), "nope", now), BREAKER_DEFAULT_MS);
});

test("the budget counts Web Analytics queries only, per UTC hour, 300 by default", () => {
  assert.ok(isAnalyticsPath("/v1/query/web-analytics/visits/aggregate"));
  assert.ok(!isAnalyticsPath("/v10/projects"));
  assert.equal(hourKey(Date.parse("2026-12-20T19:59:59Z")), "vercel-wa:2026122019");
  assert.equal(hourlyBudget({}), 300);
  assert.equal(hourlyBudget({ VERCEL_WA_HOURLY_BUDGET: "120" }), 120);
  assert.equal(hourlyBudget({ VERCEL_WA_HOURLY_BUDGET: "x" }), 300);
});

test("a partial re-read replaces only the buckets it covers, and keeps everything when it brings nothing", () => {
  const p = (t: string, visitors: number) => ({ t, visitors, pageviews: visitors, clicks: 0 });
  const old = [p("2026-10-01", 1), p("2026-11-01", 2), p("2026-12-01", 3)];
  assert.deepEqual(mergeSeries(old, [p("2026-11-01", 5), p("2026-12-01", 6)], "2026-11-01"), [p("2026-10-01", 1), p("2026-11-01", 5), p("2026-12-01", 6)]);
  // A weekly window widened to the week before its start: the earlier bucket is replaced, not doubled.
  assert.deepEqual(mergeSeries(old, [p("2026-10-01", 9), p("2026-11-01", 5), p("2026-12-01", 6)], "2026-10-05"), [p("2026-10-01", 9), p("2026-11-01", 5), p("2026-12-01", 6)]);
  assert.deepEqual(mergeSeries(old, [], "2026-11-01"), old);
});

test("the ops check is RED for six hours after a 429 and while paused", () => {
  const now = Date.parse("2026-12-20T22:00:00Z");
  assert.equal(analyticsBudgetSeverity({ used: 10, budget: 300, blockedUntil: "2026-12-20T22:30:00Z", last429At: "2026-12-20T21:30:00Z" }, now).severity, "crit");
  assert.equal(analyticsBudgetSeverity({ used: 10, budget: 300, blockedUntil: null, last429At: "2026-12-20T17:00:00Z" }, now).severity, "crit");
  assert.equal(analyticsBudgetSeverity({ used: 10, budget: 300, blockedUntil: null, last429At: "2026-12-20T15:00:00Z" }, now).severity, "ok");
  assert.equal(analyticsBudgetSeverity({ used: 250, budget: 300, blockedUntil: null, last429At: null }, now).severity, "warn");
});

test("nothing on the site calls Web Analytics except through lib/analytics/vercel.ts's get()", () => {
  const files: string[] = [];
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(f)) files.push(p);
    }
  };
  walk("src");
  const raw = files.filter((f) => !f.endsWith(join("analytics", "vercel.ts")) && /api\.vercel\.com[^"'`]*web-analytics|fetch\([^)]*web-analytics/.test(readFileSync(f, "utf8")));
  assert.deepEqual(raw, []);
  const v = readFileSync("src/lib/analytics/vercel.ts", "utf8");
  assert.match(v, /await analyticsGate\(\)/);
  assert.match(v, /await noteAnswer\(/);
});

test("a paused query stops the readers that would otherwise store zeros", async () => {
  const { rethrowPaused, AnalyticsPaused } = await import("../src/lib/analytics/vercel-budget");
  assert.throws(() => rethrowPaused(new AnalyticsPaused("429 Hourly analytics budget used")));
  assert.doesNotThrow(() => rethrowPaused(new Error("web_analytics_not_enabled")));
  const fs = await import("node:fs");
  for (const f of ["src/lib/earnings/amazon-clicks.ts", "src/lib/analytics/ai-referrals.ts"]) {
    assert.match(fs.readFileSync(f, "utf8"), /rethrowPaused\(e\)/, f);
  }
  assert.match(fs.readFileSync("src/lib/analytics/vercel-budget.ts", "utf8"), /await uncountOne\(now\)/);
});

// 24 Dec 2026: "buy clicks 21 to 21 December" answered 0; to 23:59 that day it answered 118.
test("a query that is not by day covers its whole last day, or runs to now while that day is not over", () => {
  const EVENTS = "/v1/query/web-analytics/events/aggregate";
  const now = Date.parse("2026-12-24T00:30:00Z");
  const until = (q: Record<string, string>, path = EVENTS) => wholeLastDay(path, { since: "2026-12-16", ...q }, now).until;
  assert.equal(until({ until: "2026-12-22", by: "eventData/k" }), "2026-12-22T23:59:59.000Z");
  assert.equal(until({ until: "2026-12-24", by: "requestPath" }), "2026-12-24T00:30:00.000Z");
  assert.equal(until({ until: "2026-12-25", by: "eventData/k" }), "2026-12-25", "a day still to come is left alone");
  for (const by of ["day", "week", "day,country"]) assert.equal(until({ until: "2026-12-22", by }), "2026-12-22", by);
  assert.equal(until({ until: "2026-12-22T10:00:00Z", by: "eventData/k" }), "2026-12-22T10:00:00Z");
  assert.equal(until({ until: "1797901831133" }, "/v10/projects"), "1797901831133");
  assert.match(readFileSync("src/lib/analytics/vercel.ts", "utf8"), /routeQuery\(wholeLastDay\(path, query\), mainToken\)/);
});

test("the visit signals are read before the big readers can spend the hour's budget", () => {
  const src = readFileSync("src/app/api/cron/earnings-refresh/route.ts", "utf8");
  assert.ok(src.indexOf("await storeSignals()") > 0 && src.indexOf("await storeSignals()") < src.indexOf("await storeAnalytics()"));
});
