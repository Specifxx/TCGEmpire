import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildPriceFile, priceFileFrom } from "../src/lib/price-file";
import { STORE_CARDS_BASIS } from "../src/lib/store-history";

const card = (id: string, slug: string | null, name: string) => ({ id, slug, name, setCode: "OGN", setName: "Origins", collectorNumber: "001/298" });

test("prices.json: each card's store price per market, in the sister sites' shape", () => {
  const f = priceFileFrom(
    { day: "2026-12-28", basis: STORE_CARDS_BASIS, prices: { a: { AU: [150, 3], US: [90, 5] }, gone: { AU: [5, 1] } } },
    [card("a", "jinx-ogn-001-298", "Jinx"), card("b", "vi-ogn-001-298", "Vi")],
    new Date("2026-12-28T00:00:00Z"),
  );
  assert.equal(f.products.length, 1, "a card with no store price is left out, and so is a price with no card");
  assert.deepEqual(f.products[0], {
    id: "jinx-ogn-001-298",
    kind: "card",
    name: "Jinx",
    set: "Origins",
    number: "OGN 001/298",
    prices: {
      AU: { cents: 150, url: "https://riftcompare.com/card/jinx-ogn-001-298" },
      US: { cents: 90, url: "https://riftcompare.com/card/jinx-ogn-001-298" },
    },
  });
  assert.equal(f.pricesOn, "2026-12-28");
  assert.equal(f.currency.AU, "AUD");
  assert.match(f.licence, /visible link to https:\/\/riftcompare\.com/);
});

test("prices.json: the committed data fills it, Australia included", () => {
  const f = buildPriceFile();
  assert.ok(f.products.length > 1000, `${f.products.length} cards`);
  assert.ok(f.products.filter((p) => p.prices.AU).length > 1000);
  assert.equal(new Set(f.products.map((p) => p.id)).size, f.products.length, "ids are unique");
});

test("prices.json: a static file from the store-only series, open to every origin", () => {
  const route = fs.readFileSync("src/app/prices.json/route.ts", "utf8");
  assert.match(route, /export const dynamic = "force-static";/);
  assert.match(route, /Access-Control-Allow-Origin/);
  const lib = fs.readFileSync("src/lib/price-file.ts", "utf8");
  assert.match(lib, /STORE_CARDS_SUBDIR/);
  assert.doesNotMatch(lib, /from "\.\/(?:db|public-api|price-history)"/, "never the mixed series or the database");
});
