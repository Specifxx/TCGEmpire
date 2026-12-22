import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BRIEF_ROWS, watchDrops } from "../src/lib/member-brief-pick";
import { MemberBriefCard } from "../src/components/MemberBriefCard";

(globalThis as { React?: typeof React }).React = React; // the JSX runtime tsx uses for components

// "Found for you" on a Premium member's dashboard (DECISIONS.md, 2026-12-22).

test("drops: at least 5% under the start price, most money first, unpriced and older watches left out", () => {
  const got = watchDrops([
    { cardId: "tiny", startCents: 100, nowCents: 50 },
    { cardId: "big", startCents: 10_000, nowCents: 9_000 },
    { cardId: "flat", startCents: 1000, nowCents: 960 },
    { cardId: "up", startCents: 1000, nowCents: 1500 },
    { cardId: "gone", startCents: 1000, nowCents: null },
    { cardId: "old", startCents: null, nowCents: 500 },
  ]);
  assert.deepEqual(got.map((d) => [d.cardId, d.pct]), [["big", 10], ["tiny", 50]]);
  assert.equal(watchDrops(Array.from({ length: 9 }, (_, i) => ({ cardId: `${i}`, startCents: 1000, nowCents: 500 }))).length, BRIEF_ROWS);
});

const draw = (brief: object) =>
  renderToStaticMarkup(createElement(MemberBriefCard, { brief: brief as never, movers: { up: [], down: [] }, currency: "USD" }));

test("nothing found draws nothing; a member's own deals are never confused with everyone's", () => {
  assert.equal(draw({ drops: [], deals: [], dealsAreMine: false }), "");
  const deal = {
    card: { id: "c", name: "Jinx", slug: "jinx", setCode: "OGN", collectorNumber: "001" },
    buyCents: 700, buyStore: "s", buyStoreName: "A Store", buyUrl: "", postageIncluded: false, marketCents: 1000, marketUrl: "", tcgLowCents: null, belowCents: 300, belowPct: 30,
  };
  assert.match(draw({ drops: [], deals: [deal], dealsAreMine: true }), /Cards you watch, under TCGplayer market/);
  const general = draw({ drops: [], deals: [deal], dealsAreMine: false });
  assert.doesNotMatch(general, /you watch/);
  assert.match(general, /Today&#x27;s biggest gaps/);
  assert.match(general, /at A Store/);
});

test("only a Premium member's visit pays for the reads, and every read is capped", () => {
  const read = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
  assert.match(read("app/dashboard/page.tsx"), /premiumTierOf\(user\) === "premium" \? getMemberBrief/);
  const src = read("lib/member-brief.ts");
  assert.equal(src.match(/findMany\(/g)!.length, src.match(/take: /g)!.length);
  assert.doesNotMatch(src, /unstable_cache/);
});
