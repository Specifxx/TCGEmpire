import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// The phone TCGplayer strip (owner, 2026-12-08): under the rails' width, the in-page mounts show sealed TCGplayer picks, most popular first.
const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const code = (p: string) => readFileSync(join(ROOT, p), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const pick = (i: number) => ({ cardId: `t${i}`, name: `Tcg ${i}`, url: `https://www.tcgplayer.com/product/${i}`, imageUrl: `https://img/${i}.jpg`, priceCents: 200 * i });

test("the strip keeps the picks' order (most popular first), up to eight, tagged tcg_phone, and none under two", async () => {
  const { phoneTcgTiles, PHONE_TCG_MAX } = await import("../src/components/InlineAds");
  const tiles = phoneTcgTiles({ set: "", ebay: [], tcg: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(pick) } as never, "US");
  assert.equal(tiles.length, PHONE_TCG_MAX);
  assert.deepEqual(tiles.map((t) => t.cardId), ["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8"]);
  assert.match(tiles[0].href, /tcg_phone/);
  assert.deepEqual(phoneTcgTiles({ set: "", ebay: [], tcg: [pick(1)] } as never, "US"), []);
});

test("it shows only where the rails do not, is TCGplayer only, labelled, sponsored and never floats", async () => {
  const { PHONE_TCG_UNTIL, PHONE_TCG_ON } = await import("../src/components/InlineAds");
  const { GUTTER_MIN } = await import("../src/components/GutterAds");
  assert.equal(PHONE_TCG_ON, true);
  assert.equal(PHONE_TCG_UNTIL, GUTTER_MIN, "the strip hands over to the rails at exactly their width");
  const s = code("src/components/InlineAds.tsx");
  const strip = s.slice(s.indexOf("function PhoneTcgAds"));
  assert.match(strip, /min-\[1440px\]:hidden/);
  assert.match(strip, /load\(""\)/, "the rails' sealed picks, not a set's cards");
  assert.match(strip, />Ad<\/span>/);
  assert.match(strip, /surface="phone_tcg_ads"/);
  assert.match(strip, /height: PHONE_TCG_H/, "height reserved (CLS 0)");
  assert.doesNotMatch(strip, /amazon|ebay|\bfixed\b|sticky/i);
  assert.match(s, /if \(!INLINE_ADS_ON\) return PHONE_TCG_ON \? <PhoneTcgAds/);
});
