import { test } from "node:test";
import assert from "node:assert/strict";
import { invoiceBonusDays, weeklyComparison } from "../src/lib/earnings/core";

const amount = (day: string, cents: number) => ({ day, cents, currency: "AUD" });

test("weekly comparison drops partial dates and keeps refunds and both endpoints", () => {
  const days = [31, 1, 7, 8, 14, 15, 16, 17].map(d => amount(d === 31 ? "2025-12-31" : "2026-01-" + String(d).padStart(2, "0"), d));
  const w = weeklyComparison([{ key: "ebay", days }, { key: "stripe", days: [amount("2026-01-10", -9)] }], "2026-01-17", "AUD");
  assert.deepEqual([w.previous, w.current, w.change, w.rows[0].key], [8, 13, 5, "stripe"]);
});

test("only a failed invoice read retains the last counted bonus", () => {
  const days = [amount("2026-02-28", 500)];
  const previous = { key: "tcgplayer" as const, status: "ok" as const, fetchedAt: 1, days: [amount("2026-02-28", 700)], checks: [{ label: "Performance bonus (1 invoice lines)", days, counted: true }] };
  assert.deepEqual(invoiceBonusDays(null, previous), days);
  assert.deepEqual(invoiceBonusDays([], previous), []);
  assert.deepEqual(invoiceBonusDays(null), []);
});
