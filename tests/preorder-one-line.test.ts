import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PreorderPriceTable, productAnchor } from "../src/components/PreorderPriceTable";
import { FOLD_FROM, TOP_STORES } from "../src/lib/row-filter";
import type { SealedGroup } from "../src/lib/sealed-import";

(globalThis as { React?: typeof React }).React = React;

// Pre-order pages: one line a product (DECISIONS.md, 2026-12-23). Every product's whole table under the last made /legacy-preorders
// 17 phone screens long and /radiance-preorders 29.
const NOW = Date.parse("2026-12-23T12:00:00Z");
const listing = (retailer: string, priceCents: number, inStock = true): SealedGroup["listings"][number] => ({
  retailer,
  retailerName: retailer,
  priceCents,
  url: `https://${retailer}.example/p`,
  inStock,
  lastSeen: new Date(NOW - 2 * 3600_000).toISOString(),
});
function group(type: string, listings: SealedGroup["listings"]): SealedGroup {
  const open = listings.filter((l) => l.inStock);
  return {
    groupKey: `LGC|${type}`,
    name: `Legacy ${type}`,
    productType: type,
    setCode: "LGC",
    imageUrl: null,
    lowestPriceCents: open.length ? Math.min(...open.map((l) => l.priceCents)) : null,
    storeCount: open.length,
    msrpCents: null,
    atMsrp: false,
    overMsrpPct: null,
    firstSeenAt: null,
    listings,
  };
}
const stores = (n: number) => Array.from({ length: n }, (_, i) => listing(`shop${i + 1}`, 10000 + i * 100));
const html = (groups: SealedGroup[]) => renderToStaticMarkup(createElement(PreorderPriceTable, { groups, country: "US", currency: "USD", now: NOW, page: "/legacy-preorders" }));
const section = (all: string, g: SealedGroup) => all.match(new RegExp(`<section id="${productAnchor(g)}"[\\s\\S]*?</section>`))?.[0] ?? "";
const names = (part: string) => [...part.matchAll(/truncate text-sm text-slate-300">([^<]+)</g)].map((m) => m[1]);

test("each product is one line that opens; only the first, the booster box, is open", () => {
  const box = group("Booster Box", stores(3)), bundle = group("Bundle", stores(2)), gone = group("Showdown Decks", [listing("shop9", 5000, false)]);
  const all = html([gone, bundle, box]);
  assert.match(section(all, box), /<details class="group\/product" open="">/);
  assert.match(section(all, bundle), /<details class="group\/product">/);
  // The line says the product, its cheapest price and how many offers a tap shows; no link inside it, a tap opens the line.
  const line = section(all, bundle).match(/<summary[\s\S]*?<\/summary>/)?.[0] ?? "";
  assert.match(line, />Legacy Bundle<\/h3>/);
  assert.match(line, /data-headline[^>]*>US\$100\.00</);
  assert.match(line, />2 offers</);
  assert.doesNotMatch(line, /<a |<button/);
  // Closed or not, every price is in the page.
  assert.deepEqual(names(section(all, bundle)), ["shop1", "shop2"]);
  assert.match(section(all, gone), /Sold out everywhere/);
  assert.doesNotMatch(html([gone]), /<details class="group\/product" open/, "nothing to buy: nothing to open by itself");
});

test("a long list shows eBay and the cheapest ten stores, then the rest on a tap, in the same order", () => {
  const long = group("Booster Box", [listing("ebay_us", 19000), ...stores(FOLD_FROM)]);
  const [first, more] = section(html([long]), long).split('<details class="group/more');
  assert.deepEqual(names(first), ["ebay_us", ...stores(TOP_STORES).map((l) => l.retailer)]);
  assert.deepEqual(names(more), stores(FOLD_FROM).slice(TOP_STORES).map((l) => l.retailer));
  assert.match(more, new RegExp(`Show all ${FOLD_FROM + 1} offers`));
  const short = group("Booster Box", stores(FOLD_FROM - 1));
  assert.doesNotMatch(section(html([short]), short), /group\/more/);
});

test("a link to one product opens it, and the pages carry no second list of the products", () => {
  assert.match(readFileSync("src/components/LaunchBoard.tsx", "utf8"), /href=\{`#\$\{productAnchor\(r\)\}`\}/);
  assert.match(readFileSync("src/components/PreorderPriceTable.tsx", "utf8"), /<OpenLinkedProduct \/>/);
  for (const page of ["legacy-preorders", "radiance-preorders", "preorders/[slug]"]) {
    assert.doesNotMatch(readFileSync(`src/app/${page}/page.tsx`, "utf8"), /productAnchor/, page);
  }
});
