// The "last looked at" bar (owner, 2027-01-01: "Find a better way to show these ads then that you think will actually get clicks";
// lib/last-looked.ts): the product just opened and nothing else, with a real price, never over the page's own buy buttons.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { LOOKED, liftOver, lookedLinks, lookedPathAllowed, stillLooked, worthABar, type LookedItem } from "../src/lib/last-looked";

const src = (f: string) => readFileSync(f, "utf8");
const item: LookedItem = { key: "x", name: "X Box", image: "x.jpg", page: "/us/p/x", ebay: { href: "e", price: "$100.00" }, tcgplayer: { href: "t", price: "US$110.00" } };

test("a product needs a photo and a real price from one of the two shops", () => {
  assert.ok(worthABar(item));
  assert.ok(worthABar({ ...item, ebay: { href: "search", price: null } }));
  assert.ok(!worthABar({ ...item, ebay: { href: "search", price: null }, tcgplayer: null }), "two searches are not worth a bar");
  assert.ok(!worthABar({ ...item, image: "" }));
  assert.ok(!worthABar(null));
});

test("TCGplayer comes first (owner, 2027-01-02)", () => {
  assert.deepEqual(lookedLinks(item).map((l) => l.shop), ["tcgplayer", "ebay"]);
  assert.deepEqual(lookedLinks({ ...item, ebay: null }).map((l) => l.shop), ["tcgplayer"]);
});

test("it goes after a few hours, and closing it twice ends it for the visit", () => {
  assert.ok(stillLooked({ at: 0, now: 1000, closes: LOOKED.CLOSES - 1 }));
  assert.ok(!stillLooked({ at: 0, now: 1000, closes: LOOKED.CLOSES }));
  assert.ok(!stillLooked({ at: 0, now: LOOKED.MAX_AGE_MS, closes: 0 }));
});

test("never on a product page, a plan, an account or a form", () => {
  for (const p of ["/us/p/x-box", "/card/jinx-ogn-251", "/sealed/origins-box", "/card-prices/blb/ral", "/premium", "/account/alerts", "/us/cart", "/contact", "/collection"]) assert.ok(!lookedPathAllowed(p), p);
  for (const p of ["/", "/us", "/us/type/booster-boxes", "/sealed", "/sets/origins", "/cards", "/blog/x"]) assert.ok(lookedPathAllowed(p), p);
});

test("it rises over whatever is fixed at the foot of the screen", () => {
  assert.equal(liftOver(800, null, 8), 0);
  assert.equal(liftOver(800, 736, 8), 64);
});

test("no timer to sit through, no lock, no backdrop; an Ad label, never Amazon, never Premium, never on a buy button", () => {
  const bar = src("src/components/LastLooked.tsx");
  assert.doesNotMatch(bar, /aria-modal|overflow = "hidden"|disabled=/);
  assert.match(bar, /llk-ad">Ad</);
  assert.match(bar, /typing\(\) \|\| interrupted\(\) \|\| onBuyButton\(/);
  const site = src("src/components/LastLookedBar.tsx");
  assert.match(site, /<NoPopupsForPremium>/);
  assert.doesNotMatch(bar + site, /amazon/i);
  assert.match(src("src/app/layout.tsx"), /<LastLookedBar \/>/);
  assert.ok(!existsSync("src/components/SuggestPanel.tsx"), 'the self-opening "Suggested for you" panel is gone');
});
