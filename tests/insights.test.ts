import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { toHistory, signalsAt, backtest, wilson, recordCalls, scoreCalls, setMinCents, med7, expand } from "../src/lib/insights";
import type { StoreDayFile } from "../src/lib/store-history";
import { featureForSurface, tierRequiredFor } from "../src/lib/upgrade-intent";

const iso = (n: number) => new Date(Date.UTC(2026, 9, 1) + n * 86_400_000).toISOString().slice(0, 10);

// 70 days, 30 steady products and three shaped ones (all in US): "dip" falls 20% over the last 28 days, "spike" rises 30%,
// "thin" keeps its price while its stores go 5 → 2 on day 60.
function days(): StoreDayFile[] {
  const out: StoreDayFile[] = [];
  for (let d = 0; d < 70; d++) {
    const prices: StoreDayFile["prices"] = {};
    for (let i = 0; i < 30; i++) prices[`p${i}`] = { US: [2000 + i * 10, 3] };
    const late = Math.max(0, d - 41) / 28;
    prices.dip = { US: [Math.round(5000 * (1 - 0.2 * late)), 3] };
    prices.spike = { US: [Math.round(5000 * (1 + 0.3 * late)), 3] };
    prices.thin = { US: [4000, d < 60 ? 5 : 2] };
    if (d === 10) prices.cheap = { US: [100, 2] };
    out.push({ day: iso(d), basis: "test", prices });
  }
  return out;
}

test("insights: store day files become change points, stock changes included", () => {
  const h = toHistory(days())!;
  assert.equal(h.through - h.since, 69);
  assert.equal(h.series.US.p0.length, 1);
  assert.equal(h.series.US.thin.length, 2);
  assert.deepEqual(h.series.US.cheap.map((p) => p[1]), [100, null]);
  const e = expand(h.series.US.thin, h.since, h.through);
  assert.equal(e.stores[69], 2);
  assert.equal(med7(e.cents, 69), 4000);
});

test("insights: the three signals fire on the shaped products and nothing else", () => {
  setMinCents(500);
  const s = signalsAt(toHistory(days()), "US");
  assert.deepEqual(s.map((x) => `${x.kind}:${x.slug}`).sort(), ["dip:dip", "spike:spike", "thin:thin"]);
  const thin = s.find((x) => x.kind === "thin")!;
  assert.equal(thin.storesBefore, 5);
  assert.equal(thin.stores, 2);
});

test("insights: back-test, Wilson range and the call log", () => {
  setMinCents(500);
  const h = toHistory(days())!;
  const b = backtest(h, "US");
  assert.ok(b.periods >= 2);
  assert.ok(b.all.n >= 60);
  const [lo, hi] = wilson(5, 20);
  assert.ok(lo < 25 && hi > 25);
  const log = recordCalls(null, h, ["US"]);
  assert.equal(log.calls.length, 3);
  assert.equal(recordCalls(log, h, ["US"]).calls.length, 3, "a same-day re-run replaces, never doubles");
  assert.equal(scoreCalls(log, h, "US").open, 3);
});

test("insights: the page and its inputs stay store-only, honest and out of the index", () => {
  const lib = fs.readFileSync("src/lib/insights.ts", "utf8") + fs.readFileSync("scripts/build-insights.ts", "utf8");
  assert.doesNotMatch(lib, /from "[^"]*(tcg-market|ebay|amazon|price-history)"|readCardHistory|readSealedHistory/i);
  const page = fs.readFileSync("src/app/market/insights/page.tsx", "utf8");
  assert.match(page, /Not financial advice/);
  assert.match(page, /index: false/);
  assert.match(page, /force-dynamic/);
  assert.doesNotMatch(page, /\binvest(ment|ing)?\b|guarantee|will rise/i);
  assert.equal(featureForSurface("gate:market-insights"), "market_insights");
  assert.equal(tierRequiredFor("market_insights"), "premium");
  assert.match(fs.readFileSync(".github/workflows/refresh-prices.yml", "utf8"), /build-insights\.ts/);
});
