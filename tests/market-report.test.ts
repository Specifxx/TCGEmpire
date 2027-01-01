import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { marketMoves, readMarketMoves, type CardNames } from "../src/lib/market-moves";
import { loadMarketReport, reportCsv, reportLead } from "../src/lib/market-report";
import type { StoreDayFile, StorePoint } from "../src/lib/store-history";

// The report's figures are each market's own shops' (DECISIONS.md, 2027-01-01): never the one worldwide series, which moves alike everywhere.
const ids = Array.from({ length: 50 }, (_, i) => `c${i}`);
const names: CardNames = new Map(ids.map((id) => [id, { name: id, slug: id, set: "Origins", num: "1" }]));
const day = (iso: string, row: (i: number) => Record<string, StorePoint>): StoreDayFile => ({ day: iso, basis: "", prices: Object.fromEntries(ids.map((id, i) => [id, row(i)])) });
const files = [
  day("2026-12-02", () => ({ US: [1000, 3], AU: [1000, 2], UK: [1000, 1], SG: [400, 3] })),
  day("2026-12-25", () => ({ US: [1000, 3], AU: [1000, 2] })),
  // the US price has held three days; a one-day blip is never a named mover
  day("2026-12-30", () => ({ US: [900, 3] })),
  day("2026-12-31", () => ({ US: [900, 3] })),
  day("2027-01-01", (i) => ({ US: [900, 3], AU: [i < 30 ? 1020 : 1000, 2], UK: [500, 1], SG: [300, 3] })),
];

test("each market moves on its own shops' prices; thin or cheap cards do not count", () => {
  const f = marketMoves(files, names, ["US", "AU", "UK", "SG"])!;
  assert.deepEqual(f.markets.US.d30, { from: "2026-12-02", pct: -10, cards: 50, up: 0, down: 50 });
  assert.deepEqual(f.markets.AU.d30, { from: "2026-12-02", pct: 2, cards: 50, up: 30, down: 0 });
  assert.equal(f.markets.UK.d30, null, "one shop is not a market");
  assert.equal(f.markets.SG.d30, null, "cards under 5.00 are left out");
  assert.equal(f.markets.US.fallers.length, 3);
  assert.equal(marketMoves(files.filter((x) => !/12-3[01]/.test(x.day)).toSpliced(2, 0, day("2026-12-31", () => ({ US: [1000, 3] }))), names, ["US"])!.markets.US.fallers.length, 0);
  assert.equal(f.markets.AU.risers.length, 0, "a card is named only when three shops had it");
});

test("the sentence and the file: changes and counts, never a price", () => {
  const report = loadMarketReport(marketMoves(files, names, ["US", "AU", "UK", "SG"]))!;
  assert.equal(
    reportLead(report),
    "The typical Riftbound single card is down 10.0% in the United States and up 2.0% in Australia over the 30 days to 1 January 2027, at independent card shops.",
  );
  const csv = reportCsv(report, "https://riftcompare.com/market/report").trim().split("\n");
  assert.equal(csv[1], "US,2027-01-01,-10.0,-10.0,50,0,50,https://riftcompare.com/market/report");
  assert.equal(csv.length, 3);
  assert.doesNotMatch(csv[0], /price|cents/);
});

test("the page reads the prepared file, and a missing one is no report", () => {
  assert.equal(readMarketMoves("/nowhere"), null);
  assert.equal(loadMarketReport(null), null);
  assert.doesNotMatch(readFileSync("src/app/market/report/page.tsx", "utf8") + readFileSync("src/lib/market-report.ts", "utf8"), /getMarketIndex/);
  assert.ok(loadMarketReport(), "data/price-history/insights/market-moves.json is committed");
});
