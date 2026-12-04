import test from "node:test";
import assert from "node:assert/strict";
import { clickDaysFromReport, clickTagDaysFromReport, mergeFrom, mergeAmazonClicks, networkWeekLines, networkClicksText, siteClickRows, trackedSites, trackedFor, lastWeeks } from "../src/lib/earnings/network-clicks";
import { parseAmazonEntry } from "../src/lib/earnings/amazon";
import { clickDigestLines } from "../src/lib/earnings/digest";
import { foldSites, networkCounts } from "../src/lib/earnings/amazon-clicks";

test("daily report: clicks and orders summed per day across checkout sites, column names matched loosely", () => {
  const rows = [
    { Date: "2026-11-30", Clicks: "120", Transactions: 3, CheckoutSite: "US" },
    { date: "11/30/2026", clicks: 30, transactions: "1" },
    { Date: "2026-12-01", Clicks: "1,250", Transactions: 0 },
    { Clicks: 5 },
  ];
  assert.deepEqual(clickDaysFromReport(rows, "ebay"), [
    { day: "2026-11-30", network: "ebay", clicks: 150, orders: 4 },
    { day: "2026-12-01", network: "ebay", clicks: 1250, orders: 0 },
  ]);
});

test("per-tag report: a row without a date belongs to the requested day; sharedid wins; empty rows drop", () => {
  const rows = [
    { CustomId: "dex-us-card", Clicks: 10, Transactions: 1 },
    { CustomId: "DEX-us-card", Clicks: 5, Transactions: 0 },
    { SharedId: "mtg-us-quickview", SubId1: "x", Clicks: 7 },
    { CustomId: "", Clicks: 0, Transactions: 0 },
  ];
  assert.deepEqual(clickTagDaysFromReport(rows, "tcgplayer", "2026-12-01"), [
    { day: "2026-12-01", network: "tcgplayer", tag: "dex-us-card", clicks: 15, orders: 1 },
    { day: "2026-12-01", network: "tcgplayer", tag: "mtg-us-quickview", clicks: 7, orders: 0 },
  ]);
});

test("mergeFrom keeps older days and other networks, replaces the re-read window", () => {
  const old = [
    { day: "2026-11-01", network: "ebay" as const, clicks: 1, orders: 0 },
    { day: "2026-11-28", network: "ebay" as const, clicks: 2, orders: 0 },
    { day: "2026-11-28", network: "tcgplayer" as const, clicks: 9, orders: 0 },
  ];
  const fresh = [{ day: "2026-11-28", network: "ebay" as const, clicks: 5, orders: 1 }];
  const out = mergeFrom(old, fresh, "ebay", "2026-11-26");
  assert.deepEqual(out.map((r) => [r.network, r.day, r.clicks]), [["ebay", "2026-11-01", 1], ["tcgplayer", "2026-11-28", 9], ["ebay", "2026-11-28", 5]]);
});

test("Amazon entry lines take optional clicks and ordered items, and old lines still parse", () => {
  const e = parseAmazonEntry(["store: us", "range: 2026-11-29 to 2026-11-30", "day 2026-11-29 1.50 2 40 3", "day 2026-11-30 0 0", "id riftcompare-20 1.50 2 40 3"].join("\n"))[0];
  assert.deepEqual(e.days.map((d) => [d.clicks, d.ordered]), [[40, 3], [undefined, undefined]]);
  assert.equal(e.ids[0].clicks, 40);
  const kept = mergeAmazonClicks({ store: "us", from: "2026-11-01", to: "2026-11-30", days: [{ day: "2026-11-01", clicks: 9, ordered: 1 }, { day: "2026-11-29", clicks: 1, ordered: 0 }], ids: [] }, e);
  assert.deepEqual(kept.days, [{ day: "2026-11-01", clicks: 9, ordered: 1 }, { day: "2026-11-29", clicks: 40, ordered: 3 }]);
});

const weeks = [{ start: "2026-11-10", end: "2026-11-16" }, { start: "2026-11-17", end: "2026-11-23" }];
const reported = {
  status: "ok" as const,
  fetchedAt: 0,
  reads: [{ network: "ebay" as const, status: "ok" as const }],
  days: [
    { day: "2026-11-12", network: "ebay" as const, clicks: 100, orders: 5 },
    { day: "2026-11-20", network: "ebay" as const, clicks: 200, orders: 8 },
  ],
  tags: [{ day: "2026-11-20", network: "ebay" as const, tag: "dex-us-card", clicks: 120, orders: 4 }],
};
const sources = [{ key: "ebay" as const, days: [{ day: "2026-11-20", currency: "AUD", cents: 4000 }], tags: undefined }];

test("week lines: clicks, orders and earnings per week; networks with nothing are left out", () => {
  const lines = networkWeekLines(reported, sources, weeks, "AUD");
  assert.equal(lines.length, 1);
  assert.deepEqual(lines[0].clicks, [100, 200]);
  assert.deepEqual(lines[0].orders, [5, 8]);
  assert.deepEqual(lines[0].cents, [0, 4000]);
});

test("without an orders column the tagged sales stand in", () => {
  const noOrders = { ...reported, days: reported.days.map((d) => ({ ...d, orders: 0 })) };
  const src = [{ key: "ebay" as const, days: [], tags: [{ day: "2026-11-20", tag: "dex-us", currency: "AUD", cents: 1, pendingCents: 0, sales: 6 }] }];
  assert.deepEqual(networkWeekLines(noOrders, src, weeks)[0].orders, [0, 6]);
});

test("text: clicks, conversion, week-on-week, reconciliation and unreachable networks are all said", () => {
  const tracked = trackedSites([{ site: "dex", d7: 0, d30: 0, ebay7: 50, ebay30: 300, tcgplayer7: 0, tcgplayer30: 0 }]);
  const lines = networkWeekLines(reported, sources, weeks);
  const bad = { ...reported, reads: [...reported.reads, { network: "tcgplayer" as const, status: "error" as const, detail: "Impact answered 5 rows but no click column" }] };
  const text = networkClicksText(lines, tracked, siteClickRows(reported, tracked, "2026-11-25"), bad);
  assert.match(text, /eBay: clicks 100 \| 200 \+100%/);
  assert.match(text, /conversion \(orders\/clicks\) 5\.0% \| 4\.0%/);
  assert.match(text, /earnings per click/);
  assert.match(text, /reconciliation: network 300 clicks in 4 weeks vs 300 tracked/);
  assert.match(text, / · eBay: 120 \/ 300 \/ 4/);
  assert.match(text, /TCGplayer: could not be read/);
});

test("trackedSites is null for old stored copies that only know Amazon, never zeros", () => {
  assert.equal(trackedSites([{ site: "dex", d7: 1, d30: 2 }]), null);
  assert.equal(trackedFor(null, "ebay", 30), null);
});

test("digest lines compare the last 7 days with the 7 before", () => {
  const today = "2026-11-24";
  const lines = clickDigestLines(sources, reported, today, (c) => `$${(c / 100).toFixed(2)}`);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /eBay network clicks 200 \(\+100% on the week before\), conversion 4\.0% \(5\.0% before\), \$0\.20 per click/);
  assert.deepEqual(clickDigestLines(sources, null, today, String), []);
});

test("lastWeeks ends the day before today", () => {
  const w = lastWeeks("2026-12-02", 2);
  assert.deepEqual(w[1], { start: "2026-11-25", end: "2026-12-01" });
});

test("tracked clicks per network come from the same events, summed within a key", () => {
  const j = { data: [{ eventData: "eBay US", count: 4 }, { eventData: "TCGplayer", count: 3 }, { eventData: "amazon", count: 2 }, { eventData: "ebay-card", count: 1 }] };
  assert.deepEqual(networkCounts(j), { amazon: 2, ebay: 5, tcgplayer: 3 });
  const out = foldSites([{ project: "a", d7: 0, d30: 0, e7: 2, e30: 5, t7: 0, t30: 0 }], (p) => p);
  assert.equal(out[0].ebay30, 5);
});

test("Impact's Performance by Day dates its rows in date_display", () => {
  const rows = [
    { date_display: "Dec 1, 2026", Impressions: "0", Clicks: "212", Actions: "4" },
    { date_display: "Dec 2, 2026", Impressions: "0", Clicks: "1,180", Actions: "9" },
  ];
  assert.deepEqual(clickDaysFromReport(rows, "tcgplayer"), [
    { day: "2026-12-01", network: "tcgplayer", clicks: 212, orders: 4 },
    { day: "2026-12-02", network: "tcgplayer", clicks: 1180, orders: 9 },
  ]);
});

test("Impact's date_display column is read as the day", () => {
  const rows = [{ date_display: "2026-12-01", Impressions: 0, Clicks: 42, Actions: 2 }];
  assert.deepEqual(clickDaysFromReport(rows, "tcgplayer"), [{ day: "2026-12-01", network: "tcgplayer", clicks: 42, orders: 2 }]);
});

test("tagged-only clicks are reported when most clicks are untagged", () => {
  const r = { ...reported, days: [{ day: "2026-11-20", network: "tcgplayer" as const, clicks: 1000, orders: 10 }], tags: [{ day: "2026-11-20", network: "tcgplayer" as const, tag: "dex-us-card", clicks: 100, orders: 10 }, { day: "2026-11-20", network: "tcgplayer" as const, tag: "", clicks: 900, orders: 0 }] };
  const lines = networkWeekLines(r, [{ key: "tcgplayer" as const, days: [], tags: undefined }], weeks);
  assert.deepEqual(lines[0].tagged, [0, 100]);
  assert.match(networkClicksText(lines, null, [], r), /tagged clicks only .*0 \| 100.*conversion on tagged clicks - \| 10\.0%.*90% of last week's clicks were untagged/);
});
