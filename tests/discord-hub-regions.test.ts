import { test } from "node:test";
import assert from "node:assert/strict";
import { dealMark, HUB_REGION_ROOMS, pickHubDeals, planRegionRooms, postedDropIds, roomForMarket } from "../src/lib/discord/hub-regions";
import type { Drop, Product, Store } from "../src/lib/discord/deals-feed";

const now = Date.parse("2026-12-03T06:00:00Z");
const at = "2026-12-03T01:00:00Z";
const stores = new Map<string, Store>([
  ["a", { key: "a", name: "Shop A", base: "https://a.example", market: "US" }],
  ["n", { key: "n", name: "Shop N", base: "https://n.example", market: "NZ" }],
  ["s", { key: "s", name: "Shop S", base: "https://s.example", market: "SG" }],
]);
const products = new Map<number, Product>([1, 2, 3].map((id) => [id, { id, slug: `p${id}`, name: `Product ${id}` }]));
const summary = Object.fromEntries([1, 2, 3].map((id) => [String(id), { t: { Normal: { market: 10000 } }, b: [] }]));

test("every market Bill named has a room; NZ shares Australia's", () => {
  for (const m of ["US", "UK", "CA", "AU", "NZ", "EU"]) assert.ok(roomForMarket(m), m);
  assert.equal(roomForMarket("NZ")?.key, "aunz");
  assert.equal(roomForMarket("SG"), null);
  assert.equal(new Set(HUB_REGION_ROOMS.map((r) => r.name)).size, HUB_REGION_ROOMS.length);
});

test("rooms are found by plain name, so only missing ones are made", () => {
  const p = planRegionRooms([
    { id: "c", name: "DEALS BY REGION", type: 4 },
    { id: "u", name: "us-deals", type: 0 },
  ]);
  assert.equal(p.category, "c");
  assert.equal(p.existing.us, "u");
  assert.equal(p.create.length, HUB_REGION_ROOMS.length - 1);
});

test("deals go to their market's room, once", () => {
  const drops: Drop[] = [
    { id: "d1", at, kind: "drop", p: 1, s: "a", c: 8000, was: 10000 },
    { id: "d2", at, kind: "drop", p: 2, s: "n", c: 8000, was: 10000 },
    { id: "d3", at, kind: "drop", p: 3, s: "s", c: 8000, was: 10000 },
  ];
  const picks = pickHubDeals(drops, stores, products, summary, new Set(), now);
  assert.deepEqual(picks.map((p) => p.room).sort(), ["aunz", "us"]);
  for (const p of picks) assert.ok(p.content.endsWith(dealMark(p.dropId)) && p.content.includes("hub-region"));
  const seen = postedDropIds(picks.map((p) => p.content));
  assert.deepEqual([...seen].sort(), ["d1", "d2"]);
  assert.equal(pickHubDeals(drops, stores, products, summary, seen, now).length, 0);
});
