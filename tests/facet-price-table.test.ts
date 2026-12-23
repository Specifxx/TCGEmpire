import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// Search Recovery, 2026-11-26: the facet pages (/cards/type|rarity|printing/*) lead with a readable price
// table of their most valuable cards, ABOVE the grid, and the eBay block stays below our own content.
test("facet pages: price table sits before the grid, eBay after both", () => {
  const src = fs.readFileSync("src/components/FacetPageBody.tsx", "utf8");
  const table = src.indexOf('id="facet-price-table"');
  const grid = src.indexOf("<CardTile key={c.id}");
  const ebay = src.indexOf("<EbayBuyCta");
  assert.ok(table > 0, "price table present");
  assert.ok(table < grid, "price table renders before the grid");
  assert.ok(grid < ebay, "the eBay block stays below our own content");
  assert.match(src, /PRICE_TABLE_ROWS = 10/);
  assert.doesNotMatch(src.slice(table - 1500, grid), /lastKnown/, "never a last-known price in the table");
});

// 2026-12-23: both tables were 480 to 544px wide, so a phone showed the card and the set and cut or hid the price.
test("on a phone the two live card tables show the card and its price; the rest is a line under the name", () => {
  for (const [file, columns] of [["src/components/FacetPageBody.tsx", ["Set", "Rarity", "Stores"]], ["src/components/ArticleTopValue.tsx", ["Set"]]] as const) {
    const src = fs.readFileSync(file, "utf8");
    const table = src.slice(src.indexOf("<table"), src.indexOf("</table>"));
    assert.doesNotMatch(table, /min-w-\[\d/, `${file}: no width of its own`);
    for (const c of columns) assert.match(table, new RegExp(`<th scope="col" className="hidden [^"]*sm:table-cell">${c}</th>`), `${file}: ${c} is a column from sm up`);
    assert.match(table, /<span className="block text-xs text-slate-500 sm:hidden">/, `${file}: and a line under the name on a phone`);
    assert.match(table, /<td className="num whitespace-nowrap [^"]*text-right/, `${file}: the price stays on one line`);
  }
});
