import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isPremiumClickSource } from "../src/lib/premium-surface";

const src = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

// A49 (2027-01-01): "Your Premium checkout is waiting" replaces the checkout-recovery email (off since the 21 Dec email cut).
test("the checkout-waiting line is inline on /dashboard and /premium only, never a pop-up or a layout prompt", () => {
  const line = src("src/components/premium/CheckoutWaitingLine.tsx");
  assert.ok(!/fixed|sticky|z-\[?\d|role="dialog"|sessionStorage|rc_prompt_slot/.test(line), "an inline line takes no prompt slot and never floats");
  assert.ok(line.includes("MONEY_BACK_LINE") && line.includes("PASSES.day.label"));
  assert.ok(isPremiumClickSource("nudge:checkout-waiting"), "its presses are counted under a valid surface");
  assert.ok(!src("src/app/layout.tsx").includes("CheckoutWaitingLine"), "never mounted site-wide");
  assert.match(src("src/app/dashboard/page.tsx"), /\{checkoutWaiting && <CheckoutWaitingLine \/>\}/);
  assert.match(src("src/app/premium/page.tsx"), /\{checkoutWaiting && <CheckoutWaitingLine onPremiumPage \/>\}/);
});

test("who sees it: not Premium, not an admin, a RiftCompare checkout in the last 14 days (sister checkouts left out)", () => {
  const lib = src("src/lib/premium.ts");
  const fn = lib.slice(lib.indexOf("export async function checkoutWaitingFor"), lib.indexOf("export async function runCheckoutRecovery"));
  assert.match(lib, /export const CHECKOUT_WAITING_DAYS = 14;/);
  assert.match(fn, /if \(!user \|\| user\.isAdmin \|\| isPremium\(user\)\) return false;/);
  assert.match(fn, /source: "checkout"/);
  assert.match(fn, /startsWith: "sister-"/);
  assert.match(fn, /select: \{ id: true \}/, "one bounded read");
  assert.ok(!src("src/app/api/me/route.ts").includes("checkoutWaitingFor"), "not on every page's /api/me call");
});
