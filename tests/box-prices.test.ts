import test from "node:test";
import assert from "node:assert/strict";
import { boxPrices } from "../src/lib/box-prices";
import { boxWidget } from "../src/lib/box-widget";

const now = Date.parse("2026-12-21T12:00:00Z");
const row = (retailer: string, priceCents: number) => ({
  retailer, priceCents, retailerName: retailer, url: "https://merchant.example", inStock: true, lastSeen: new Date(now).toISOString(),
});
const box = { productType: "Booster Box", setCode: "OGN", groupKey: "OGN|Booster Box", name: "Origins Booster Box",
  listings: [row("a", 400), row("a", 100), row("b", 200), row("c", 300)] };

test("lowest price per store, median for three or more, even sample averages middle pair", () => {
  assert.deepEqual(boxPrices([box], now), [{name: box.name, path: "/sealed/ogn-booster-box", count: 3, median: 200, low: 100}]);
  assert.equal(boxPrices([{...box, listings: [...box.listings, row("d", 401)]}], now)[0].median, 250);
  assert.equal(boxPrices([{...box, listings: [row("a", 9)]}], now)[0].median, null);
});
test("rejects cases, ungrouped products and unavailable or invalid prices", () => {
  const bad = [row("b", 0), row("a", -1), {...row("c", 10), inStock: false},
    ...["", "2026-12-16", "2027-01-02"].map(lastSeen => ({...row("d", 5), lastSeen}))];
  assert.deepEqual(boxPrices([{...box, listings: bad}, {...box, productType: "Case"}, {...box, setCode: null}], now), []);
});
test("eBay, TCGplayer, Cardmarket and Amazon rows are never a store or the lowest price", () => {
  const listings = [row("ebay_uk", 50), row("ebay", 60), row("tcgplayer", 70), row("cardmarket", 80), row("amazon_us", 90), ...box.listings];
  assert.deepEqual(boxPrices([{...box, listings}], now), [{name: box.name, path: "/sealed/ogn-booster-box", count: 3, median: 200, low: 100}]);
});
test("widget escapes names and links only to comparison pages with campaign attribution", () => {
  const html = boxWidget(boxPrices([{...box, name: "<script> & A"}], now), "AU");
  assert.match(html, /&lt;script&gt; &amp; A/);
  assert.match(html, /AUD/);
  assert.match(html, /riftcompare.com\/sealed\/ogn-booster-box\?utm_source=embed&amp;utm_medium=widget/);
  assert.doesNotMatch(html, /merchant.example|<script>/);
  assert.match(boxWidget([], "US"), /No recent in-stock prices/);
});
test("lowest three sets only, with distinct destinations", () => {
  const groups = [9, 5, 8, 6].map(n => ({...box, setCode: String(n), groupKey: n+"|Booster Box", listings:[row("a", n)]}));
  const html = boxWidget(boxPrices(groups, now), "SG");
  assert.ok(html.indexOf("/5-booster-box") < html.indexOf("/6-booster-box"));
  assert.match(html, /8-booster-box/);
  assert.doesNotMatch(html, /9-booster-box/);
});
