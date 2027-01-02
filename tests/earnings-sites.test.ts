import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { SourceResult } from "../src/lib/earnings/core";
import { siteForLabel, siteForProject, siteLedger, vercelCharges } from "../src/lib/earnings/sites";
import { buildGrowthReport, growthReportText } from "../src/lib/earnings/growth-report";
import { extraVercelTeams, isVercelInvoice } from "../src/lib/earnings/costs";

const focus = (o: Record<string, unknown>) =>
  JSON.stringify({ BillingCurrency: "USD", ChargeCategory: "Usage", ServiceName: "Function Invocations", SkuId: "fn", Tags: {}, ...o });

test("the billing export becomes one charge per project and day; domains are left to the hand entries", () => {
  const jsonl = [
    focus({ ChargePeriodStart: "2026-10-28T00:00:00Z", BilledCost: 1.25, Tags: { ProjectId: "prj_1", ProjectName: "riftcompare" } }),
    focus({ ChargePeriodStart: "2026-10-28T00:00:00Z", BilledCost: "0.75", SkuId: "edge", Tags: { ProjectName: "riftcompare" } }),
    focus({ ChargePeriodStart: "2026-10-28T00:00:00Z", BilledCost: 20, ChargeCategory: "Purchase", ServiceName: "Additional Team Seats" }),
    focus({ ChargePeriodStart: "2026-10-28T00:00:00Z", BilledCost: 13, ServiceName: "Domains", SkuId: "domain-renewal" }),
    focus({ ChargePeriodStart: "2026-10-29T00:00:00Z", BilledCost: 0, Tags: { ProjectName: "kaeyoung" } }),
    "not json",
    "",
  ].join("\n");
  assert.deepEqual(vercelCharges(jsonl), [
    { day: "2026-10-28", project: "", currency: "USD", cents: 2200 },
    { day: "2026-10-28", project: "riftcompare", currency: "USD", cents: 220 },
  ]);
});

test("the total is Vercel's invoice: the Pro fee is the credit's twin, tax is added, and tiny rows are not rounded away", () => {
  const day = { ChargePeriodStart: "2026-12-01T00:00:00Z" };
  const sum = (rows: string[]) => vercelCharges(rows.join("\n")).reduce((t, c) => t + c.cents, 0);
  // Invoice 5ZMDVEAX-0042: usage 239.19, credit -20, Pro 20, tax 23.93 (Vercel rounds its own unrounded 239.187) = 263.11.
  assert.equal(Math.round(sum([focus({ ...day, EffectiveCost: 239.187 }), focus({ ...day, EffectiveCost: 20, ServiceName: "Pro", SkuId: "pro" })])), 26311);
  // 1,000 rows of US$0.004 are US$4.00 plus tax, not nothing.
  const tiny = Array.from({ length: 1000 }, (_, i) => focus({ ...day, EffectiveCost: 0.004, SkuId: `s${i}`, Tags: { ProjectName: "tcgprices" } }));
  assert.equal(sum(tiny), 440);
});

test("every Vercel project name maps to its site's tag prefix", () => {
  const cases: [string, string][] = [
    ["riftcompare", "rc"],
    ["tcgempire", "rc"],
    ["riftboundstocks", "rbs"],
    ["opcompare", "oc"],
    ["dexcompare-sealed", "dex"],
    ["mtgcompare", "mtg"],
    ["gundamcompare", "gundam"],
    ["lorcanacompare", "lorcana"],
    ["ygocompare", "ygo"],
    ["wargamecompare", "wgc"],
    ["figurecompare", "figure"],
    ["kaeyoung", "ky"],
    ["camcompare", "cc"],
    ["compareempiretake2", "ce"],
    ["", "shared"],
    ["something-new", "project:something-new"],
  ];
  for (const [name, key] of cases) assert.equal(siteForProject(name), key, name);
});

const src = (key: SourceResult["key"], days: SourceResult["days"], tags?: SourceResult["tags"]): SourceResult => ({ key, status: "ok", days, tags, fetchedAt: 0 });

test("each site's earnings minus its own Vercel project, the plan and other costs on the shared row", () => {
  const ebay = src("ebay", [{ day: "2026-10-28", currency: "AUD", cents: 1000 }], [
    { day: "2026-10-28", tag: "rc-us-card_pinned", currency: "AUD", cents: 600, pendingCents: 0, sales: 1 },
    { day: "2026-10-28", tag: "ky-au-product-1", currency: "AUD", cents: 300, pendingCents: 0, sales: 1 },
  ]);
  const stripe = src("stripe", [{ day: "2026-10-28", currency: "AUD", cents: 500 }]);
  const vercel = [
    { day: "2026-10-28", project: "riftcompare", currency: "AUD", cents: 400 },
    { day: "2026-10-28", project: "kaeyoung", currency: "AUD", cents: 50 },
    { day: "2026-10-28", project: "", currency: "AUD", cents: 2000 },
    { day: "2026-09-01", project: "riftcompare", currency: "AUD", cents: 9999 },
  ];
  const rows = siteLedger([ebay, stripe], vercel, [{ day: "2026-10-28", currency: "AUD", cents: 100 }], "2026-10-23", "2026-10-29", "AUD");
  const by = new Map(rows.map((r) => [r.key, r]));
  assert.deepEqual([by.get("rc")!.earned, by.get("rc")!.vercel, by.get("rc")!.net], [1100, 400, 700]);
  assert.deepEqual([by.get("ky")!.earned, by.get("ky")!.vercel, by.get("ky")!.net], [300, 50, 250]);
  assert.equal(by.get("")!.earned, 100, "the untagged rest of eBay's total");
  assert.deepEqual([by.get("shared")!.vercel, by.get("shared")!.other, by.get("shared")!.net], [2000, 100, -2100]);
  assert.equal(by.get("figure")!.net, 0, "a site with nothing is still listed");
  assert.equal(rows.at(-1)!.key, "shared");
  // The rows add up to the dashboard's own profit.
  assert.equal(rows.reduce((n, r) => n + r.net, 0), 1500 - 2450 - 100);
});

test("the growth report carries the per-site table, and says when Vercel is not connected", () => {
  const ebay = src("ebay", [{ day: "2026-10-27", currency: "AUD", cents: 1500 }], [
    { day: "2026-10-27", tag: "oc-us-card", currency: "AUD", cents: 1500, pendingCents: 0, sales: 2 },
  ]);
  const on = growthReportText(buildGrowthReport([ebay], new Map(), "2026-10-30", { vercel: [{ day: "2026-10-27", project: "opcompare", currency: "AUD", cents: 500 }], other: [] }));
  assert.match(on, /COST AND EARNINGS BY SITE/);
  assert.match(on, /OP Compare: last week A?\$15\.00 - A?\$5\.00 = A?\$10\.00/);
  assert.doesNotMatch(on, /not connected \(VERCEL_BILLING_TOKEN/);
  const off = growthReportText(buildGrowthReport([ebay], new Map(), "2026-10-30"));
  assert.match(off, /Vercel per project is not connected/);
});

test("only hand-entered Vercel invoices give way to the billing API, never domains", () => {
  assert.equal(isVercelInvoice("Vercel invoice 2026-09"), true);
  assert.equal(isVercelInvoice("Vercel Premium"), true);
  assert.equal(isVercelInvoice("Domain kaeyoung.com (purchase) via Vercel"), false);
  assert.equal(isVercelInvoice("Claude plan invoice 2026-09"), false);
});

test("the By site table carries each site's all-time earned and net beside the range (owner, 2026-11-03)", () => {
  const page = readFileSync(new URL("../src/components/admin/earnings/SitesView.tsx", import.meta.url), "utf8");
  assert.match(page, /const ledgerAll = siteLedger\(sources, vercelCost\?\.projects \?\? \[\], otherCostDays, EARNINGS_SINCE, today, display\);/);
  assert.match(page, /All-time net<\/th>/);
  assert.match(page, /data-all-time-total/);
  // The all-time ledger is the same function over the whole span, so a site's rows add up.
  const ebay: SourceResult = {
    key: "ebay", status: "ok", fetchedAt: 0,
    days: [{ day: "2026-03-01", currency: "AUD", cents: 500 }, { day: "2026-10-28", currency: "AUD", cents: 300 }],
    tags: [
      { day: "2026-03-01", tag: "rc-au-x", currency: "AUD", cents: 500, pendingCents: 0, sales: 1 },
      { day: "2026-10-28", tag: "rc-au-x", currency: "AUD", cents: 300, pendingCents: 0, sales: 1 },
    ],
  };
  const all = siteLedger([ebay], [{ day: "2026-02-01", project: "tcgempire", currency: "AUD", cents: 1000 }], [], "2026-01-01", "2026-10-29", "AUD");
  assert.equal(all.find((r) => r.key === "rc")?.net, -200, "all-time net is earned minus every cost since the start");
  const recent = siteLedger([ebay], [{ day: "2026-02-01", project: "tcgempire", currency: "AUD", cents: 1000 }], [], "2026-10-23", "2026-10-29", "AUD");
  assert.equal(recent.find((r) => r.key === "rc")?.net, 300);
});

test("SportsCardCompare's Vercel project (waxcompare) and a hand-entered domain land on its row", () => {
  assert.equal(siteForProject("waxcompare"), "wax");
  assert.equal(siteForLabel("sportscardcompare.com domain"), "wax");
  assert.equal(siteForLabel("waxcompare Vercel add-on"), "wax");
  assert.equal(siteForLabel("Reddit + Meta ads"), undefined);
  const rows = siteLedger(
    [],
    [{ day: "2026-11-09", project: "waxcompare", currency: "AUD", cents: 300 }],
    [{ day: "2026-11-09", currency: "AUD", cents: 1800, site: "wax" }, { day: "2026-11-09", currency: "AUD", cents: 500 }],
    "2026-11-01",
    "2026-11-09",
    "AUD",
  );
  const wax = rows.find((r) => r.key === "wax")!;
  assert.equal(wax.vercel, 300);
  assert.equal(wax.other, 1800);
  assert.equal(rows.find((r) => r.key === "shared")!.other, 500);
});

test("TCG Prices has its own row: its Vercel project, tags and tcgprices.app domain land on it", () => {
  assert.equal(siteForProject("tcgprices"), "tcgprices");
  assert.equal(siteForProject("tcgcompare"), "tcgprices");
  assert.equal(siteForLabel("tcgprices.app domain"), "tcgprices");
  const src: SourceResult = {
    key: "ebay",
    days: [{ day: "2026-11-15", currency: "USD", cents: 500 }],
    tags: [{ day: "2026-11-15", currency: "USD", cents: 500, tag: "tcgprices-us-ebay_pinned-1", pendingCents: 0, sales: 1 }],
  } as unknown as SourceResult;
  const rows = siteLedger([src], [{ day: "2026-11-15", project: "tcgprices", currency: "USD", cents: 100 }], [], "2026-11-15", "2026-11-15", "USD");
  const r = rows.find((x) => x.key === "tcgprices");
  assert.equal(r?.label, "TCG Prices");
  assert.equal(r?.earned, 500);
  assert.equal(r?.vercel, 100);
});

test("TCG Singles DB has its own row: its Vercel project, tcgsdb tags and tcgsinglesdb.com domain (owner, 2026-12-04)", () => {
  assert.equal(siteForProject("tcgsinglesdb"), "tcgsdb");
  assert.equal(siteForLabel("Domain tcgsinglesdb.com (purchase, incl. US$1.20 tax)"), "tcgsdb");
  assert.equal(siteForLabel("Domain tcgprices.app (purchase)"), "tcgprices");
  const rows = siteLedger(
    [src("ebay", [{ day: "2026-11-20", currency: "AUD", cents: 100 }], [{ day: "2026-11-20", tag: "tcgsdb-us-card-1", currency: "AUD", cents: 100, pendingCents: 0, sales: 1 }])],
    [{ day: "2026-11-20", project: "tcgsinglesdb", currency: "AUD", cents: 40 }],
    [{ day: "2026-11-18", currency: "AUD", cents: 1985, site: "tcgsdb" }],
    "2026-11-01",
    "2026-11-30",
    "AUD",
  );
  const r = rows.find((x) => x.key === "tcgsdb")!;
  assert.equal(r.label, "TCG Singles DB");
  assert.deepEqual([r.earned, r.vercel, r.other], [100, 40, 1985]);
  assert.ok(!rows.some((x) => x.key === "project:tcgsinglesdb"));
});

test("a second Vercel team: its hand invoices give way only once the billing API read that team", () => {
  const prev = process.env.VERCEL_EXTRA_TEAMS;
  process.env.VERCEL_EXTRA_TEAMS = "on-devil=team_ABC123, junk, x=notateam";
  try {
    assert.deepEqual(extraVercelTeams(process.env.VERCEL_EXTRA_TEAMS), [{ slug: "on-devil", id: "team_ABC123" }]);
    const label = "Vercel invoice On Devil team 2026-11 (Pro + extra seat)";
    assert.equal(isVercelInvoice(label, ["main"]), false);
    assert.equal(isVercelInvoice(label, ["main", "on-devil"]), true);
    assert.equal(isVercelInvoice("Vercel invoice 2026-07", ["main"]), true);
    assert.equal(isVercelInvoice("Domain rockup.now (purchase, On Devil team, Vercel)", ["main", "on-devil"]), false);
  } finally {
    if (prev === undefined) delete process.env.VERCEL_EXTRA_TEAMS;
    else process.env.VERCEL_EXTRA_TEAMS = prev;
  }
  assert.deepEqual(extraVercelTeams(undefined), []);
});
