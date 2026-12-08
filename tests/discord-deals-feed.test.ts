import { test } from "node:test";
import assert from "node:assert/strict";
import { pickFeed, PER_REGION, storeUrl, type Drop, type Product, type Store } from "../src/lib/discord/deals-feed";

const now = Date.parse("2026-12-03T06:00:00Z");
const at = "2026-12-03T01:00:00Z";
const stores = new Map<string, Store>([
  ["a", { key: "a", name: "Shop A", base: "https://a.example", market: "US" }],
  ["b", { key: "b", name: "Shop B", base: "https://b.example", market: "AU" }],
]);
const products = new Map<number, Product>([1, 2, 3, 4, 5].map((id) => [id, { id, slug: `p${id}`, name: `Product ${id}` }]));
const summary = Object.fromEntries([1, 2, 3, 4, 5].map((id) => [String(id), { t: { Normal: { market: 10000 } }, b: [["a", 9000, 1, `p${id}?variant=1`]] }]));

test("price drops post, biggest first, capped per region", () => {
  const drops: Drop[] = [1, 2, 3, 4, 5].map((p) => ({ id: `d${p}`, at, kind: "drop", p, s: "a", c: 10000 - p * 500, was: 10000 }));
  const out = pickFeed(drops, stores, products, summary, new Set(), now);
  assert.equal(out.length, PER_REGION);
  assert.equal(out[0].dropId, "d5");
  assert.match(out[0].content, /25% lower now/);
  // the forum list previews the first lines as raw text: no link markup there (hub quality bar, 2026-12-08)
  assert.doesNotMatch(out[0].content.split("\n").slice(0, 2).join("\n"), /\]\(|https?:/);
  assert.doesNotMatch(out[0].content, /ebay|tcgplayer\.com/i);
});

test("restocks only in the US and only at or under market; old and posted ones skipped", () => {
  const drops: Drop[] = [
    { id: "r1", at, kind: "restock", p: 1, s: "a", c: 9500 },
    { id: "r2", at, kind: "restock", p: 2, s: "a", c: 12000 },
    { id: "r3", at, kind: "restock", p: 3, s: "b", c: 5000 },
    { id: "old", at: "2026-11-30T00:00:00Z", kind: "drop", p: 4, s: "a", c: 5000, was: 10000 },
    { id: "dup", at, kind: "drop", p: 5, s: "a", c: 5000, was: 10000 },
  ];
  const posted = new Set(["product 5 - us$50.00 at shop a"]);
  assert.deepEqual(pickFeed(drops, stores, products, summary, posted, now).map((p) => p.dropId), ["r1"]);
});

test("store links stay on the store's own host", () => {
  const s = stores.get("a")!;
  assert.equal(storeUrl(s, { b: [["a", 1, 1, "x?variant=2"]] }), "https://a.example/products/x?variant=2");
  assert.equal(storeUrl(s, { b: [["a", 1, 1, "https://evil.example/products/x"]] }), null);
});
