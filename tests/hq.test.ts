// Empire HQ and the one Monday report (owner, 2026-11-02). DECISIONS.md, "Empire HQ and the one Monday report".
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { HQ_SITES, normaliseHost, siteForTag } from "../src/lib/hq/sites";
import { healthFromProbe, healthFromReport, healthFromStatus, hqChecks, judgeJob, judgeLive, parseStatusFile } from "../src/lib/hq/status";
import { parseDone, parseSteps, stepViews } from "../src/lib/hq/owner-steps";
import { buildHqRows, familyTotals, gscWeeks } from "../src/lib/hq/view";
import { buildWeeklyEmail, buyCell, buyClicksBySite, paidCell } from "../src/lib/hq/weekly-email";
import { collectSisters } from "../src/lib/hq/collect";
import { SITES } from "../src/lib/earnings/sites";

const NOW = new Date("2026-11-09T21:00:00Z");
const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
const site = (k: string) => HQ_SITES.find((s) => s.key === k)!;

test("every site has a host, a repo and a tag prefix the earnings ledger knows", () => {
  const keys = new Set(SITES.map((s) => s.key));
  assert.equal(new Set(HQ_SITES.map((s) => s.key)).size, HQ_SITES.length);
  for (const s of HQ_SITES) {
    assert.ok(keys.has(s.key), `${s.key} is missing from earnings/sites.ts SITES`);
    assert.equal(normaliseHost(s.url), s.host);
    assert.ok(s.monitor || s.jobs || s.rift, `${s.label} needs a monitor or jobs to watch`);
  }
  assert.equal(siteForTag("pkmn")?.key, "rc");
  assert.equal(normaliseHost("sc-domain:gundamcompare.com"), "gundamcompare.com");
  assert.equal(normaliseHost("https://www.camcompare.app/"), "camcompare.app");
});

test("a status file is read defensively, and a silent monitor is red", () => {
  assert.equal(parseStatusFile("nope"), null);
  assert.equal(parseStatusFile(JSON.stringify({ v: 2 })), null);
  const file = (at: string, checks: unknown[]) => JSON.stringify({ v: 1, site: "x", at, overall: "warn", checks });
  const ok = healthFromStatus(site("gundam"), file(ago(2), [{ name: "Live site", status: "ok", detail: "200" }, { name: "eBay", status: "warn", detail: "late" }]), NOW);
  assert.equal(ok.severity, "warn");
  assert.deepEqual(ok.problems.map((p) => p.name), ["eBay"]);
  const stale = healthFromStatus(site("gundam"), file(ago(30), [{ name: "Live site", status: "ok", detail: "200" }]), NOW);
  assert.equal(stale.severity, "crit");
  assert.equal(healthFromStatus(site("gundam"), null, NOW).severity, "unknown", "not published yet is grey, never an alert");
  // OP's watchdog says fail; HQ speaks crit.
  assert.equal(healthFromStatus(site("oc"), file(ago(1), [{ name: "Neon", status: "fail", detail: "x" }]), NOW).severity, "crit");
});

test("probes: the home page and the import jobs' latest runs", () => {
  const job = { file: "a.yml", label: "Import", maxAgeH: 18 };
  assert.equal(judgeJob(job, [{ conclusion: "success", createdAt: ago(3) }], NOW).severity, "ok");
  assert.equal(judgeJob(job, [{ conclusion: "failure", createdAt: ago(3) }, { conclusion: "success", createdAt: ago(15) }], NOW).severity, "warn");
  assert.equal(judgeJob(job, [{ conclusion: "failure", createdAt: ago(3) }, { conclusion: "failure", createdAt: ago(15) }], NOW).severity, "crit");
  assert.equal(judgeJob(job, [{ conclusion: "success", createdAt: ago(40) }], NOW).severity, "crit");
  assert.equal(judgeJob(job, null, NOW).severity, "unknown");
  assert.equal(judgeLive(200).severity, "ok");
  assert.equal(judgeLive(null).severity, "crit");
  assert.equal(judgeLive(503).severity, "crit");
  const h = healthFromProbe(site("mtg"), 200, { "sealed-import.yml": [{ conclusion: "success", createdAt: ago(2) }], "ebay-import.yml": null }, NOW);
  assert.equal(h.severity, "ok");
});

test("RiftCompare mails red only for the sisters that cannot: a silent monitor, a site without one down", () => {
  const silent = healthFromStatus(site("ygo"), JSON.stringify({ v: 1, at: ago(48), checks: [] }), NOW);
  const amberMonitor = healthFromStatus(site("lorcana"), JSON.stringify({ v: 1, at: ago(1), checks: [{ name: "eBay", status: "fail", detail: "x" }] }), NOW);
  const down = healthFromProbe(site("cc"), null, { "refresh-prices.yml": [{ conclusion: "success", createdAt: ago(1) }] }, NOW);
  const checks = hqChecks([silent, amberMonitor, down], NOW);
  const by = (id: string) => checks.find((c) => c.id === id)!;
  assert.equal(by("hq:ygo:monitor").severity, "crit");
  assert.equal(by("hq:lorcana:monitor").severity, "ok", "its own failed run already mailed the owner");
  assert.equal(by("hq:cc:probe").severity, "crit");
  assert.ok(checks.every((c) => c.area === "sites"));
  // RiftCompare's own row leaves those checks to the sisters' rows.
  const rift = healthFromReport({ generatedAt: ago(1), results: checks }, NOW, 8);
  assert.equal(rift.severity, "ok");
});

test("the collector reads public status files and never throws", async () => {
  const f = async (url: string) => {
    if (url.includes("raw.githubusercontent.com/Specifxx/GundamCompare/ops-status/status.json")) return new Response(JSON.stringify({ v: 1, at: ago(1), checks: [{ name: "Live site", status: "ok", detail: "200" }] }));
    throw new Error("offline");
  };
  const out = await collectSisters({ fetch: f, now: NOW });
  assert.equal(out.length, HQ_SITES.length - 1);
  assert.equal(out.find((h) => h.key === "gundam")!.severity, "ok");
  assert.equal(out.find((h) => h.key === "lorcana")!.severity, "unknown");
  assert.equal(out.find((h) => h.key === "mtg")!.severity, "crit", "a home page that does not answer is red");
});

test("Google clicks: settled weeks per host, properties merged by the per-day max", () => {
  const days = (from: string, n: number, v: number) => Array.from({ length: n }, (_, i) => ({ d: new Date(Date.parse(from) + i * 86400_000).toISOString().slice(0, 10), clicks: v }));
  const j = {
    sites: {
      "https://gundamcompare.com/": { status: "ok", days: days("2026-10-24", 14, 2) },
      "sc-domain:gundamcompare.com": { status: "ok", days: days("2026-10-24", 14, 3) },
      "sc-domain:kaeyoung.com": { status: "ok", days: days("2026-10-31", 7, 1) },
    },
  };
  const g = gscWeeks(j, "2026-11-09");
  assert.equal(g.end, "2026-11-06");
  assert.deepEqual(g.hosts.get("gundamcompare.com"), { last7: 21, prev7: 21 });
  assert.deepEqual(g.hosts.get("kaeyoung.com"), { last7: 7, prev7: null }, "a site with one week has no comparison");
});

test("the steps queue: the public file is valid, safe and parsed defensively", () => {
  const raw = fs.readFileSync("data/hq/owner-steps.json", "utf8");
  const steps = parseSteps(JSON.parse(raw));
  assert.ok(steps.length >= 1);
  assert.equal(steps.length, (JSON.parse(raw).steps as unknown[]).length, "every row parses");
  // Public file: no secret, token or personal address.
  assert.doesNotMatch(raw, /@gmail|@[a-z0-9-]+\.[a-z]{2,}|sk_live|ghp_|github_pat_|re_[A-Za-z0-9]{20}|Bearer /i);
  assert.deepEqual(parseSteps({ steps: [{ id: "Bad id", title: "x" }, { id: "ok-1", title: "" }, { id: "ok-2", title: "T", prompt: "../etc/passwd.md" }] }).map((s) => [s.id, s.prompt]), [["ok-2", null]]);
  // A step the file has not closed itself, so the separate done list decides it (the file's own `done` wins).
  const openStep = { id: "z-open", site: "rc", kind: "chrome", title: "O", why: "", added: "2026-10-01", prompt: null, done: null } as (typeof steps)[number];
  const v = stepViews([...steps, openStep, { id: "z-done", site: "rc", kind: "chrome", title: "Z", why: "", added: "2026-10-01", prompt: null, done: "2026-10-02" }], parseDone({ done: { "z-open": "2026-11-03" } }));
  assert.equal(v.find((s) => s.id === "z-open")!.doneAt, "2026-11-03");
  assert.ok(v.findIndex((s) => s.doneAt) > v.findIndex((s) => !s.doneAt) || v.every((s) => s.doneAt));
});

test("rows and the Monday email: one row per site, targets, escaped, no secrets", () => {
  const gsc = { hosts: new Map([["riftcompare.com", { last7: 1300, prev7: 1300 }], ["gundamcompare.com", { last7: 22, prev7: 20 }]]) };
  const ledger = [{ key: "rc", label: "", earned: 50000, vercel: 0, other: 0, net: 0 }, { key: "pkmn", label: "", earned: 1000, vercel: 0, other: 0, net: 0 }, { key: "gundam", label: "", earned: 700, vercel: 0, other: 0, net: 0 }];
  const steps = stepViews([{ id: "a-step", site: "all", kind: "chrome", title: "Do <this>", why: "because", added: "2026-11-01", prompt: "x/y.md", done: null }], {});
  const rows = buildHqRows({ gsc, ledgerLast: ledger, ledgerPrev: [], costsConnected: false, health: [], steps });
  assert.equal(rows.length, HQ_SITES.length);
  const rc = rows.find((r) => r.site.key === "rc")!;
  assert.equal(rc.earned.last7, 51000, "Pokémon on RiftCompare counts to RiftCompare");
  assert.equal(rc.met, true);
  assert.equal(rows.find((r) => r.site.key === "gundam")!.met, false, "+15% a week for a sister");
  assert.equal(rows.find((r) => r.site.key === "sc")!.met, null);
  const totals = familyTotals(rows);
  assert.equal(totals.all.last7, 1322);
  const hq = { rows, totals, steps, gscEnd: "2026-11-06", collectedAt: null, earningsDays: ["2026-11-02", "2026-11-08"] as [string, string], costsConnected: false, errors: [] };
  const mail = buildWeeklyEmail({ hq, riftChecks: [], money: { html: "", text: "MONEY" }, growthText: "W1 <b>", siteUrl: "https://riftcompare.com", today: "2026-11-09" });
  assert.match(mail.subject, /^Empire weekly 2026-11-09: /);
  assert.match(mail.subject, /1 step for you/);
  assert.ok(mail.html.includes("Do &lt;this&gt;") && !mail.html.includes("Do <this>"));
  assert.ok(mail.html.includes("W1 &lt;b&gt;"));
  assert.match(mail.text, /Gundam Compare: 22 clicks \+10% ✗/);
  assert.match(mail.text, /https:\/\/riftcompare\.com\/admin\/hq/);
});

test("buy clicks per visitor on each site's line (site review X6, 2026-11-10)", () => {
  const by = buyClicksBySite([{ key: "dex", days: [{ day: "2026-11-02", visitors: 500, clicks: 20 }, { day: "2026-11-03", visitors: 500, clicks: 11 }, { day: "2026-10-30", visitors: 999, clicks: 99 }] }], "2026-11-02", "2026-11-08");
  assert.deepEqual(by.get("dex"), { visitors: 1000, clicks: 31 });
  assert.equal(buyCell(by.get("dex")), "31 · 3.1/100");
  assert.equal(buyCell(undefined), "–");
  const rows = buildHqRows({ gsc: { hosts: new Map() }, ledgerLast: [], ledgerPrev: [], costsConnected: false, health: [], steps: [] });
  const hq = { rows, totals: familyTotals(rows), steps: [], gscEnd: null, collectedAt: null, earningsDays: ["2026-11-02", "2026-11-08"] as [string, string], costsConnected: false, errors: [] };
  const mail = buildWeeklyEmail({ hq, riftChecks: [], money: { html: "", text: "" }, growthText: null, siteUrl: "https://riftcompare.com", today: "2026-11-09", buyClicks: by });
  assert.match(mail.text, /DexCompare: .* · buy clicks 31 · 3\.1\/100 ·/);
  assert.ok(mail.html.includes("Buy clicks"));
  const without = buildWeeklyEmail({ hq, riftChecks: [], money: { html: "", text: "" }, growthText: null, siteUrl: "https://riftcompare.com", today: "2026-11-09" });
  assert.ok(!without.html.includes("Buy clicks"), "no column when Vercel was not read");
});

test("visitors and clicks to who pays on each site's line (zero-earnings diagnosis, 2026-11-10)", () => {
  const by = new Map([["sc", { visitors: 262, clicks: 20 }]]);
  const networks = new Map([["sc", { tcgplayer: 0, ebay: 3, amazon: 1, awin: 2 }]]);
  assert.equal(paidCell(networks.get("sc"), 20), "TCG 0 · eBay 3 · Amz 1 · Awin 2 (30%)");
  assert.equal(paidCell(undefined, 20), "–");
  assert.equal(paidCell({ tcgplayer: 0, ebay: 0, amazon: 0, awin: 0 }, 0), "–");
  const rows = buildHqRows({ gsc: { hosts: new Map() }, ledgerLast: [], ledgerPrev: [], costsConnected: false, health: [], steps: [] });
  const hq = { rows, totals: familyTotals(rows), steps: [], gscEnd: null, collectedAt: null, earningsDays: ["2026-11-02", "2026-11-08"] as [string, string], costsConnected: false, errors: [] };
  const mail = buildWeeklyEmail({ hq, riftChecks: [], money: { html: "", text: "" }, growthText: null, siteUrl: "https://riftcompare.com", today: "2026-11-16", buyClicks: by, networks });
  assert.match(mail.text, /ScentCompare: .* · visitors 262 · buy clicks 20 · 7\.6\/100 · A\$[\d.,]+\/100 clicks · to who pays TCG 0 · eBay 3 · Amz 1 · Awin 2 \(30%\) ·/);
  assert.ok(mail.html.includes("Visitors") && mail.html.includes("To who pays"));
  const route = fs.readFileSync("src/app/api/cron/weekly-report/route.ts", "utf8");
  assert.match(route, /loadNetworkClicks\(weekFrom, weekTo\)/);
});

test("wiring: the monitor collects HQ, the Monday report replaces the digest and the growth report's schedule", () => {
  const mon = fs.readFileSync("scripts/ops-monitor.ts", "utf8");
  assert.match(mon, /collectSisters\(/);
  assert.match(mon, /\/api\/cron\/weekly-report/);
  assert.match(mon, /buildDigestEmail\(report\)/, "the plain digest stays as the fallback");
  const growth = fs.readFileSync(".github/workflows/growth-report.yml", "utf8");
  assert.doesNotMatch(growth, /^\s*schedule:/m, "the growth report rides in the Monday report");
  const route = fs.readFileSync("src/app/api/cron/weekly-report/route.ts", "utf8");
  assert.match(route, /CRON_SECRET/);
  assert.doesNotMatch(route, /formatMoney|earned/, "the response never carries an amount");
  const page = fs.readFileSync("src/app/admin/hq/page.tsx", "utf8");
  assert.match(page, /if \(!\(keyOk \|\| me\?\.isAdmin\)\) notFound\(\)/);
});

// Price coverage (owner, 2026-12-02): DexCompare lost its eBay prices while the import workflow was green.
import { judgeEbayCoverage, judgeTcgFile, measureEbay } from "../src/lib/hq/coverage";

test("eBay coverage: rows that aged out are red even though the import ran", () => {
  const row = (id: number, h: number) => ({ feed: `EBAY_US|item:${id}`, fetchedAt: ago(h) });
  const fresh = Array.from({ length: 85 }, (_, i) => row(i, 10));
  const ok = judgeEbayCoverage(measureEbay(fresh, 100, NOW));
  assert.equal(ok[0].severity, "ok");
  // Yesterday's dead day: every row 80 h old, nothing a page can show.
  const dead = judgeEbayCoverage(measureEbay(fresh.map((r, i) => row(i, 80)), 100, NOW));
  assert.equal(dead[0].severity, "crit");
  assert.ok(dead.some((p) => p.name === "eBay freshness" && p.severity === "crit"));
  // Stale but showable (38 h): coverage holds, freshness warns/crit by age.
  const stale = judgeEbayCoverage(measureEbay(fresh.map((r, i) => row(i, 38)), 100, NOW));
  assert.equal(stale[0].severity, "ok");
  assert.equal(stale[1].severity, "warn");
  assert.equal(judgeEbayCoverage(measureEbay([], 100, NOW))[0].severity, "crit");
  assert.equal(judgeEbayCoverage(null)[0].severity, "unknown", "an unreadable file is grey, never ok");
  // Only US item feeds count, and each feed once.
  const m = measureEbay([row(1, 1), row(1, 2), { feed: "EBAY_AU|item:1", fetchedAt: ago(1) }, { feed: "EBAY_US|chase", fetchedAt: ago(1) }], 10, NOW);
  assert.equal(m.usShowable, 1);
  assert.equal(judgeEbayCoverage(measureEbay(Array.from({ length: 50 }, (_, i) => row(i, 5)), 100, NOW))[0].severity, "warn");
});

test("TCGplayer price file: stale or thin is flagged", () => {
  const day = Math.floor(NOW.getTime() / 86_400_000);
  const prices = Object.fromEntries(Array.from({ length: 800 }, (_, i) => [String(i), 100]));
  assert.equal(judgeTcgFile({ day, prices }, NOW)[0].severity, "ok");
  assert.equal(judgeTcgFile({ day: day - 3, prices }, NOW)[0].severity, "warn");
  assert.equal(judgeTcgFile({ day: day - 6, prices }, NOW)[0].severity, "crit");
  assert.equal(judgeTcgFile({ day, prices: { a: 1 } }, NOW)[0].severity, "crit");
  assert.equal(judgeTcgFile(null, NOW)[0].severity, "unknown");
});

test("a coverage failure turns the site red and reaches hqChecks; a daily job goes red after one missed day", () => {
  const dex = site("dex");
  const runs = { "dexcompare-sealed-import.yml": [{ conclusion: "success", createdAt: ago(2) }], "dexcompare-ebay-import.yml": [{ conclusion: "success", createdAt: ago(20) }] };
  const bad = healthFromProbe(dex, 200, runs, NOW, judgeEbayCoverage(measureEbay([], 100, NOW)));
  assert.equal(bad.severity, "crit");
  const check = hqChecks([bad], NOW)[0];
  assert.equal(check.severity, "crit");
  assert.match(check.summary, /eBay coverage/);
  const late = judgeJob(dex.jobs!.find((j) => j.file === "dexcompare-ebay-import.yml")!, [{ conclusion: "success", createdAt: ago(41) }], NOW);
  assert.equal(late.severity, "crit");
  assert.ok(dex.coverage && site("mtg").coverage);
});

import { judgeSnapshotCoverage } from "../src/lib/hq/coverage";
test("OP Compare: the snapshot's import age and eBay panel are judged; red reaches hqChecks despite a live monitor", () => {
  const meta = (h: number) => ({ generatedAt: ago(h), lastImportAt: ago(h), counts: { offers: 700000 } });
  const panel = (n: number, h: number) => ({ listings: Object.fromEntries(Array.from({ length: n }, (_, i) => [String(i), [{ u: NOW.getTime() - h * 3_600_000 }]])) });
  assert.ok(judgeSnapshotCoverage(meta(5), panel(800, 10), NOW).every((p) => p.severity === "ok"));
  assert.equal(judgeSnapshotCoverage(meta(60), panel(800, 10), NOW)[0].severity, "crit");
  const dead = judgeSnapshotCoverage(meta(5), panel(20, 60), NOW);
  assert.ok(dead.some((p) => p.name === "eBay coverage" && p.severity === "crit") && dead.some((p) => p.name === "eBay freshness" && p.severity === "crit"));
  assert.equal(judgeSnapshotCoverage(null, null, NOW)[0].severity, "unknown");
  const file = JSON.stringify({ v: 1, site: "oc", at: ago(2), overall: "ok", checks: [{ name: "Live site", status: "ok", detail: "200" }] });
  const h = healthFromStatus(site("oc"), file, NOW, dead);
  assert.equal(h.severity, "crit");
  const checks = hqChecks([h], NOW);
  assert.ok(checks.some((c) => c.id === "hq:oc:coverage" && c.severity === "crit"));
});

import { judgeEbayState } from "../src/lib/hq/coverage";
test("Lorcana/Gundam/YGO/Cyberpunk: the eBay state file is judged on fresh priced offers and the newest check", () => {
  const row = (h: number, priced = true) => ({ US: { at: ago(h), offer: priced ? { cents: 1 } : null } });
  const ok = judgeEbayState(Object.fromEntries(Array.from({ length: 20 }, (_, i) => [String(i), row(5)])), NOW);
  assert.ok(ok.every((p) => p.severity === "ok"));
  const dead = judgeEbayState(Object.fromEntries(Array.from({ length: 20 }, (_, i) => [String(i), row(100)])), NOW);
  assert.equal(dead[0].severity, "crit");
  assert.ok(dead.some((p) => p.name === "eBay freshness" && p.severity === "crit"));
  assert.equal(judgeEbayState(Object.fromEntries([["1", row(40)]]), NOW)[1].severity, "warn");
  assert.equal(judgeEbayState(null, NOW)[0].severity, "unknown");
  for (const k of ["gundam", "lorcana", "ygo", "cyberpunk"]) assert.ok(site(k).coverage);
});

test("Amazon is its own HQ row: saved report figures only, per store in its own currency", async () => {
  const { amazonWeek } = await import("../src/lib/hq/view");
  const src = (days: { day: string; currency: string; cents: number }[]) => [{ key: "amazon" as const, status: "ok" as const, days, fetchedAt: 0 }];
  assert.equal(amazonWeek(null, ["2026-11-27", "2026-12-03"], ["2026-11-20", "2026-11-26"]), null);
  assert.equal(amazonWeek([{ key: "amazon", status: "not-configured", days: [], fetchedAt: 0 }], ["2026-11-27", "2026-12-03"], ["2026-11-20", "2026-11-26"]), null);
  const a = amazonWeek(
    src([
      { day: "2026-11-20", currency: "USD", cents: 500 },
      { day: "2026-11-28", currency: "USD", cents: 1000 },
      { day: "2026-12-01", currency: "AUD", cents: 2000 },
      { day: "2026-12-02", currency: "GBP", cents: 300 },
      { day: "2026-12-03", currency: "CAD", cents: 0 },
    ]),
    ["2026-11-27", "2026-12-03"],
    ["2026-11-20", "2026-11-26"],
  )!;
  assert.deepEqual(a.stores.map((s) => `${s.store} ${s.cents}`), ["AU 2000", "US 1000", "UK 300"]);
  assert.equal(a.through, "2026-12-02");
  assert.ok(a.earned.last7! > 2000 && a.earned.prev7! > 0);
  // Reports that start inside the week before cannot be compared with it.
  assert.equal(amazonWeek(src([{ day: "2026-11-28", currency: "USD", cents: 1 }]), ["2026-11-27", "2026-12-03"], ["2026-11-20", "2026-11-26"])!.earned.prev7, null);
});
