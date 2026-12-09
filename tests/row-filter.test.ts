// The long price list's fold and tools (src/lib/row-filter.ts, owner 2026-12-09): pure rules the server HTML and the browser share.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyFilter, closedLabel, countLabel, DEFAULT_FILTER, FOLD_FROM, folds, norm, openRange, parseStored, serialise, showAllLabel, TOP_STORES } from "../src/lib/row-filter";

const row = (name: string, open = true, free = false, cents = 1000) => ({ name, host: `${name.toLowerCase().replace(/\W/g, "")}.com`, open, ship: free ? { max: 0 } : { max: 500 }, cents, price: `$${cents / 100}` });

test("a table folds only from FOLD_FROM stores, at TOP_STORES", () => {
  assert.equal(TOP_STORES, 10);
  assert.equal(folds(FOLD_FROM - 1), false);
  assert.equal(folds(FOLD_FROM), true);
  const short = Array.from({ length: FOLD_FROM - 1 }, (_, i) => row(`S${i}`));
  assert.equal(applyFilter(short, DEFAULT_FILTER, false).shown.length, FOLD_FROM - 1, "a short table is whole");
});

test("the default: the cheapest ten open stores, in the given order; sold-out ones counted, not shown", () => {
  const rows = [...Array.from({ length: 30 }, (_, i) => row(`Open ${i}`)), ...Array.from({ length: 20 }, (_, i) => row(`Sold ${i}`, false))];
  const v = applyFilter(rows, DEFAULT_FILTER, false);
  assert.deepEqual(v.shown.map((r) => r.name), Array.from({ length: 10 }, (_, i) => `Open ${i}`));
  assert.equal(v.hidden, 20);
  assert.equal(v.matches, 30);
  assert.equal(v.closedHidden, 20);
  const all = applyFilter(rows, DEFAULT_FILTER, true);
  assert.equal(all.shown.length, 30, "Show all: every open store");
  const everything = applyFilter(rows, { ...DEFAULT_FILTER, stock: false }, true);
  assert.equal(everything.shown.length, 50);
  assert.deepEqual(everything.shown, rows, "the filter never re-ranks a row");
});

test("a search or the free-shipping chip shows every match (no fold); search ignores case, accents and punctuation", () => {
  const rows = [{ ...row("Pokémon Center"), host: "pokemoncenter.com" }, row("Poke Shop", true, true), ...Array.from({ length: 20 }, (_, i) => row(`Store ${i}`, true, i % 2 === 0))];
  assert.deepEqual(applyFilter(rows, { ...DEFAULT_FILTER, q: "pokemon cent" }, false).shown.map((r) => r.name), ["Pokémon Center"]);
  assert.deepEqual(applyFilter(rows, { ...DEFAULT_FILTER, q: "pokecenter" }, false).shown.length, 0);
  assert.equal(applyFilter(rows, { ...DEFAULT_FILTER, q: "pokemoncenter.com" }, false).shown.length, 1, "the host matches too");
  const free = applyFilter(rows, { ...DEFAULT_FILTER, free: true }, false);
  assert.equal(free.shown.length, 11, "every free-shipping store, past ten");
  assert.equal(norm("L'Atelier TCG!"), "lateliertcg");
});

test("in stock is ignored while nothing is in stock; free shipping only where a store measured it", () => {
  const sold = Array.from({ length: 15 }, (_, i) => row(`Sold ${i}`, false));
  const v = applyFilter(sold, DEFAULT_FILTER, false);
  assert.equal(v.applied.stock, false);
  assert.equal(v.shown.length, 10);
  assert.equal(v.anyFree, false);
  assert.equal(applyFilter(sold, { ...DEFAULT_FILTER, free: true }, false).applied.free, false);
});

test("labels, the count line (the Product markup's offerCount and range) and the stored chips", () => {
  assert.equal(showAllLabel(56, true, false), "Show all 56 in-stock stores");
  assert.equal(showAllLabel(133, false, false), "Show all 133 stores");
  assert.equal(showAllLabel(4, true, true), "Show all 4 available stores");
  assert.equal(closedLabel(77), "77 stores sold out or not checked");
  const range = openRange([row("a", true, false, 15900), row("b", true, false, 25000), row("c", false, false, 100)]);
  assert.deepEqual(range, { n: 2, low: "$159", high: "$250" });
  const v = applyFilter([row("a")], DEFAULT_FILTER, false);
  assert.equal(countLabel(v, false, range), "2 in stock · $159 to $250");
  assert.equal(countLabel({ ...v, applied: { ...v.applied, q: "x" }, matches: 3 }, false, range), "3 matches");
  assert.equal(openRange([row("a", false)]), null);
  assert.deepEqual(parseStored(serialise({ stock: false, free: true })), { stock: false, free: false }, "Free shipping is never remembered between products (review, 2026-12-09)");
  assert.deepEqual(parseStored("s1f1"), { stock: true, free: false }, "an old saved s1f1 opens with Free shipping off");
  assert.equal(parseStored("junk"), null);
});

test("a folded list always shows the open store with the lowest item price, in the last place, ranked order kept (review, 2026-12-09)", () => {
  // ranked by price + shipping: the cheapest item (unknown shipping) ranks last
  const rows = [...Array.from({ length: 14 }, (_, i) => row(`s${i}`, true, false, 38000 + i * 100)), { ...row("cheap", true, false, 37000), ship: null }];
  const v = applyFilter(rows, DEFAULT_FILTER, false);
  assert.equal(v.shown.length, TOP_STORES);
  assert.deepEqual(v.shown.map((r) => r.name), [...Array.from({ length: TOP_STORES - 1 }, (_, i) => `s${i}`), "cheap"]);
  assert.equal(v.hidden, 5);
  // already in the ten: nothing changes; a sold-out cheaper row is not pulled in
  const plain = Array.from({ length: 14 }, (_, i) => row(`s${i}`, true, false, 1000 + i));
  assert.deepEqual(applyFilter(plain, DEFAULT_FILTER, false).shown.map((r) => r.name), plain.slice(0, 10).map((r) => r.name));
  const closed = [...plain, row("gone", false, false, 1)];
  assert.ok(!applyFilter(closed, { ...DEFAULT_FILTER, stock: false }, false).shown.some((r) => r.name === "gone"));
});
