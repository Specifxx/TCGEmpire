// The sale pages' deal list: its views, filters, sort, freshness flag and sparkline (src/lib/sale-deals.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyFilters, basisOn, DEFAULT_FILTERS, isStale, pctOn, sortOf, sparkPath, typesOf, type SaleDealRow, type SaleFilters } from "../src/lib/sale-deals";

const row = (o: Partial<SaleDealRow>): SaleDealRow => ({
  slug: "x", name: "X", productType: "Booster Box", imageUrl: null, preorder: false, priceCents: 10000, storeName: "S",
  buyHref: "#", retailer: "s", ebayHref: "#", checkedAt: new Date().toISOString(), median: null, msrp: null, typical: null, spark: [], place: 0, ...o,
});

const rows = [
  row({ slug: "a", name: "A", place: 3, priceCents: 399, productType: "Booster Pack", typical: { pct: 20, cents: 499, lowest: false, sinceDay: "2026-10-24" } }),
  row({ slug: "b", name: "B", place: 2, priceCents: 35000, productType: "Booster Box Case", typical: { pct: 40, cents: 58000, lowest: true, sinceDay: "2026-10-24" }, median: { pct: 24, cents: 46000 } }),
  row({ slug: "c", name: "C", place: 1, priceCents: 12000, msrp: { pct: 30, cents: 17000 } }),
  row({ slug: "d", name: "D", priceCents: 6000, preorder: true, typical: { pct: 12, cents: 6800, lowest: false, sinceDay: "2026-10-24" } }),
];

// The list as each tab opens it: the component picks the tab's own order (sortOf).
const tab = (basis: SaleFilters["basis"]): SaleFilters => ({ ...DEFAULT_FILTERS, basis, sort: sortOf(basis) });

test("the list opens on every deal once, in the page's own order, whatever each is measured against", () => {
  assert.deepEqual(applyFilters(rows, DEFAULT_FILTERS).map((r) => r.slug), ["d", "c", "b", "a"]);
  assert.deepEqual(DEFAULT_FILTERS, tab("all"));
  assert.deepEqual(applyFilters(rows, { ...DEFAULT_FILTERS, sort: "pct" }).map((r) => r.slug), ["c", "b", "a", "d"]);
});

test("in the full list a row shows the saving the page's first sentence would say", () => {
  const all = { typical: { pct: 40, cents: 1, lowest: false, sinceDay: "2026-10-24" }, median: { pct: 24, cents: 1 }, msrp: { pct: 30, cents: 1 } };
  assert.equal(basisOn(all, "all"), "median");
  assert.equal(pctOn(all, "all"), 24);
  assert.equal(basisOn({ ...all, median: null }, "all"), "msrp");
  assert.equal(basisOn({ ...all, median: null, msrp: null }, "all"), "typical");
  assert.equal(basisOn(all, "msrp"), "msrp");
  assert.equal(basisOn({ ...all, msrp: null }, "msrp"), null);
});

test("a tab keeps only rows with a discount on its own basis, biggest first", () => {
  assert.deepEqual(applyFilters(rows, tab("typical")).map((r) => r.slug), ["b", "a", "d"]);
  assert.deepEqual(applyFilters(rows, tab("median")).map((r) => r.slug), ["b"]);
  assert.deepEqual(applyFilters(rows, tab("msrp")).map((r) => r.slug), ["c"]);
});

test("filters and sort", () => {
  assert.deepEqual(applyFilters(rows, { ...DEFAULT_FILTERS, type: "Booster Pack" }).map((r) => r.slug), ["a"]);
  assert.deepEqual(applyFilters(rows, { ...DEFAULT_FILTERS, band: "u50" }).map((r) => r.slug), ["a"]);
  assert.deepEqual(applyFilters(rows, { ...DEFAULT_FILTERS, stock: "pre" }).map((r) => r.slug), ["d"]);
  assert.deepEqual(applyFilters(rows, { ...tab("typical"), sort: "price" }).map((r) => r.slug), ["a", "d", "b"]);
  assert.deepEqual(typesOf(rows, "typical"), ["Booster Box", "Booster Box Case", "Booster Pack"]);
  assert.deepEqual(typesOf(rows, "msrp"), ["Booster Box"]);
  assert.deepEqual(typesOf(rows, "all"), ["Booster Box", "Booster Box Case", "Booster Pack"]);
});

test("freshness flag and sparkline", () => {
  const now = Date.parse("2026-11-24T12:00:00Z");
  assert.equal(isStale("2026-11-24T01:00:00Z", now), false);
  assert.equal(isStale("2026-11-23T23:00:00Z", now), true);
  assert.equal(sparkPath([null, 100], 72, 22), "");
  assert.match(sparkPath([100, null, 200, 150], 72, 22), /^M0\.0,21\.0 L48\.0,1\.0 L72\.0,11\.0$/);
});
