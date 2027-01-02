import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lookedLinks } from "../src/lib/last-looked";

// Owner, 2026-12-30: "Why are we sending triple the buy clicks to TCGPlayer than eBay can we fix that pls - get more eBay ads more attention".
const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const before = (s: string, a: string, b: string) => assert.ok(s.includes(a) && s.includes(b) && s.indexOf(a) < s.indexOf(b), `${a} comes before ${b}`);

test("every eBay tile in the quick view and on the product page has a solid green button (owner, 2027-01-02)", () => {
  assert.match(read("src/components/QuickAds.tsx"), /checkButtonLabel\("ebay"\)/);
});

test("TCGplayer comes first in the home page's ads and in the last looked at bar", () => {
  const home = read("src/components/HomeAdsKit.tsx");
  before(home, '["tcg", tcg]', '["ebay", ebay]');
  before(home, '<Case shop="tcg"', '<Case shop="ebay"');
  const link = { href: "x", price: "$1" };
  assert.deepEqual(lookedLinks({ key: "k", name: "n", image: "i", page: "/", ebay: link, tcgplayer: link }).map((l) => l.shop), ["tcgplayer", "ebay"]);
});

test("TCGplayer's row no longer glows for half the visitors (tg1 ended)", () => {
  assert.match(read("src/lib/tcg-glow-boot.ts"), /TG1_END = "2026-12-30/);
});

test("side rails: eBay on the left with a solid button, TCGplayer on the right; the strip under the title takes turns, TCGplayer first", async () => {
  const rails = read("src/components/GutterAds.tsx");
  before(rails, '<Rail side="left" shop={full ? "eBay" : "TCGplayer"}', '<Rail side="right" shop="TCGplayer"');
  assert.match(rails, /"ebay_gutter"/);
  assert.match(rails, /View deal/);
  const { topStripTiles } = await import("../src/components/InlineAds");
  const tcg = [1, 2, 3].map((n) => ({ cardId: `t${n}`, url: `https://www.tcgplayer.com/product/${n}`, imageUrl: "https://x/i.jpg", name: `Box ${n}`, priceCents: 1000 }));
  const ebay = [1, 2].map((n) => ({ cardId: `e${n}`, url: `https://www.ebay.com/itm/11111111111${n}`, imageUrl: "https://i.ebayimg.com/images/g/a/s-l225.jpg", cardName: `Card ${n}`, priceCents: 900, currency: "USD", country: "US" }));
  assert.deepEqual(topStripTiles({ set: "", ebay, tcg } as never, "US").map((t) => t.shop), ["TCGplayer", "eBay", "TCGplayer", "eBay", "TCGplayer"]);
  assert.deepEqual(topStripTiles({ set: "", ebay: [], tcg } as never, "US").map((t) => t.shop), ["TCGplayer", "TCGplayer", "TCGplayer"], "no eBay listings: TCGplayer alone, as before");
});

test("a set with no eBay listings yet is topped up from other sets, so eBay keeps its side; the page's own listings stay", async () => {
  const { topUpEbay, ebayWithTopUp, ebaySetOrder, ebayShort, EBAY_FULL, EBAY_SETS_MAX } = await import("../src/lib/ebay-top-up");
  assert.match(read("src/components/GutterAds.tsx"), new RegExp(`PER_SIDE = ${EBAY_FULL};`));
  assert.match(read("src/app/api/mini-picks/route.ts"), /ebayWithTopUp\(ebaySetOrder\(code, defaultPicksSet\(\)\)/);
  const L = (cardId: string, country = "US", imageUrl: string | null = "https://i.ebayimg.com/i.jpg") => ({ cardId, country, cardName: cardId, priceCents: 900, shippingCents: 0, currency: "USD", url: "https://www.ebay.com/itm/1", imageUrl, title: cardId });
  const many = [1, 2, 3, 4, 5, 6, 7].map((n) => L(`r${n}`));
  const ids = (rows: { cardId: string }[]) => rows.map((r) => r.cardId);
  assert.deepEqual(ids(topUpEbay([], many)), ["r1", "r2", "r3", "r4", "r5"], "none of its own: a full side of others");
  assert.deepEqual(ids(topUpEbay([L("own1"), L("own2")], many)), ["own1", "own2", "r1", "r2", "r3"], "its own first, only the gap filled");
  assert.deepEqual(ids(topUpEbay(many, [L("x")])), ids(many), "a full set is left alone");
  assert.deepEqual(ids(topUpEbay([], [L("au", "AU"), L("nopic", "US", null)])), ["au"], "each market by itself, never a tile without a photo");
  const asked: string[] = [];
  const got = await ebayWithTopUp(["LEG", "RAD", "VEN"], async (c) => {
    asked.push(c);
    if (c === "RAD") throw new Error("a failed read never empties the ads");
    return c === "VEN" ? ["US", "AU", "UK", "SG", "CA", "EU"].flatMap((m) => many.map((l) => ({ ...l, country: m }))) : [];
  });
  assert.deepEqual(asked, ["LEG", "RAD", "VEN"]);
  assert.equal(ebayShort(got), false);
  const order = ebaySetOrder("LEG", "RAD", new Date("2026-12-30T00:00:00Z"));
  assert.deepEqual(order.slice(0, 2), ["LEG", "RAD"]);
  assert.ok(order.length <= EBAY_SETS_MAX && new Set(order).size === order.length);
});
