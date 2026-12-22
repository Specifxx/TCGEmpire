// The pages our Reddit posts land on, on a phone (2026-12-22, DECISIONS.md "Rift's shared pages open on their cards on a
// phone"). Four in five visitors to them are on one. What each opens with was measured at 390px before and after; these pin the
// layout that got it there, because every one of them had grown a paragraph, a strip or a sign-up box above its cards.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compareCollectorNumber, compareNewestDay } from "../src/lib/collector-order";

const read = (p: string) => readFileSync(p, "utf8");

test("the Hot 40 is a chart on a phone: place, picture, whole name, price, the week's move and Buy, with nothing off the right edge", () => {
  const src = read("src/app/rising/[token]/page.tsx");
  // The row is a three-column grid below sm and an ordinary table row from sm up; the table's minimum width starts there too.
  assert.match(src, /<tr className="grid grid-cols-\[2\.25rem_minmax\(0,1fr\)_auto\][^"]*sm:table-row/);
  assert.match(src, /<table className="block w-full text-sm sm:table sm:min-w-\[600px\]">/);
  assert.doesNotMatch(src, /<table className="[^"]*(?<!sm:)(?<!lg:)min-w-\[/, "a minimum width on a phone is a sideways scroll");
  const row = src.slice(src.indexOf("function Row("), src.indexOf("export default async function"));
  assert.match(row, /in a week/, "the week's move sits under the price on a phone");
  assert.doesNotMatch(row, /\btruncate\b/, "a table cannot cut a name, only widen the column for it");
  // Every column a phone has no room for says so, header and cell alike.
  for (const col of ["p\\.trend30", "p\\.spark", "p\\.listings", "p\\.score"])
    assert.match(row, new RegExp(`className=\\{\`\\$\\{(?:WIDE|LAPTOP)_ONLY\\}[^\\n]*${col}`), col);
});

test("a strip of buy rows that is not drawn on a phone fetches nothing there", () => {
  assert.match(read("src/app/rising/[token]/page.tsx"), /hidden sm:block[^>]*>\s*<RisersShop/);
  assert.match(read("src/app/movers/page.tsx"), /hidden[^>]*sm:block[^>]*>\s*<RisersShop/);
  assert.match(read("src/components/RisersShop.tsx"), /offsetParent === null\) return/);
});

test("the movers page answers with the week's two extremes, then the lists; how it is measured comes after them", () => {
  const src = read("src/app/movers/page.tsx");
  const body = src.slice(src.indexOf("return ("));
  const at = (s: string) => {
    const i = body.indexOf(s);
    assert.ok(i > 0, `${s} is on the page`);
    return i;
  };
  assert.ok(at("<AnswerBox") < at("<PriceWatch"), "the answer first");
  assert.ok(at("<PriceWatch") < at('<HubIntro path="/movers"'), "the three paragraphs after the lists");
  const list = read("src/components/PriceWatch.tsx");
  assert.match(list, /max-sm:hidden/, "rows past the tenth wait for the button on a phone, and stay in the HTML");
  assert.match(list, /Show all \{/);
  for (const id of ["risers", "drops", "value"]) assert.match(list, new RegExp(`id="${id}"`), `a post can link /movers#${id}`);
});

test("a set gallery is in the set's own order, so no rune or special stands between cards 001 and 002", () => {
  const shuffled = ["R01A", "SP1/005", "172*/167", "002/167", "T1", "R01", "172/167", "042a/167", "001/167", "042/167", "?"];
  assert.deepEqual([...shuffled].sort(compareCollectorNumber), [
    "001/167", "002/167", "042/167", "042a/167", "172/167", "172*/167", "SP1/005", "R01", "R01A", "T1", "?",
  ]);
  const gallery = read("src/components/FilterableCardGallery.tsx");
  assert.match(gallery, /compareCollectorNumber\(a\.collectorNumber, b\.collectorNumber\)/);
  assert.match(gallery, /sort === "recent" \? compareNewestDay\(a, b\)/);
  // Recently added goes a day at a time: one import writes its cards milliseconds apart, the runes last.
  const added = [
    { collectorNumber: "R01A", createdAt: "2027-01-05T02:07:13.900Z" },
    { collectorNumber: "252/239", createdAt: "2026-12-17T02:07:13.641Z" },
    { collectorNumber: "101/239", createdAt: "2027-01-05T02:07:13.100Z" },
    { collectorNumber: "029/239", createdAt: "2026-12-17T02:07:13.156Z" },
    { collectorNumber: "030/239", createdAt: null },
  ];
  assert.deepEqual([...added].sort(compareNewestDay).map((c) => c.collectorNumber), ["101/239", "R01A", "029/239", "252/239", "030/239"]);
  assert.match(read("src/app/sets/[set]/gallery/page.tsx"), /defaultSort=\{preview \? "recent" : "number"\}/);
});

test("a block of the gallery page's own sits among its cards, never above the first of them, and steps aside for a search", () => {
  const page = read("src/app/sets/[set]/gallery/page.tsx");
  assert.equal(page.match(/<ChaseWatchCta/g)?.length, 1);
  assert.match(page, /insert=\{[^}]*&& <ChaseWatchCta/);
  assert.match(read("src/components/FilterableCardGallery.tsx"), /INSERT_AFTER = 12/);
});

test("the season bar never links to the page it is on", () => {
  const bar = read("src/components/BfModeBar.tsx");
  assert.match(bar, /const pathname = usePathname\(\);/);
  assert.match(bar, /if \(link === pathname\) return null;/);
  // Hooks first: a return above one would change their order between two pages.
  assert.ok(bar.indexOf("if (link === pathname)") > bar.lastIndexOf("useEffect("));
  // The bar compares paths, so every event links to a bare path of ours.
  const strip = read("src/components/HolidayStrip.tsx");
  const events = strip.slice(strip.indexOf("const RIFT_EVENTS"), strip.indexOf("];", strip.indexOf("const RIFT_EVENTS")));
  const hrefs = [...events.matchAll(/href: "([^"]+)"/g)].map((m) => m[1]);
  assert.ok(hrefs.length > 0);
  for (const h of hrefs) assert.match(h, /^\/[a-z0-9/-]+$/, h);
});

test("the addresses people were sent to and got a 404 from answer now", () => {
  const cfg = read("next.config.js");
  assert.match(cfg, /\{ source: "\/hot-100", destination: "\/movers", permanent: true \}/);
  // Only the bare path: /rising/<token> is a shared Hot 40 list.
  assert.match(cfg, /\{ source: "\/rising", destination: "\/tools\/rising", permanent: true \}/);
  assert.doesNotMatch(read("src/lib/premium-gift-pass.ts"), /path: "\/rising"/);
});

test("what is in a Legacy pack adds up to the 14 cards it says", () => {
  for (const p of ["src/lib/sets/legacy.ts", "src/app/legacy-preorders/page.tsx", "src/lib/content/legacy-season-articles.ts"]) {
    const src = read(p);
    const lines = src.match(/14 cards[^"|\n]*?6 Commons[^"|\n]*?Rune or Token/g) ?? [];
    assert.ok(lines.length > 0, `${p} says what is in a pack`);
    for (const l of lines) {
      const counts = [...l.replace(/^14 cards/, "").matchAll(/(\d+) (?:Commons|Uncommons|Legend|foil|Rares|Rune)/g)].map((m) => Number(m[1]));
      assert.equal(counts.reduce((a, b) => a + b, 0), 14, `${p}: ${l}`);
    }
  }
});
