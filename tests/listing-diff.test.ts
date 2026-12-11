import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CONTENT_SQL, HASHED_COLUMNS, contentDigest, planListingDiff, rowContent, shortHash } from "../src/lib/public-data/listing-diff";

// The listings export reads only changed rows (2026-12-11, Neon transfer).
// No test here may reach a database, so these pin the JS side and the shape
// of the SQL twin; the pair was checked byte-for-byte against Postgres 16 on
// a copy of the live snapshot (245,588 rows) when it was written.

const row = (over: Record<string, unknown> = {}) => ({
  cardId: "c1",
  retailer: "plenty",
  retailerName: "Plenty of Games",
  title: "Lee Sin – Centered ★",
  url: "https://example.com/p/1",
  condition: null,
  isFoil: false,
  priceCents: 4600,
  shippingCents: null,
  currency: "AUD",
  inStock: true,
  derived: null,
  country: "AU",
  ...over,
});

test("the content leaves lastSeen out and marks nulls apart from text", () => {
  assert.equal(rowContent(row({ lastSeen: new Date(1) })), rowContent(row({ lastSeen: new Date(2) })));
  assert.notEqual(rowContent(row({ condition: null })), rowContent(row({ condition: "" })));
  assert.notEqual(rowContent(row({ derived: null })), rowContent(row({ derived: false })));
  assert.notEqual(rowContent(row({ priceCents: 4600 })), rowContent(row({ priceCents: 4601 })));
});

test("the SQL twin covers the same columns in the same order", () => {
  const cols = [...CONTENT_SQL.matchAll(/"([A-Za-z]+)"/g)].map((m) => m[1]);
  const order = cols.filter((c, i) => cols.indexOf(c) === i);
  assert.deepEqual(order, [...HASHED_COLUMNS]);
  assert.doesNotMatch(CONTENT_SQL, /lastSeen/);
});

test("unchanged rows are rebuilt with the database's lastSeen; changed and new ones are fetched", () => {
  const a = row();
  const b = row({ cardId: "c2", url: "https://example.com/p/2" });
  const bNew = { ...b, priceCents: 999 };
  const c = row({ cardId: "c3", url: "https://example.com/p/3" });
  const db = [a, bNew, c].map((r, i) => ({ h: shortHash(rowContent(r)), m: 29_000_000 + i }));
  const plan = planListingDiff(db, [a, b]);
  assert.equal(plan.reused.length, 1);
  assert.deepEqual(plan.reused[0].lastSeen, new Date(29_000_000 * 60_000));
  assert.equal(rowContent(plan.reused[0]), rowContent(a));
  assert.deepEqual(plan.fetch.sort(), [shortHash(rowContent(bNew)), shortHash(rowContent(c))].sort());
});

test("a hash the snapshot holds fewer times than the database is fetched in full", () => {
  const a = row();
  const plan = planListingDiff([{ h: shortHash(rowContent(a)), m: 1 }, { h: shortHash(rowContent(a)), m: 2 }], [a]);
  assert.equal(plan.reused.length, 0);
  assert.equal(plan.fetch.length, 1);
});

test("the digest ignores row order and lastSeen, and moves with content", () => {
  const a = row();
  const b = row({ cardId: "c2" });
  assert.equal(contentDigest([a, b]), contentDigest([{ ...b, lastSeen: new Date() }, a]));
  assert.notEqual(contentDigest([a, b]), contentDigest([a, { ...b, inStock: false }]));
});

test("the exporter checks the rebuilt rows and falls back to a full read", () => {
  const src = readFileSync(join(process.cwd(), "scripts/export-public-data.ts"), "utf8");
  assert.match(src, /check\.n !== rows\.length \|\| check\.digest !== digest/);
  assert.match(src, /\(model === "RetailerPrice" \? await readListingsByDiff\(dir\) : null\) \?\? \(await readAll\(model\)\)/);
  assert.match(src, /EXPORT_FULL_LISTINGS/);
});

test("the diff gives up for a full read when most rows are new", () => {
  const src = readFileSync(join(process.cwd(), "scripts/export-public-data.ts"), "utf8");
  assert.match(src, /if \(plan\.fetch\.length > hashed\.length \/ 2\) \{[\s\S]*?return null;/);
});

test("the auction gate measures from the last REAL sweep, not from a tick it turned down", () => {
  // A CI tick whose sweep job is skipped still ends "success": reading the newest successful run as the
  // last sweep let every quiet tick reset the 3.5-hour clock (review, 2026-12-11).
  const wf = readFileSync(join(process.cwd(), ".github/workflows/refresh-auctions.yml"), "utf8");
  assert.doesNotMatch(wf, /status=success&per_page=1"/);
  assert.match(wf, /if \[ "\$event" != "workflow_run" \]; then last="\$at"; break; fi/);
  assert.match(wf, /select\(\.name == "sweep" and \.conclusion == "success"\)/);
  assert.match(wf, /\n  sweep:\n    needs: gate\n    if: needs\.gate\.outputs\.go == 'true'/);
});
