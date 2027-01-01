import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { NETWORK_GROUPS, SOURCE_GROUPS, SITE_GROUPS, groupSites, runningSplits } from "../src/components/admin/earnings/split";
import { AMAZON_STORES, amazonCoverageOf, amazonGapLine } from "../src/lib/earnings/amazon";
import { earningsBoard } from "../src/lib/earnings/board";
import { SOURCE_LABELS, addDays, type SourceResult } from "../src/lib/earnings/core";
import { CLICK_NETWORKS } from "../src/lib/earnings/network-clicks";
import { checkpointView, earningsFlags, ebayWaiting, headline, isViewKey, parseTargets, pctChange, sourceLines } from "../src/lib/earnings/overview";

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

test("Amazon.de is no longer read, so its old last day is never a notice (owner, 26 Dec 2026)", () => {
  const span = (currency: string, day: string) => ({ currency, _min: { day: "2030-01-01" }, _max: { day } });
  const amazon = amazonCoverageOf([span("AUD", "2030-06-29"), span("USD", "2030-06-20"), span("EUR", "2030-06-01")]);
  assert.deepEqual(amazon.map((a) => a.key), ["au", "us", "uk", "ca"]);
  const flags = earningsFlags({ sources: [], costs: [], amazon, stored: [], today, now: 0, shortDay: (d) => d });
  assert.deepEqual(flags.map((f) => f.id), ["amazon:2030-06-20"], "a store still read is flagged as before");
  assert.equal(amazonGapLine({ "Amazon.com.au": "2030-06-29", "Amazon.de": "2030-06-01" }, "2030-06-30", null), null);
  assert.ok(AMAZON_STORES.some((s) => s.key === "de"), "its saved figures still count");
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

test("every range's site and source splits add up to what the range earned, refunds and untagged sales included", () => {
  const tag = (day: string, t: string, cents: number) => ({ day, tag: t, currency: "AUD", cents, pendingCents: 0, sales: 1 });
  const live = [
    source("ebay", { days: steady(100, 100), tags: [tag(today, "rc-us-card", 60), tag(today, "gundam-us-kit", 10), tag(addDays(today, -40), "dex-us-home", 130)] }),
    source("stripe", { days: [{ day: today, currency: "AUD", cents: -20, pendingCents: 0 }] }),
  ];
  const board = earningsBoard({ sources: live, live, costs: [], today, display: "AUD" });
  for (const r of Object.values(board.ranges)) {
    assert.equal(r.buckets.reduce((n, b) => n + b.cents, 0), r.earned);
    for (const b of r.buckets) for (const split of [b.site, b.source]) assert.equal(Object.values(split).reduce((n, c) => n + c, 0), b.cents, b.label);
  }
  assert.equal(board.ranges["90d"].buckets.length, 13, "ninety days are weeks");
  assert.deepEqual(board.ranges["90d"].buckets.at(-1)!.label, addDays(today, -6));
  assert.deepEqual(board.ranges["30d"].buckets.filter((b) => b.filling).length, 3);
  const last = board.ranges["1d"].buckets[0].site;
  assert.deepEqual([last.rc, last.gundam, last[""]], [40, 10, 30], "Stripe is RiftCompare's; what eBay's tags miss is untagged");
  // The chart's groups hide nothing: a small site is folded, not dropped.
  assert.deepEqual(groupSites(last), { rc: 40, other: 10, "": 30 });
  assert.equal(board.siteLabels.gundam, "Gundam Compare");
  assert.deepEqual(runningSplits([{ a: 1 }, { a: 2, b: 3 }]), [{ a: 1 }, { a: 3, b: 3 }]);
});

test("the page's header is drawn before any figure is read, and a range is picked without the server", () => {
  const page = readFileSync(new URL("../src/app/admin/earnings/page.tsx", import.meta.url), "utf8");
  const shell = page.slice(page.indexOf("export default async function"), page.indexOf("async function Figures"));
  assert.ok(!/loadEarnings|loadCosts|loadOverview/.test(shell), "the figures load inside Suspense");
  const read = (f: string) => readFileSync(new URL(`../src/components/admin/earnings/${f}.tsx`, import.meta.url), "utf8");
  assert.match(read("EarningsNav"), /export function remember[^}]*replaceState/s);
  for (const f of ["OverviewBoard", "ClicksBoard", "VisitorsBoard"]) assert.ok(read(f).startsWith('"use client"') && read(f).includes('remember("range"') && !read(f).includes("fetch("), f);
  // Colours belong to a site or a source: no two in one split share one.
  for (const groups of [SITE_GROUPS, SOURCE_GROUPS, NETWORK_GROUPS]) assert.equal(new Set(groups.map((g) => g.color)).size, groups.length);
  assert.equal(NETWORK_GROUPS.length, CLICK_NETWORKS.length);
  assert.deepEqual(SOURCE_GROUPS.map((g) => g.key).sort(), Object.keys(SOURCE_LABELS).sort());
});

test("a day eBay has not reported is called unfinished, and stops being so once its sales arrive", () => {
  const yesterday = addDays(today, -1);
  const upTo = (last: string) => [source("ebay", { days: steady(4000, 5, last) }), source("tcgplayer", { days: steady(30, 5) })];
  assert.deepEqual(ebayWaiting(upTo(addDays(today, -2)), today, "AUD"), { days: [yesterday, today], newest: { day: addDays(today, -2), cents: 4000 } });
  assert.equal(ebayWaiting(upTo(yesterday), today, "AUD"), null, "yesterday has its sales: today reads low every morning and says so itself");
  assert.equal(ebayWaiting([source("ebay", { status: "error" })], today, "AUD"), null, "a failed read has its own flag");
});
