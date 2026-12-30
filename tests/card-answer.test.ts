// Card pages answer in one sentence under the h1 (2026-12-16, DECISIONS.md "Card pages answer in one sentence"):
// store rows only, never eBay or Amazon, the day the price was read, nothing when no store lists the card.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cardAnswer } from "../src/lib/card-answer";
import { computeMarket, type MarketRow } from "../src/lib/market-rows";

const row = (retailer: string, retailerName: string, priceCents: number, inStock = true): MarketRow => ({
  id: retailer, country: "US", retailer, retailerName, priceCents, ship: null, condition: "NM", isFoil: false, inStock,
  lastSeen: "2026-12-16T03:00:00.000Z", buyHref: "https://example.com", policyUrl: null,
});

test("gives the lowest store price without naming a store, the place and the day; eBay and Amazon never", () => {
  const v = computeMarket([row("ebay_us", "eBay", 900), row("amazon_us", "Amazon", 950), row("storea", "Store A", 1200), row("storeb", "Store B", 1500)], "US");
  const s = cardAnswer(v, { name: "Jinx, Rebel (OGN 1)" })!;
  assert.match(s, /^As of 16 Dec 2026: US\$12\.00 is the lowest in-stock price in US stores for Jinx, Rebel \(OGN 1\)\. 2 stores we track have it in stock\.$/);
  assert.doesNotMatch(s, /eBay|Amazon/);
});

test("the price and the day come before the name, so a long name never pushes them out of the first 200 characters", () => {
  const name = "Illaoi, Prophet of the Great Kraken (Showcase, Overnumbered) (VEN 182/166)";
  const above = `${name} Overnumbered printing · Vendetta (VEN) · 182/166 Watch price Share `;
  for (const inStock of [true, false]) {
    const s = cardAnswer(computeMarket([row("storea", "A Store With Quite a Long Name", 8999, inStock)], "US"), { name })!;
    assert.match(`${above}${s}`.slice(0, 200), /US\$89\.99.*2026|2026.*US\$89\.99/, s);
  }
});

test("sold out: the last store price, labelled as last seen; eBay-only or nothing: no sentence", () => {
  const v = computeMarket([row("ebay_us", "eBay", 900), row("storea", "Store A", 1200, false)], "US");
  assert.equal(cardAnswer(v, { name: "X" }), "US$12.00 at Store A on 16 Dec 2026 was the last US store price we saw for X. No US store we track has it in stock right now.");
  assert.equal(cardAnswer(computeMarket([row("ebay_us", "eBay", 900)], "US"), { name: "X" }), null);
  assert.equal(cardAnswer(computeMarket([], "US"), { name: "X" }), null);
});

test("the card page renders it in the server HTML under the h1", () => {
  const src = readFileSync("src/app/card/[id]/page.tsx", "utf8");
  assert.match(src, /cardAnswer\(baseline,/);
  assert.ok(src.indexOf("data-answer") > src.indexOf("<h1"), "answer line sits under the h1");
});
