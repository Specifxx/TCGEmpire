import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BASELINE, dedupeProperties, fill, judge, median, muted, parseBaseline, recentWindow, type Day } from "../src/lib/seo/core-watch";
import { JOBS } from "../src/lib/ops/checks";

// The core update watch (owner, 2026-12-07; docs/core-update-playbook.md): a frozen baseline against
// the newest settled days, so a site that falls off a cliff emails the owner within days, and a site
// that already has nothing to lose never does.

const NOW = Date.parse("2026-12-15T09:00:00Z"); // judged on 10, 11, 12 Dec
const day = (date: string, impressions: number, clicks = 0, position = 10): Day => ({ date, clicks, impressions, position });
const baselineOf = (impr: number, clicks = 0) => fill([], BASELINE.start, BASELINE.end).map((d) => day(d.date, impr, clicks));
const recent = (a: number, b: number, c: number, clicks = 0) => [day("2026-12-10", a, clicks), day("2026-12-11", b, clicks), day("2026-12-12", c, clicks)];

test("the newest judged days are settled ones, three days back", () => {
  assert.deepEqual(recentWindow(NOW), { start: "2026-12-10", end: "2026-12-12" });
});

test("a steady site is ok, and one noisy day does not turn it red", () => {
  assert.equal(judge([...baselineOf(1000), ...recent(950, 1020, 980)], NOW).state, "ok");
  assert.equal(judge([...baselineOf(1000), ...recent(300, 1020, 980)], NOW).state, "watch");
});

test("three settled days under 60% of the baseline median is red", () => {
  const v = judge([...baselineOf(1000), ...recent(400, 350, 590)], NOW);
  assert.equal(v.state, "red");
  assert.equal(v.baseImpr, 1000);
  assert.ok(v.ratio < 0.6);
});

test("days Search Console leaves out count as zero, so a site that vanished is red, not missing", () => {
  assert.equal(judge(baselineOf(1000), NOW).state, "red");
});

test("clicks halving on a site with real clicks is red even when impressions hold", () => {
  assert.equal(judge([...baselineOf(1000, 40), ...recent(1000, 1000, 1000, 15)], NOW).state, "red");
  assert.equal(judge([...baselineOf(1000, 4), ...recent(1000, 1000, 1000, 1)], NOW).state, "ok", "too few clicks to judge");
});

test("a site with nothing left to lose never alerts, and its recovery is called out", () => {
  assert.equal(judge([...baselineOf(3), ...recent(0, 0, 0)], NOW).state, "quiet");
  assert.equal(judge([...baselineOf(3), ...recent(80, 90, 120)], NOW).state, "up");
});

test("spikes in the baseline do not move it: the median is used", () => {
  const base = baselineOf(2000);
  base[3].impressions = 9000;
  base[9].impressions = 8000;
  assert.equal(judge([...base, ...recent(1900, 2000, 2100)], NOW).baseImpr, 2000);
  assert.equal(median([1, 9, 2]), 2);
});

test("the baseline is never judged against its own days", () => {
  const soon = Date.parse("2026-12-06T09:00:00Z");
  assert.equal(judge(baselineOf(1000), soon).state, "ok");
});

test("one property per site, the domain property first", () => {
  assert.deepEqual(dedupeProperties(["https://riftcompare.com/", "sc-domain:riftcompare.com", "https://www.camcompare.app/", "sc-domain:camcompare.app", "sc-domain:dexcompare.io"]), [
    "sc-domain:camcompare.app",
    "sc-domain:dexcompare.io",
    "sc-domain:riftcompare.com",
  ]);
});

test("the two repository variables are read strictly", () => {
  assert.deepEqual(parseBaseline("2027-01-05..2027-01-18"), { start: "2027-01-05", end: "2027-01-18" });
  assert.deepEqual(parseBaseline("soon"), BASELINE);
  assert.deepEqual(parseBaseline(undefined), BASELINE);
  assert.equal(muted("2026-12-20", NOW), true);
  assert.equal(muted("2026-12-14", NOW), false);
  assert.equal(muted("", NOW), false);
});

test("the workflow is daily, read-only, and the ops monitor knows it", () => {
  const wf = readFileSync(".github/workflows/core-update-watch.yml", "utf8");
  assert.match(wf, /cron: "41 8 \* \* \*"/);
  assert.match(wf, /contents: read/);
  assert.match(wf, /npx tsx scripts\/core-update-watch\.ts/);
  assert.doesNotMatch(wf, /DATABASE|\[deploy\]/);
  assert.ok(JOBS.some((j) => j.file === "core-update-watch.yml" && j.staleH <= 48));
  const script = readFileSync("scripts/core-update-watch.ts", "utf8");
  assert.doesNotMatch(script, /dimensions: \[[^\]]*"query"/, "counts only, never search terms");
  assert.ok(readFileSync("docs/core-update-playbook.md", "utf8").includes("What NOT to do"));
});
