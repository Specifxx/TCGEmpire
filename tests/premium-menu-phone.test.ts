import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// The Premium drop-down on a phone (owner, 2026-12-26: "the premium button on mobile is still a bit glitchy").
const read = (p: string) => readFileSync(new URL(`../src/components/plans/${p}`, import.meta.url), "utf8");

test("a small move of the page does not shut the menu, and a second tap does", () => {
  const code = read("PremiumMenu.tsx");
  assert.match(code, /Math\.abs\(window\.scrollY - from\) > 80 \? setOpen\(false\) : place\(\)/);
  assert.match(code, /if \(open && !hovered\.current\) setOpen\(false\)/);
  assert.doesNotMatch(code, /nativeEvent/, "a click's pointerType is not there in every phone browser");
});

test("on a phone the menu fits the visible screen, scrolls by itself and keeps the plans button in reach", () => {
  const css = read("plans.css");
  assert.match(css, /\.pl-menu-grid \{[^}]*overscroll-behavior: contain/);
  assert.match(css, /max-height: calc\(100dvh - var\(--pl-top, 64px\)\)/);
  assert.match(css, /\.pl-menu-all \{ position: sticky/);
  assert.match(css, /@media \(hover: none\) \{ \.pl-menu-btn \{ transform: none !important/);
});
