import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildUsSetRead, usVerdict } from "../src/lib/set-us-read";

// Set pages get a US buyer's read (2026-11-30, DECISIONS.md).
const now = Date.UTC(2026, 11, 1, 12);
const seen = (h: number) => new Date(now - h * 3600_000).toISOString();
const o = (retailer: string, priceCents: number, h = 2, inStock = true) => ({
  retailer,
  retailerName: retailer.toUpperCase(),
  url: `https://${retailer}.example/p`,
  priceCents,
  inStock,
  lastSeen: seen(h),
});
const group = (setCode: string, listings: ReturnType<typeof o>[], msrpCents: number | null = 10000, productType = "Booster Box") => ({
  groupKey: `${setCode}|${productType}`,
  name: `${setCode} ${productType}`,
  productType,
  setCode,
  msrpCents,
  listings,
});
const guide = [
  { id: "a", name: "Alpha", slug: "alpha", priceCents: 500, stores: 3 },
  { id: "b", name: "Beta", slug: null, priceCents: 9000, stores: 1 },
  { id: "c", name: "Gamma", slug: "gamma", priceCents: null, stores: 0 },
];

test("box vs MSRP from the cheapest open US offer; stores cheapest first, one row each, with when we read them", () => {
  const r = buildUsSetRead(
    "RAD",
    "Radiance",
    [group("RAD", [o("x", 12000, 1), o("y", 11500, 5), o("y", 11800), o("z", 9000, 2, false), o("w", 13000, 200)]), group("OGN", [o("q", 1)])],
    guide,
    now,
  );
  assert.equal(r.box?.priceCents, 11500);
  assert.equal(r.box?.overMsrpPct, 15);
  assert.equal(r.box?.openStores, 2, "sold out and stale rows are not open");
  assert.deepEqual(r.stores.map((s) => [s.retailer, s.priceCents, s.checkedHoursAgo]), [["y", 11500, 5], ["x", 12000, 1]]);
  assert.deepEqual(r.chase.map((c) => c.id), ["b", "a"], "dearest first, unpriced cards left out");
  assert.match(r.verdict, /15% over its US MSRP/);
});

test("the verdict is a fixed rule over the numbers, and never claims a missing figure", () => {
  const box = { name: "", slug: "", priceCents: 9000, msrpCents: 10000, overMsrpPct: -10, openStores: 3 };
  assert.match(usVerdict("Radiance", box, true), /at or under its US MSRP today \(\$90\.00 against \$100\.00\)/);
  assert.match(usVerdict("Radiance", { ...box, overMsrpPct: 40 }, true), /40% over .* buy the cards you want as singles/);
  assert.match(usVerdict("Radiance", { ...box, msrpCents: null, overMsrpPct: null }, false), /no published US MSRP/);
  assert.match(usVerdict("Radiance", null, false), /No US store has a Radiance booster box in stock/);
});

test("on the set page's US view only, for a released set", () => {
  const page = readFileSync(join(process.cwd(), "src/app/sets/[set]/page.tsx"), "utf8");
  assert.match(page, /live && country === "US" \? buildUsSetRead\(/);
  assert.match(page, /<SetUsBuyersRead setName=\{set\.name\} read=\{usRead\} \/>/);
});
