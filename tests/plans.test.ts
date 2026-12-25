import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DIAMOND_PRICE, GOLD_PRICE, GOLD_TOOLS, SILVER_NEXT, SILVER_NOW, has, perMonth, savingPct, usd, yearSaving } from "../src/lib/plans";
import { DIAMOND_AMOUNT, DIAMOND_ANNUAL_AMOUNT, GOLD_AMOUNT, GOLD_ANNUAL_AMOUNT, levelAtLeast, planLevel } from "../src/lib/plan-level";
import { PREMIUM_NEXT_ANNUAL_AMOUNT, PREMIUM_NEXT_PRICE_AMOUNT } from "../src/lib/site";
import { PREVIEW_ROWS, previewOf, viewOf, type GoldFile, type GoldRow } from "../src/lib/gold-tools";

test("the page shows what Stripe bills", () => {
  assert.equal(usd(GOLD_PRICE.month), GOLD_AMOUNT);
  assert.equal(usd(GOLD_PRICE.year), GOLD_ANNUAL_AMOUNT);
  assert.equal(usd(DIAMOND_PRICE.month), DIAMOND_AMOUNT);
  assert.equal(usd(DIAMOND_PRICE.year), DIAMOND_ANNUAL_AMOUNT);
  assert.equal(usd(SILVER_NEXT.month), PREMIUM_NEXT_PRICE_AMOUNT);
  assert.equal(usd(SILVER_NEXT.year), PREMIUM_NEXT_ANNUAL_AMOUNT);
});

test("a yearly price never reads cheaper than it is", () => {
  for (const p of [SILVER_NOW, SILVER_NEXT, GOLD_PRICE, DIAMOND_PRICE]) {
    assert.ok(Math.abs(perMonth(p) * 12 - p.year) < 0.13);
    assert.ok(yearSaving(p) > 0 && savingPct(p) < 40);
  }
});

test("levels: an old Premium account is Silver, an expired one is nothing", () => {
  const later = new Date(Date.now() + 1e8);
  assert.equal(planLevel({ premiumUntil: later, premiumTier: "premium" }), "silver");
  assert.equal(planLevel({ premiumUntil: later, premiumTier: null }), "silver");
  assert.equal(planLevel({ premiumUntil: later, premiumTier: "gold" }), "gold");
  assert.equal(planLevel({ premiumUntil: new Date(0), premiumTier: "diamond" }), null);
  assert.ok(levelAtLeast("diamond", "gold") && !levelAtLeast("silver", "gold") && !has(null, "silver"));
});

const row = (i: number, o: Partial<GoldRow> = {}): GoldRow => ({
  id: String(i), name: `Card ${i}`, href: `/card/${i}`, img: null, set: "Set", kind: "single", now: 400, p1: 2, p7: 5 + i, p30: 9, stores: 4, s14: 8, lo: 390, hi: 600, up: 4, score: 80, med: 520, spark: [1, 2, 3], ...o,
});
const file: GoldFile = {
  v: 1, market: "US", currency: "USD", through: "2026-12-25", days: 60, rows: Array.from({ length: 12 }, (_, i) => row(i)),
  stores: [
    { name: "A", p: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i, 400])) },
    { name: "B", p: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i, 450])) },
    { name: "C", p: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i, 500])) },
    { name: "D", p: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i, 500])) },
  ],
};

test("every tool draws rows, and the free page never carries more than the first few", () => {
  for (const t of GOLD_TOOLS) {
    const all = viewOf(t.id, file);
    assert.ok(all.rows.length > 0, t.id);
    assert.ok(previewOf(t.id, file).rows.length <= PREVIEW_ROWS, t.id);
    for (const r of all.rows) assert.equal(r.cells.length, all.cols.length, t.id);
  }
  assert.equal(viewOf("store-report", file, { a: "B" }).stats?.[1].v, "2", "B is cheapest only where A has none");
  assert.equal(viewOf("stock-gaps", file, { a: "A" }).total, 2);
});

test("the Gold data is stores' own prices: no marketplace is read, and the page says so", () => {
  const src = readFileSync("scripts/build-gold.ts", "utf8");
  assert.match(src, /NOT_A_STORE|isMarketplace|store-history/, "marketplaces are left out");
  for (const f of ["src/lib/plans.ts", "src/components/plans/PlanPage.tsx"]) assert.doesNotMatch(readFileSync(f, "utf8"), /most popular|testimonial"/i, `${f}: no claim we cannot show`);
});
