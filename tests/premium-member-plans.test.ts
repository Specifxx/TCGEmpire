import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// A MEMBER STILL SEES THE PLANS (owner, 2026-12-17: "we should still have the prices and page home despite saying you're
// premium so people have the option to change plans"). DECISIONS.md, 2026-12-17.
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

test("/premium is a member's dashboard, with the plans inside it", () => {
  const page = read("src/app/premium/page.tsx");
  assert.match(page, /const memberPlan =\s*already && user && !plusLive/);
  // The dashboard since 2026-12-25; the plans open inside it, on "Change plan".
  assert.match(page, /\{memberInfo && user && \(\s*<MemberDashboard\s+member=\{memberInfo\}/);
  assert.match(read("src/components/premium/MemberDashboard.tsx"), /<PlanPage embedded/);
  // /dashboard sends a member here, and never sends a free account.
  assert.match(read("src/app/dashboard/page.tsx"), /if \(premiumTierOf\(user\) === "premium"[^\n]*redirect\("\/premium"\)/);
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
  // One named step on the member's own customer, nothing else (2026-12-25: also down to Silver, and keep a plan set to end).
  assert.match(route, /await step\(user\.stripeCustomerId\)/);
  assert.match(route, /Object\.hasOwn\(STEPS, body\.action\)/);
  for (const s of ["switchCustomerToAnnual", "upgradeCustomerToGold", "downgradeCustomerToSilver", "keepCustomerPlan"]) assert.ok(route.includes(s), s);
  assert.doesNotMatch(route, /checkout\.sessions|subscriptions\.create/);
  const lib = read("src/lib/premium-switch-annual.ts");
  assert.match(lib, /subscriptions\.update\(sub\.id/);
  assert.doesNotMatch(lib, /subscriptions\.create|checkout\.sessions/);
});

test("Gold to Silver: same subscription, credited on the next bill, never charged, only for a plan that really pays for Gold", () => {
  const lib = read("src/lib/plan-upgrade.ts");
  const fn = lib.slice(lib.indexOf("export async function downgradeCustomerToSilver"), lib.indexOf("// KEEP A PLAN"));
  assert.match(fn, /proration_behavior: "create_prorations"/);
  assert.doesNotMatch(fn, /always_invoice|refund|subscriptions\.create|checkout/);
  assert.match(fn, /newPlanOfPrice\(priceIdFromSubscription\(s\)\) === "gold" && !s\.metadata\?\.kind/, "Diamond, Stores and Data plans are never touched");
  assert.match(fn, /subscriptionIsCancelling\(sub\)/);
});
