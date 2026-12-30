import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The Premium page every visitor gets: its scroll keeps one order (owner, 2026-12-30), and the show is light on a phone.
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const plan = read("src/components/plans/PlanPage.tsx");
const show = read("src/components/plans/PremiumShow.tsx");

test("the dashboard lists every feature", () => {
  assert.match(show, /GOLD_TOOLS\.filter/);
});

test("the page keeps its order: offer, show, plans, without a plan, every feature, questions", () => {
  const marks = ['className="pl-hero', "<PremiumShow ", 'id="top-pricing"', 'id="pv-other-h"', "<PremiumBoard ", 'id="compare"', 'className="pl-faq'];
  const at = marks.map((m) => plan.indexOf(m));
  assert.ok(at.every((n) => n >= 0), `missing: ${marks.filter((_, i) => at[i]! < 0)}`);
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
});
