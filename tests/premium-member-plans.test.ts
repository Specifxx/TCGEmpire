import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// A MEMBER STILL SEES THE PLANS (owner, 2026-12-17: "we should still have the prices and page home despite saying you're
// premium so people have the option to change plans"). DECISIONS.md, 2026-12-17.
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

test("/premium shows a member the plan card and page under their account card", () => {
  const page = read("src/app/premium/page.tsx");
  assert.match(page, /const memberPlan =\s*already && user && !plusLive/);
  assert.match(page, /\{memberPlan && \(\s*<section[^>]*data-member-plans/);
  assert.match(page, /member=\{memberPlan\}/);
  // Only an account checkout itself would accept (pass holder, free week) gets checkout buttons.
  assert.match(page, /canCheckout: freeWeekKeep/);
  // Nobody already paying sees the lock-in note: they are never re-priced.
  assert.match(page, /const memberRiseNote = memberPlan\?\.canCheckout/);
});

test("a member who cannot check out never gets a checkout button, only their plan, an in-place switch or the portal", () => {
  const picker = read("src/components/premium/ProPricePicker.tsx");
  assert.match(picker, /member && !member\.canCheckout \? \(\s*<MemberPlanAction/);
  const action = picker.slice(picker.indexOf("function MemberPlanAction"));
  assert.doesNotMatch(action, /PremiumCta|\/api\/premium\/checkout|premiumStartHref/);
  assert.match(action, /\/api\/premium\/switch-to-annual/);
  assert.match(action, /ManageSubscriptionButton/);
  // Passes a member cannot buy are shown as prices only.
  assert.match(picker, /readOnly=\{passReadOnly\}/);
});

test("the sister plan route reads the member's plan and switches in place, never through checkout", () => {
  const route = read("src/app/api/sister-premium/plan/route.ts");
  assert.match(route, /verifyPremiumSession\(body\?\.token, site\)/);
  assert.match(route, /switchCustomerToAnnual\(user\.stripeCustomerId\)/);
  assert.doesNotMatch(route, /checkout\.sessions|subscriptions\.create/);
  const lib = read("src/lib/premium-switch-annual.ts");
  assert.match(lib, /subscriptions\.update\(sub\.id/);
  assert.doesNotMatch(lib, /subscriptions\.create|checkout\.sessions/);
});
