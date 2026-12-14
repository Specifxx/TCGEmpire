import { test } from "node:test";
import assert from "node:assert/strict";
import { clickerRatios, fmtPer100, per100 } from "../src/lib/earnings/clickers";
import { buyCell } from "../src/lib/hq/weekly-email";

// Action A12 (14 Dec 2026): buy clicks per 100 visitors and earned per 100 buy clicks, per site and overall.

test("per100 divides and refuses to divide by nothing", () => {
  assert.equal(per100(31, 1000), 3.1);
  assert.equal(per100(5, 0), null);
  assert.equal(per100(0, 0), null);
});

test("clickerRatios: clicks per 100 visitors and earned cents per 100 clicks", () => {
  const r = clickerRatios(5_000, 2_000, 60);
  assert.equal(r.clicksPer100Visitors, 3);
  assert.ok(Math.abs((r.earnedPer100Clicks ?? 0) - 8_333.33) < 0.01);
  const none = clickerRatios(5_000, 0, 0);
  assert.equal(none.clicksPer100Visitors, null);
  assert.equal(none.earnedPer100Clicks, null);
  assert.equal(fmtPer100(null), "–");
  assert.equal(fmtPer100(3.14), "3.1");
});

test("buyCell adds earned per 100 clicks only when earned is passed", () => {
  assert.equal(buyCell({ visitors: 1000, clicks: 31 }), "31 · 3.1/100");
  assert.equal(buyCell({ visitors: 1000, clicks: 31 }, 3100), "31 · 3.1/100 · A$100.00/100 clicks");
  assert.equal(buyCell({ visitors: 0, clicks: 0 }, 500), "–");
});
