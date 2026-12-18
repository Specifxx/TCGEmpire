import { test } from "node:test";
import assert from "node:assert/strict";
import { ebaySealedTiles, orderSealed, sealedTier, tcgSealedTiles, type TakeoverSealedGroup } from "../src/lib/takeover-sealed";

const g = (groupKey: string, productType: string, listings: TakeoverSealedGroup["listings"] = [], storeCount = 3): TakeoverSealedGroup => ({
  groupKey, name: groupKey, productType, setCode: null, imageUrl: "https://img/x.jpg", storeCount, listings,
});
const tcg = (c: number) => ({ retailer: "tcgplayer", priceCents: c, url: "https://www.tcgplayer.com/product/1", inStock: true });
const ebay = (c: number) => ({ retailer: "ebay", priceCents: c, url: "https://www.ebay.com.au/itm/1", inStock: true });

test("takeover tiles: cases first, then boxes, then bundles (owner, 2026-12-18)", () => {
  assert.equal(sealedTier("Booster Case"), 0);
  assert.equal(sealedTier("Bundle Case"), 0);
  assert.equal(sealedTier("Booster Box"), 1);
  assert.equal(sealedTier("Showdown Decks Display"), 1);
  assert.equal(sealedTier("Bundle"), 2);
  assert.equal(sealedTier("Booster Pack"), 3);
  assert.equal(sealedTier("Bulk Runes Case"), 3, "runes are not a booster case");
  const order = orderSealed([g("OGN|Booster Pack", "Booster Pack"), g("OGN|Bundle", "Bundle"), g("OGN|Booster Box", "Booster Box"), g("SFD|Booster Box", "Booster Box"), g("OGN|Booster Case", "Booster Case")], null, 12);
  assert.deepEqual(order.map((x) => x.productType), ["Booster Case", "Booster Box", "Booster Box", "Bundle"], "packs left out once 4 boxes, cases and bundles exist");
});

test("takeover tiles: packs fill only up to the kit's minimum of four", () => {
  const order = orderSealed([g("A|Booster Pack", "Booster Pack"), g("A|Booster Box", "Booster Box"), g("A|Champion Deck", "Champion Deck")], null, 12);
  assert.equal(order[0].productType, "Booster Box");
  assert.equal(order.length, 3);
});

test("takeover tiles: TCGplayer needs its own listing; eBay falls back to a search, never a card", () => {
  const groups = [g("OGN|Booster Case", "Booster Case", [tcg(60000), ebay(70000)]), g("OGN|Booster Box", "Booster Box", [])];
  const t = tcgSealedTiles(groups, null, 12);
  assert.deepEqual(t.map((x) => x.key), ["ogn-booster-case"]);
  const e = ebaySealedTiles(groups, null, 12);
  assert.equal(e[0].url, "https://www.ebay.com.au/itm/1");
  assert.equal(e[0].priceCents, 70000);
  assert.equal(e[1].url, null);
  assert.equal(e[1].priceCents, null);
});
