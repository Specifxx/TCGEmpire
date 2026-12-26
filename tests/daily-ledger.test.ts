import { test } from "node:test";
import assert from "node:assert/strict";
import { dailyLedger, dailyLedgerText, labelPeriod, type LedgerCost } from "../src/lib/earnings/daily-ledger";

const today = "2026-12-27";
const entry = (label: string, recurrence: "once" | "monthly" | "yearly", startDay: string, amountCents: number, days: string[]): LedgerCost => ({
  key: `entry:${label}`,
  days: days.map((day) => ({ day, currency: "AUD", cents: amountCents })),
  entry: { label, recurrence, startDay, endDay: null, amountCents, currency: "AUD" },
});
const sources = [{ days: [{ day: "2026-12-21", currency: "AUD", cents: 5000 }, { day: "2026-12-26", currency: "AUD", cents: 1000 }] }];
const vercel: LedgerCost = { key: "vercel", days: [{ day: "2026-12-21", currency: "AUD", cents: 1400 }, { day: "2026-12-26", currency: "AUD", cents: 1400 }] };

test("a monthly plan is spread, so the day it is billed is not a loss", () => {
  const rows = dailyLedger(sources, [vercel, entry("AI plan", "monthly", "2026-12-21", 3650, ["2026-12-21"])], today, 7);
  const billed = rows.find((r) => r.day === "2026-12-21")!;
  assert.equal(billed.plans, 120);
  assert.equal(billed.net, 5000 - 1400 - 120);
  assert.equal(rows.find((r) => r.day === "2026-12-20")!.plans, 0);
  assert.equal(rows[6].day, "2026-12-26");
  assert.equal(rows[6].net, 1000 - 1400 - 120);
});

test("a one-off bill is named beside the day, never in its running result", () => {
  const rows = dailyLedger(sources, [vercel, entry("Postage", "once", "2026-12-21", 7450, ["2026-12-21"])], today, 7);
  const day = rows.find((r) => r.day === "2026-12-21")!;
  assert.equal(day.net, 3600);
  assert.deepEqual(day.oneOff, [{ label: "Postage", cents: 7450 }]);
  assert.match(dailyLedgerText(rows), /2026-12-21: A\$50\.00 - A\$14\.00 - A\$0\.00 = A\$36\.00 \| one-off bills: Postage A\$74\.50/);
});

test("an invoice the billing API replaced is not counted twice, and a lapsed plan stops", () => {
  const rows = dailyLedger(sources, [vercel, entry("Vercel invoice", "monthly", "2026-06-11", 40000, []), entry("Old plan", "monthly", "2026-10-01", 3650, ["2026-10-01"])], today, 7);
  assert.ok(rows.every((r) => r.plans === 0));
});

test("the last two days are marked as still filling", () => {
  assert.deepEqual(dailyLedger(sources, [], today, 4).map((r) => r.filling), [false, false, true, true]);
});

test("a one-off bill that names its period is spread over it, not dropped", () => {
  const label = "Claude plan invoice 2026-12 (Ultra, 21 Dec to 21 Jan; receipt 1)";
  assert.deepEqual(labelPeriod(label, "2026-12-21"), { from: "2026-12-21", to: "2027-01-21", days: 31 });
  assert.equal(labelPeriod("Travel eSIM 7 days", "2026-12-21"), null);
  const rows = dailyLedger(sources, [vercel, entry(label, "once", "2026-12-21", 18600, ["2026-12-21"])], today, 7);
  assert.deepEqual(rows.map((r) => r.plans), [0, 600, 600, 600, 600, 600, 600]);
  assert.ok(rows.every((r) => r.oneOff.length === 0));
});

test("a day with no hosting line yet says so", () => {
  const text = dailyLedgerText(dailyLedger(sources, [vercel], today, 2));
  assert.match(text, /2026-12-25: .*\(hosting not in yet\)/);
  assert.doesNotMatch(text.split("\n").find((l) => l.includes("2026-12-26"))!, /not in yet/);
});
