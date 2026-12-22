import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pickUsRow, usRowLive, US_ROW_START } from "../src/lib/us-row";

// The US buy-row A/B (2026-11-30, DECISIONS.md "US buy row, 50/50 from 3 Dec").
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const now = Date.UTC(2026, 11, 4);
const seen = new Date(now - 3600_000).toISOString();
const offer = (retailer: string, priceCents: number, inStock = true) => ({
  retailer,
  retailerName: retailer.toUpperCase(),
  url: `https://${retailer}.example/p`,
  priceCents,
  inStock,
  lastSeen: seen,
});
const box = (setCode: string, listings: ReturnType<typeof offer>[], productType = "Booster Box") => ({
  groupKey: `${setCode}|${productType}`,
  name: `${setCode} ${productType}`,
  productType,
  setCode,
  imageUrl: null,
  listings,
});

test("the newest set's booster box at its cheapest open US offer", () => {
  const pick = pickUsRow(
    [
      box("OGN", [offer("a", 9000), offer("b", 8000)]),
      box("RAD", [offer("c", 12000), offer("d", 11000), offer("e", 9000, false)]),
      box("RAD", [offer("f", 500)], "Booster Pack"),
    ],
    "RAD",
    now,
  );
  assert.equal(pick?.name, "RAD Booster Box");
  assert.equal(pick?.priceCents, 11000, "a sold-out row is never the price");
  assert.equal(pick?.retailer, "d");
  assert.equal(pick?.storeCount, 2);
  assert.equal(pick?.slug, "rad-booster-box");
});

test("no open newest box: the box with the most open US stores; none at all: no row", () => {
  const pick = pickUsRow(
    [box("RAD", [offer("a", 1, false)]), box("OGN", [offer("a", 9000), offer("b", 9500)]), box("SFD", [offer("c", 7000)])],
    "RAD",
    now,
  );
  assert.equal(pick?.name, "OGN Booster Box");
  assert.equal(pickUsRow([box("RAD", [offer("a", 1, false)])], "RAD", now), null);
});

test("nothing runs before 3 Dec, so the tests ending that day are untouched", () => {
  assert.equal(usRowLive(US_ROW_START - 1), false);
  assert.equal(usRowLive(US_ROW_START), true);
  assert.equal(US_ROW_START, Date.parse("2026-12-03T00:00:00Z"));
});

test("US visitors only, browser only, its own exposure and click events, on the home page alone since its read", () => {
  const c = read("src/components/UsCheapestRow.tsx");
  assert.match(c, /country !== "US"/);
  assert.match(c, /usRowLive\(\)/);
  assert.match(c, /trackEvent\("us_row_seen"/);
  assert.match(c, /trackEvent\("us_row_click"/);
  assert.match(read("src/lib/us-row.ts"), /Math\.random\(\) < 0\.5/);
  assert.match(read("src/app/page.tsx"), /<UsCheapestRow pick=\{usRowPick\} page="home" \/>/);
  for (const p of ["src/components/ArticleView.tsx", "src/app/rising/[token]/page.tsx"]) {
    assert.doesNotMatch(read(p), /UsCheapestRow|getUsRowPick/, `${p}: no lift, so nothing stands above what the reader came for`);
  }
});
