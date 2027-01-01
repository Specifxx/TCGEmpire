// The region row shows on a phone's home page (owner, 2027-01-01: "On mobile phone we should include the region switcher on the
// home page to pick a region"). DECISIONS.md, 2027-01-01.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("the home hero's region row is drawn, and no rule hides it on a phone", () => {
  assert.match(read("src/components/home/CinematicHero.tsx"), /<div className="rb-rise hero-markets"[^>]*>\s*(?:\{\/\*[\s\S]*?\*\/\}\s*)?<CountryHeroToggle/);
  const css = read("src/app/globals.css").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const hides = /display:\s*none/.test(rule[2]) && rule[1].split(",").some((s) => /(\.hero-markets|\[data-region-control="hero"\])$/.test(s.trim()));
    assert.ok(!hides, rule[1].trim());
  }
});
