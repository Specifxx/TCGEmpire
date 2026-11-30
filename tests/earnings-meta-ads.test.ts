import { test } from "node:test";
import assert from "node:assert/strict";
import { anfAds, campaignFilter, metaSpendDays, rbaRate, toAudAt, toUsdAt, ANF_AD_CAP_USD_CENTS } from "../src/lib/earnings/meta-ads";

test("RBA rate: the day's row, else the latest earlier one, else the first", () => {
  assert.equal(rbaRate("USD", "2026-11-27"), 0.6661);
  assert.equal(rbaRate("USD", "2026-11-29"), 0.6661); // weekend / newer than the table
  assert.equal(rbaRate("USD", "2026-01-01"), 0.7188);
  assert.equal(rbaRate("AUD", "2026-11-27"), null);
});

test("conversion uses the spend date's rate", () => {
  assert.equal(toAudAt(6661, "USD", "2026-11-27"), 10000);
  assert.equal(toAudAt(500, "AUD", "2026-11-27"), 500);
  assert.equal(toUsdAt(10000, "AUD", "2026-11-27"), 6661);
  assert.equal(toUsdAt(123, "USD", "2026-11-27"), 123);
});

test("only ApplyNoFurther campaigns count; ids win over names", () => {
  const rows = [
    { date_start: "2026-11-27", spend: "12.50", account_currency: "USD", campaign_id: "1", campaign_name: "ANF launch-dec sign-ups" },
    { date_start: "2026-11-27", spend: "7.50", account_currency: "USD", campaign_id: "2", campaign_name: "ApplyNoFurther retarget" },
    { date_start: "2026-11-27", spend: "99", account_currency: "USD", campaign_id: "3", campaign_name: "Rift ad test" },
    { date_start: "2026-11-28", spend: "0", account_currency: "USD", campaign_id: "1", campaign_name: "ANF" },
  ];
  assert.deepEqual(metaSpendDays(rows, campaignFilter(undefined)), [{ day: "2026-11-27", cents: 2000, currency: "USD" }]);
  assert.deepEqual(metaSpendDays(rows, campaignFilter("3")), [{ day: "2026-11-27", cents: 9900, currency: "USD" }]);
});

test("anfAds: AUD days at the spend date, USD total, cap", () => {
  const { days, summary } = anfAds([
    { day: "2026-11-26", cents: 5000, currency: "USD" },
    { day: "2026-11-27", cents: 500, currency: "USD" },
  ]);
  assert.deepEqual(days, [
    { day: "2026-11-26", currency: "AUD", cents: Math.round(5000 / 0.6644) },
    { day: "2026-11-27", currency: "AUD", cents: Math.round(500 / 0.6661) },
  ]);
  assert.equal(summary.usdCents, 5500);
  assert.equal(summary.capUsdCents, ANF_AD_CAP_USD_CENTS);
  assert.equal(summary.lastDay, "2026-11-27");
});

test("name filter takes ANF_launch and ANF2 but not other words", () => {
  const f = campaignFilter(undefined);
  assert.equal(f({ campaign_name: "ANF_dec_signups" }), true);
  assert.equal(f({ campaign_name: "ANF2" }), true);
  assert.equal(f({ campaign_name: "Dex launch" }), false);
  assert.equal(f({ campaign_name: "Planfix" }), false);
});
