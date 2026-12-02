// No ads on the utility and conversion pages (lib/ad-free-paths.ts, 2026-11-19).
// Route-based, for every visitor — NOT a Premium benefit: Premium sees all
// ads (owner, 2026-12-02), and /premium is on the list only because it is
// itself a conversion page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adFreePath } from "../src/lib/ad-free-paths";

test("the utility and conversion pages carry no ads, for every visitor", () => {
  for (const p of ["/premium", "/premium/return", "/account", "/account/verify?t=1", "/collection", "/watching", "/giveaway", "/login"]) assert.equal(adFreePath(p), true, p);
  for (const p of ["/", "/card/x", "/sealed", "/premiums", "/sets/premium-pack", null]) assert.equal(adFreePath(p), false, String(p));
});

test("the layout's ad units sit inside the gate", () => {
  const src = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
  for (const unit of ["<PhoneDockAds"]) {
    const at = src.indexOf(unit);
    assert.ok(at > 0, unit);
    assert.ok(src.lastIndexOf("<AdRouteGate>", at) > src.lastIndexOf("</AdRouteGate>", at), `${unit} is gated`);
  }
});
