// "See what's moving before you buy" (owner, 2026-12-28): the home page's one section of moving prices.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { boardAt, movingBoards, MOVING_ROWS } from "../src/lib/home-moving";
import { readGold } from "../src/lib/gold-file";
import type { TopDeals } from "../src/lib/top-deals";

const read = (p: string) => readFileSync(p, "utf8");
const boards = read("src/components/home/MovingBoards.tsx");
const css = read("src/app/globals.css");
const block = css.slice(css.indexOf("/* moving:start"), css.indexOf("/* moving:end */"));

const deal = (n: number) => ({ href: `/card/c${n}`, title: `Card ${n}`, subtitle: "Origins", imageUrl: null, priceCents: 1000 + n, pctLabel: 20 + n, card: null });
const deals = (n: number) => ({ savingsVsMarket: Array.from({ length: n }, (_, i) => deal(i)), priceDrops: Array.from({ length: n }, (_, i) => deal(i)), risingCards: Array.from({ length: n }, (_, i) => deal(i)) }) as unknown as TopDeals;

test("six boards, in the owner's order, from the prepared file and the page's own deals", () => {
  const all = movingBoards(readGold("US"), deals(6), "USD");
  const ids = ["movers", "vanishing-stock", "price-gaps", "savings", "price-drops", "rising"];
  assert.deepEqual(all.map((b) => b.id), ids.filter((id) => all.some((b) => b.id === id)));
  assert.deepEqual(all.slice(-3).map((b) => b.id), ids.slice(3));
  for (const b of all) {
    assert.ok(b.rows.length >= 2 && b.rows.length <= MOVING_ROWS, b.id);
    for (const r of b.rows) {
      assert.match(r.href, /^\/(card|sealed)\//, "a real product page");
      assert.ok(r.price && r.badge && !/undefined|NaN/.test(r.price + r.badge), r.key);
    }
  }
});

test("a board with nothing real in it is not drawn", () => {
  assert.deepEqual(movingBoards(null, deals(1), "USD"), []);
  assert.deepEqual(movingBoards(null, undefined, "USD"), []);
  assert.deepEqual(movingBoards(null, deals(2), "USD").map((b) => b.id), ["savings", "price-drops", "rising"]);
});

test("what a visitor without a plan reads is what it was, and Rising says Score, never a price change", () => {
  const all = movingBoards(readGold("US"), deals(4), "USD");
  const free = Object.fromEntries(all.map((b) => [b.id, b.free]));
  assert.equal(free.savings, 1);
  assert.equal(free.rising, 1);
  assert.equal(free["price-drops"], Infinity);
  for (const id of ["movers", "vanishing-stock", "price-gaps"]) if (id in free) assert.equal(free[id], 2);
  assert.equal(all.find((b) => b.id === "rising")!.rows[0].badge, "Score 20");
});

test("the boards shift with the page's own scroll: nothing pinned, no autoplay, never backwards past an end", () => {
  assert.deepEqual([-1, 0, 0.2, 0.5, 0.99, 3].map((p) => boardAt(p, 6)), [0, 0, 1, 3, 5, 5]);
  assert.doesNotMatch(boards, /setInterval|scrollIntoView|window\.scrollTo/);
  assert.doesNotMatch(block, /position: (sticky|fixed)|infinite/);
  assert.match(boards, /if \(taken\.current\) return;/, "the visitor's own choice ends the shifting");
  assert.match(boards, /prefers-reduced-motion: reduce/);
  assert.match(block, /@media \(prefers-reduced-motion: no-preference\) \{\s*@supports \(animation-timeline: view\(\)\)/);
});

test("the tabs work by tap and by keyboard, and every row is a link in the server's HTML", () => {
  for (const re of [/role="tablist"/, /role="tab"/, /role="tabpanel"/, /aria-selected=/, /ArrowRight/, /ArrowLeft/, /"Home"/, /"End"/, /tabIndex=\{i === at \? 0 : -1\}/]) assert.match(boards, re);
  assert.match(boards, /<Link href=\{row\.href\} prefetch=\{false\}/);
  assert.match(boards, /b\.rows\.map\(/);
});

test("every home draws it once, in the place of the boxes shelf, Top Deals and the Premium block", () => {
  for (const f of ["src/app/page.tsx", "src/components/home/RegionHome.tsx"]) {
    const src = read(f);
    assert.equal(src.split("<HomeMoving ").length, 2, f);
    assert.doesNotMatch(src, /<(HomeBoxShelf|TodaysTopDeals|HomePremiumBand|UsCheapestRow)\b/, f);
  }
  assert.doesNotMatch(read("src/components/home/HomeMoving.tsx"), /prisma|unstable_cache|await/, "prepared data only");
});
