import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BUBBLE, BUBBLE_STORES, DB1, PB1, bubbleDue, bubbleLift, db1Id, db1Live, isPhoneWidth, pb1Live, storeForCoin } from "../src/lib/deals-bubble";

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

test("deals bubble: TCGplayer or eBay, never Amazon; labelled Ad; links sponsored; a calm panel on desktop", () => {
  const src = readFileSync(new URL("../src/components/DealsBubble.tsx", import.meta.url), "utf8");
  assert.ok(!/amazon/i.test(src.replace(/\/\/.*$/gm, "")), "no Amazon");
  assert.match(src, /pbub-ad">Ad</);
  assert.match(src, /rel = "sponsored nofollow noopener"/);
  assert.doesNotMatch(src, /\.pbub,\.pbub-layer\{display:none/, "shown on desktop too since db1");
  assert.match(src, /className=\{`pbub-pop \$\{theme\}`\} role="dialog" aria-modal="false"/, "the desktop panel is not modal");
  assert.doesNotMatch(src.slice(src.indexOf("open && wide"), src.indexOf("open && !wide")), /backdrop/, "no backdrop on desktop");
  assert.match(src, /dismissBubble\(forGood\)/, "the ⋮ menu dismisses it");
});

// db1 (owner, 2026-12-21: pop-ups off; "we can also have something similar on the desktops websites"): the bubble against nothing.
test("deals bubble: db1 runs 14 days at most, hold is the control, phones and desktops read apart", () => {
  assert.equal(db1Live(Date.parse(DB1.start) - 1), false);
  assert.equal(db1Live(Date.parse(DB1.start)), true);
  assert.equal(db1Live(Date.parse(DB1.end)), false);
  assert.ok(Date.parse(DB1.end) - Date.parse(DB1.start) <= 14 * 864e5);
  assert.deepEqual([...DB1.arms], ["hold", "bubble"]);
  assert.equal(db1Id(390), DB1.phone);
  assert.equal(db1Id(767), DB1.phone);
  assert.equal(db1Id(768), DB1.desk);
  assert.equal(db1Id(1920), DB1.desk);
  assert.equal(BUBBLE.VERSION, "b3");
});

// The store split (owner, 2026-12-21: "Yes, 50/50 eBay and TCGplayer"): half the bubbles are eBay's, the store rides on every event.
test("deals bubble: a fair coin between TCGplayer and eBay, the store on every event, Rift's eBay half uses the takeover's eBay picks", () => {
  assert.deepEqual([...BUBBLE_STORES], ["tcgplayer", "ebay"]);
  assert.equal(storeForCoin(0), "tcgplayer");
  assert.equal(storeForCoin(0.4999), "tcgplayer");
  assert.equal(storeForCoin(0.5), "ebay");
  assert.equal(storeForCoin(0.9999), "ebay");
  const src = readFileSync(new URL("../src/components/DealsBubble.tsx", import.meta.url), "utf8");
  assert.match(src, /\$\{BUBBLE\.VERSION\}-\$\{store\}/);
  assert.match(src, /Deals on \{shop\}/);
  const site = readFileSync(new URL("../src/components/SiteTakeover.tsx", import.meta.url), "utf8");
  assert.match(site, /bubble_\$\{country\.toLowerCase\(\)\}/);
  assert.match(site, /db1Click\(true, store === "tcgplayer"\)/);
});
