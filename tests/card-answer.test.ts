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

test("names the cheapest STORE, the place and the day; eBay and Amazon never", () => {
  const v = computeMarket([row("ebay_us", "eBay", 900), row("amazon_us", "Amazon", 950), row("storea", "Store A", 1200), row("storeb", "Store B", 1500)], "US");
  const s = cardAnswer(v, { name: "Jinx, Rebel (OGN 1)", place: "the United States" })!;
  assert.match(s, /^Cheapest in-stock price for Jinx, Rebel \(OGN 1\) in the United States \(checked 16 Dec 2026\): US\$12\.00 at Store A\. 2 stores we track have it in stock\.$/);
  assert.doesNotMatch(s, /eBay|Amazon/);
});

test("sold out: the last store price, labelled as last seen; eBay-only or nothing: no sentence", () => {
  const v = computeMarket([row("ebay_us", "eBay", 900), row("storea", "Store A", 1200, false)], "US");
  assert.match(cardAnswer(v, { name: "X", place: "the United States" })!, /No store we track has X in stock.*US\$12\.00 at Store A on 16 Dec 2026/);
  assert.equal(cardAnswer(computeMarket([row("ebay_us", "eBay", 900)], "US"), { name: "X", place: "p" }), null);
  assert.equal(cardAnswer(computeMarket([], "US"), { name: "X", place: "p" }), null);
});

test("the card page renders it in the server HTML under the h1", () => {
  const src = readFileSync("src/app/card/[id]/page.tsx", "utf8");
  assert.match(src, /cardAnswer\(baseline,/);
  assert.ok(src.indexOf("data-answer") > src.indexOf("<h1"), "answer line sits under the h1");
});
