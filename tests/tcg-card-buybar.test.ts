import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// TCGplayer's sale card never covers the phone quick-buy bar (2026-11-30, DECISIONS.md "The sale card sits above the buy bar").
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("while the quick-buy bar shows, the sale card is lifted above it on phones", () => {
  const css = read("src/app/globals.css");
  assert.match(css, /\[data-tcg-sale-popup\] \{\s*bottom: calc\(.+\) !important;/);
  const popup = read("src/components/TcgSalePopup.tsx");
  assert.equal((popup.match(/data-tcg-sale-popup=""/g) || []).length, (popup.match(/<aside[\s>]/g) || []).length, "every card carries the hook");
});
