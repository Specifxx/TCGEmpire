// The Premium line in the pop-up ads (owner, 2026-12-17; lib/popup-upsell.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { POPUP_UPSELL_SURFACE, POPUP_UPSELL_TEXT, popupUpsellArm, popupUpsellFunnel } from "../src/lib/popup-upsell";

const kit = readFileSync(new URL("../src/components/TakeoverKit.tsx", import.meta.url), "utf8");
const site = readFileSync(new URL("../src/components/SiteTakeover.tsx", import.meta.url), "utf8");

test("popup upsell: the owner's words, a surface the Premium beacon accepts", () => {
  assert.equal(POPUP_UPSELL_TEXT, "Get Premium to remove pop-up ads across all our sites");
  assert.match(POPUP_UPSELL_SURFACE, /^gate:[a-z0-9-]{1,32}$/);
});

test("popup upsell: one small line at the foot, after the ads and No thanks, only where the site passes `premium`", () => {
  const line = kit.indexOf("data-popup-upsell");
  assert.ok(line > 0, "the line is drawn");
  assert.ok(kit.indexOf("{cfg.premium ? (") < line, "only with cfg.premium");
  assert.ok(kit.indexOf("No thanks, continue to") < line, "below the close control");
  assert.ok(kit.indexOf("tiles.map(") < line, "below every tile");
  assert.ok(line < kit.indexOf("Paid links:"), "above the paid-links note");
  // A plain link (a full page load), never a dialog, never a new tab, and it does not touch the close lock.
  const block = kit.slice(kit.indexOf("{cfg.premium ? ("), kit.indexOf("Paid links:"));
  assert.doesNotMatch(block, /target=|setLeft|close\(/);
  assert.match(block, /notePopupUpsellClick\(store\)/);
});

test("popup upsell: RiftCompare's pop-up links its own /premium and records the surface", () => {
  assert.match(site, /premium: \{ href: "\/premium", onClick: \(\) => firePremiumClickBeacon\(POPUP_UPSELL_SURFACE\) \}/);
});

test("popup upsell: the funnel sends nothing outside a browser or before a click", () => {
  assert.equal(popupUpsellArm(), "");
  assert.doesNotThrow(() => popupUpsellFunnel("premium_checkout_open", { plan: "monthly" }));
});
