import { test } from "node:test";
import assert from "node:assert/strict";
import { dailyLedgerText, LEDGER_DAYS } from "../src/lib/earnings/daily-ledger";
import { dailyProfit } from "../src/lib/earnings/daily-profit";

const today = "2026-12-27";
const aud = (day: string, cents: number) => ({ day, currency: "AUD", cents });
const sources = [{ days: [aud("2026-12-21", 5000), aud("2026-12-26", 1000)] }];
const costs = [
  { key: "vercel", label: "Vercel", days: [aud("2026-12-21", 30000)] },
  { key: "entry:postage", label: "Postage", days: [aud("2026-12-10", 6000)] },
];
const text = dailyLedgerText({ sources, costs, today });

test("the email's days are the Daily profit tab's, one-off bills in the average", () => {
  const p = dailyProfit({ sources, costs, today, display: "AUD" });
  assert.equal(p.costPerDay, 1200);
  assert.match(text, /Average cost a day: A\$12\.00/);
  assert.match(text, /2026-12-21: A\$50\.00 - A\$12\.00 = A\$38\.00$/m);
  assert.equal(p.days.find((d) => d.day === "2026-12-21")!.profit, 3800);
});

test("two weeks are listed and the newest three days are marked as still filling", () => {
  const rows = text.split("\n").filter((l) => /^ {2}\d{4}-/.test(l));
  assert.equal(rows.length, LEDGER_DAYS);
  assert.deepEqual(rows.filter((l) => l.endsWith("(still filling)")).map((l) => l.slice(2, 12)), ["2026-12-25", "2026-12-26", "2026-12-27"]);
});

test("a cost that could not be read is named, never passed off as profit", () => {
  assert.match(dailyLedgerText({ sources, costs: [], today, unread: ["Vercel"] }), /Could not read: Vercel\. .*too high/);
  assert.doesNotMatch(text, /Could not read/);
});
