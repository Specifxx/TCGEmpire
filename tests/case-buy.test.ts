import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { caseBuyFor } from "../src/lib/case-buy";

// "Buy the case" (owner, 2026-12-31) above a box's price rows, on its page and in its quick view.
const NOW = Date.parse("2026-12-31T00:00:00Z");
const row = (retailer: string, priceCents: number, h = 1, inStock = true) => ({ retailer, priceCents, url: `https://x.test/${retailer}`, inStock, lastSeen: new Date(NOW - h * 3_600_000).toISOString() });
const g = (...listings: ReturnType<typeof row>[]) => ({ groupKey: "VEN|Booster Case", name: "Vendetta Booster Case", listings });

test("eBay from the visitor's own market, TCGplayer from the US, and only rows a buyer can use today", () => {
  const by = { US: g(row("tcgplayer", 64199), row("ebay_us", 62000)), UK: g(row("ebay_uk", 55550)), AU: g(row("ebay", 125870, 100)) };
  const uk = caseBuyFor(by, "UK", NOW)!;
  assert.equal(uk.ebay?.priceCents, 55550);
  assert.equal(uk.tcg?.priceCents, 64199);
  assert.equal(caseBuyFor(by, "AU", NOW)!.ebay, null, "a listing not read for 72 hours becomes a search");
  assert.equal(caseBuyFor(by, "SG", NOW)!.ebay, null);
  assert.equal(caseBuyFor({ US: g(row("tcgplayer", 64199, 1, false)) }, "US", NOW), null, "nobody sells it today");
  assert.equal(caseBuyFor({}, "US", NOW), null);
});

test("on the page and in the quick view, under the history and above the rows; eBay first; a tagged ad for everyone", () => {
  const read = (f: string) => readFileSync(f, "utf8");
  const page = read("src/components/SealedProductView.tsx"), quick = read("src/components/SealedQuickView.tsx"), block = read("src/components/CaseBuy.tsx");
  for (const s of [page, quick]) assert.ok(s.indexOf("<QuickHistory ") < s.indexOf("<CaseBuy ") && s.indexOf("<CaseBuy ") < s.indexOf("<SealedOffers "));
  assert.match(block, /data-ad="case-buy" data-tier="case"/);
  assert.match(read("src/components/OutboundLink.tsx"), /\| "case_buy"/);
  assert.ok(block.indexOf("<span>eBay") < block.indexOf("<span>TCGplayer"));
  assert.doesNotMatch(block, /bx-only|amazon|className="[^"]*fixed/i);
});
