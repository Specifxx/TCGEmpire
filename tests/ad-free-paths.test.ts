// lib/ad-free-paths.ts is only the list of pages where the giveaway PROMPT stands down. It is not an ad list: ads show on every page
// for every visitor (owner, 2026-12-02; tests/ads-every-visitor.test.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { adFreePath } from "../src/lib/ad-free-paths";

test("the prompt-free pages", () => {
  for (const p of ["/premium", "/premium/return", "/account", "/account/verify?t=1", "/collection", "/watching", "/giveaway", "/login"]) assert.equal(adFreePath(p), true, p);
  for (const p of ["/", "/card/x", "/sealed", "/premiums", "/sets/premium-pack", null]) assert.equal(adFreePath(p), false, String(p));
});
