import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sealedDeals } from "../src/lib/black-friday";
import { COUNTRIES, type Country } from "../src/lib/country";
import { topDeal, topDealLine } from "../src/lib/deal-line";
import { gradedAnswer, type GradedGuideRow } from "../src/lib/graded-guide";
import { computeMarket, type MarketRow } from "../src/lib/market-rows";
import { saleDealRows } from "../src/lib/sale-deals-data";
import type { SealedGroup } from "../src/lib/sealed-import";
import { pickWanted, wantedCardLine } from "../src/lib/wanted-card-line";

// The first sentence of Rift's lists (DECISIONS.md "Rift's lists open with a price", 2026-12-23): a price, its store and the day
// inside about 200 characters from the h1, and never a price the reader can't trust.
const SEEN = "2026-12-22T19:05:00.000Z";
const card = (retailer: string, priceCents: number, country: Country = "US", retailerName = retailer): MarketRow => ({
  id: `${retailer}-${priceCents}`, country, retailer, retailerName, priceCents, ship: null, condition: null, isFoil: false, inStock: true,
  lastSeen: SEEN, buyHref: "", policyUrl: null,
});
const wanted = (name: string, rows: MarketRow[], country: Country = "US") => ({ name, slug: null, view: computeMarket(rows, country) });
/** 25 cards from 1 to 25 cents: half of them cost 13 cents or less. */
const PRICES = Array.from({ length: 25 }, (_, i) => i + 1);

test("a list of cards opens with its most searched card, the price, the store and the day", () => {
  const w = pickWanted([wanted("Falling Star", [card("tcgplayer", 1000, "US", "TCGplayer"), card("a", 1100), card("b", 1500)])], PRICES);
  const line = wantedCardLine(w, COUNTRIES.US, "Origins");
  assert.equal(
    line,
    "Falling Star, RiftCompare's most searched Origins card, is US$10.00 at TCGplayer, the lowest of 3 US stores on 22 Dec 2026. " +
      "Half of the 25 cards in stock cost US$0.13 or less.",
  );
  const read = `Riftbound Origins card list & prices ${line}`;
  assert.ok(read.indexOf("22 Dec 2026.") > 0 && read.indexOf("22 Dec 2026.") < 200, "the price and the day are inside what a free answer reads");
  assert.equal(wantedCardLine(w, COUNTRIES.US, "Riftbound", false)?.includes("Half of"), false, "the price guide has its own median tile");
  assert.equal(wantedCardLine(null, COUNTRIES.US, "Origins"), null);
});

test("a card whose lowest price is eBay's, converted or alone is passed over, and the line then says 'one of'", () => {
  const ebayFirst = wanted("Ebay Led", [card("ebay", 500), card("a", 1000), card("b", 1050)]);
  const alone = wanted("Lone Low", [card("a", 500), card("b", 1000)]);
  const good = wanted("Backed", [card("a", 1000), card("b", 1200)]);
  const w = pickWanted([ebayFirst, alone, good], PRICES);
  assert.equal(w?.name, "Backed");
  assert.match(wantedCardLine(w, COUNTRIES.US, "Origins") ?? "", /^Backed, one of RiftCompare's most searched Origins cards, is US\$10\.00 at a, /);
  assert.equal(pickWanted([ebayFirst, alone], PRICES), null, "no line rather than a doubtful one");
  // TCGplayer's price in pounds is its US price converted: never "the lowest of 3 UK stores", and never counted as one.
  const converted = wanted("Converted", [card("tcgplayer_uk", 500, "UK"), card("a", 550, "UK"), card("b", 560, "UK")], "UK");
  assert.equal(pickWanted([converted], PRICES), null);
  const uk = pickWanted([wanted("Pounds", [card("a", 500, "UK"), card("b", 560, "UK"), card("tcgplayer_uk", 700, "UK")], "UK")], PRICES);
  assert.match(wantedCardLine(uk, COUNTRIES.UK, "Origins") ?? "", /£5\.00 at a, the lowest of 2 UK stores/);
});

test("'half of the cards' needs enough cards to mean something", () => {
  const w = pickWanted([wanted("Backed", [card("a", 1000), card("b", 1200)])], PRICES.slice(0, 19));
  assert.equal(w?.medianCents, null);
  assert.doesNotMatch(wantedCardLine(w, COUNTRIES.US, "Radiance") ?? "", /Half of/);
});

const NOW = Date.parse("2026-12-23T01:00:00Z");
const row = (retailer: string, priceCents: number) => ({ retailer, retailerName: retailer, priceCents, url: "https://x", inStock: true, lastSeen: SEEN });
const group = (name: string, productType: string, setCode: string, listings: ReturnType<typeof row>[]) =>
  ({ groupKey: name, name, productType, setCode, imageUrl: null, lowestPriceCents: null, storeCount: listings.length, msrpCents: null, atMsrp: false, overMsrpPct: null, firstSeenAt: null, listings }) as unknown as SealedGroup;

test("a sale page names the box people look for, not the widest gap", () => {
  const deals = sealedDeals(
    [
      group("Origins Champion Deck", "Champion Deck", "OGN", [row("a", 2000), row("b", 2300), row("c", 4400), row("d", 4500)]),
      group("Origins Booster Box", "Booster Box", "OGN", [row("a", 9000), row("b", 9900), row("c", 12000), row("d", 12500)]),
      group("Radiance Booster Box", "Booster Box", "RAD", [row("Galactic Toys", 8495), row("b", 8999), row("c", 11500), row("d", 11900)]),
    ],
    NOW,
  );
  assert.equal(deals[0].group.name, "Origins Champion Deck", "the widest gap comes first in the list");
  const line = topDealLine(deals, "US", NOW);
  assert.match(line ?? "", /^Top Riftbound deal in US stores on 22 Dec 2026: Radiance Booster Box, US\$84\.95 at Galactic Toys, \d+% under the median store\.$/);
});

test("the sale list opens with the deal the first sentence names, then boxes, newest set first", () => {
  const four = (name: string, type: string, set: string, prices: number[]) => group(name, type, set, prices.map((p, i) => row(`shop${i}`, p)));
  const groups = [
    four("Origins Champion Deck", "Champion Deck", "OGN", [2000, 2300, 4400, 4500]),
    four("Origins Bundle", "Bundle", "OGN", [2000, 2100, 4000, 4100]),
    four("Origins Booster Box", "Booster Box", "OGN", [9000, 9900, 12000, 12500]),
    four("Vendetta Booster Box", "Booster Box", "VEN", [8495, 8999, 11500, 11900]),
    // The newest box of all, but no second store comes near its price, so no sentence names it and it stands after the one that is.
    four("Radiance Booster Box", "Booster Box", "RAD", [7900, 9900, 11500, 11900]),
    four("Origins Booster Pack", "Booster Pack", "OGN", [499, 499, 500, 505]),
  ];
  const deals = sealedDeals(groups, NOW);
  assert.equal(topDeal(deals, "US", NOW)?.groupKey, "Vendetta Booster Box");
  const rows = saleDealRows(groups, deals, "US", "/boxing-day", "boxing-day", new Date(NOW));
  assert.deepEqual(rows.map((r) => r.name), ["Vendetta Booster Box", "Radiance Booster Box", "Origins Booster Box", "Origins Bundle", "Origins Champion Deck"]);
  assert.deepEqual(rows.map((r) => r.place), [0, 1, 2, 3, 4]);
  assert.deepEqual([rows[0].storeName, rows[0].priceCents, rows[0].median?.pct], ["shop0", 8495, 17]);
});

test("a deal nobody can trust is never the first sentence", () => {
  const lone = group("Vendetta Booster Box", "Booster Box", "VEN", [row("a", 5000), row("b", 12000), row("c", 12500)]);
  const beaten = group("Origins Bundle", "Bundle", "OGN", [row("tcgplayer", 2000), row("a", 2100), row("b", 2150), row("c", 4000), row("d", 4100)]);
  const deals = sealedDeals([lone, beaten], NOW);
  assert.ok(deals.length > 0);
  assert.equal(topDealLine(deals, "US", NOW), null);
});

const slab = (name: string, psa10: number | null, rawCents: number | null, searchCount: number): GradedGuideRow =>
  ({ card: { id: name, slug: null, name, setName: "Unleashed", collectorNumber: "150/219", searchCount }, prices: psa10 == null ? {} : { "PSA 10": psa10 }, rawCents, top: { grade: "PSA 10", cents: psa10 ?? 0 } }) as unknown as GradedGuideRow;

test("/graded opens with the PSA 10 people look for, not the US$40,000 one", () => {
  const rows = [slab("Ahri", 4_000_000, 90_000, 1), slab("Vex, Apathetic", 7999, 1850, 60), slab("Misread", 500, 900, 80)];
  assert.equal(
    gradedAnswer(rows, "December 23, 2026"),
    "The cheapest PSA 10 of Vex, Apathetic (Unleashed 150/219), one of RiftCompare's most searched cards with one for sale, is US$79.99 on eBay, " +
      "checked December 23, 2026; an ungraded copy is US$18.50.",
  );
  assert.match(gradedAnswer(rows.slice(0, 2), "December 23, 2026") ?? "", /RiftCompare's most searched card with one for sale/);
  assert.equal(gradedAnswer(rows, null), null, "no day, no price");
  assert.equal(gradedAnswer([], "December 23, 2026"), null);
});

test("each list page draws its line straight after its heading", () => {
  const read = (p: string) => readFileSync(p, "utf8");
  for (const [file, line] of [
    ["src/app/cards/all/page.tsx", "<MarketSlots slots={wantedLines}"],
    ["src/app/market/page.tsx", "On {formatDayUtc("],
    ["src/app/graded/page.tsx", "{answer"],
  ] as const) {
    const src = read(file);
    const h1 = src.indexOf("<h1");
    const at = src.indexOf(line, h1);
    assert.ok(h1 > 0 && at > h1 && at - h1 < 1500, `${file}: "${line}" within the first lines after the h1`);
  }
  assert.match(read("src/app/movers/page.tsx"), /In the week to/, "the movers sentence says which week");
});
