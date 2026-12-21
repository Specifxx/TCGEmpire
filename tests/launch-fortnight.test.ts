import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildReleaseEmail, launchStockFact, msrpSignupOpen, MSRP_ALERT_WINDOW_DAYS, type LaunchProduct } from "../src/lib/release-alerts";
import { isAtMsrp, msrpCents } from "../src/lib/msrp";

// Launch fortnight (2026-12-21): the "in stock under MSRP" signup and the launch board.

const p = (over: Partial<LaunchProduct>): LaunchProduct => ({
  name: "Legacy Booster Box",
  productType: "Booster Box",
  priceCents: null,
  storeName: null,
  msrpCents: 12000,
  ...over,
});

test("Legacy uses its own published MSRP, never the generic table's, and none where none is published", () => {
  assert.equal(msrpCents("Booster Box", "US", "LGC"), 12000);
  assert.equal(msrpCents("Bundle", "US", "LGC"), 3499);
  assert.equal(msrpCents("Booster Box", "AU", "LGC"), null);
  assert.equal(msrpCents("Booster Case", "US", "LGC"), null);
  // Other sets keep the generic table.
  assert.equal(msrpCents("Booster Box", "US", "RAD"), msrpCents("Booster Box", "US"));
  assert.equal(isAtMsrp(13000, "Booster Box", "US", "LGC"), false);
  assert.equal(isAtMsrp(12200, "Booster Box", "US", "LGC"), true); // 2% tolerance
});

test("launch stock: fires only when a product is in stock at or under MSRP", () => {
  assert.equal(launchStockFact("US", [p({ priceCents: 15999, storeName: "A" })]), null);
  assert.equal(launchStockFact("US", [p({ priceCents: null })]), null);
  const f = launchStockFact("US", [p({ priceCents: 15999 }), p({ name: "Vault", productType: "Bundle", priceCents: 3400, msrpCents: 3499, storeName: "B" })]);
  assert.ok(f);
  assert.equal(f.basis, "msrp");
  assert.deepEqual(f.products.map((x) => x.name), ["Vault"]);
});

test("launch stock: with no MSRP published in a market, the first booster box in stock, labelled as such", () => {
  const f = launchStockFact("AU", [p({ msrpCents: null, priceCents: 29999, storeName: "C" }), p({ name: "Vault", productType: "Bundle", msrpCents: null, priceCents: 6000 })]);
  assert.ok(f);
  assert.equal(f.basis, "instock");
  assert.deepEqual(f.products.map((x) => x.name), ["Legacy Booster Box"]);
  const e = buildReleaseEmail("Legacy", "/sets/legacy", [f], "/legacy-preorders");
  assert.match(e.subject, /in stock in Australia/);
  assert.ok(e.lines.some((l) => /No list price/.test(l)));
  assert.ok(!/MSRP/.test(e.lines[0]));
  assert.equal(e.cta.url.endsWith("/legacy-preorders"), true);
});

test("MSRP signup stays open through the launch weeks, then closes", () => {
  const set = { comingSoon: true, releasedOn: "2027-01-29" };
  assert.equal(msrpSignupOpen(set, Date.parse("2027-01-05T00:00:00Z")), true);
  assert.equal(msrpSignupOpen(set, Date.parse("2027-02-10T00:00:00Z")), true);
  assert.equal(msrpSignupOpen(set, Date.parse("2027-01-29T00:00:00Z") + (MSRP_ALERT_WINDOW_DAYS + 1) * 86_400_000), false);
});

test("an msrp row never gets the singles/restock emails", () => {
  const run = readFileSync("src/lib/release-alerts-run.ts", "utf8");
  assert.match(run, /scope: \{ not: MSRP_SCOPE \}/);
});

test("the signup is on the Legacy pre-order page and hub; the board only after release", () => {
  const page = readFileSync("src/app/legacy-preorders/page.tsx", "utf8");
  assert.match(page, /<MsrpAlertSignup/);
  assert.match(page, /launchWindow && !stillUpcoming && \(\s*<LaunchBoard/);
  assert.match(readFileSync("src/components/sets/LegacyHub.tsx", "utf8"), /<MsrpAlertSignup/);
});

test("launch board counts real stores only: in stock, sold out, cheapest", async () => {
  const { launchBoardRows } = await import("../src/components/LaunchBoard");
  const now = Date.parse("2027-01-29T12:00:00Z");
  const fresh = new Date(now - 3600_000).toISOString();
  const l = (retailer: string, priceCents: number, inStock: boolean) => ({ retailer, retailerName: retailer, priceCents, url: "https://x", inStock, lastSeen: fresh });
  const { rows, checkedAt } = launchBoardRows(
    [
      {
        groupKey: "LGC|Booster Box", name: "Legacy Booster Box", productType: "Booster Box", setCode: "LGC", imageUrl: null,
        lowestPriceCents: 9000, storeCount: 2, msrpCents: 12000, atMsrp: true, overMsrpPct: null, firstSeenAt: null,
        listings: [l("ebay_us", 9000, true), l("tcgplayer", 9500, true), l("storea", 13000, true), l("storeb", 12500, true), l("storec", 11000, false)],
      },
    ],
    now,
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].inStock, 2);
  assert.equal(rows[0].soldOut, 1);
  assert.equal(rows[0].lowestCents, 12500);
  assert.equal(checkedAt, Date.parse(fresh));
});
