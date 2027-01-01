import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// The phone TCGplayer strip (owner, 2026-12-08): under the rails' width, the in-page mounts show sealed TCGplayer picks, most popular first.
const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const code = (p: string) => readFileSync(join(ROOT, p), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const pick = (i: number) => ({ cardId: `t${i}`, name: `Tcg ${i}`, url: `https://www.tcgplayer.com/product/${i}`, imageUrl: `https://img/${i}.jpg`, priceCents: 200 * i });

test("the strip keeps the picks' order (most popular first), up to eight, tagged tcg_phone, and none under two", async () => {
  const { phoneTcgTiles, PHONE_TCG_MAX } = await import("../src/components/InlineAds");
  const tiles = phoneTcgTiles({ set: "", ebay: [], tcg: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(pick) } as never, "US");
  assert.equal(tiles.length, PHONE_TCG_MAX);
  assert.deepEqual(tiles.map((t) => t.cardId), ["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8"]);
  assert.match(tiles[0].href, /tcg_phone/);
  assert.deepEqual(phoneTcgTiles({ set: "", ebay: [], tcg: [pick(1)] } as never, "US"), []);
});

test("it shows only where the rails do not, is TCGplayer only, labelled, sponsored and never floats", async () => {
  const { PHONE_TCG_UNTIL, PHONE_TCG_ON } = await import("../src/components/InlineAds");
  const { GUTTER_MIN } = await import("../src/components/GutterAds");
  assert.equal(PHONE_TCG_ON, true);
  assert.equal(PHONE_TCG_UNTIL, GUTTER_MIN, "the strip hands over to the rails at exactly their width");
  const s = code("src/components/InlineAds.tsx");
  const strip = s.slice(s.indexOf("function PhoneTcgAds"), s.indexOf("type StripTile"));
  assert.match(strip, /phoneTcgHide\(\)/);
  assert.match(strip, /load\(setCode\)/, "the page's own set leads its sealed picks");
  assert.match(strip, />Ad<\/span>/);
  assert.match(strip, /surface="phone_tcg_ads"/);
  assert.match(strip, /height: PHONE_TCG_H/, "height reserved (CLS 0)");
  assert.doesNotMatch(strip, /amazon|ebay|\bfixed\b|sticky/i);
  assert.match(s, /if \(!INLINE_ADS_ON\) return PHONE_TCG_ON \? <PhoneTcgAds/);
});

// 30 Dec 2026 (owner: "Why are the TCGPlayer ads listings at the bottom of every page. They should be higher up or on the sides").
test("the listings lead the page: one strip under the title at every width, no side rails", async () => {
  const { PHONE_TOP_ON, phoneTcgHide } = await import("../src/components/InlineAds");
  const { GUTTER_ADS_ON } = await import("../src/lib/gutter-switch");
  assert.equal(GUTTER_ADS_ON, false, "no side rails (owner, 2027-01-01: \"if not we can get rid of them\")");
  assert.equal(PHONE_TOP_ON, true);
  assert.equal(phoneTcgHide(), "", "so the strip shows at every width");
  const s = code("src/components/InlineAds.tsx");
  const top = s.slice(s.indexOf("function PhoneTopStrip"));
  assert.match(top, />Ad<\/span>/);
  assert.match(top, /height: PHONE_TOP_H/, "height reserved (CLS 0)");
  assert.match(top, /phone-top-/, "its clicks read on their own");
  assert.doesNotMatch(top, /amazon|\bfixed\b|sticky/i);
  assert.match(s, /at === "top" \? !TOP_DRAWS : at === "bottom" && TOP_DRAWS/, "never two on a page");
});

test("the strip sits under the page's title, never above it (owner, 2026-12-21: no banner above the title)", () => {
  for (const f of ["src/app/sets/[set]/page.tsx", "src/app/legacy-preorders/page.tsx", "src/app/release-dates/page.tsx"]) {
    const s = code(f);
    assert.ok(s.search(/<InlineAds at="top"/) > s.indexOf("<h1") && s.includes("<h1"), f);
  }
  assert.match(code("src/components/browse/BrowseView.tsx"), /<InlineAds [^>]*at="top"/);
  assert.match(code("src/components/HubIntro.tsx"), /<InlineAds at="top"/, "every hub page with an intro");
  assert.doesNotMatch(code("src/app/layout.tsx"), /at="top"/);
  assert.match(code("src/components/InlineAdsZone.tsx"), /lead \? "bottom"/, "no second one below the content");
});

test("a home page's rails start under its hero and shop ads", () => {
  assert.match(code("src/components/GutterAds.tsx"), /useRailTop/);
  assert.match(code("src/lib/use-rail-top.ts"), /\.ha-hero, \.ha-browse/);
});

test("card and sealed pages place it after their prices and before the reading matter, their own set first", () => {
  const after = (f: string, before: string, next: string) => {
    const s = code(f);
    const at = s.search(/<InlineAds [^>]*setCode=/);
    assert.ok(at > s.indexOf(before) && at < s.indexOf(next) && s.indexOf(before) > -1, `${f}: between ${before} and ${next}`);
  };
  after("src/app/card/[id]/page.tsx", "<PriceHistoryChart", 'id="about-card"');
  after("src/app/sealed/[slug]/page.tsx", "<SealedProductView", 'aria-labelledby="sealed-faq"');
});
