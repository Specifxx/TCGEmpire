import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DayRow, type DayState } from "../src/components/plans/DayBar";
import { silverTerms } from "../src/components/plans/trial-start";
import { TRIAL_DAYS, silverPrice, usd } from "../src/lib/plans";

(globalThis as { React?: unknown }).React = React; // the test runner compiles JSX to React.createElement

// The free day leads to a paid plan, and a padlock is one press from the free trial (owner, 2027-01-02: "do everything in our power to,
// you know, get people to pay for premium").
const read = (p: string) => readFileSync(p, "utf8");
const goal = { reward: "premium-1", points: 28, have: 3, left: 25, visits: 4, ready: false, opens: "2027-01-11" };
const base: DayState = { streak: 8, checkedInToday: true, today: 7, tomorrow: 7, lifetime: 60, level: { name: "Regular", min: 50 }, next: null, toNext: 0, goal, premiumUntil: null, offer: null };
const row = (s: Partial<DayState>, more: object = {}) => renderToStaticMarkup(React.createElement(DayRow, { s: { ...base, ...s }, busy: null, note: null, onCheckIn() {}, onClaim() {}, ...more }));
const on = new Date(Date.now() + 20 * 3_600_000).toISOString();

test("while the free day is on, the row names its end and offers to keep it, with the price after the free days", () => {
  const r = row({ premiumUntil: on, offer: "trial" });
  assert.match(r, /Premium until /);
  assert.match(r, />Keep it</);
  assert.ok(r.includes(`${TRIAL_DAYS} days free, then US${usd(silverPrice().month)} a month`));
});

test("the free days are named only to someone checkout would give them to", () => {
  const r = row({ premiumUntil: on, offer: "plan" });
  assert.match(r, />Keep it</);
  assert.doesNotMatch(r, /free/i);
  assert.doesNotMatch(silverTerms(false), /free/i);
  assert.doesNotMatch(row({ premiumUntil: on, offer: null }), /Keep it/);
});

test("today's check-in comes before the offer, and a day that is over leaves one quiet link", () => {
  const first = row({ premiumUntil: on, offer: "trial", checkedInToday: false });
  assert.match(first, /Check in \+7/);
  assert.doesNotMatch(first, /Keep it/);
  const over = row({ offer: "trial" });
  assert.match(over, /Next one opens/);
  assert.match(over, /href="\/premium"/);
  assert.match(over, /Checked in/);
  assert.doesNotMatch(row({ goal: { ...goal, opens: null }, offer: null }), /href=/);
});

test("the member's own page has its button once: the row there does not repeat it", () => {
  assert.doesNotMatch(row({ premiumUntil: on, offer: "trial" }, { inside: true }), /Keep it/);
  assert.match(read("src/components/plans/MemberHome.tsx"), /keepable && <button/);
});

test("a padlocked chart range starts the free trial itself, with the plans beside it", () => {
  const lock = ["src/components/premium/HistoryGate.tsx", "src/components/HistoryRanges.tsx", "src/components/HistoryGate.tsx", "src/components/GatedPriceChart.tsx"].find((f) => existsSync(f) && read(f).includes("data-history-offer"));
  if (lock) assert.match(read(lock), /<TrialStart surface=\{?"?(SURFACE|gate:price-history)"?\}? href="\/premium\?from=price_history"/);
  const start = read("src/components/plans/trial-start.tsx");
  assert.match(start, /startPlan\("silver", "month", state\)/);
  assert.match(start, /useCanBuy\(\) && !state\.level && state\.trial !== false/);
});
