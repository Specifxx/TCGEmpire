import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SAMPLE, SIGNAL_SITES, addWeek, findings, leaks, missedSearches, p75, signalLines, signalProblems, slowPages, type SignalsData, type SiteSignals } from "../src/lib/analytics/signals";
import { VS_WEIGHT } from "../src/lib/visit-signals";
import { amazonGapLine } from "../src/lib/earnings/amazon";

const site = (over: Partial<SiteSignals> = {}): SiteSignals => ({ steps: {}, lcp: {}, inp: {}, cls: {}, misses: {}, ...over });
const visits = (people: number, product: number, buy: number) =>
  site({ steps: { "phone:home:land": people * 4, "phone:home:act": people, "phone:home:product": product, "phone:home:buy": buy } });
const data = (sites: Record<string, SiteSignals>, over: Partial<SignalsData> = {}): SignalsData => ({ status: "ok", fetchedAt: Date.parse("2027-01-04T00:00:00Z"), since: "2026-12-28", until: "2027-01-03", sites, weeks: [], ...over });

test("the reader multiplies by the weight the sites send", () => assert.equal(SAMPLE, VS_WEIGHT));

test("a leak is a site well behind the others, out of people and not of page loads", () => {
  const f = leaks({ dex: visits(1000, 400, 100), mtg: visits(1000, 390, 105), rc: visits(1000, 120, 30) });
  assert.deepEqual(f.map((x) => x.site), ["rc"]);
  assert.match(f[0].says, /People on phones who land on the home page reach a buy click 3\.0% of the time; on our other sites it is 10%/);
  assert.match(f[0].change, /leave before opening a product/);
  // Same product looks, fewer buys: the leak is after the product.
  assert.match(leaks({ dex: visits(1000, 400, 100), mtg: visits(1000, 390, 105), rc: visits(1000, 400, 30) })[0].change, /don't buy/);
});

test("small samples, two sites, or a small gap say nothing", () => {
  assert.equal(leaks({ dex: visits(1000, 400, 100), mtg: visits(1000, 400, 100), rc: visits(40, 5, 0) }).length, 0);
  assert.equal(leaks({ dex: visits(1000, 400, 100), rc: visits(1000, 100, 10) }).length, 0);
  assert.equal(leaks({ dex: visits(1000, 400, 100), mtg: visits(1000, 400, 100), rc: visits(1000, 400, 85) }).length, 0);
});

test("p75 is read inside its bucket, and past the last edge says so", () => {
  assert.equal(p75(new Map([["1000", 10]])), null);
  const p = p75(new Map([["1000", 50], ["2000", 50]]))!;
  assert.equal(p.value, 1500);
  assert.deepEqual(p75(new Map([["1000", 10], ["6000+", 90]])), { value: 6000, over: true, loads: 100 });
});

test("only pages past Google's good line are slow", () => {
  const f = slowPages({ dex: site({ lcp: { "phone:list:2000": 50, "phone:list:4000": 50, "desk:list:1500": 100 }, cls: { "phone:list:0.05": 100 } }) });
  assert.equal(f.length, 1);
  assert.match(f[0].says, /On phones, when a visit starts on a list or set page, the main content takes 3\.0 s or more for one visit in four/);
});

test("half-typed words fold into the word they became", () => {
  assert.deepEqual(missedSearches({ "lost": 4, "lost ci": 3, "lost citadel": 6, "zz": 9, "one off": 1, Others: 181 }), [{ q: "lost citadel", count: 6 }]);
});

test("the lines: a ranked list, then each site's buy rate against a week before", () => {
  const d = data({ dex: visits(1000, 400, 100), mtg: visits(1000, 390, 105), rc: { ...visits(1000, 120, 30), misses: { "radiance case": 7 } } }, { weeks: [{ until: "2026-12-27", rates: { "dex:phone": { people: 900, buy: 81 } } }] });
  const l = signalLines(d);
  assert.match(l[1], /^1\. RiftCompare: People on phones/);
  assert.match(l[2], /^ {2}Change: /);
  assert.ok(l.some((x) => x.includes('"radiance case" 7')));
  assert.ok(l.includes("  DexCompare: phones 10% of 3,000 people (a week before 9.0%)"));
  assert.equal(findings(d.sites).length, 2);
  assert.deepEqual(signalLines(null), []);
  assert.deepEqual(signalLines(data({})), []);
});

test("one snapshot a week", () => {
  const s = { dex: visits(100, 40, 10) };
  const one = addWeek([], "2027-01-03", s);
  assert.equal(one.length, 1);
  assert.equal(addWeek(one, "2027-01-09", s).length, 1);
  assert.equal(addWeek(one, "2027-01-10", s).length, 2);
  assert.equal(addWeek([], "2027-01-03", {}).length, 0);
});

test("the ops check names a silent site, only once it has had time to ship", () => {
  assert.deepEqual(signalProblems(null, Date.parse("2026-12-24T00:00:00Z")), []);
  assert.deepEqual(signalProblems(null, Date.parse("2026-12-27T00:00:00Z")), ["no stored copy yet"]);
  const all = Object.fromEntries(Object.keys(SIGNAL_SITES).map((k) => [k, visits(100, 40, 10)]));
  assert.deepEqual(signalProblems(data(all), Date.parse("2027-01-04T10:00:00Z")), []);
  assert.deepEqual(signalProblems(data({ ...all, mtg: site() }), Date.parse("2027-01-04T10:00:00Z")), ["MTG Compare sent no visit steps in 7 days"]);
  assert.match(signalProblems(data(all), Date.parse("2027-01-08T00:00:00Z"))[0], /96 hours old/);
});

test("wired: refresh, Monday email, dashboard and the ops check", () => {
  const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  assert.match(read("src/app/api/cron/earnings-refresh/route.ts"), /storeSignals\(\)/);
  assert.match(read("src/app/api/cron/weekly-report/route.ts"), /signals: signalLines\(signals\)/);
  // The Monday email is off since 27 Dec 2026: the growth report is where the weekly loop reads the list.
  assert.match(read("src/app/api/cron/growth-report/route.ts"), /signalLines\(signals\)[\s\S]*experimentLines\(await loadExperiments\(\), today\)[\s\S]*await loopSections\(today\)/);
  assert.match(read("src/components/admin/earnings/ClicksView.tsx"), /signalLines\(signals\)/);
  assert.match(read("src/lib/ops/checks.ts"), /"analytics:signals"/);
});

test("an Amazon country that stopped being read is named, with our own click count", () => {
  const t = { "Amazon.com.au": "2026-12-20", "Amazon.com": "2026-12-16" };
  assert.equal(amazonGapLine(t, "2026-12-20", 148), "Not the whole week: Amazon.com is read only to 2026-12-16. Our own count of Amazon clicks this week: 148.");
  assert.equal(amazonGapLine({ "Amazon.com.au": "2026-12-19" }, "2026-12-20", 148), null);
  assert.equal(amazonGapLine(undefined, "2026-12-20", null), null);
});
