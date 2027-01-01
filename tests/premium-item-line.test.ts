import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(p, "utf8");

// Most visitors only ever see a product page, and few of them reached Premium (2026-12-18 to 2027-01-01). One quiet line says what it does.
test("a product page carries one quiet Premium line, under its price rows and never above them", () => {
  const s = read("src/components/ItemLayout.tsx");
  assert.equal(s.split("<PremiumLine at=\"item\"").length, 2);
  assert.ok(s.indexOf("{rows}") < s.indexOf("<PremiumLine at=\"item\""));
  const line = read("src/components/plans/PremiumLine.tsx");
  assert.match(line, /if \(level\) return null;/, "never for a member");
  assert.doesNotMatch(line, /fixed|<dialog|setTimeout/, "a line, not a pop-up");
});
