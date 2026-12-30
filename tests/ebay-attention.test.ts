import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mixStores } from "../src/lib/suggest-panel";

// Owner, 2026-12-30: "Why are we sending triple the buy clicks to TCGPlayer than eBay can we fix that pls - get more eBay ads more attention".
const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const before = (s: string, a: string, b: string) => assert.ok(s.includes(a) && s.includes(b) && s.indexOf(a) < s.indexOf(b), `${a} comes before ${b}`);

test("every eBay tile in the quick view and on the product page has a solid View on eBay button", () => {
  assert.match(read("src/components/QuickAds.tsx"), /bg-\[#0064d2\][\s\S]*View on eBay/);
});

test("eBay comes first in the home page's ads and in Suggested for you, and the two take turns", () => {
  const home = read("src/components/HomeAdsKit.tsx");
  before(home, '["ebay", ebay]', '["tcg", tcg]');
  before(home, '<Case shop="ebay"', '<Case shop="tcg"');
  assert.deepEqual(mixStores([{ key: "t" }, { key: "t2" }], [{ key: "e" }]).map((x) => x.store), ["ebay", "tcgplayer", "tcgplayer"]);
});

test("TCGplayer's row no longer glows for half the visitors (tg1 ended)", () => {
  assert.match(read("src/lib/tcg-glow-boot.ts"), /TG1_END = "2026-12-30/);
});

test("side rails: eBay on the left with a solid button, TCGplayer on the right; the strip under the title takes turns, eBay first", async () => {
  const rails = read("src/components/GutterAds.tsx");
  before(rails, '<Rail side="left" shop={full ? "eBay" : "TCGplayer"}', '<Rail side="right" shop="TCGplayer"');
  assert.match(rails, /"ebay_gutter"/);
  assert.match(rails, /View on eBay/);
  const { topStripTiles } = await import("../src/components/InlineAds");
  const tcg = [1, 2, 3].map((n) => ({ cardId: `t${n}`, url: `https://www.tcgplayer.com/product/${n}`, imageUrl: "https://x/i.jpg", name: `Box ${n}`, priceCents: 1000 }));
  const ebay = [1, 2].map((n) => ({ cardId: `e${n}`, url: `https://www.ebay.com/itm/11111111111${n}`, imageUrl: "https://i.ebayimg.com/images/g/a/s-l225.jpg", cardName: `Card ${n}`, priceCents: 900, currency: "USD", country: "US" }));
  assert.deepEqual(topStripTiles({ set: "", ebay, tcg } as never, "US").map((t) => t.shop), ["eBay", "TCGplayer", "eBay", "TCGplayer", "TCGplayer"]);
  assert.deepEqual(topStripTiles({ set: "", ebay: [], tcg } as never, "US").map((t) => t.shop), ["TCGplayer", "TCGplayer", "TCGplayer"], "no eBay listings: TCGplayer alone, as before");
});
