import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { HERO_CARDS, HERO_DRIFT, heroCards, heroDrift } from "../src/lib/hero-cards";

const css = readFileSync("src/app/globals.css", "utf8");
const block = css.slice(css.indexOf("/* show:start"), css.indexOf("/* show:end */"));
const home = readFileSync("src/app/page.tsx", "utf8");
const region = readFileSync("src/components/home/RegionHome.tsx", "utf8");

test("the hero fills the screen and deals an odd hand of portrait cards", () => {
  assert.match(block, /#rc-hero \{[^}]*min-height: calc\(100svh - /);
  const card = (o: string | null, img: string | null = "/card-art/a.webp") => ({ imageUrl: img, imageThumbUrl: null, orientation: o });
  assert.equal(heroCards(Array.from({ length: 9 }, () => card(null))).length, HERO_CARDS);
  assert.equal(heroCards([card(null), card("landscape"), card(null, null), card(null), card(null), card(null)]).length, 3);
  // The blurred cards around them are the next ones on the list, never one of the five.
  const twenty = Array.from({ length: 20 }, (_, i) => ({ ...card(null), i }));
  assert.deepEqual(heroDrift(twenty).map((c) => c.i), Array.from({ length: HERO_DRIFT }, (_, i) => HERO_CARDS + i));
  assert.equal(heroDrift(twenty.slice(0, 5)).length, 0);
});

test("the motion never hides the page: the cards fall in blurred but visible, fade only as they leave, and all of it waits for a visitor who allows motion", () => {
  const frames = block.slice(block.indexOf("@keyframes"));
  const named = (n: string) => new RegExp(`@keyframes ${n} \\{[^@]*`).exec(frames)?.[0] ?? "";
  // Only two may touch opacity: the way out of the first screen, and the lights behind it.
  for (const m of frames.matchAll(/@keyframes (show-[a-z]+)/g)) if (!["show-part", "show-breathe"].includes(m[1])) assert.doesNotMatch(named(m[1]), /opacity/, m[1]);
  assert.match(named("show-fall"), /blur\(16px\)/);
  assert.match(named("show-part"), /to \{[^}]*blur\(10px\); opacity: 0/);
  const before = block.slice(0, block.indexOf("@media (prefers-reduced-motion: no-preference)"));
  assert.doesNotMatch(before, /animation:/);
  // The words, the search and the buttons never move or blur.
  assert.doesNotMatch(block, /(rb-hero-content|hero-ways|show-dock)[^{]*\{[^}]*(animation|[;{ ]filter: blur)/);
});

test("every home: the hero, TCGplayer and eBay, Premium, one guides section, in that order (owner, 2026-12-28)", () => {
  for (const [name, src] of [["/", home], ["region", region]] as const) {
    const at = ["<CinematicHero", "<BrowseAds", "<FlagshipSisters", "<HomeBoxShelf", "<HomePremiumBand", "<HomeReads", "<HomeSections"].map((s) => src.indexOf(s));
    assert.ok(at.every((n) => n > 0), `${name}: ${at}`);
    assert.deepEqual([...at].sort((a, b) => a - b), at, name);
    assert.equal(src.split("<HomeReads").length, 2, name);
  }
});
