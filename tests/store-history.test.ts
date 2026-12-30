import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NOT_A_STORE, storeCardPrices, storeSealedPrices, writeStoreDay, readStoreSeries } from "../src/lib/store-history";

test("store history: marketplaces and reference rows never count as a store", () => {
  for (const id of ["tcgplayer", "tcgplayer_au", "tcgplayer_market", "ebay", "ebay_us", "cardmarket_eu", "cardtrader", "amazon", "fetchtcg"]) {
    assert.ok(NOT_A_STORE.test(id), id);
  }
  for (const id of ["flukeandbox", "cardhub", "thetcggroup", "manamarket", "miniaturemarket", "goattcg"]) assert.ok(!NOT_A_STORE.test(id), id);
});

test("store history: cards keep the cheapest in-stock store price per market, with the store count", () => {
  const p = storeCardPrices([
    [
      "c1",
      [
        { retailer: "tcgplayer", priceCents: 100, inStock: true, country: "US", currency: "USD" },
        { retailer: "shopa", priceCents: 500, inStock: true, country: "US", currency: "USD" },
        { retailer: "shopb", priceCents: 400, inStock: true, country: "US", currency: "USD" },
        { retailer: "shopc", priceCents: 300, inStock: false, country: "US", currency: "USD" },
        { retailer: "shopd", priceCents: 900, inStock: true, country: "AU", currency: "AUD" },
        { retailer: "shope", priceCents: 200, inStock: true, country: "AU", currency: "USD" }, // wrong currency
        { retailer: "shopf", priceCents: 150, inStock: true, country: "UK", currency: "GBP", derived: true },
      ],
    ],
    ["c2", [{ retailer: "ebay_us", priceCents: 50, inStock: true, country: "US", currency: "USD" }]],
  ]);
  assert.deepEqual(p, { c1: { AU: [900, 1], US: [400, 2] } });
});

test("store history: sealed drops marketplaces and rows under the type's price floor", () => {
  const p = storeSealedPrices([
    { groupKey: "OGN|Booster Box", productType: "Booster Box", retailer: "shopa", priceCents: 12000, inStock: true, country: "US" },
    { groupKey: "OGN|Booster Box", productType: "Booster Box", retailer: "shopa", priceCents: 11000, inStock: true, country: "US" },
    { groupKey: "OGN|Booster Box", productType: "Booster Box", retailer: "ebay_us", priceCents: 9000, inStock: true, country: "US" },
    { groupKey: "OGN|Booster Box", productType: "Booster Box", retailer: "shopb", priceCents: 1, inStock: true, country: "US" },
  ]);
  assert.deepEqual(p, { "OGN|Booster Box": { US: [11000, 1] } });
});

test("store history: a day file round-trips and is valid JSON", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sh-"));
  assert.equal(writeStoreDay("store-cards", "2026-12-17", "b", {}, root), null);
  writeStoreDay("store-cards", "2026-12-17", "b", { a: { US: [1, 1] }, b: { AU: [2, 3] } }, root);
  writeStoreDay("store-cards", "2026-12-16", "b", { a: { US: [5, 1] } }, root);
  const s = readStoreSeries("store-cards", root);
  assert.deepEqual(s.map((d) => d.day), ["2026-12-16", "2026-12-17"]);
  assert.deepEqual(s[1].prices.b, { AU: [2, 3] });
});

test("store history: kept out of every function bundle until a page reads it", () => {
  const cfg = fs.readFileSync("next.config.js", "utf8");
  assert.match(cfg, /"\.\/data\/price-history\/store-cards\/\*\*"/);
  // The sealed one is bundled since 2026-12-30: the members' sealed chart reads it (tests/price-chart-free-window.test.ts).
  const wf = fs.readFileSync(".github/workflows/refresh-prices.yml", "utf8");
  assert.match(wf, /record-store-history\.ts/);
});
