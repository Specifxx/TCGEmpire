import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { HERO_CARDS, heroCards } from "../src/lib/hero-cards";

const css = readFileSync("src/app/globals.css", "utf8");
const block = css.slice(css.indexOf("/* show:start"), css.indexOf("/* show:end */"));
const home = readFileSync("src/app/page.tsx", "utf8");
const region = readFileSync("src/components/home/RegionHome.tsx", "utf8");

test("the hero fills the screen and deals an odd hand of portrait cards", () => {
  assert.match(block, /#rc-hero \{[^}]*min-height: calc\(100svh - /);
  const card = (o: string | null, img: string | null = "/card-art/a.webp") => ({ imageUrl: img, imageThumbUrl: null, orientation: o });
  assert.equal(heroCards(Array.from({ length: 9 }, () => card(null))).length, HERO_CARDS);
  assert.equal(heroCards([card(null), card("landscape"), card(null, null), card(null), card(null), card(null)]).length, 3);
});

test("the new look's motion only moves things: no keyframe hides one, and all of it waits for a visitor who allows motion", () => {
  const frames = block.slice(block.indexOf("@keyframes"));
  assert.doesNotMatch(frames, /opacity/);
  const before = block.slice(0, block.indexOf("@media (prefers-reduced-motion: no-preference)"));
  assert.doesNotMatch(before, /animation:/);
});

test("every home carries the giveaway, Premium, one guides section and the ad block, in that order (owner, 2026-12-25)", () => {
  for (const [name, src] of [["/", home], ["region", region]] as const) {
    const at = ["<CinematicHero", "<HomeBoxShelf", "<GiveawayHomeBanner", "<HomePremiumBand", "<HomeReads", "<HomeSections"].map((s) => src.indexOf(s));
    assert.ok(at.every((n) => n > 0), `${name}: ${at}`);
    assert.deepEqual([...at].sort((a, b) => a - b), at, name);
    assert.equal(src.split("<HomeReads").length, 2, name);
  }
});
