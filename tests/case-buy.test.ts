import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { caseBuyFor, pickCases } from "../src/lib/case-buy";
import { movingBoards } from "../src/lib/home-moving";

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

test("on the page and in the quick view, under the history and above the rows; TCGplayer first; a tagged ad for everyone", () => {
  const read = (f: string) => readFileSync(f, "utf8");
  const page = read("src/components/SealedProductView.tsx"), quick = read("src/components/SealedQuickView.tsx"), block = read("src/components/CaseBuy.tsx");
  for (const s of [page, quick]) assert.ok(s.indexOf("<QuickHistory ") < s.indexOf("<CaseBuy ") && s.indexOf("<CaseBuy ") < s.indexOf("<SealedOffers "));
  assert.match(block, /data-ad="case-buy" data-tier="case"/);
  assert.match(read("src/components/OutboundLink.tsx"), /\| "case_buy"/);
  assert.ok(block.indexOf("<span>TCGplayer") < block.indexOf("<span>eBay"));
  assert.doesNotMatch(block, /bx-only|amazon|className="[^"]*fixed/i);
});

test("the cases to push: in stock, the US$600+ ones first, then what most stores have; none past US$4,000", () => {
  const c = (groupKey: string, lowestPriceCents: number | null, storeCount: number, productType = "Booster Case", setCode = "VEN") => ({ groupKey, name: groupKey, listings: [], productType, setCode, lowestPriceCents, storeCount });
  const all = [c("cheap", 40000, 9), c("big-few", 90000, 1), c("big-many", 64000, 5), c("dear", 900000, 9), c("gone", null, 0), c("box", 70000, 9, "Booster Box"), c("other", 70000, 3, "Booster Case", "UNL")];
  assert.deepEqual(pickCases(all, 9).map((x) => x.groupKey), ["big-many", "other", "big-few", "cheap"]);
  assert.deepEqual(pickCases(all, 1, "UNL").map((x) => x.groupKey), ["other"]);
});

test("the home's Cases board comes first and needs three real cases; the cases list and the set pages open with a shelf", () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ slug: `c${i}`, name: `Case ${i}`, img: null, cents: 70000, stores: i + 1 }));
  assert.deepEqual(movingBoards(null, undefined, "USD", rows(2)), []);
  const [b] = movingBoards(null, undefined, "USD", rows(6));
  assert.equal(b.id, "cases");
  assert.equal(b.rows.length, 4);
  assert.equal(b.rows[0].badge, "1 store");
  const read = (f: string) => readFileSync(f, "utf8");
  assert.match(read("src/components/home/CinematicHero.tsx"), /href: "\/sealed\?type=Booster\+Case", label: "Cases"/);
  const list = read("src/app/sealed/page.tsx"), set = read("src/app/sets/[set]/page.tsx");
  assert.ok(list.indexOf("<CaseShelf ") > 0 && list.indexOf("<CaseShelf ") < list.indexOf("<SealedMarketBoard "));
  assert.ok(set.indexOf("<CaseShelf ") > 0 && set.indexOf("<CaseShelf ") < set.indexOf("<SetMarketBoard\n"));
});
