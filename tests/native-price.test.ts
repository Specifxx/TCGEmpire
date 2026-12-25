import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AD_USD_NOTE, adPriceUsd, convertUsdCents } from "../src/lib/fx";
import { nativeUsdCents, nativeUsdShip } from "../src/lib/native-price";
import { railTiles } from "../src/components/PhoneDockAds";

// Owner, 2026-12-25: "you can only buy it in USD and it ships to Australia. We should keep the USD there. Like we should indicate it
// like in the native currency." TCGplayer charges US$ everywhere. This replaces the 2026-12-10 rule (converted, marked ≈).
const row = (o: Partial<{ retailer: string; country: string; priceCents: number; isFoil: boolean }> = {}) => ({ retailer: "tcgplayer", country: "US", priceCents: 1234, isFoil: false, ...o });

test("TCGplayer's ad price is US$ in every market, and the click keeps the same cents", () => {
  assert.equal(adPriceUsd(12345), "US$123.45");
  const data = { set: "x", ebay: [], tcg: [{ cardId: "a", name: "Box", imageUrl: "i", priceCents: 10000, url: "https://www.tcgplayer.com/product/1", market: false }] };
  for (const c of ["US", "AU", "UK", "CA", "EU", "SG"]) {
    const t = railTiles(data, c, "gutter").tcg[0];
    assert.equal(t.price, "US$100.00", c);
    assert.equal(t.cents, 10000);
  }
  assert.match(AD_USD_NOTE, /US\$/);
});

test("a converted row gives back TCGplayer's own US$ price from the card's US row", () => {
  for (const [country, cur, retailer] of [["UK", "GBP", "tcgplayer_uk"], ["EU", "EUR", "tcgplayer_eu"], ["CA", "CAD", "tcgplayer_ca"], ["SG", "SGD", "tcgplayer_sg"]] as const) {
    for (const usd of [7, 1234, 98765]) {
      const p = row({ retailer, country, priceCents: convertUsdCents(usd, cur) });
      assert.equal(nativeUsdCents(p, [p, row({ priceCents: usd })]), usd, `${country} ${usd}`);
    }
  }
});

test("the foil's US row never prices the standard copy", () => {
  const p = row({ retailer: "tcgplayer_uk", country: "UK", priceCents: 79 });
  const foil = row({ priceCents: 101, isFoil: true }); // US$1.01 converts to the wrong printing's figure
  assert.notEqual(nativeUsdCents(p, [foil]), 101);
});

test("with no US row the price is worked back only when one US$ figure fits", () => {
  for (let usd = 1; usd < 3000; usd += 7) {
    assert.equal(nativeUsdCents(row({ retailer: "tcgplayer_ca", country: "CA", priceCents: convertUsdCents(usd, "CAD") }), []), usd);
    const uk = nativeUsdCents(row({ retailer: "tcgplayer_uk", country: "UK", priceCents: convertUsdCents(usd, "GBP") }), []);
    assert.ok(uk === usd || uk === null, `never a guess: ${usd} -> ${uk}`);
  }
});

test("a local shop, eBay and TCGplayer's own US row are left alone", () => {
  assert.equal(nativeUsdCents(row({ retailer: "ebay_uk", country: "UK" }), []), null);
  assert.equal(nativeUsdCents(row({ retailer: "somestore", country: "AU" }), []), null);
  assert.equal(nativeUsdCents(row(), [row()]), null);
});

test("postage: free stays free, unknown stays unknown, the rest is US$", () => {
  const p = row({ retailer: "tcgplayer_ca", country: "CA", priceCents: convertUsdCents(1000, "CAD") });
  assert.equal(nativeUsdShip(p, 0), 0);
  assert.equal(nativeUsdShip(p, null), null);
  assert.equal(nativeUsdShip(p, convertUsdCents(131, "CAD")), 131);
});

test("no surface converts TCGplayer's price for display any more", () => {
  for (const f of ["TcgMarketPrice", "CardMarketSection", "QuickView", "InlineAds", "GutterAds", "PhoneDockAds"]) {
    assert.ok(!readFileSync(`src/components/${f}.tsx`, "utf8").includes("convertUsdCents"), f);
  }
});
