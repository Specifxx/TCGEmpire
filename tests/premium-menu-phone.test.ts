import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// The Premium button on a phone (owner, 2026-12-26: "Premium is still super glitchy on mobile phones").
const read = (p: string) => readFileSync(new URL(`../src/components/plans/${p}`, import.meta.url), "utf8");
const code = read("PremiumMenu.tsx");
const css = read("plans.css");
const header = code.slice(code.indexOf("export function PremiumMenu("), code.indexOf("export function PremiumMenuList("));

test("one element for a visitor and a member, so nothing is swapped or resized under a finger", () => {
  assert.equal(header.match(/pl-menu-btn\$/g)?.length, 1, "one button in the source, whoever is looking");
  assert.doesNotMatch(header, /<button/, "a link: a tap before the scripts arrive still leads somewhere");
  assert.match(css, /\.pl-menu-mark \{[^}]*width: 18px; height: 20px/, "the arrow and the medal share one box");
  assert.match(code, /return ready \? level : last/, "the account's answer always wins");
});

test("the list hangs from the page, a second tap closes it, and a phone's page stays still behind it", () => {
  assert.match(header, /createPortal\(/);
  assert.match(header, /if \(open && !hovered\.current\) setOpen\(false\)/);
  assert.match(header, /!phone\(\) && Math\.abs\(window\.scrollY - from\) > 80/);
  assert.match(header, /"touchmove", hold, \{ passive: false \}/);
  assert.doesNotMatch(code, /nativeEvent/, "a click's pointerType is not there in every phone browser");
});

test("on a phone the list fills the screen under the bar, scrolls by itself and keeps the plans button in reach", () => {
  assert.match(css, /\.pl-menu-grid \{[^}]*overscroll-behavior: contain/);
  assert.match(css, /\.pl-menu-panel \{ left: 0; right: 0; bottom: 0; transform: none/);
  assert.match(css, /\.pl-menu-all \{ position: sticky/);
});
