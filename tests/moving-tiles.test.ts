// The tiles that play as the home page scrolls (owner, 2027-01-02: "copy some of the homepage animations ... for all our tcg websites"). Their rules:
// tied to the scroll so nothing is skipped, only opacity and transform, the words never hidden, still under reduced motion. DECISIONS.md, 2027-01-02.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync("src/app/globals.css", "utf8");
const block = css.slice(css.indexOf("/* tiles:start"), css.indexOf("/* tiles:end"));
const tiles = readFileSync("src/components/home/MovingTiles.tsx", "utf8");
const home = readFileSync("src/components/home/HomeStory.tsx", "utf8");

test("the tiles move with the scroll, by opacity and transform alone", () => {
  assert.ok(block.length > 1000, "no tiles block");
  assert.match(block, /view-timeline: --mt block/);
  assert.doesNotMatch(block, /filter:|mask|infinite/);
  for (const m of block.matchAll(/@keyframes [^{]+\{((?:[^{}]*\{[^{}]*\})+)\s*\}/g))
    for (const d of m[1].matchAll(/([a-z-]+):/g)) assert.match(d[1], /^(opacity|transform)$/, `${d[1]} is animated`);
});

test("no motion is set outside the reduced-motion and support checks, and no words wait for the scroll", () => {
  const motion = block.indexOf("@media (prefers-reduced-motion: no-preference)");
  assert.ok(motion > 0);
  assert.doesNotMatch(block.slice(0, motion), /animation(-[a-z]+)?:/);
  assert.doesNotMatch(block, /\.mt-words[^{]*\{[^}]*(animation|opacity)/);
});

test("the tiles follow the scroll story, and every moving scene is hidden from a screen reader", () => {
  assert.ok(home.indexOf("<MovingTiles") > home.indexOf("<PriceStory"));
  for (const m of tiles.matchAll(/className="mt-(?:scene|rows)[^"]*"([^>]*)>/g)) assert.match(m[1], /aria-hidden="true"/);
  assert.doesNotMatch(tiles, /addEventListener|requestAnimationFrame|setInterval/);
});
