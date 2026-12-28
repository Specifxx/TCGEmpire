import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BROWSE_MAX, homeAdTiles } from "../src/lib/home-ads";
import type { SealedTile } from "../src/lib/takeover-sealed";

const tile = (key: string, url: string | null = `https://x.test/${key}`, priceCents: number | null = 9999): SealedTile => ({ key, name: key, imageUrl: "https://x.test/a_in_1000x1000.jpg", url, priceCents });
const src = readFileSync("src/components/HomeAds.tsx", "utf8");
const kit = readFileSync("src/components/HomeAdsKit.tsx", "utf8");

test("the home ads show only real listings with a price, boxes before cases", () => {
  const t = homeAdTiles({
    tcg: [tile("rad-case"), tile("rad-box"), tile("ven-box"), tile("ogn-box"), tile("unl-box"), tile("sfd-box"), tile("ogs-box"), tile("rad-bundle")],
    ebay: [tile("rad-box"), tile("ven-box", null), tile("ogn-box", "https://x.test/o", null), tile("unl-box"), tile("sfd-box")],
  });
  assert.equal(t.hero.tcg?.key, "rad-box");
  assert.equal(t.hero.ebay?.key, "unl-box", "never the same product in both cases");
  assert.equal(t.browse.tcg.length, BROWSE_MAX);
  assert.ok(!t.browse.tcg.some((p) => p.key === "rad-box" || p.key === "rad-case"));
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
