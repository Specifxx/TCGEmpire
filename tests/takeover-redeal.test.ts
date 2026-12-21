import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { redealOnce, REDEAL_KEY } from "../src/lib/takeover-redeal";
import { drawArm } from "../src/lib/takeover-kit";

function mem(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

test("Rift pop-up 50/50 again (20 Dec): a kept TCGplayer arm is dealt again once, between the two stores only", () => {
  const a = mem({ "tko-arm": "tcgplayer" });
  redealOnce(a, () => 0.9);
  assert.equal(a.m.get("tko-arm"), "ebay");
  redealOnce(a, () => 0.1);
  assert.equal(a.m.get("tko-arm"), "ebay", "only once per browser");
  const b = mem({ "tko-arm": "tcgplayer" });
  redealOnce(b, () => 0.1);
  assert.equal(b.m.get("tko-arm"), "tcgplayer");
  const hold = mem({ "tko-arm": "hold" });
  redealOnce(hold, () => 0.9);
  assert.equal(hold.m.get("tko-arm"), "hold", "the holdout stays the holdout");
  const fresh = mem();
  redealOnce(fresh, () => 0.9);
  assert.equal(fresh.m.get("tko-arm"), undefined, "a new browser is drawn by the kit");
  assert.ok(fresh.m.get(REDEAL_KEY));
  redealOnce({ getItem: () => { throw new Error("blocked"); }, setItem: () => {} });
});

test("Rift pop-up: both stores in the kit and the pb1 holdout check; new browsers split evenly outside the holdout", () => {
  const src = readFileSync(new URL("../src/components/SiteTakeover.tsx", import.meta.url), "utf8");
  assert.match(src, /RIFT_STORES: readonly KitStore\[\] = \["tcgplayer", "ebay"\]/);
  assert.match(src, /stores: RIFT_STORES,/);
  assert.match(src, /redealOnce\(localStorage\)[\s\S]*kitArm\(RIFT_STORES, TAKEOVER_HOLDOUT\)/, "re-deal runs before the arm is read");
  assert.match(src, /pb1Click\(true, isTcgHref\(a\.getAttribute\("href"\)\)\)/, "an eBay tile is a paid click, not a TCGplayer one");
  const stores = ["tcgplayer", "ebay"] as const;
  assert.equal(drawArm(stores, 0.2, 0.1), "hold");
  assert.equal(drawArm(stores, 0.2, 0.5), "tcgplayer");
  assert.equal(drawArm(stores, 0.2, 0.7), "ebay");
});
