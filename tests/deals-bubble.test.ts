import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BUBBLE, PB1, bubbleDue, bubbleLift, isPhoneWidth, pb1Live } from "../src/lib/deals-bubble";

// The deals bubble (owner, 2026-12-19): phones only, never on the landing page, tested against the pop-up for two weeks.
test("deals bubble: pb1 runs its two weeks, then stops by itself", () => {
  assert.equal(pb1Live(Date.parse(PB1.start) - 1), false);
  assert.equal(pb1Live(Date.parse(PB1.start)), true);
  assert.equal(pb1Live(Date.parse(PB1.end)), false);
  assert.ok(Date.parse(PB1.end) - Date.parse(PB1.start) <= 14 * 864e5, "a sequential test runs 14 days at most");
  assert.deepEqual([...PB1.arms], ["popup", "bubble"], "the pop-up is the control");
});

test("deals bubble: phones only, never the landing page", () => {
  assert.equal(isPhoneWidth(390), true);
  assert.equal(isPhoneWidth(767), true);
  assert.equal(isPhoneWidth(768), false);
  assert.equal(bubbleDue(1), false, "never on the landing page (SEO, the owner's toned-down rule)");
  assert.equal(bubbleDue(2), true);
  assert.equal(bubbleDue(7), true);
  assert.ok(BUBBLE.MIN_TILES >= 4);
});

test("deals bubble: rises over a bar fixed at the foot, never into the page's middle", () => {
  assert.equal(bubbleLift(800, null, 16), 0);
  assert.equal(bubbleLift(800, 800, 16), 0);
  assert.equal(bubbleLift(800, 730, 16), 64, "a 70px bottom menu: rise 70 + 10 - 16");
  assert.equal(bubbleLift(800, 100, 16), 400, "never more than half the screen");
});

test("deals bubble: TCGplayer only, never Amazon; labelled Ad; links sponsored; hidden on desktop", () => {
  const src = readFileSync(new URL("../src/components/DealsBubble.tsx", import.meta.url), "utf8");
  assert.ok(!/amazon/i.test(src.replace(/\/\/.*$/gm, "")), "no Amazon");
  assert.match(src, /pbub-ad">Ad</);
  assert.match(src, /rel = "sponsored nofollow noopener"/);
  assert.match(src, /@media \(min-width:768px\)\{\.pbub,\.pbub-layer\{display:none!important\}\}/);
  assert.match(src, /dismissBubble\(forGood\)/, "the ⋮ menu dismisses it");
});
