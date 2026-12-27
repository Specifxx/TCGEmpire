import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAB1, PAB2, PAB3, PAB4, PAB_BOOT, PAB_TESTS, pabActive, pabArm, pabCurrent, pabEnsureArm, pabKey } from "../src/lib/premium-ab";

// Premium team test P1 (ops/premium/tests.md): /premium, Mon 30 Nov to Mon 7 Dec 2026.

test("P1 runs exactly Monday 30 Nov to Monday 7 Dec 2026, 00:00 UTC", () => {
  assert.equal(new Date(PAB1.start).toISOString(), "2026-11-30T00:00:00.000Z");
  assert.equal(new Date(PAB1.end).toISOString(), "2026-12-07T00:00:00.000Z");
  assert.equal(pabActive(PAB1.start - 1, PAB1), false);
  assert.equal(pabActive(PAB1.start, PAB1), true);
  assert.equal(pabActive(PAB1.end - 1, PAB1), true);
  assert.equal(pabActive(PAB1.end, PAB1), false);
  assert.equal(pabActive(PAB1.start - 1), false, "no test before P1");
});

test("outside the window nobody has an arm and events carry no pk", () => {
  assert.equal(pabArm(PAB1.start - 1), null);
  assert.equal(pabKey(PAB1.end), undefined);
});

test("the boot script only acts inside the window and marks <html data-pab1>", () => {
  assert.ok(PAB_BOOT.includes(String(PAB1.start)) && PAB_BOOT.includes(String(PAB1.end)));
  assert.ok(PAB_BOOT.includes('setAttribute("data-"+k,v)'));
  assert.ok(PAB_BOOT.includes('"pab1"') && PAB_BOOT.includes('"pab2"'));
  assert.ok(PAB_BOOT.includes("try{") && PAB_BOOT.includes("catch(e){}"), "storage failure must not throw");
});

test("the B block is hidden by default and shown only to arm B (no layout shift, no cloaked copy)", () => {
  const css = readFileSync(join(__dirname, "../src/app/globals.css"), "utf8");
  assert.ok(css.includes('html[data-pab1="b"] .pab1-b { display: block; }'));
  const proof = readFileSync(join(__dirname, "../src/components/premium/PremiumDealProof.tsx"), "utf8");
  assert.ok(proof.includes('className="pab1-b mt-3 hidden'));
  assert.ok(proof.includes("data-no-cta-track"), "the card link is not a Premium CTA");
});

test("every checkout start carries the arm", () => {
  for (const f of ["PremiumCta.tsx", "GuestCheckoutButton.tsx", "CheckoutLauncher.tsx"]) {
    const src = readFileSync(join(__dirname, "../src/components", f), "utf8");
    assert.ok(/premium_checkout_started[\s\S]{0,400}pk: pabKey\(\)/.test(src), `${f} must send pk`);
  }
});

test("P2 runs Monday 7 Dec to Monday 21 Dec 2026 (two weeks), right after P1, and no two windows overlap", () => {
  assert.equal(new Date(PAB2.start).toISOString(), "2026-12-07T00:00:00.000Z");
  assert.equal(new Date(PAB2.end).toISOString(), "2026-12-21T00:00:00.000Z");
  assert.equal(pabCurrent(PAB1.end - 1)?.key, "pab1");
  assert.equal(pabCurrent(PAB2.start)?.key, "pab2");
  assert.equal(pabCurrent(PAB2.end)?.key, "pab3", "P4 follows P2 straight away");
  assert.equal(pabCurrent(PAB3.end), null, "a day between P4 and P9");
  assert.equal(pabActive(PAB2.start, PAB1), false);
  const sorted = [...PAB_TESTS].sort((a, b) => a.start - b.start);
  for (let i = 1; i < sorted.length; i++) assert.ok(sorted[i].start >= sorted[i - 1].end, "overlapping /premium tests");
  assert.equal(new Set(PAB_TESTS.map((t) => t.key)).size, PAB_TESTS.length);
});

test("P2 runs in the upgrade dialog: B opens on Annual, never a price or a plan, and only for someone being sold to", () => {
  const dlg = readFileSync(join(__dirname, "../src/components/PremiumDialog.tsx"), "utf8");
  assert.ok(/key !== PAB2\.key && key !== PAB4\.key/.test(dlg));
  assert.ok(/!loaded \|\| premium \|\| !premiumCheckout/.test(dlg), "never members, never before /api/me answers");
  assert.ok(/trackEvent\("pab_seen", \{ pk: pabKey\(\) \}\);\s*if \(arm === "b" && key === PAB2\.key\) setPlan\("annual"\)/.test(dlg));
  assert.ok(!/setPlan\("monthly"\);\s*\}, \[/.test(dlg), "arm A is today's dialog");
  assert.ok(/premium_checkout_started[\s\S]{0,200}pk: pabKey\(\)/.test(dlg), "the dialog's checkout carries the arm");
  const picker = readFileSync(join(__dirname, "../src/components/premium/ProPricePicker.tsx"), "utf8");
  assert.ok(!picker.includes("premium-ab"), "/premium's picker is no longer part of P2");
});

test("pabEnsureArm assigns nothing outside a window or on the server", () => {
  assert.equal(pabEnsureArm(PAB1.start - 1), null);
  assert.equal(pabEnsureArm(PAB2.start), null, "no window object in node");
});

// P4 (action A27, 2026-12-18): the welcome toast's Day Pass offer, 21-28 Dec.
test("P4 (pab3) runs 21 to 28 Dec after P2, offers the Day Pass (never a trial) and is read like the other tests", async () => {
  const ab = await import("../src/lib/premium-ab");
  assert.equal(ab.PAB3.start, Date.UTC(2026, 11, 21));
  assert.equal(ab.PAB3.end, Date.UTC(2026, 11, 28));
  assert.ok(ab.PAB2.end <= ab.PAB3.start);
  assert.equal(ab.pabCurrent(Date.UTC(2026, 11, 22))?.key, "pab3");
  const src = (await import("node:fs")).readFileSync("src/components/SignupWelcome.tsx", "utf8");
  assert.match(src, /pabCurrent\(\)\?\.key === PAB3\.key \? pabEnsureArm\(\) : null/);
  assert.match(src, /trackEvent\("pab_seen", \{ pk: pabKey\(\) \}\)/);
  const { WELCOME_PASS, WELCOME_PASS_HREF } = await import("../src/components/SignupWelcome");
  assert.match(WELCOME_PASS, /Day Pass is US\$0\.99 and never renews/);
  assert.doesNotMatch(WELCOME_PASS, /trial|free for/i);
  assert.equal(WELCOME_PASS_HREF, "/premium?tab=passes&src=welcome");
  // The dialog's Annual-first arm belongs to P2 only.
  assert.match((await import("node:fs")).readFileSync("src/components/PremiumDialog.tsx", "utf8"), /arm === "b" && key === PAB2\.key\) setPlan\("annual"\)/);
  // A pass checkout reports itself, so the goal counts passes.
  assert.match((await import("node:fs")).readFileSync("src/components/PremiumPasses.tsx", "utf8"), /trackEvent\("premium_checkout_started", \{ plan: `pass-\$\{kind\}`, source: "pass", pk: pabKey\(\) \}\)/);
  const xp = await import("../src/lib/earnings/experiments");
  assert.ok(xp.EXPERIMENTS.find((e) => e.id === "pab3")?.pkEvents);
});

test("Annual names its saving in whole months, never more than the real saving, and only after P2 in the dialog (A27)", async () => {
  const { annualMonthsFree } = await import("../src/lib/site");
  const n = annualMonthsFree("premium");
  assert.ok(n === 4 || n === 3, `US$39.99 vs 12 x 4.99 reads 4, the risen 49.99 vs 12 x 5.99 reads 3 (got ${n})`);
  const dlg = readFileSync(join(__dirname, "../src/components/PremiumDialog.tsx"), "utf8");
  assert.ok(/const freeLabel = Date\.now\(\) >= PAB2\.end \? annualMonthsFreeLabel\(sellTier\) : "";/.test(dlg), "P2's arms stay as they were until it ends");
});

test("P9 (pab4) runs 29 Dec 2026 to 5 Jan 2027 in the upgrade dialog: B shows a Day Pass button, never a price or plan change", () => {
  assert.equal(new Date(PAB4.start).toISOString(), "2026-12-29T00:00:00.000Z");
  assert.equal(new Date(PAB4.end).toISOString(), "2027-01-05T00:00:00.000Z");
  assert.ok(PAB3.end <= PAB4.start);
  assert.equal(pabCurrent(Date.UTC(2026, 11, 30))?.key, "pab4");
  assert.equal(pabCurrent(PAB4.end), null);
  const dlg = readFileSync(join(__dirname, "../src/components/PremiumDialog.tsx"), "utf8");
  assert.match(dlg, /arm === "b" && key === PAB4\.key\) setPassButton\(true\)/);
  assert.match(dlg, /key !== PAB2\.key && key !== PAB4\.key/, "exposure only while P2 or P9 runs");
  assert.ok(dlg.includes("/premium?tab=passes&src=dialog"));
  assert.ok(!/passButton[\s\S]{0,80}setPlan/.test(dlg), "B never changes the selected plan");
});
