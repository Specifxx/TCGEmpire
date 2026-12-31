import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { atForPage, binderGroups, binderPages, largePhoto, lastAt, pagesAt, sealedGroup, sheets, sortBinder, stepToward, type BinderItem } from "../src/lib/binder";

const it = (n: number, o: Partial<BinderItem> = {}): BinderItem => ({ id: `i${n}`, name: `Card ${n}`, group: "Set A", kind: "card", qty: 1, value: null, cents: null, links: [], ...o });

test("nine cards to a page, four boxes, and cards come before sealed", () => {
  const list = [it(0, { kind: "sealed", group: "Boxes" }), ...Array.from({ length: 10 }, (_, n) => it(n + 1)), ...Array.from({ length: 4 }, (_, n) => it(n + 20, { kind: "sealed", group: "Boxes" }))];
  const pages = binderPages(sortBinder(list, "set"));
  assert.deepEqual(pages.map((p) => [p.kind, p.items.length]), [["card", 9], ["card", 1], ["sealed", 4], ["sealed", 1]]);
  assert.equal(pages.flatMap((p) => p.items).length, list.length);
  assert.deepEqual(binderGroups(pages), [{ name: "Set A", page: 1, count: 10 }, { name: "Boxes", page: 3, count: 5 }]);
});

test("orders: by set then name with real numbers, by value inside one market, newest as given", () => {
  const l = [it(10), it(2), it(3, { group: "Set 0" })];
  assert.deepEqual(sortBinder(l, "set").map((i) => i.id), ["i3", "i2", "i10"]);
  assert.deepEqual(sortBinder(l, "added").map((i) => i.id), ["i10", "i2", "i3"]);
  const v = [it(1, { cents: 100, market: "US" }), it(2, { market: "US" }), it(3, { cents: 9000, market: "AU" }), it(4, { cents: 500, market: "US" })];
  assert.deepEqual(sortBinder(v, "value").map((i) => i.id), ["i4", "i1", "i2", "i3"], "an A$90 item is never ranked above a US$5 one by its bare number");
});

test("every page can be reached, on one page or two, and a jump lands on the page asked for", () => {
  for (const two of [true, false])
    for (let pages = 1; pages <= 12; pages++) {
      const seen = new Set<number>();
      for (let at = 0; at <= lastAt(pages, two); at++) pagesAt(at, pages, two).forEach((p) => seen.add(p));
      assert.equal(seen.size, pages, `${pages} pages, two=${two}`);
      for (let p = 1; p <= pages; p++) {
        assert.ok(atForPage(p, two) <= lastAt(pages, two));
        assert.ok(pagesAt(atForPage(p, two), pages, two).includes(p));
      }
      assert.ok(sheets(pages, two) >= lastAt(pages, two) - 1);
    }
  assert.deepEqual(pagesAt(0, 5, true), []);
});

test("a far page is riffled to, not cut to, and always arrives", () => {
  let at = 1, steps = 0;
  while (at !== 60 && steps < 50) (at = stepToward(at, 60)), steps++;
  assert.equal(at, 60);
  assert.ok(steps > 4 && steps < 25, String(steps));
  assert.equal(stepToward(5, 4), 4);
});

test("sealed dividers, and the close-up photo", () => {
  assert.equal(sealedGroup("Bloomburrow - Play Booster Display Case"), "Cases");
  assert.equal(sealedGroup("Prismatic Evolutions Elite Trainer Box"), "Trainer boxes");
  assert.equal(sealedGroup("OP-13 Booster Box"), "Boxes");
  assert.equal(sealedGroup("Armory Deck: Min"), "Decks");
  assert.equal(sealedGroup("Collector Booster Pack"), "Packs");
  assert.equal(sealedGroup("HG 1/144 Gundam Aerial"), "Model kits");
  assert.equal(largePhoto("https://tcgplayer-cdn.tcgplayer.com/product/42_200w.jpg"), "https://tcgplayer-cdn.tcgplayer.com/product/42_in_1000x1000.jpg");
  assert.equal(largePhoto("https://shop.example/a_200w.jpg"), "https://shop.example/a_200w.jpg");
});

test("the binder opens by its button only, and its motion is transforms, off for those who ask", () => {
  const css = readFileSync("src/components/binder/binder.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(css, /[\s;{](backdrop-)?filter:|mask(-image)?:/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  const tsx = readFileSync("src/components/binder/Binder.tsx", "utf8");
  assert.match(tsx, /useState\(false\)/);
  assert.doesNotMatch(tsx, /style\.zIndex = ""/, "a sheet let go half way lost its place in the pile and the page under it showed");
  assert.equal(tsx.match(/setOpen\(true\)/g)?.length, 1);
  assert.match(readFileSync("src/app/portfolio/page.tsx", "utf8"), /<PortfolioBinder/);
});
