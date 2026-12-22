// Premium growth plan, action A20 (2026-12-15): the checkout-recovery email is back on, as its own allowed campaign,
// for RiftCompare checkouts only, with the one-off passes as the step down now that no plan has a trial.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildCheckoutRecoveryEmail, MARKETING_ALLOWED, RECOVERY_MONEY_BACK, RECOVERY_PASS_LINE } from "../src/lib/email";

const read = (p: string) => readFileSync(p, "utf8");

test("checkout-recovery is an allowed campaign and the sender names it", () => {
  assert.ok(!MARKETING_ALLOWED.has("checkout-recovery"), "refused since 2026-12-22 (Bill: cut 95% of email)");
  const email = read("src/lib/email.ts");
  const send = email.slice(email.indexOf("export async function sendCheckoutRecoveryEmail"));
  assert.match(send.slice(0, 600), /campaign: "checkout-recovery"/);
});

test("the email offers the passes, with no trial and never-renews stated", () => {
  const e = buildCheckoutRecoveryEmail(0, "US$4.99/month", "premium", 0);
  assert.match(e.html, /premium\?tab=passes&src=recovery/);
  assert.ok(e.html.includes(RECOVERY_PASS_LINE));
  assert.match(RECOVERY_PASS_LINE, /never renews/);
  assert.doesNotMatch(e.subject, /trial/i);
  assert.doesNotMatch(e.html, /free trial/i);
});

test("sister-site checkouts are left out of the RiftCompare email", () => {
  const lib = read("src/lib/premium.ts");
  const fn = lib.slice(lib.indexOf("export async function runCheckoutRecovery"), lib.indexOf("export const PREMIUM_ANNUAL_PRICE_ID"));
  assert.match(fn, /NOT: \{ surface: \{ startsWith: "sister-" \} \}/);
  assert.match(fn, /\{ surface: null \}/);
});

test("the job is unscheduled since 2026-12-22 (Bill: cut 95% of email) and still fails closed without its secret", () => {
  const wf = read(".github/workflows/premium-checkout-recovery.yml");
  assert.doesNotMatch(wf, /^\s+schedule:/m);
  assert.match(wf, /api\/cron\/premium-checkout-recovery/);
  assert.match(wf, /CRON_SECRET is not set/);
});

test("the email states the 30-day money-back guarantee on the plan, not the passes (Bill, 2026-12-16)", () => {
  const e = buildCheckoutRecoveryEmail(0, "US$4.99/month", "premium", 0);
  assert.ok(e.html.includes(RECOVERY_MONEY_BACK));
  assert.match(RECOVERY_MONEY_BACK, /30-day money-back guarantee/);
  assert.match(RECOVERY_MONEY_BACK, /first monthly or yearly payment/);
  assert.doesNotMatch(RECOVERY_PASS_LINE, /money-back|refund/);
});
