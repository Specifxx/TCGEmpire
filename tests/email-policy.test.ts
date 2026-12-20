import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sendEmail, sendEmailBrevo, MARKETING_EMAIL_OFF, MARKETING_ALLOWED, getLastEmailError } from "../src/lib/email";

test("marketing email is refused before any provider is called", async () => {
  assert.equal(MARKETING_EMAIL_OFF, true);
  assert.equal(await sendEmail("a@b.co", "s", "h", { marketing: true }), false);
  assert.match(getLastEmailError() ?? "", /switched off/);
  assert.equal(await sendEmailBrevo("a@b.co", "s", "h", { marketing: true }), false);
});

test("every promotional sender is marked marketing, alerts and account mail are not", () => {
  const src = readFileSync("src/lib/email.ts", "utf8");
  for (const fn of ["sendNewsletterDigestEmail", "sendReleaseDayEmail", "sendUserDigestEmail", "sendCheckoutRecoveryEmail", "sendWelcomeEmail", "sendPremiumOfferEmail", "sendPremiumWinbackEmail", "sendNewsletterWelcomeEmail", "sendWatchRecapEmail"]) {
    const at = src.indexOf(`export async function ${fn}(`);
    assert.ok(at >= 0, fn);
    const next = src.indexOf("\nexport ", at + 10);
    assert.match(src.slice(at, next), /marketing: true/, `${fn} must pass marketing: true`);
  }
  for (const fn of ["sendVerificationEmail", "sendSignInLinkEmail", "sendPasswordResetEmail", "sendPriceDropEmail", "sendAlertConfirmationEmail", "sendTrialEndingEmail"]) {
    const at = src.indexOf(`export async function ${fn}(`);
    const next = src.indexOf("\nexport ", at + 10);
    assert.doesNotMatch(src.slice(at, next), /marketing: true/, `${fn} must keep sending`);
  }
});

test("no marketing workflow or Vercel cron is scheduled", () => {
  const vj = readFileSync("vercel.json", "utf8");
  assert.doesNotMatch(vj, /cron\/(newsletter|user-digest)/);
});

test("the Premium email, the watch recap (Bill, 2026-11-22), the 3-day pass (Bill, 2026-11-27) and the weekly price-drop email (Bill, 2026-12-03) are the only campaigns let through; everything else stays refused", async () => {
  // 2026-12-08: the one-off Premium price-rise note joins the list (Bill: "let people know now").
  // 2026-12-11: the one-off "Pick one to watch" email to accounts that set up nothing (lib/watch-starter.ts).
  // 2026-12-15: the one-time checkout-recovery note (Premium growth plan A20, Bill's 2026-12-05 okay to email users).
  // 2026-12-16: the one-off giveaways-open email (lib/giveaway-email.ts; Bill: "do some giveaway marketing", emailing users okayed 2026-12-05).
  // 2026-12-20: the one-off pop-ups-off note (lib/popups-off-email.ts; Bill: "email all of our users ... pop-ups are being switched off").
  assert.deepEqual([...MARKETING_ALLOWED], ["premium-offer", "watch-recap", "premium-gift-pass", "weekly-drop", "premium-rise", "watch-starter", "checkout-recovery", "xmas-last-week", "giveaway-open", "popups-off"]);
  const src = readFileSync("src/lib/email.ts", "utf8");
  // Only sendPremiumOfferEmail names the campaign.
  assert.equal(src.match(/campaign: "premium-offer"/g)?.length, 1);
  const at = src.indexOf("export async function sendPremiumOfferEmail(");
  assert.match(src.slice(at, src.indexOf("\nexport ", at + 10)), /campaign: "premium-offer"/);
  // Past the gate it reaches the provider check (no key here), not the marketing refusal.
  delete process.env.BREVO_API_KEY;
  await sendEmailBrevo("a@b.co", "s", "h", { marketing: true, campaign: "premium-offer" });
  assert.doesNotMatch(getLastEmailError() ?? "", /switched off/);
  assert.equal(await sendEmailBrevo("a@b.co", "s", "h", { marketing: true }), false);
  assert.match(getLastEmailError() ?? "", /switched off/);
});
