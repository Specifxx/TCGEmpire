import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SALE, saleHonoured, saleOn, salePrice } from "../src/lib/premium-sale";

// The New Year offer (owner, 1 January 2027: "lets give a new year discount for premium"). src/lib/premium-sale.ts is the same on every site.

test("20% off, to the cent Stripe charges", () => {
  assert.deepEqual([5.99, 49.99, 9.99, 79.99].map(salePrice), [4.79, 39.99, 7.99, 63.99]);
});

test("it ends by itself at midnight US Pacific after 10 January, and checkout honours it an hour longer", () => {
  const end = Date.parse("2027-01-11T00:00:00-08:00");
  assert.equal(SALE.endsAt, end);
  assert.equal(saleOn(end - 1), true);
  assert.equal(saleOn(end), false);
  assert.equal(saleHonoured(end + 3_599_999), true);
  assert.equal(saleHonoured(end + 3_600_000), false);
});

test("pages read the clock in the browser, and a plan never loses its normal price", () => {
  assert.match(readFileSync("src/components/plans/sale.tsx", "utf8"), /useEffect\(\(\) => setOn\(saleOn\(\)\), \[\]\)/);
  const page = readFileSync("src/components/plans/PlanPage.tsx", "utf8");
  assert.match(page, /const sale = useSale\(\) && canBuy && checkoutLive && \(!level \|\| !!member\?\.canCheckout\)/);
  assert.match(page, /\(t === "silver" \|\| t === "gold"\)/);
  assert.match(page, /for your first year, then \$\{usd\(p\.year\)\} a year/);
});
