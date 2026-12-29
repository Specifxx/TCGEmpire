// The home page's first screen (owner, 2026-12-29; DECISIONS.md): it says it is a price comparison site, and a phone can draw it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");

test("the first screen says price comparison above its headline, and each price says how many stores it was picked from", () => {
  assert.ok(/<MarketCompareTag [\s\S]*?<h1 /.test(read("components/home/CinematicHero.tsx")));
  assert.match(read("components/home/HeroStats.tsx"), /Price comparison site/);
  assert.match(read("components/home/HeroCards.tsx"), /-stores"/);
  assert.match(read("app/globals.css"), /\.cmp-tag/);
});

test("under 1024px nothing on the stage is blurred, masked or drawn again for every frame", () => {
  const css = read("app/globals.css");
  const phone = css.slice(css.indexOf("/* 6. Phones and tablets draw the same picture"), css.indexOf("/* What this site is, on its first screen"));
  assert.match(phone, /\.show-stage > \.show-glow, \.show-floor \{ display: none; \}/);
  assert.match(phone, /\.show-stage \{ -webkit-mask-image: none; mask-image: none; \}/);
  assert.match(phone, /backdrop-filter: none/);
  assert.match(phone, /@keyframes show-(?:open|part)-phone/);
  assert.doesNotMatch(phone, /blur\(/);
});
