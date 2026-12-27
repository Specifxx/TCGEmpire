import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addDays, type SourceResult } from "../src/lib/earnings/core";
import { dailyProfit } from "../src/lib/earnings/daily-profit";
import { sumDays } from "../src/lib/earnings/overview";

// Every figure here is made up: the repository is public.
const today = "2030-06-30";
const aud = (day: string, cents: number) => ({ day, currency: "AUD", cents, pendingCents: 0 });
const ebay: Pick<SourceResult, "days"> = { days: [...Array.from({ length: 40 }, (_, i) => aud(addDays(today, -i - 3), 500)), aud("2030-06-20", 2500)] };
const costs = [
  { key: "hosting", label: "Hosting", days: Array.from({ length: 60 }, (_, i) => aud(addDays(today, -i), 100)) },
  { key: "entry:1", label: "One-off bill", days: [aud("2030-06-10", 6000)] },
  { key: "entry:2", label: "Old bill", days: [aud("2030-05-31", 90000)] },
];
const p = dailyProfit({ sources: [ebay], costs, today, display: "AUD" });

test("a day's profit is its earnings less the average of every cost in the last 30 days", () => {
  assert.equal(p.days.length, 30);
  assert.deepEqual([p.days[0].day, p.days[29].day], ["2030-06-01", today]);
  assert.equal(p.cost, 9000, "a bill from before the 30 days is out");
  assert.equal(p.costPerDay, 300);
  const on = (day: string) => p.days.find((d) => d.day === day)!;
  assert.equal(on("2030-06-10").profit, 200, "the day a bill lands carries no more than any other");
  assert.equal(on("2030-06-20").profit, 2700);
  assert.equal(on(today).profit, -300);
  assert.deepEqual(p.costs.map((c) => [c.label, c.perDay]), [["One-off bill", 200], ["Hosting", 100]]);
});

test("the 30 days add up to the overview's profit", () => {
  const overview = sumDays([ebay], "30d", today, "AUD") - sumDays(costs, "30d", today, "AUD");
  assert.equal(p.earned - p.cost, overview);
  assert.equal(p.profitPerDay, Math.round(overview / 30));
});

test("days the networks are still filling are marked, and count neither as losses nor in the latest week", () => {
  assert.deepEqual(p.days.filter((d) => d.filling).map((d) => d.day), ["2030-06-28", "2030-06-29", today]);
  assert.deepEqual([p.inProfit, p.settled], [27, 27]);
  assert.deepEqual(p.settledWeek, { from: "2030-06-21", to: "2030-06-27", profitPerDay: 200 });
});

test("costs in another currency are converted, and no figures at all is zeros", () => {
  const usd = dailyProfit({ sources: [], costs: [{ key: "x", label: "x", days: [{ day: today, currency: "USD", cents: 3000 }] }], today, display: "USD" });
  assert.equal(usd.costPerDay, 100);
  assert.equal(dailyProfit({ sources: [], costs: [], today, display: "AUD" }).profitPerDay, 0);
});

test("the dashboard opens by source, and the clicks graph by site", () => {
  const page = readFileSync(new URL("../src/app/admin/earnings/page.tsx", import.meta.url), "utf8");
  assert.match(page, /\? searchParams\.split : view === "clicks" \? "site" : "source";/);
});
