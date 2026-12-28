// Below 1024px the card list's filters are named buttons, all in view (a visitor, 2026-12-28: the filters at the top were hard to
// reach on a phone; they were two rows of pills that ran off the side; DECISIONS.md).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync("src/app/globals.css", "utf8");
const deck = readFileSync("src/components/browse/FilterDeck.tsx", "utf8");
const panel = readFileSync("src/components/Filters.tsx", "utf8");

test("the sideways pill rows are off below 1024px and the filter buttons are on", () => {
  assert.match(css, /@media \(max-width: 1023\.98px\) \{ \.deck-sets, \.deck-bar \{ display: none/);
  assert.match(css, /\.deck-facets \{[^}]*display: grid/);
  assert.match(deck, /className="deck-facets"/);
});

test("every filter button opens a part of the sheet that exists", () => {
  const keys = [...deck.matchAll(/\{ key: "(\w+)", label: "/g)].map((m) => m[1]);
  assert.ok(keys.length >= 5, String(keys));
  for (const k of keys) assert.match(panel, new RegExp(`facet="${k}"`), k);
});
