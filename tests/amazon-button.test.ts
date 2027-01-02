// The Amazon row's button is the same style as every other store row
// (mobile test BUG-02, 2026-12-02): the old amber .btn-amazon made the
// unpriced "Check on Amazon" row the most eye-catching button on the board
// while showing no price at all. The 2026-11-18 amber decision is overridden
// by that fix. The quick views carry a real "See full page" button.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");

test("the priced and the unpriced Amazon rows use the same button style as the other rows", () => {
  const live = read("src/components/AmazonLiveSlot.tsx");
  const check = read("src/components/AmazonCheckRow.tsx");
  assert.match(live, /className="btn-buy /);
  assert.doesNotMatch(live, /btn-amazon/);
  assert.match(check, /<MarketCheckRow\s+shop="amazon"/);
  const row = read("src/components/MarketCheckRow.tsx");
  assert.match(row, /\bbtn-buy\b|buyButtonClass\(/);
  assert.match(row, /checkButtonLabel\(shop\)/);
  assert.match(live, /retailer="amazon_sealed"/);
});

test("every quick view has a prominent See full page button", () => {
  for (const f of ["src/components/QuickView.tsx", "src/components/SealedQuickView.tsx", "src/components/pokemon/PokemonQuickView.tsx"]) {
    const src = read(f);
    assert.match(src, /data-quickview-fullpage className="btn-primary[^"]*min-h-11[^"]*w-full/, f);
    assert.match(src, /See full page: price history and details/, f);
  }
});
