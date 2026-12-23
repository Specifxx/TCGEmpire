import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BASELINE, coreRollout, ROLLOUT_ALARM_DAYS, dedupeProperties, fill, judge, judgeSite, median, MOVED_SITES, muted, parseBaseline, recentWindow, type Day } from "../src/lib/seo/core-watch";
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

test("a site we moved to another address is listed and never judged: BandaiCompare went red four weeks after its merge", () => {
  const fallen = [...baselineOf(37, 1), ...recent(15, 14, 16)];
  assert.equal(judge(fallen, NOW).state, "red", "the fall itself is a red one");
  const v = judgeSite("sc-domain:bandaicompare.com", fallen, NOW);
  assert.equal(v.state, "moved");
  assert.match(v.why, /tcgprices\.app/);
  assert.equal(Math.round(v.nowImpr), 15, "its numbers stay in the table");
  assert.equal(judgeSite("https://www.bandaicompare.com/", fallen, NOW).state, "moved", "whichever property the key can read");
  for (const live of ["sc-domain:tcgprices.app", "sc-domain:dexcompare.io", "sc-domain:mtgcompare.app", "sc-domain:riftcompare.com"]) {
    assert.equal(judgeSite(live, fallen, NOW).state, "red", `${live} is still judged`);
  }
  assert.deepEqual(Object.keys(MOVED_SITES).sort(), ["bandaicompare.com", "dexcompare.app"]);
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

test("the preannounced December update is not a rollout; the day it starts rolling out the run fails, then only logs", () => {
  const pre = { begin: "2026-11-24T15:02:00Z", end: null, external_desc: "December 2026 core update", most_recent_update: { when: "2026-11-24T15:02:00Z", text: "Preannounced the December 2026 core update, which focuses on multiple improvements to how our systems understand and rank relevant content" } };
  const done = { begin: "2026-11-10T18:06:00Z", end: "2026-11-24T14:03:00Z", external_desc: "November 2026 core update", most_recent_update: { when: "2026-11-24T14:03:00Z", text: "The rollout was complete as of November 24, 2026." } };
  const spam = { begin: "2026-12-08T08:29:00Z", end: null, external_desc: "December 2026 spam update", most_recent_update: { when: "2026-12-08T08:29:00Z", text: "Released the December 2026 spam update." } };
  assert.deepEqual(coreRollout([pre, done, spam], NOW), { open: false, alarm: false, name: "", since: "" });
  const started = { ...pre, most_recent_update: { when: "2026-12-14T17:00:00Z", text: "The December 2026 core update started rolling out. The rollout may take up to 2 weeks to complete." } };
  const d0 = coreRollout([started, done], NOW);
  assert.equal(d0.open, true);
  assert.equal(d0.alarm, true);
  assert.equal(d0.since, "2026-12-14T17:00");
  const later = coreRollout([started, done], NOW + ROLLOUT_ALARM_DAYS * 86_400_000);
  assert.equal(later.open, true);
  assert.equal(later.alarm, false);
  assert.equal(coreRollout([{ ...started, end: "2026-12-28T10:00:00Z" }], NOW).open, false);
});

test("a re-stamped note does not re-fire the alarm: the rollout's own stated date counts (Dec 2 release, note edited 16 Dec)", () => {
  const edited = { begin: "2026-11-24T15:02:00Z", end: null, external_desc: "December 2026 core update", most_recent_update: { when: "2026-12-16T16:35:00Z", text: "Released the December 2026 core update on December 2, 2026. This core update applies to all locations and languages." } };
  const r = coreRollout([edited], Date.parse("2026-12-17T01:19:00Z"));
  assert.equal(r.open, true);
  assert.equal(r.alarm, false);
  assert.equal(coreRollout([edited], Date.parse("2026-12-02T20:00:00Z")).alarm, true);
});
