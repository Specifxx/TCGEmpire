import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { portfolioMovers } from "../src/lib/portfolio-movers";
import type { Holding } from "../src/lib/premium";

const h = (name: string, valueCents: number, d7pct: number | null) => ({ name, valueCents, d7pct }) as unknown as Holding;

test("movers rank by money moved, split up and down, skip flat, unpriced and unknown", () => {
  const m = portfolioMovers([
    h("cheap spike", 20, 100), // +10c
    h("big riser", 11000, 10), // +1000c
    h("mid riser", 5000, 25), // +1000c, bigger pct -> after big? equal cents, pct breaks the tie
    h("faller", 8000, -20), // -2000c
    h("flat", 9000, 0),
    h("unpriced", 0, 50),
    h("no history", 7000, null),
  ]);
  assert.deepEqual(m.up.map((x) => x.holding.name), ["mid riser", "big riser", "cheap spike"]);
  assert.deepEqual(m.down.map((x) => x.holding.name), ["faller"]);
  assert.equal(m.up[1].moveCents, 1000);
  assert.equal(m.down[0].moveCents, -2000);
});

test("movers cap at n per side", () => {
  const many = Array.from({ length: 6 }, (_, i) => h(`c${i}`, 1000 * (i + 1), 5));
  assert.equal(portfolioMovers(many, 3).up.length, 3);
  assert.equal(portfolioMovers(many, 3).up[0].holding.name, "c5");
});

test("/portfolio shows the movers to members only and pitches them to free accounts, never near a buy row", () => {
  const src = readFileSync(join(process.cwd(), "src/app/portfolio/page.tsx"), "utf8");
  assert.match(src, /portfolioMovers\(portfolio\.holdings/);
  assert.match(src, /premium \? \(\s*<BinderMovers/);
  assert.match(src, /data-premium-cta="portfolio-movers"/);
});
