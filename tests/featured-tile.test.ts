import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { activeFeatured, FEATURED_TILES, type FeaturedTile } from "../src/lib/featured-tile";

// Boxes and cases W11 (owner, 2026-12-18): the sponsor's Featured tile is built and OFF until a sponsor is placed (price: the owner's call).
test("the Featured tile ships switched off", () => {
  assert.equal(FEATURED_TILES.length, 0);
  assert.equal(activeFeatured("US"), null);
});

test("a tile runs only in its markets and dates, links https, never Amazon", () => {
  const t: FeaturedTile = { sponsor: "Shop", name: "Set Booster Box Case", image: "https://shop.example/a.jpg", href: "https://shop.example/p", markets: ["UK"], from: "2027-01-01T00:00:00Z", to: "2027-01-29T00:00:00Z" };
  const mid = new Date("2027-01-10T00:00:00Z");
  assert.equal(activeFeatured("UK", mid, [t])?.name, "Set Booster Box Case");
  assert.equal(activeFeatured("US", mid, [t]), null);
  assert.equal(activeFeatured("UK", new Date("2027-01-29T00:00:00Z"), [t]), null);
  assert.equal(activeFeatured("UK", mid, [{ ...t, href: "https://www.amazon.com/x" }]), null);
  assert.equal(activeFeatured("UK", mid, [{ ...t, href: "http://shop.example/p" }]), null);
});

test("the rail gives the tile the top left slot with a Featured label and one TCGplayer tile fewer", () => {
  const src = readFileSync(new URL("../src/components/GutterAds.tsx", import.meta.url), "utf8");
  assert.match(src, /Featured · \{featured\.sponsor\}/);
  assert.match(src, /left0\.slice\(0, PER_SIDE - 1\)/);
});
