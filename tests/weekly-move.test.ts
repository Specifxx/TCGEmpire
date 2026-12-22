import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { weeklyMove, belowRecentHigh, type MovePoint } from "../src/lib/weekly-move";

// The series are the site's own daily files for 11-22 December 2026 (US cents, data/price-history): each one stood in the
// week's lists, or belongs there. `low` is the cheapest copy in any shop, `market` TCGplayer's market price.
const END = Date.UTC(2026, 11, 22);
const days = (dollars: number[], end = END): MovePoint[] =>
  dollars.map((d, i) => ({ t: end - (dollars.length - 1 - i) * 86_400_000, v: Math.round(d * 100) }));
const flat = (dollars: number, n = 12) => Array<number>(n).fill(dollars);
const move = (low: number[], market: number[] = []) => {
  const m = weeklyMove(days(low), days(market));
  return m && { from: m.refCents / 100, pct: Math.round(m.pct * 10) / 10 };
};

test("a cheap copy that sold is not a rise: the market price stood still", () => {
  // Edge of Night, "+299%": one US$2.63 copy went, and the next cheapest had always been about ten.
  assert.equal(move([...flat(2.63, 6), 10, 8.08, 8.08, 8.08, 8.08, 10.49], [10.4, 10.2, 10.03, 10.03, 10.1, 10.2, 10.4, 10.6, 10.8, 10.9, 11, 11]), null);
  // Lux, "+203%": from US$726.30 to 2,200, which is what it sold for all along.
  assert.equal(move([...flat(726.3, 11), 2200], flat(2200)), null);
  // Guardian Angel, "+276%": a wrong copy at US$6.67 had stood for a week beside a market price of 81.
  assert.equal(move([...flat(6.67, 11), 25.06], [...flat(81.51, 6), ...flat(80.78, 6)]), null);
});

test("one stray listing on one day is not the week's price", () => {
  // Ahri 303a, "-65.2%" on the first weekly Hot 40: US$330 on every day but two.
  assert.equal(move([330, 330, 330, 330, 947.24, 330, 330, 330, 951.93, 330, 330, 330]), null);
});

test("a price that moved in steps is a move, with or without a market price", () => {
  // The Vendetta bundle promos, sold down by one shop after another.
  assert.deepEqual(move([89.97, 89.97, 89.97, 89.97, 87.99, 83, 49.99, 41.99, 31.97, 27.99, 24.46, 23.97]), { from: 87.99, pct: -72.8 });
  assert.deepEqual(move([...flat(13.57, 6), 16, 16, 16, 17.5, 18.5, 18.25]), { from: 13.57, pct: 34.5 });
  // Lightning Rush rose behind a market that had doubled a few days before, so its old price stood at 37% of it.
  assert.deepEqual(move([3, 2.97, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4.99], [4.1, 3.89, 5.06, 7.6, 8.07, 9.05, 8.9, 8.41, 8.2, 8.35, 8.01, 8.41]), { from: 3, pct: 66.3 });
  // Sprite Fountain took three days to climb off a US$0.99 copy to the four dollars it had always been.
  assert.equal(move([0.99, 0.99, 2.22, 0.99, 0.99, 0.99, 2.22, 2.22, 2.22, 2.22, 2.22, 3.99], [...flat(6.34, 9), ...flat(6.5, 3)]), null);
});

test("a move in one jump counts when the market price says the same", () => {
  // Dazzling Aurora: up 58% in the shops, and selling for 15% more.
  assert.deepEqual(move([...flat(3, 8), 4.25, 4.5, 4.91, 4.75], [4.1, 4.2, 4.27, 4.27, 4.27, 4.27, 4.4, 4.5, 4.6, 4.7, 4.8, 4.92]), { from: 3, pct: 58.3 });
  // Daring Poro: a new cheapest copy at 57.90, near enough to the 98 it sells for to be real, and there to buy.
  assert.deepEqual(move([93.5, 93.5, 93.48, 93.27, 93.27, 59.93, 60.87, 59.8, 59.8, 57.9, 57.9, 57.9], [...flat(106.14, 7), ...flat(98.18, 5)]), { from: 93.27, pct: -37.9 });
  // The same fall with no market price to check it by is left out.
  assert.equal(move([93.5, 93.5, 93.48, 93.27, 93.27, 59.93, 60.87, 59.8, 59.8, 57.9, 57.9, 57.9]), null);
});

test("a wrong copy that turned up is not a drop, and neither is the end of a price nobody paid", () => {
  // Riven, "-97%" on 8 December: a US$17.73 listing of another printing beside a market price of 997.
  assert.equal(move([...flat(589.11, 10), 17.73, 17.73], [...flat(1027.31, 8), ...flat(997.51, 4)]), null);
  // Jax, "-39%": one shop had asked 2,399.99 for a card that sells for 1,462.49.
  assert.equal(move([...flat(2399.99, 6), ...flat(1462.49, 5)], flat(1462.49, 11)), null);
});

test("no price around a week ago, no change, or a market price gone stale: nothing to show", () => {
  assert.equal(weeklyMove([]), null);
  assert.equal(move([5, 6, 7]), null, "three days of history is not a week");
  assert.equal(move(flat(5)), null);
  const old = days(flat(2, 12), END - 5 * 86_400_000);
  assert.equal(weeklyMove(days([...flat(1, 8), ...flat(2, 4)]), old), null, "a market price five days old vouches for nothing");
});

test("a recent high is a price the card had on three days, and a stray copy today is not value", () => {
  const value = (low: number[], market: number[] = []) => {
    const h = belowRecentHigh(days(low), days(market));
    return h && { high: h.highCents / 100, pct: Math.round(h.pct * 10) / 10 };
  };
  assert.equal(value([330, 330, 330, 330, 947.24, 330, 330, 330, 951.93, 330, 330, 330]), null, "two dear days are no high");
  assert.deepEqual(value([12, 12.63, 12.63, 12.63, 10, 9, 9, 8.42, 9, 8.42, 7.19, 7.49], flat(9.97)), { high: 12.63, pct: 40.7 });
  assert.equal(value([...flat(589.11, 10), 17.73, 17.73], flat(1000)), null, "a US$17.73 listing of a US$1,000 card");
  assert.equal(value([...flat(5000, 6), ...flat(2743.73, 6)], flat(2743.74)), null, "nobody bought at 5,000");
  assert.equal(value([9, 9, 9, 5]), null, "four days are no history to have a high in");
});

test("the week's lists are built from it, and a card nobody has in stock on the newest day sits out", () => {
  const src = readFileSync("src/lib/price-history.ts", "utf8");
  const compute = src.slice(src.indexOf("async function computePriceMovers"), src.indexOf("export type RecentUpdate"));
  assert.match(compute, /weeklyMove\(pts, market\)/);
  assert.match(compute, /belowRecentHigh\(pts, market\)/);
  assert.match(compute, /if \(last\.t !== newest \|\| last\.v < MIN_CENTS\) continue;/);
});
