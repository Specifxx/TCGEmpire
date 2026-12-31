import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BROWSE_MAX, homeAdTiles } from "../src/lib/home-ads";
import type { SealedTile } from "../src/lib/takeover-sealed";

const tile = (key: string, url: string | null = `https://x.test/${key}`, priceCents: number | null = 9999): SealedTile => ({ key, name: key.replace("-", " "), imageUrl: "https://x.test/a_in_1000x1000.jpg", url, priceCents });
const src = readFileSync("src/components/HomeAds.tsx", "utf8");
const kit = readFileSync("src/components/HomeAdsKit.tsx", "utf8");

test("the home ads show only real listings with a price, a case in one shop, a box in the other", () => {
  const t = homeAdTiles({
    tcg: [tile("rad-case"), tile("rad-box"), tile("ven-box"), tile("ogn-box"), tile("unl-box"), tile("sfd-box"), tile("ogs-box"), tile("rad-bundle")],
    ebay: [tile("rad-box"), tile("ven-box", null), tile("ogn-box", "https://x.test/o", null), tile("unl-box"), tile("sfd-box")],
  });
  assert.equal(t.hero.tcg?.key, "rad-case", "eBay holds no case here, so TCGplayer shows it (owner, 2026-12-31: cases first)");
  assert.equal(t.hero.ebay?.key, "rad-box", "never the same product in both");
  assert.equal(t.browse.tcg.length, BROWSE_MAX);
  assert.ok(!t.browse.tcg.some((p) => p.key === "rad-case"));
  assert.deepEqual(t.browse.ebay.map((p) => p.key), ["rad-box", "unl-box", "sfd-box"], "a bare eBay search takes no place");
});

test("a shop with nothing to show is not drawn", () => {
  const t = homeAdTiles({ tcg: [tile("a-box"), tile("b-box"), tile("c-box")], ebay: [tile("a-box", null)] });
  assert.equal(t.hero.ebay, null);
  assert.deepEqual(t.browse.ebay, []);
  assert.equal(t.browse.tcg.length, 3);
});

test("tagged, labelled, browser only, TCGplayer in US$, never Amazon", () => {
  assert.match(src, /surface=\{where === "hero" \? "home_hero_ad" : "home_browse_ads"\}/);
  assert.match(src, /`tcg_\$\{where\}`/);
  assert.match(src, /"tcg" \? adPriceUsd/);
  assert.equal(kit.split('className="ha-ad">Ad<').length, 3, "both places say Ad");
  assert.match(src, /useEffect\(/);
  assert.doesNotMatch(src.replace(/\/\/.*$/gm, ""), /amazon|<a /i);
  const outbound = readFileSync("src/components/OutboundLink.tsx", "utf8");
  assert.match(outbound, /\| "home_hero_ad"/);
  assert.match(outbound, /\| "home_browse_ads"/);
});

test("both places keep their height before anything loads", () => {
  const css = readFileSync("src/components/home-ads.css", "utf8");
  assert.match(css, /\.ha-browse \{[^}]*height: 15rem/);
  assert.match(css, /\.ha-hero \{ display: grid;[^}]*height: 3\.75rem/);
  assert.match(src, /if \(!tiles\) return <div className="ha-browse" \/>;/);
});

test("eBay leads with a case when it holds one, and US$600+ cases lead the row", () => {
  const c = (key: string, cents: number) => tile(key, `https://x.test/${key}`, cents);
  const t = homeAdTiles({ tcg: [c("a-case", 90000), c("a-box", 12000), c("b-box", 12000), c("c-box", 12000)], ebay: [c("b-case", 40000), c("c-case", 70000), c("a-box", 12000)] });
  assert.equal(t.hero.ebay?.key, "c-case");
  assert.equal(t.hero.tcg?.key, "a-box");
  assert.equal(t.browse.tcg[0]!.key, "a-case");
});
