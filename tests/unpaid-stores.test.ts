import test from "node:test";
import assert from "node:assert/strict";
import { AWIN_FALLBACK } from "../src/lib/analytics/click-networks";
import { bestPerStore, foldUnpaid, topStores, unpaidCountsOf } from "../src/lib/analytics/unpaid-stores";
import { unpaidCell, unpaidLines } from "../src/lib/hq/weekly-email";

const rows = (pairs: [string, number][]) => ({ data: pairs.map(([eventData, count]) => ({ eventData, count })) });

test("unpaidCountsOf keeps stores that pay nothing and drops paying networks", () => {
  const m = unpaidCountsOf(rows([["Cardboard Hero", 12], ["TCGplayer", 40], ["eBay", 9], ["Amazon US", 3], ["stylevana", 5], ["Mugi TCG", 7], ["", 2]]), AWIN_FALLBACK);
  assert.deepEqual([...m].sort(), [["Cardboard Hero", 12], ["Mugi TCG", 7]]);
});

test("unpaidCountsOf reads nothing from a bad answer", () => {
  assert.equal(unpaidCountsOf(null, AWIN_FALLBACK).size, 0);
  assert.equal(unpaidCountsOf({ error: "x" }, AWIN_FALLBACK).size, 0);
});

test("bestPerStore takes the largest count per store across keys, never a sum", () => {
  const m = bestPerStore([new Map([["Mugi", 7]]), new Map([["Mugi", 7], ["Hobby Hub", 2]])]);
  assert.equal(m.get("Mugi"), 7);
  assert.equal(m.get("Hobby Hub"), 2);
});

test("topStores ranks biggest first, caps at ten, and totals every store", () => {
  const counts = new Map<string, number>();
  for (let i = 1; i <= 12; i++) counts.set(`Store ${i}`, i);
  const t = topStores(counts);
  assert.equal(t.top.length, 10);
  assert.deepEqual(t.top[0], { store: "Store 12", clicks: 12 });
  assert.equal(t.total, (12 * 13) / 2);
});

test("foldUnpaid sums a store across one site's projects and keeps sites apart", () => {
  const out = foldUnpaid(
    [
      { project: "a", d7: new Map([["Mugi", 2]]), d30: new Map([["Mugi", 5]]) },
      { project: "b", d7: new Map([["Mugi", 3]]), d30: new Map() },
      { project: "c", d7: new Map(), d30: new Map([["X", 1]]) },
    ],
    (p) => (p === "c" ? "other" : "site"),
  );
  assert.equal(out.get("site")?.top7[0]?.clicks, 5);
  assert.equal(out.get("site")?.total30, 5);
  assert.equal(out.get("other")?.total30, 1);
});

test("unpaidCell shows the named stores and what the top ten left out", () => {
  assert.equal(unpaidCell(undefined, undefined), "–");
  assert.equal(unpaidCell([{ store: "Mugi", clicks: 7 }], 9), "Mugi 7 · 2 elsewhere");
});

test("unpaidLines writes one line per site that has a board", () => {
  const board = new Map([["dex", { site: "dex", total7: 3, total30: 3, top7: [{ store: "Mugi", clicks: 3 }], top30: [] }]]);
  const lines = unpaidLines(board, [{ key: "dex", label: "DexCompare" }, { key: "mtg", label: "MTG Compare" }]);
  assert.deepEqual(lines, ["DexCompare, 7 days: Mugi 3. 30 days: –."]);
});
