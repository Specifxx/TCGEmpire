import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");

const group = (key: string, o: { tcg?: number | null; img?: string | null; stores?: number; inStock?: boolean } = {}) => ({
  groupKey: key,
  name: key,
  setCode: null,
  imageUrl: o.img === undefined ? `https://img/${key}.jpg` : o.img,
  storeCount: o.stores ?? 1,
  listings: o.tcg === null ? [{ retailer: "shop", priceCents: 1000, url: "https://shop", inStock: true }] : [{ retailer: "tcgplayer", priceCents: o.tcg ?? 10000, url: `https://www.tcgplayer.com/product/${key}`, inStock: o.inStock ?? true }],
});

test("the TCGplayer rails show sealed products with a TCGplayer row and a photo, most popular first", async () => {
  const { sealedTcgPicks } = await import("../src/lib/sealed-tcg-picks");
  const groups = [group("A|Pack"), group("B|Booster Box"), group("C|Bundle", { tcg: null }), group("D|Bundle", { img: null }), group("E|Pack", { inStock: false })];
  const demand = { views: { "/sealed/b-booster-box": [300, 80] as [number, number], "/sealed/a-pack": [20, 5] as [number, number] } };
  const picks = sealedTcgPicks(groups, demand, 10, () => false, "2026-12-08");
  assert.deepEqual(picks.map((p) => p.cardId), ["b-booster-box", "a-pack"], "most viewed first; no TCGplayer row, photo or stock, no tile");
  assert.match(picks[0].url, /tcgplayer\.com\/product\/B/);
  assert.equal(sealedTcgPicks(groups, demand, 1).length, 1);
});

test("both rails start with the most popular: dealt alternately, five a side", async () => {
  const { splitSides } = await import("../src/components/GutterAds");
  const { left, right } = splitSides([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(left, [1, 3, 5, 7, 9]);
  assert.deepEqual(right, [2, 4, 6, 8, 10]);
  assert.deepEqual(splitSides([1, 2, 3]), { left: [1, 3], right: [2] });
});

test("/api/mini-picks serves sealed TCGplayer picks, not chase cards", () => {
  const s = readFileSync(join(ROOT, "src/app/api/mini-picks/route.ts"), "utf8");
  assert.match(s, /sealedTcgPicks\(/);
  assert.doesNotMatch(s, /cachedTcgPicks/);
});

test("boxes and cases first (owner, 2026-12-18, replaces strict popularity of 2026-12-08): a box leads a pack with more views; sets by popularity", async () => {
  const { sealedTcgPicks } = await import("../src/lib/sealed-tcg-picks");
  const groups = [group("X|Booster Box", { tcg: 50000, stores: 9 }), group("Y|Pack", { tcg: 500, stores: 1 }), group("Y|Booster Box", { tcg: 40000, stores: 3 })];
  const demand = {
    views: {
      "/sealed/x-booster-box": [20, 10] as [number, number],
      "/sealed/y-pack": [40, 20] as [number, number],
      "/sealed/y-booster-box": [30, 10] as [number, number],
    },
  };
  assert.deepEqual(sealedTcgPicks(groups, demand, 10, () => false, "2026-12-08").map((p) => p.cardId), ["y-booster-box", "x-booster-box", "y-pack"]);
});
