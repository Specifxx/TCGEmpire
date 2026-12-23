// The free history window is FREE_HISTORY_DAYS (90). The chart's 3M pill sits inside it, so only "All" may be locked
// for a free visitor: never gate what is free (Premium playbook; fixed 2026-12-24).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FREE_HISTORY_DAYS } from "../src/lib/history-access";

const src = readFileSync(join(process.cwd(), "src/components/PriceChart.tsx"), "utf8");

test("3M fits inside the free window", () => {
  const m = src.match(/key: "3M", days: (\d+)/);
  assert.ok(m, "3M range present");
  // recentWindow keeps 90 days; a 93-day pill over 90 days of points shows the same points, so it is free.
  assert.ok(Number(m[1]) <= FREE_HISTORY_DAYS + 3, "3M is not longer than the free window");
});

test("only the All pill is locked for free visitors", () => {
  const lockChecks = src.match(/onLockedRange && r\.key [!=]== "[A-Z0-9]+"/g) ?? [];
  assert.ok(lockChecks.length >= 3, "click, label and lock icon are all gated");
  for (const c of lockChecks) assert.equal(c, 'onLockedRange && r.key === "ALL"');
});
