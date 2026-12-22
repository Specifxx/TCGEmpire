import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { addDays, type SourceResult } from "../src/lib/earnings/core";
import { checkpointView, earningsFlags, headline, isViewKey, parseTargets, pctChange, sourceLines } from "../src/lib/earnings/overview";

// The phone-first earnings dashboard (2026-12-22). Every figure here is made up: the repository is public.
const today = "2030-06-30";
const steady = (cents: number, n: number, lastDay = today) => Array.from({ length: n }, (_, i) => ({ day: addDays(lastDay, i - n + 1), currency: "AUD", cents, pendingCents: 0 }));
const source = (key: SourceResult["key"], over: Partial<SourceResult> = {}): SourceResult => ({ key, status: "ok", fetchedAt: 0, days: [], ...over });

test("the headline compares settled days, so days the networks are still filling never read as a fall", () => {
  // 100 a day for 100 days, then nothing yet for the last three.
  const [day, week, month] = headline([source("ebay", { days: steady(100, 100, addDays(today, -3)) })], today, "AUD");
  assert.equal(day.cents, 0);
  assert.equal(day.change, null);
  assert.equal(week.cents, 400);
  assert.equal(week.change, 0);
  assert.equal(month.change, 0);
  assert.equal(pctChange(5, 0), null, "nothing before is not a percentage");
});

test("the checkpoint is the next target against the settled week scaled to 30 days", () => {
  const targets = parseTargets("2030-07-10 60\n2030-12-31 A$1,200.50");
  assert.deepEqual(targets, [{ day: "2030-07-10", cents: 6000 }, { day: "2030-12-31", cents: 120050 }]);
  const v = checkpointView(targets, [source("ebay", { days: steady(100, 60) })], today, "AUD")!;
  assert.equal(v.next.daysLeft, 10);
  assert.equal(v.pace, 3000);
  assert.equal(v.pct, 50);
  assert.equal(v.gap, -3000);
  assert.equal(v.goal?.cents, 120050);
  assert.equal(checkpointView(targets, [], "2031-01-01", "AUD"), null, "every target is behind");
  assert.equal(checkpointView(null, [], today, "AUD"), null);
});

test("targets are refused whole when one line cannot be read", () => {
  for (const bad of ["2030-07-10 60\nsoon 70", "2030-13-45 60", "2030-07-10 0", "2030-07-10 -5", 7, null, [{ day: "2030-07-10" }], [{ day: "x", cents: 5 }]]) assert.equal(parseTargets(bad), null, JSON.stringify(bad));
  assert.deepEqual(parseTargets(""), [], "an empty list clears them");
});

test("a source with nothing to show is a dash at the end, never a zero among the others", () => {
  const lines = sourceLines([source("mediavine", { status: "not-configured" }), source("stripe", { days: steady(10, 60) }), source("ebay", { status: "error", days: steady(50, 60) })], "30d", today, "AUD");
  assert.deepEqual(lines.map((l) => [l.key, l.off, l.failed]), [["ebay", false, true], ["stripe", false, false], ["mediavine", true, false]]);
  assert.equal(lines[0].spark.length, 28);
});

test("late Amazon stores share one line with their sign-in pages; errors come first", () => {
  const flags = earningsFlags({
    sources: [source("stripe", { fetchedAt: 0 }), source("goaffpro", { status: "error", days: [] })],
    costs: [{ key: "vercel", label: "Vercel", status: "error" }],
    amazon: [{ key: "au", label: "Amazon.com.au", to: "2030-06-29" }, { key: "us", label: "Amazon.com", to: "2030-06-20" }, { key: "uk", label: "Amazon.co.uk", to: "2030-06-20" }, { key: "de", label: "Amazon.de", to: null }],
    stored: ["stripe"], today, now: 20 * 3600_000, shortDay: (d) => d,
  });
  assert.deepEqual(flags.map((f) => f.level), ["error", "error", "late", "late"]);
  const amazon = flags.find((f) => f.id === "amazon:2030-06-20")!;
  assert.deepEqual(amazon.links.map((l) => l.label), ["Amazon.com", "Amazon.co.uk"]);
  assert.ok(amazon.links.every((l) => l.href.startsWith("https://")));
  assert.ok(!flags.some((f) => f.text.includes("Amazon.com.au")), "a store read yesterday is not late");
});

test("every view sits behind the page's one gate, and the targets route has the same gate", () => {
  const page = readFileSync(new URL("../src/app/admin/earnings/page.tsx", import.meta.url), "utf8");
  assert.ok(page.indexOf("notFound()") > 0 && page.indexOf("notFound();") < page.indexOf("<Suspense"), "the gate runs before any view");
  assert.ok(isViewKey("setup") && !isViewKey("admin"));
  const dir = new URL("../src/components/admin/earnings/", import.meta.url);
  for (const f of readdirSync(dir)) if (f.endsWith("View.tsx")) assert.ok(page.includes(f.replace(".tsx", "")), `${f} is reached from the page`);
  const route = readFileSync(new URL("../src/app/api/admin/earnings/targets/route.ts", import.meta.url), "utf8");
  assert.ok(route.indexOf('{ error: "Not allowed" }, { status: 403 }') < route.indexOf("parseTargets(body"), "refused before anything is read");
});
