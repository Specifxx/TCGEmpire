import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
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
  const strip = s.slice(s.indexOf("function PhoneTcgAds"), s.indexOf("type StripTile"));
  assert.match(strip, /phoneTcgHide\(\)/);
  assert.match(strip, /load\(setCode\)/, "the page's own set leads its sealed picks");
  assert.match(strip, />Ad<\/span>/);
  assert.match(strip, /surface="phone_tcg_ads"/);
  assert.match(strip, /height: PHONE_TCG_H/, "height reserved (CLS 0)");
  assert.doesNotMatch(strip, /amazon|ebay|\bfixed\b|sticky/i);
  assert.match(s, /if \(!INLINE_ADS_ON\) return PHONE_TCG_ON \? <PhoneTcgAds/);
});

// 30 Dec 2026 (owner: "Why are the TCGPlayer ads listings at the bottom of every page. They should be higher up or on the sides").
test("the listings lead the page: one strip under the title at every width, no side rails", async () => {
  const { PHONE_TOP_ON, phoneTcgHide } = await import("../src/components/InlineAds");
  const { GUTTER_ADS_ON } = await import("../src/lib/gutter-switch");
  assert.equal(GUTTER_ADS_ON, false, "no side rails (owner, 2027-01-01: \"if not we can get rid of them\")");
  assert.equal(PHONE_TOP_ON, true);
  assert.equal(phoneTcgHide(), "", "so the strip shows at every width");
  const s = code("src/components/InlineAds.tsx");
  const top = s.slice(s.indexOf("function PhoneTopStrip"));
  assert.match(top, />Ad<\/span>/);
  assert.match(top, /height: PHONE_TOP_H/, "height reserved (CLS 0)");
  assert.match(top, /phone-top-/, "its clicks read on their own");
  assert.doesNotMatch(top, /amazon|\bfixed\b|sticky/i);
  assert.match(s, /at === "top" \? !TOP_DRAWS : at === "bottom" && TOP_DRAWS/, "never two on a page");
});

test("the strip sits under the page's title, never above it (owner, 2026-12-21: no banner above the title)", () => {
  for (const f of ["src/app/sets/[set]/page.tsx", "src/app/legacy-preorders/page.tsx", "src/app/release-dates/page.tsx"]) {
    const s = code(f);
    assert.ok(s.search(/<InlineAds at="top"/) > s.indexOf("<h1") && s.includes("<h1"), f);
  }
  assert.match(code("src/components/browse/BrowseView.tsx"), /<InlineAds [^>]*at="top"/);
  assert.match(code("src/components/HubIntro.tsx"), /<InlineAds at="top"/, "every hub page with an intro");
  assert.doesNotMatch(code("src/app/layout.tsx"), /at="top"/);
});

test("a home page's rails start under its hero and shop ads", () => {
  assert.match(code("src/components/GutterAds.tsx"), /useRailTop/);
  assert.match(code("src/lib/use-rail-top.ts"), /\.ha-hero, \.ha-browse/);
});

test("card and sealed pages place it after their prices and before the reading matter, their own set first", () => {
  const after = (f: string, before: string, next: string) => {
    const s = code(f);
    const at = s.search(/<InlineAds [^>]*setCode=/);
    assert.ok(at > s.indexOf(before) && at < s.indexOf(next) && s.indexOf(before) > -1, `${f}: between ${before} and ${next}`);
  };
  after("src/app/card/[id]/page.tsx", "<PriceHistoryChart", 'id="about-card"');
  after("src/app/sealed/[slug]/page.tsx", "<SealedProductView", 'aria-labelledby="sealed-faq"');
});

// 2 Jan 2027 (owner: "why is the tcgplayer ad still at the bottom for some pages"): a page without the strip fell back to the layout's
// block under the content (the binder, the watchlist, the forum, stores, domains). The fallback is gone, so a page says here if it has none.
test("every page has the strip under its title, its own places, or is on the no-ad list", () => {
  const OWN = /^((au|uk|ca|eu|sg)|card\/\[id\]|sealed\/\[slug\]|admin(\/.*)?|pokemon(\/.*)?|games(\/.*)?|riftle)?$/;
  // Words first: articles (Mediavine's), legal and trust pages, sign-in, forms, email links, partners and stores' own pages, and the plans.
  const NO_AD = /^((blog|guides)(\/.*)?|about|authors(\/.*)?|contact|support|feedback|editorial-policy|methodology|privacy|terms|how-we-pick-stores|our-sites|advertise|android|embed|ig|api\/docs|login(\/.*)?|verify|unsubscribe|(newsletter|user-digest|announcements)\/.*|watch-digest\/stop|alerts\/.+|creators\/(apply|edit\/.*)|giveaway\/(claim|proof|review)|partners(\/.*)?|stores|stores\/(account|partners|report|suggest)|premium|premium\/(claim|plans|start|welcome))$/;
  const draws = (file: string, depth = 0): boolean => {
    const c = code(file);
    if (/<InlineAds [^>]*at="top"|<HubIntro\b/.test(c)) return true;
    if (depth > 2) return false;
    return [...c.matchAll(/from "((?:@\/components|\.{1,2})\/[^"]+)"/g)].some(([, from]) => {
      const next = from.startsWith("@/") ? `src/${from.slice(2)}.tsx` : `${join(dirname(file), from)}.tsx`;
      return !/\/(HubIntro|InlineAds)\.tsx$/.test(next) && existsSync(join(ROOT, next)) && draws(next, depth + 1);
    });
  };
  const bare = readdirSync(join(ROOT, "src/app"), { recursive: true, encoding: "utf8" })
    .filter((f) => /(^|\/)page\.tsx$/.test(f))
    .map((f) => ({ f, route: f.replace(/\/?page\.tsx$/, "").replace(/\([^)]*\)\/?/g, "") }))
    .filter(({ route }) => !OWN.test(route) && !NO_AD.test(route))
    .filter(({ f }) => !(/redirect\(/i.test(code(`src/app/${f}`)) && !code(`src/app/${f}`).includes("return (")) && !draws(`src/app/${f}`))
    .map(({ route }) => route);
  assert.deepEqual(bare, []);
});
