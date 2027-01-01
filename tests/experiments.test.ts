import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EPC_AUD, EXPERIMENTS, HARM_P, visitValue, wholeVisit, armCounts, experimentCuts, experimentLines, harmMetrics, readExperiment, readUntil, unevenArms, type ExperimentsData } from "../src/lib/earnings/experiments";

// The A/B programme's reader (lib/earnings/experiments.ts, DECISIONS.md 2026-12-03): one query per site and event, the kit's
// "<test>:<arm>:<stage>" and the older "<arm>:<stage>" keys, the rule fixed before the data.
const r1 = EXPERIMENTS.find((x) => x.id === "r1")!;
const t1 = EXPERIMENTS.find((x) => x.id === "t1")!;
const bar = EXPERIMENTS.find((x) => x.id === "bar-test")!;

const data = (counts: ExperimentsData["counts"]): ExperimentsData => ({ status: "ok", fetchedAt: 0, counts });

test("every test has two arms, a known area, dates in order, and its first goal decides", () => {
  const ids = new Set<string>();
  for (const x of EXPERIMENTS) {
    assert.ok(!ids.has(x.id), x.id);
    ids.add(x.id);
    assert.equal(x.arms.length, 2);
    assert.ok(["revenue", "growth", "retention"].includes(x.area));
    assert.ok(x.from <= x.to && x.goals.length > 0);
  }
  // one of each area in the kit's first wave
  for (const area of ["revenue", "growth", "retention"]) assert.ok(EXPERIMENTS.some((x) => x.kit && x.area === area), area);
});

test("counts split by arm and stage, only the test's own keys, pooled over sites; a sampled exposure is weighted", () => {
  const d = data({
    "dex|xp": { "r1:on:seen": 100, "r1:off:seen": 90, "r1:on:paid": 20, "g1:b:seen": 500, "junk": 3 },
    "mtg|xp": { "r1:on:seen": 10, "r1:off:paid": 9 },
    "mtg|bar_test": { "paid:seen": 30, "store:seen": 31, "paid:paid": 40 },
  });
  assert.deepEqual(armCounts(r1, d, ["dex", "mtg"]), { off: { seen: 90, paid: 9 }, on: { seen: 110, paid: 20 } });
  assert.deepEqual(armCounts(bar, d, ["mtg"]), { store: { seen: 310 }, paid: { seen: 300, paid: 40 } });
});

test("no verdict before the end, only a cut of a losing variant; then p < 0.05 calls it, else the control stays", () => {
  const big = data({ "dex|xp": { "r1:off:seen": 2000, "r1:on:seen": 2000, "r1:off:paid": 400, "r1:on:paid": 200 } });
  assert.equal(readExperiment(r1, big, "2026-12-10").verdict.kind, "stop");
  assert.equal(readExperiment(r1, big, "2026-12-10").verdict.arm, "on");
  const close = data({ "dex|xp": { "r1:off:seen": 2000, "r1:on:seen": 2000, "r1:off:paid": 400, "r1:on:paid": 460 } });
  assert.equal(readExperiment(r1, close, "2026-12-10").verdict.kind, "running");
  const ended = readExperiment(r1, close, "2026-12-22").verdict;
  assert.equal(ended.kind, "call");
  assert.equal(ended.arm, "on");
  const flat = data({ "dex|xp": { "r1:off:seen": 2000, "r1:on:seen": 2000, "r1:off:paid": 400, "r1:on:paid": 410 } });
  assert.equal(readExperiment(r1, flat, "2026-12-22").verdict.kind, "no-call");
  assert.equal(readExperiment(r1, flat, "2026-12-07").verdict.kind, "waiting");
});

test("a return is read on `first`, and a return-first test waits 14 days past its end", () => {
  assert.equal(readUntil(t1), "2027-01-04");
  const d = data({ "tcgprices|xp": { "t1:off:seen": 900, "t1:on:seen": 900, "t1:off:first": 600, "t1:on:first": 600, "t1:off:back": 30, "t1:on:back": 60, "t1:off:signup": 1, "t1:on:signup": 25 } });
  const r = readExperiment(t1, d, "2026-12-22");
  assert.match(r.parts[1], /^back off 5\.0% \(30\/600\) vs on 10\.0% \(60\/600\)/);
  // t1 decides on sign-ups (its first goal), at the end date
  assert.equal(r.verdict.kind, "call");
});

test("the lines name the area, the sites and the rule, and stop a week after the last read", () => {
  const d = data({ "dex|xp": { "r1:off:seen": 300, "r1:on:seen": 300, "r1:off:paid": 60, "r1:on:paid": 70 }, "mtg|xp": { "r1:off:seen": 100, "r1:on:seen": 100, "r1:off:paid": 20, "r1:on:paid": 21 } });
  const lines = experimentLines(d, "2026-12-10");
  assert.ok(lines.some((l) => l.startsWith("Revenue · r1 (Dex + MTG, 2026-12-08 to 2026-12-21)") && l.includes("no verdict before the end")));
  assert.ok(lines.some((l) => l.startsWith("  Dex: paid off 20.0% (60/300) vs on 23.3% (70/300)")));
  assert.deepEqual(experimentLines(d, "2027-03-01"), []);
  assert.ok(experimentLines(null, "2026-12-10").some((l) => l.includes("not collected yet")));
});

test("the refresh, Empire HQ and the Monday report read it; every grouped query asks for 100 rows", () => {
  const src = readFileSync(new URL("../src/lib/earnings/experiments.ts", import.meta.url), "utf8");
  assert.match(src, /by: "eventData\/k", limit: "100"/);
  assert.match(readFileSync(new URL("../src/app/api/cron/earnings-refresh/route.ts", import.meta.url), "utf8"), /storeExperiments\(\)/);
  assert.match(readFileSync(new URL("../src/app/admin/hq/page.tsx", import.meta.url), "utf8"), /experimentLines\(xp, /);
  assert.match(readFileSync(new URL("../src/app/api/cron/weekly-report/route.ts", import.meta.url), "utf8"), /experiments: experimentLines\(xp, today\)/);
});

test("OP's smart ad test reads each format against the one holdout from the same op_ads counts", () => {
  const d = data({ "oc|op_ads": { "hold:seen": 1000, "fit:seen": 1000, "picks:seen": 1000, "bar:seen": 1000, "hold:paid": 50, "fit:paid": 80, "picks:paid": 55, "bar:paid": 40, "fit:ad": 30 } });
  const by = (id: string) => EXPERIMENTS.find((x) => x.id === id)!;
  assert.deepEqual(armCounts(by("op-fit"), d, ["oc"]), { hold: { seen: 1000, paid: 50 }, fit: { seen: 1000, paid: 80, ad: 30 } });
  assert.deepEqual(armCounts(by("op-bar"), d, ["oc"]).bar, { seen: 1000, paid: 40 });
  assert.equal(readExperiment(by("op-fit"), d, "2026-12-20").verdict.kind, "running");
  assert.equal(readExperiment(by("op-fit"), d, "2027-01-11").verdict.kind, "call");
  assert.ok(experimentLines(d, "2026-12-20").some((l) => l.startsWith("Revenue · op-picks (OP, 2026-12-14 to 2027-01-10)")));
});

test("a sequential test (q1) calls early from its 3rd full day only at p < 0.005 with 100+ hits; at the end p < 0.04", () => {
  const q1 = EXPERIMENTS.find((x) => x.id === "q1")!;
  assert.equal(q1.sequential, true);
  // a big lift: early call from 18 Dec, not before
  const big = data({ "mtg|xp": { "q1:off:seen": 1500, "q1:on:seen": 1500, "q1:off:paid": 145, "q1:on:paid": 200 } });
  assert.equal(readExperiment(q1, big, "2026-12-17").verdict.kind, "running");
  const early = readExperiment(q1, big, "2026-12-18").verdict;
  assert.equal(early.kind, "call");
  assert.equal(early.arm, "on");
  assert.match(early.line, /^EARLY CALL/);
  // the variant losing by 27% is cut (since 20 Dec): switch "on" off, everyone gets the control
  const worse = data({ "mtg|xp": { "q1:off:seen": 1500, "q1:on:seen": 1500, "q1:off:paid": 200, "q1:on:paid": 145 } });
  const w = readExperiment(q1, worse, "2026-12-19").verdict;
  assert.equal(w.kind, "stop");
  assert.equal(w.arm, "on");
  assert.match(w.line, /^CUT NOW: on is 28% under off on paid.*everyone gets off/);
  // under 100 hits: no early call however small p is
  const thin = data({ "mtg|xp": { "q1:off:seen": 400, "q1:on:seen": 400, "q1:off:paid": 10, "q1:on:paid": 40 } });
  assert.equal(readExperiment(q1, thin, "2026-12-20").verdict.kind, "running");
  // p between 0.005 and 0.04: running before the end, a call after it
  const mid = data({ "mtg|xp": { "q1:off:seen": 2000, "q1:on:seen": 2000, "q1:off:paid": 200, "q1:on:paid": 245 } });
  assert.equal(readExperiment(q1, mid, "2026-12-24").verdict.kind, "running");
  assert.equal(readExperiment(q1, mid, "2026-12-29").verdict.kind, "call");
  // a non-sequential test still never calls early
  const r1 = EXPERIMENTS.find((x) => x.id === "r1")!;
  const r1big = data({ "dex|xp": { "r1:off:seen": 1500, "r1:on:seen": 1500, "r1:off:paid": 145, "r1:on:paid": 200 } });
  assert.equal(readExperiment(r1, r1big, "2026-12-15").verdict.kind, "running");
});

test("an A/B/C test (k1) is two lines against the same control, each reading only its own arms, at half the p bounds", () => {
  // as it was planned, to 31 Dec: the owner ended k1 on 22 Dec (the test after this one)
  const planned = (id: string) => ({ ...EXPERIMENTS.find((x) => x.id === id)!, to: "2026-12-31", endedByOwner: undefined });
  const [go, duo] = [planned("k1-go"), planned("k1-duo")];
  for (const x of [go, duo]) {
    assert.equal(x.kitId, "k1");
    assert.equal(x.compares, 2);
    assert.equal(x.arms[0], "off");
    assert.equal(x.sequential, true);
    assert.deepEqual(x.sites, ["dex", "mtg"]);
  }
  assert.equal(go.goals[0], "buy");
  assert.equal(duo.goals[0], "paid");
  const d = data({
    "dex|xp": { "k1:off:seen": 1000, "k1:go:seen": 1000, "k1:duo:seen": 1000, "k1:off:buy": 250, "k1:go:buy": 330, "k1:duo:buy": 320, "k1:off:paid": 100, "k1:go:paid": 105, "k1:duo:paid": 150, "r1:on:seen": 999 },
    "mtg|xp": { "k1:off:seen": 500, "k1:go:seen": 500, "k1:duo:seen": 500, "k1:off:buy": 120, "k1:go:buy": 160, "k1:duo:buy": 150, "k1:off:paid": 50, "k1:go:paid": 52, "k1:duo:paid": 75 },
  });
  assert.deepEqual(armCounts(go, d, go.sites), { off: { seen: 1500, buy: 370, paid: 150 }, go: { seen: 1500, buy: 490, paid: 157 } });
  assert.deepEqual(armCounts(duo, d, duo.sites).duo, { seen: 1500, buy: 470, paid: 225 });
  // before the 3rd full day: running; from it, an early call names the variant
  assert.equal(readExperiment(go, d, "2026-12-20").verdict.kind, "running");
  const g = readExperiment(go, d, "2026-12-21").verdict;
  assert.equal(g.kind, "call");
  assert.equal(g.arm, "go");
  assert.match(g.line, /0\.0025/);
  assert.equal(readExperiment(duo, d, "2026-12-21").verdict.arm, "duo");
  // p between the halved early bound (0.0025) and the two-arm one (0.005): a two-arm test would call, an A/B/C line does not yet
  const near = data({ "dex|xp": { "k1:off:seen": 2000, "k1:go:seen": 2000, "k1:off:buy": 500, "k1:go:buy": 584 } });
  const r = readExperiment(go, near, "2026-12-24");
  assert.match(r.parts[0], /p 0\.00[34]/);
  assert.equal(r.verdict.kind, "running");
  // at the end the bound is 0.02, not 0.04
  const mid = data({ "dex|xp": { "k1:off:seen": 2000, "k1:go:seen": 2000, "k1:off:buy": 500, "k1:go:buy": 560 } });
  const e = readExperiment(go, mid, "2027-01-01");
  assert.match(e.parts[0], /p 0\.03/);
  assert.equal(e.verdict.kind, "no-call");
  // both lines are printed, with a line per site
  const lines = experimentLines(d, "2026-12-22").join("\n");
  assert.match(lines, /k1-go \(Dex \+ MTG/);
  assert.match(lines, /k1-duo \(Dex \+ MTG/);
});

test("a test the owner ended (k1, 22 Dec) prints its numbers but is never called or cut, however far apart its arms are", () => {
  const d = data({ "dex|xp": { "k1:off:seen": 2000, "k1:go:seen": 2000, "k1:duo:seen": 2000, "k1:off:buy": 500, "k1:go:buy": 800, "k1:duo:buy": 200, "k1:off:paid": 300, "k1:go:paid": 300, "k1:duo:paid": 100 } });
  for (const id of ["k1-go", "k1-duo"]) {
    const x = EXPERIMENTS.find((e) => e.id === id)!;
    assert.equal(x.to, "2026-12-21");
    const r = readExperiment(x, d, "2026-12-22");
    assert.equal(r.verdict.kind, "no-call", id);
    assert.match(r.verdict.line, /^ended by the owner/);
    assert.ok(r.parts.length > 0);
  }
  assert.deepEqual(experimentCuts(d, "2026-12-22"), []);
});

test("a guard goal stops a paid win from shipping when buy clicks fall; uneven arms lead the line with CHECK (Fable audit, 17 Dec)", () => {
  const f1 = EXPERIMENTS.find((x) => x.id === "f1")!;
  assert.equal(f1.guard, "buy");
  for (const id of ["op-f1", "rc-f1"]) assert.equal(EXPERIMENTS.find((x) => x.id === id)!.guard, "buy", id);
  const rc = EXPERIMENTS.find((x) => x.id === "rc-f1")!;
  assert.deepEqual([rc.sites, rc.event, rc.kit], [["rc"], "rift_f1", false]);
  const mk = (k: Record<string, number>): ExperimentsData => ({ status: "ok", fetchedAt: 0, counts: { "dex|xp": k } });
  // Paid up 40%, buy down 20%: a win on the first goal that the rule must not ship.
  const lost = readExperiment(f1, mk({ "f1:off:seen": 10000, "f1:fold:seen": 10000, "f1:off:paid": 500, "f1:fold:paid": 700, "f1:off:buy": 2000, "f1:fold:buy": 1600 }), "2027-01-01", ["dex"]);
  assert.equal(lost.verdict.kind, "call");
  assert.match(lost.verdict.line, /fold wins on paid.*but buy is 20% lower.*NOT shipped by the rule, the owner decides/);
  // Paid up, buy flat: ships.
  const ok = readExperiment(f1, mk({ "f1:off:seen": 10000, "f1:fold:seen": 10000, "f1:off:paid": 500, "f1:fold:paid": 700, "f1:off:buy": 2000, "f1:fold:buy": 1990 }), "2027-01-01", ["dex"]);
  assert.match(ok.verdict.line, /fold wins on paid.*ship it to everyone/);
  assert.doesNotMatch(ok.verdict.line, /CHECK/);
  // The control wins: the line no longer says "ship it".
  const ctl = readExperiment(f1, mk({ "f1:off:seen": 10000, "f1:fold:seen": 10000, "f1:off:paid": 700, "f1:fold:paid": 500 }), "2027-01-01", ["dex"]);
  assert.match(ctl.verdict.line, /off wins on paid.*the control stays/);
  // 10,000 against 9,000 exposures from a 50/50 coin is not chance.
  assert.equal(unevenArms(10000, 9900), null);
  assert.ok(unevenArms(10000, 9000));
  assert.equal(unevenArms(150, 100), null);
  const skew = readExperiment(f1, mk({ "f1:off:seen": 10000, "f1:fold:seen": 9000, "f1:off:paid": 500, "f1:fold:paid": 700 }), "2027-01-01", ["dex"]);
  assert.match(skew.verdict.line, /^ARMS UNEVEN \(10,000 off vs 9,000 fold seen/);
});

test("uneven arms are read on goal counts at the even split: extra no-buy views in one arm never make a cut (s1, 21 Dec)", () => {
  const s1 = EXPERIMENTS.find((x) => x.id === "s1")!;
  const mk = (k: Record<string, number>): ExperimentsData => ({ status: "ok", fetchedAt: 0, counts: { "dex|xp": k } });
  // Dex + MTG s1 as stored on 21 Dec: on 6,651 vs off 9,558 seen, paid 530 vs 495, buy 939 vs 981.
  const r = readExperiment(s1, mk({ "s1:on:seen": 6651, "s1:off:seen": 9558, "s1:on:paid": 530, "s1:off:paid": 495, "s1:on:ebay": 135, "s1:off:ebay": 126, "s1:on:buy": 939, "s1:off:buy": 981 }), "2026-12-21", ["dex"]);
  assert.notEqual(r.verdict.kind, "stop");
  assert.match(r.verdict.line, /^ARMS UNEVEN/);
  assert.equal(experimentCuts(mk({ "s1:on:seen": 6651, "s1:off:seen": 9558, "s1:on:paid": 530, "s1:off:paid": 495, "s1:on:buy": 939, "s1:off:buy": 981 }), "2026-12-21").filter((l) => l.startsWith("s1 ")).length, 0);
  // A real loss still cuts: the same views, paid halved in the variant.
  const real = readExperiment(s1, mk({ "s1:on:seen": 6651, "s1:off:seen": 9558, "s1:on:paid": 530, "s1:off:paid": 260, "s1:on:buy": 939, "s1:off:buy": 981 }), "2026-12-21", ["dex"]);
  assert.equal(real.verdict.kind, "stop");
});

test("Rift's f1 counts visits: seen once, then the visit's first buy and first paid click, never before seen", () => {
  const src = readFileSync("src/lib/fold-test.ts", "utf8");
  assert.match(src, /trackEvent\("rift_f1", \{ k: `\$\{arm\}:seen` \}\)/);
  assert.match(src, /if \(!sessionStorage\.getItem\("f1-seen"\)\) return;/);
  assert.match(readFileSync("src/components/OutboundLink.tsx", "utf8"), /f1Click\(isPaidLink\(href\)\)/);
});

test("hb1 and op-hb1 have no holdout since 18 Dec: one arm's rates and the before/after note, never a rule call", () => {
  const hb1 = EXPERIMENTS.find((x) => x.id === "hb1")!;
  assert.ok(hb1.beforeAfter);
  assert.ok(EXPERIMENTS.find((x) => x.id === "op-hb1")!.beforeAfter);
  const data = { status: "ok" as const, fetchedAt: 0, counts: { "rc|home_box": { "all:seen": 400, "all:buy": 40, "all:paid": 10, "box:seen": 90, "off:seen": 100, "off:buy": 50 } } };
  const run = readExperiment(hb1, data, "2026-12-21");
  assert.equal(run.verdict.kind, "running");
  assert.match(run.parts[0], /^buy 10\.0% \(40\/400\)$/);
  assert.ok(!/CHECK/.test(run.verdict.line));
  const end = readExperiment(hb1, data, "2026-12-26");
  assert.equal(end.verdict.kind, "no-call");
  assert.match(end.verdict.line, /before\/after/);
});

// Premium plan A27 (2026-12-18): P2 sends pab_seen and premium_checkout_started with pk = "pab2-<arm>".
test("pab2 is read from its two stage events by pk and judged like any test", async () => {
  const m = await import("../src/lib/earnings/experiments");
  assert.equal(m.pkArm("pab2-b", "pab2"), "b");
  assert.equal(m.pkArm("pab1-a", "pab2"), null);
  assert.equal(m.pkArm("pab2-", "pab2"), null);
  const x = m.EXPERIMENTS.find((e) => e.id === "pab2")!;
  assert.ok(x.pkEvents);
  assert.deepEqual(x.pkEvents!.stages, { seen: "pab_seen", checkout: "premium_checkout_started" });
  const data = { status: "ok" as const, fetchedAt: 0, counts: { "rc|pab2": { "a:seen": 400, "a:checkout": 4, "b:seen": 410, "b:checkout": 9 } } };
  const r = m.readExperiment(x, data, "2026-12-21");
  assert.match(r.parts[0], /checkout a 1\.0% \(4\/400\) vs b 2\.2% \(9\/410\)/);
  assert.equal(r.verdict.kind, "no-call");
});

test("a variant significantly losing a money metric is CUT from its 2nd day, before any early call (owner, 20 Dec)", () => {
  assert.equal(HARM_P, 0.01);
  const tt1 = EXPERIMENTS.find((x) => x.id === "tt1")!;
  assert.deepEqual(harmMetrics(tt1), ["paid", "buy"]);
  const th1 = EXPERIMENTS.find((x) => x.id === "th1")!;
  assert.deepEqual(harmMetrics(th1), ["buy", "paid"]); // never deep, switch or back
  const mk = (k: Record<string, number>): ExperimentsData => ({ status: "ok", fetchedAt: 0, counts: { "dex|xp": k } });
  // Paid up (an early "win") but buy down 25%: cut, not called.
  const lose = mk({ "tt1:off:seen": 1200, "tt1:on:seen": 1200, "tt1:off:paid": 100, "tt1:on:paid": 160, "tt1:off:buy": 400, "tt1:on:buy": 300 });
  const v = readExperiment(tt1, lose, "2026-12-20", ["dex"]).verdict;
  assert.equal(v.kind, "stop");
  assert.equal(v.arm, "on");
  assert.match(v.line, /^CUT NOW: on is 25% under off on buy/);
  assert.equal(experimentCuts(lose, "2026-12-20").filter((l) => l.startsWith("tt1 ")).length, 1);
  // Not on day 1, and never after the end (the end-date rule reads it then).
  assert.notEqual(readExperiment(tt1, lose, "2026-12-18", ["dex"]).verdict.kind, "stop");
  assert.notEqual(readExperiment(tt1, lose, "2027-01-02", ["dex"]).verdict.kind, "stop");
  // A 10% dip, or too few control hits, is not a cut.
  const dip = mk({ "tt1:off:seen": 5000, "tt1:on:seen": 5000, "tt1:off:paid": 500, "tt1:on:paid": 450, "tt1:off:buy": 1600, "tt1:on:buy": 1440 });
  assert.equal(readExperiment(tt1, dip, "2026-12-20", ["dex"]).verdict.kind, "running");
  const thin = mk({ "tt1:off:seen": 100, "tt1:on:seen": 100, "tt1:off:paid": 30, "tt1:on:paid": 5, "tt1:off:buy": 35, "tt1:on:buy": 8 });
  assert.equal(readExperiment(tt1, thin, "2026-12-20", ["dex"]).verdict.kind, "running");
  // The control losing is not a cut (that is the early-call or end-date rule's question).
  const ctl = mk({ "tt1:off:seen": 1200, "tt1:on:seen": 1200, "tt1:off:paid": 100, "tt1:on:paid": 100, "tt1:off:buy": 300, "tt1:on:buy": 400 });
  assert.notEqual(readExperiment(tt1, ctl, "2026-12-20", ["dex"]).verdict.kind, "stop");
});

test("the ops monitor reads the cuts from the site's self-report and turns them red", () => {
  assert.match(readFileSync("src/app/api/cron/ops-notify/route.ts", "utf8"), /experimentCuts\(/);
  const checks = readFileSync("src/lib/ops/checks.ts", "utf8");
  assert.match(checks, /id: "ab:cuts"/);
  assert.match(checks, /severity: cuts\.length \? "crit" : "ok"/);
});

test("op-meta guards OP's tournament-deck strip: a holdout, buy first, paid as the guard, sequential from its first day", () => {
  const x = EXPERIMENTS.find((e) => e.id === "op-meta")!;
  assert.deepEqual(x.arms, ["off", "on"]);
  assert.equal(x.goals[0], "buy");
  assert.equal(x.guard, "paid");
  assert.equal(x.sequential, true);
  assert.equal(x.beforeAfter, undefined);
});

test("the whole visit decides: a paid win that only swaps eBay clicks for cheaper ones is moved, not added (owner, 21 Dec)", () => {
  const f1 = EXPERIMENTS.find((x) => x.id === "f1")!;
  const mk = (k: Record<string, number>): ExperimentsData => ({ status: "ok", fetchedAt: 0, counts: { "dex|xp": k } });
  assert.equal(visitValue({ seen: 1000, paid: 100, tcg: 50, ebay: 30 }, "seen"), (50 * EPC_AUD.tcg + 30 * EPC_AUD.ebay + 20 * EPC_AUD.other));
  assert.equal(visitValue({ paid: 3 }, "seen"), null);
  // eBay's untagged phone sales count (owner, 2027-01-01): its tagged A$0.16 alone made an eBay click look worth half a TCGplayer one.
  assert.ok(EPC_AUD.ebay >= EPC_AUD.tcg);
  // Paid 500 -> 600 (p < 0.01), but eBay 400 -> 200, TCGplayer 100 -> 300 and 100 other: A$18.80 -> A$18.20 per 1,000 visits.
  const swap = readExperiment(f1, mk({ "f1:off:seen": 10000, "f1:fold:seen": 10000, "f1:off:paid": 500, "f1:fold:paid": 600, "f1:off:tcg": 100, "f1:fold:tcg": 300, "f1:off:ebay": 400, "f1:fold:ebay": 200, "f1:off:buy": 2000, "f1:fold:buy": 2000 }), "2027-01-01", ["dex"]);
  assert.equal(swap.verdict.kind, "call");
  assert.equal(swap.verdict.arm, "off");
  assert.match(swap.verdict.line, /fold wins on paid.*moved, not added, so off \(the control\) stays/);
  assert.ok(swap.parts.some((p) => /^WHOLE VISIT: buy 20\.0% vs 20\.0% \(\+0%\), est\. A\$18\.80 off vs A\$18\.20 fold per 1,000 visits \(-3%\)$/.test(p)), swap.parts.join(" | "));
  // Buy down 8% at p < 0.1 with value up still blocks: fewer people reached any store.
  const thin = wholeVisit(f1, { off: { seen: 10000, paid: 500, buy: 2000 }, fold: { seen: 10000, paid: 700, buy: 1840 } })!;
  assert.equal(thin.adds, false);
  assert.match(thin.why, /buy clicks per visit 8% lower/);
  // A test that counts no paid click at all gets no whole-visit line.
  assert.equal(wholeVisit(f1, { off: { seen: 100, buy: 10 }, fold: { seen: 100, buy: 12 } }), null);
});

test("an 80/20 holdout is not 'uneven' and is never read at 50/50 (bx-all, 25 Dec: +380% on buy was the split)", () => {
  const bx = EXPERIMENTS.find((x) => x.id === "bx-all")!;
  assert.equal(bx.variantShare, 0.8);
  // Stored 25 Dec: hold 1,979 vs on 8,380 seen; buy 116 vs 557, paid 46 vs 177.
  const data: ExperimentsData = { status: "ok", fetchedAt: 0, counts: { "dex|bx": { "hold:seen": 1979, "on:seen": 8380, "hold:buy": 116, "on:buy": 557, "hold:paid": 46, "on:paid": 177, "hold:sealed": 29, "on:sealed": 109 } } };
  const r = readExperiment(bx, data, "2026-12-25", ["dex"]);
  assert.doesNotMatch(r.verdict.line, /ARMS UNEVEN|EARLY CALL/);
  assert.equal(unevenArms(1979, 8380, 0.8), null);
  assert.ok(unevenArms(1979, 8380));
  // A real skew from an 80/20 coin is still caught.
  assert.ok(unevenArms(5000, 5000, 0.8));
});
