import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adPriceFromUsd, convertUsdCents } from "../src/lib/fx";
import { railTiles } from "../src/components/PhoneDockAds";

// Owner, 2026-12-10: TCGplayer ad tiles show the visitor's own currency, converted from TCGplayer's US$ and marked "≈".
test("a US visitor sees TCGplayer's own US$ price, unmarked", () => {
  assert.equal(adPriceFromUsd(12345, "USD"), "US$123.45");
});

test("elsewhere the price is converted and marked ≈", () => {
  for (const cur of ["AUD", "GBP", "CAD", "EUR", "SGD"]) {
    const s = adPriceFromUsd(10000, cur);
    assert.ok(s.startsWith("≈"), `${cur}: ${s}`);
    assert.ok(!s.includes("US$"), `${cur}: ${s}`);
    assert.ok(s.includes((convertUsdCents(10000, cur) / 100).toFixed(2)), `${cur}: ${s}`);
  }
});

test("rail, inline and phone TCGplayer tiles follow the country; the click keeps the US$ cents", () => {
  const data = { set: "x", ebay: [], tcg: [{ cardId: "a", name: "Box", imageUrl: "i", priceCents: 10000, url: "https://www.tcgplayer.com/product/1", market: false }] };
  const us = railTiles(data, "US", "gutter").tcg[0];
  const au = railTiles(data, "AU", "gutter").tcg[0];
  assert.equal(us.price, "US$100.00");
  assert.ok(au.price.startsWith("≈") && au.price.includes((convertUsdCents(10000, "AUD") / 100).toFixed(2)));
  assert.equal(au.cents, 10000);
});

test("no TCGplayer ad says its prices are in US$ any more", () => {
  for (const f of ["src/components/InlineAds.tsx", "src/components/TcgplayerPicksLive.tsx", "src/components/GutterAds.tsx", "src/components/PhoneDockAds.tsx"]) {
    const s = readFileSync(f, "utf8");
    assert.ok(!/prices in US\$|Prices in US\$|· US\$"/.test(s), f);
  }
});
