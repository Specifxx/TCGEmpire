// Stale marketplace fallback (owner, 2026-12-02): when eBay or TCGplayer have
// no FRESH price, the last price we have keeps showing, with its last-checked
// time, instead of an empty row or a Search button. The fallback rows are
// display-only: they never count as the best price, never feed a sort, a
// header, JSON-LD or an alert.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  headlineOffer,
  isMarketplaceRow,
  isStaleMarketplaceRow,
  OFFER_STALE_H,
  rankOffers,
  staleMarketplaceFallbacks,
  type SealedOffer,
} from "../src/lib/sealed-offers";

type Row = SealedOffer & { retailer: string };
const NOW = Date.parse("2026-12-02T12:00:00Z");
const hoursAgo = (h: number) => new Date(NOW - h * 3600_000).toISOString();
const row = (retailer: string, priceCents: number, lastSeen: string, inStock = true): Row => ({ retailer, priceCents, lastSeen, inStock });

test("the stale threshold is 72 hours", () => {
  assert.equal(OFFER_STALE_H, 72);
});

test("a stale marketplace row is a fallback; a fresh one is not", () => {
  const staleEbay = row("ebay-us", 17888, hoursAgo(80));
  const freshEbay = row("ebay-us", 17999, hoursAgo(2));
  const staleStore = row("collector-store", 15000, hoursAgo(80));
  const freshTcg = row("tcgplayer", 20000, hoursAgo(1));
  assert.equal(isMarketplaceRow(staleEbay), true);
  assert.equal(isMarketplaceRow(staleStore), false);
  assert.equal(isStaleMarketplaceRow(staleEbay, NOW), true);
  assert.equal(isStaleMarketplaceRow(freshEbay, NOW), false);
  assert.equal(isStaleMarketplaceRow(staleStore, NOW), false, "a stale store row is not a marketplace fallback");
  assert.equal(isStaleMarketplaceRow(freshTcg, NOW), false);
});

test("staleMarketplaceFallbacks returns only stale marketplace rows, cheapest first", () => {
  const rows = [
    row("collector-store", 15000, hoursAgo(80)),
    row("tcgplayer", 21000, hoursAgo(90)),
    row("ebay-us", 17888, hoursAgo(80)),
    row("ebay-au", 19000, hoursAgo(2)),
    row("tcgplayer", 20500, hoursAgo(100)),
  ];
  const fallbacks = staleMarketplaceFallbacks(rows, NOW);
  assert.deepEqual(
    fallbacks.map((r) => [r.retailer, r.priceCents]),
    [
      ["ebay-us", 17888],
      ["tcgplayer", 20500],
      ["tcgplayer", 21000],
    ],
  );
  assert.equal(staleMarketplaceFallbacks([row("ebay-us", 17888, hoursAgo(2))], NOW).length, 0, "fresh rows need no fallback");
  assert.equal(staleMarketplaceFallbacks([], NOW).length, 0);
});

test("the fallback never counts as the best price: headlineOffer stays fresh-only", () => {
  const rows = [
    row("ebay-us", 17888, hoursAgo(80)), // cheapest number on the page, but stale
    row("collector-store", 17999, hoursAgo(2)),
  ];
  assert.equal(headlineOffer(rows, NOW)?.retailer, "collector-store");
  assert.equal(headlineOffer([row("ebay-us", 17888, hoursAgo(80))], NOW), null, "nothing orderable when only a stale row exists");
  assert.equal(rankOffers(rows, NOW)[0].retailer, "collector-store", "the stale row ranks behind the fresh one");
});

test("the sealed quick view renders the fallback with its last price and last-checked time, and the header is the live best row", () => {
  const src = readFileSync(new URL("../src/components/SealedQuickView.tsx", import.meta.url), "utf8");
  assert.match(src, /staleMarketplaceFallbacks\(listings\)/, "the board computes the fallbacks from its listings");
  assert.match(src, /Last known price/, "the fallback row says it is the last known price");
  assert.match(src, /data-stale-marketplace/, "the fallback row is marked for the tests and the analytics");
  assert.match(src, /headlineOffer\(rankOffers\(group\.listings\)\)\?\.priceCents \?\? null/, "the header is the board's own live best row, not the baked import price");
  assert.doesNotMatch(src, /const lowest = group\.lowestPriceCents;/, "the baked price must not feed the header any more");
  assert.match(src, /fallbackEbay \? fallbackRow\(fallbackEbay, "eBay"\) : !pin\.ebay && ebaySearchRow/, "the fallback stands in for the search row");
});

test("the card board renders the last-known eBay row with its last-checked time when no eBay listing is in stock", () => {
  const src = readFileSync(new URL("../src/components/CardMarketSection.tsx", import.meta.url), "utf8");
  assert.match(src, /outOfStock\.find\(\(p\) => p\.retailer\.startsWith\("ebay"\)\)/, "the last-known row comes from the out-of-stock eBay rows");
  assert.match(src, /Last known price/, "the row says it is the last known price");
  assert.match(src, /renderLastKnownRow\(lastEbay\)/, "the row renders in the marketplace block in place of the search row");
});

test("positioning (owner, 2026-12-02): the cheapest marketplace row leads the sealed product page, not the block below the stores", () => {
  const src = readFileSync(new URL("../src/components/SealedQuickView.tsx", import.meta.url), "utf8");
  assert.match(src, /const bestMarketplace = best && isMarketplace\(best\) \? best : null;/, "the cheapest marketplace row is identified");
  const belowAt = src.indexOf("{bestMarketplace && renderRow(bestMarketplace, false)}");
  const storesAt = src.indexOf("{storeRows.map((l) => renderRow(l, false))}");
  assert.ok(belowAt > 0 && storesAt > belowAt, "the cheapest marketplace row renders before the store rows");
  assert.match(src, /lead\.filter\(\(l\) => l !== bestMarketplace\)\.map\(\(l\) => renderRow\(l, false\)\)/, "it is not rendered twice, in the block as well");
});

test("bigger quick-view ads (owner, 2026-12-02): pinned marketplace rows and the best row are larger, with a larger price and CTA", () => {
  const sealed = readFileSync(new URL("../src/components/SealedQuickView.tsx", import.meta.url), "utf8");
  assert.match(sealed, /const big = pinned \|\| isBest;/, "the sealed board sizes its pinned/best rows up");
  assert.match(sealed, /big \? "text-lg font-extrabold" : "text-sm font-bold"/, "…with a larger price");
  assert.match(sealed, /big \? "px-4 py-2 text-sm" : "px-3 py-1\.5 text-xs"/, "…and a larger CTA");
  assert.match(sealed, /data-stale-marketplace className=\{`[^`]*py-3\.5/, "the last-known marketplace row is the same larger size");
  const quick = readFileSync(new URL("../src/components/QuickView.tsx", import.meta.url), "utf8");
  assert.match(quick, /const big = pinned \|\| bt === "loud";/, "the singles quick view sizes its pinned/cheapest rows up");
  assert.match(quick, /big \? "text-lg font-extrabold" : "text-sm font-bold"/, "…with a larger price");
  assert.match(quick, /big \? "px-4 py-2 text-sm" : "px-3 py-1\.5 text-xs"/, "…and a larger CTA");
  const carousel = readFileSync(new URL("../src/components/EbayAdCarouselLive.tsx", import.meta.url), "utf8");
  assert.match(carousel, /compact \? "w-24 p-2" : "w-32 p-2"/, "the quick view's compact carousel tiles are wider");
  assert.doesNotMatch(carousel, /compact \? "text-xs" : "text-sm"/, "…and their prices are no longer the small size");
});

test("a TCGplayer sealed refresh that fetches nothing keeps the last stored rows", () => {
  const src = readFileSync(new URL("../src/lib/sealed-import.ts", import.meta.url), "utf8");
  const at = src.indexOf("keeping the last stored rows");
  assert.ok(at > 0, "the TCGplayer sealed refresh keeps the last rows when a run fetches nothing");
  const block = src.slice(src.lastIndexOf("if (rows.length)", at), at + 200);
  assert.match(block, /deleteMany\(\{ where: \{ retailer: "tcgplayer" \} \}\)/, "the delete only runs once a fresh set exists");
});
