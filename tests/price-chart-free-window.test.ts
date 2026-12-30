// Who sees how much price history (owner, 2026-12-30): 1 day and 7 days for everyone, 7 days first; 30 days, 3 months and All are
// Premium's, shown with a padlock, and never sent to a visitor's page.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_RANGE, FREE_HISTORY_DAYS, HISTORY_RANGES, isFreeRange, rangePoints, rangesFor } from "../src/lib/history-access";
import { STORE_SEALED_SUBDIR, readStoreSeries, storeSealedSeries } from "../src/lib/store-history";

const read = (p: string) => readFileSync(p, "utf8");
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 30, 15);
const today = Date.UTC(2026, 11, 30);

test("1D and 7D are free, 7D is the default, the rest is Premium's", () => {
  assert.equal(FREE_HISTORY_DAYS, 7);
  assert.equal(DEFAULT_RANGE, "7D");
  assert.deepEqual(HISTORY_RANGES.filter((r) => isFreeRange(r.key)).map((r) => r.key), ["1D", "7D"]);
});

test("a longer range is offered only where that many days were recorded", () => {
  const keys = (days: number | null) => rangesFor(days == null ? null : today - days * DAY, NOW).map((r) => r.key);
  assert.deepEqual(keys(null), ["1D", "7D"], "nothing past the week, nothing locked");
  assert.deepEqual(keys(20), ["1D", "7D", "All"]);
  assert.deepEqual(keys(82), ["1D", "7D", "30D", "All"]);
  assert.deepEqual(keys(207), ["1D", "7D", "30D", "3M", "All"]);
});

test("a range runs from the price that many days before today", () => {
  const pts = Array.from({ length: 200 }, (_, i) => ({ t: today - (199 - i) * DAY, v: i }));
  assert.equal(rangePoints(pts, "7D", NOW).length, 8);
  assert.equal(rangePoints(pts, "30D", NOW).length, 31);
  assert.equal(rangePoints(pts, "All", NOW).length, 200);
});

test("a padlock opens the offer in place and links straight to /premium; TCGplayer's line stays in the free week", () => {
  const c = read("src/components/GatedPriceChart.tsx");
  assert.match(c, /href="\/premium\?from=price_history"/);
  assert.match(c, /reference=\{paid \? undefined : reference\}/);
  assert.match(c, /US\{PREMIUM_PRICE_AMOUNT\} a month/, "the price is the site's own, never typed here");
  assert.doesNotMatch(c, /usePremiumDialog/);
});

test("the sealed quick view sends the free week; the rest is the shops' own series, members only", () => {
  assert.match(read("src/app/api/sealed-quick/[slug]/route.ts"), /recentWindow\(/);
  const full = read("src/app/api/sealed-quick/[slug]/history/route.ts");
  assert.match(full, /isPremium\(user\)/);
  assert.match(full, /private, no-store/);
  assert.match(full, /storeSealedSeries\(/);
  assert.doesNotMatch(full, /sealedHistoryRows/, "that series holds TCGplayer's and eBay's prices");
  const days = readStoreSeries(STORE_SEALED_SUBDIR);
  const [key, by] = Object.entries(days[days.length - 1].prices)[0];
  const series = storeSealedSeries(key, Object.keys(by)[0] as "US");
  assert.ok(series.length > 0 && series.every((p, i) => i === 0 || p.t > series[i - 1].t));
  assert.ok(!read("next.config.js").includes('"./data/price-history/store-sealed/**",'), "bundled, or the chart is empty in production");
});
