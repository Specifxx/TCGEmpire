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
  assert.match(strip, /phoneTcgHide\(at\)/);
  assert.match(strip, /load\(setCode\)/, "the page's own set leads its sealed picks");
  assert.match(strip, />Ad<\/span>/);
  assert.match(strip, /surface="phone_tcg_ads"/);
  assert.match(strip, /height: PHONE_TCG_H/, "height reserved (CLS 0)");
  assert.doesNotMatch(strip, /amazon|ebay|\bfixed\b|sticky/i);
  assert.match(s, /if \(!INLINE_ADS_ON\) return PHONE_TCG_ON \? <PhoneTcgAds/);
});

test("on phones the strip is on the first screen: a compact top mount under the title, and never two strips at one width", async () => {
  const { PHONE_TOP_UNTIL } = await import("../src/components/InlineAds");
  assert.equal(PHONE_TOP_UNTIL, 768, "md: the top strip's md:hidden and the bottom's max-md:hidden meet here");
  const s = code("src/components/InlineAds.tsx");
  const top = s.slice(s.indexOf("function PhoneTopStrip"));
  assert.match(top, /md:hidden/);
  assert.match(top, />Ad<\/span>/);
  assert.match(top, /height: PHONE_TOP_H/, "height reserved (CLS 0)");
  assert.match(top, /phone-top-/, "its clicks read on their own");
  assert.doesNotMatch(top, /amazon|ebay|\bfixed\b|sticky/i);
  assert.match(s, /at === "bottom" && TOP_DRAWS \? "max-md:hidden "/); // phones skip the bottom strip only while the top one draws
  // The homes carry their own strip in the hero (components/HomeAds.tsx, 2026-12-28). The item pages lead with the listings themselves since 2026-12-30. Every page that places a top strip keeps its bottom mount for tablets only.
  for (const f of ["src/app/sets/[set]/page.tsx", "src/components/browse/BrowseView.tsx", "src/app/sealed/page.tsx"]) {
    assert.match(code(f), /<InlineAds [^>]*at="top"/, `${f} has the phone's top strip`);
  }
  for (const f of ["src/app/card/[id]/page.tsx", "src/app/sealed/[slug]/page.tsx", "src/app/sets/[set]/page.tsx", "src/components/home/HomeSections.tsx"]) {
    assert.match(code(f), /at="bottom"/, `${f}'s lower block skips phones`);
  }
  const { phoneTopPlaced } = await import("../src/lib/ad-routes");
  assert.equal(phoneTopPlaced("/sealed"), true);
  assert.equal(phoneTopPlaced("/guides/x"), false);
});

test("the top banner ad is gone for good (owner, 2026-12-21)", async () => {
  const { PHONE_TOP_ON } = await import("../src/components/InlineAds");
  assert.equal(PHONE_TOP_ON, false);
});

// 27 Dec 2026 (owner: "smarter ad placements").
test("the block hides only where another one really draws: with the rails and the top strip off, it shows at every width", async () => {
  const { phoneTcgHide, PHONE_TOP_ON } = await import("../src/components/InlineAds");
  const { GUTTER_ADS_ON } = await import("../src/lib/gutter-switch");
  const { CORE_QUIET } = await import("../src/lib/core-quiet");
  assert.equal(phoneTcgHide("bottom"), `${PHONE_TOP_ON && !CORE_QUIET ? "max-md:hidden " : ""}${GUTTER_ADS_ON ? "min-[1440px]:hidden " : ""}`);
});

test("card, sealed and set pages place it after their prices and before the reading matter, their own set first", () => {
  const after = (f: string, before: string, next: string) => {
    const s = code(f);
    const at = s.search(/<InlineAds [^>]*at="bottom"/);
    assert.ok(at > s.indexOf(before) && at < s.indexOf(next) && s.indexOf(before) > -1, `${f}: between ${before} and ${next}`);
    assert.match(s, /<InlineAds [^>]*setCode=/, `${f}: its own set`);
  };
  after("src/app/card/[id]/page.tsx", "<PriceHistoryChart", 'id="about-card"');
  after("src/app/sealed/[slug]/page.tsx", "<SealedProductView", 'aria-labelledby="sealed-faq"');
  after("src/app/sets/[set]/page.tsx", "<SetMarketBoard", "<RelatedGuides");
});
