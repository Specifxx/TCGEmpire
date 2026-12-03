import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pct, toRows } from "../src/lib/watch-funnel";
import { announceBuyClick } from "../src/lib/buy-click-event";

test("pct is a whole percent, and a dash for an empty cohort", () => {
  assert.equal(pct(1, 4), "25%");
  assert.equal(pct(0, 0), "—");
});

test("toRows turns the database's bigint counts into numbers", () => {
  const [r] = toRows([{ key: "2026-11-30", accounts: BigInt(10), watched7: BigInt(4), returned: BigInt(5), returned_watched: BigInt(3), returned_unwatched: BigInt(2) }]);
  assert.deepEqual(r, { key: "2026-11-30", accounts: 10, watched7: 4, returned: 5, returnedWatched: 3, returnedUnwatched: 2 });
});

test("a sealed buy click is announced without a card id; a click naming nothing is not", () => {
  const seen: unknown[] = [];
  const g = globalThis as unknown as { window?: unknown; CustomEvent?: unknown };
  const prev = { w: g.window, c: g.CustomEvent };
  g.CustomEvent = class { type: string; detail: unknown; constructor(t: string, i: { detail: unknown }) { this.type = t; this.detail = i.detail; } };
  g.window = { dispatchEvent: (e: { detail: unknown }) => seen.push(e.detail) };
  try {
    announceBuyClick(undefined, undefined);
    announceBuyClick(undefined, "sealed");
    announceBuyClick("abc", "single");
  } finally {
    g.window = prev.w;
    g.CustomEvent = prev.c;
  }
  assert.deepEqual(seen, [{ cardId: undefined, kind: "sealed" }, { cardId: "abc", kind: "single" }]);
});

test("the sealed follow-up is inline: no overlay, no timer, mounted on the sealed page", () => {
  const src = readFileSync("src/components/SealedBuyFollowUp.tsx", "utf8").replace(/\/\/[^\n]*/g, "");
  assert.doesNotMatch(src, /\bfixed\b|z-\[|Dialog|setTimeout|setInterval/);
  assert.match(readFileSync("src/components/SealedProductView.tsx", "utf8"), /<SealedBuyFollowUp /);
});
