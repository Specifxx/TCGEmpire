import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// 1 Dec 2026: SetUsBuyersRead (a server component) called buyButtonClass from CardMarketSection ("use client"), which
// Next refuses at render: /sets/<set> returned 500 to US visitors. Server components must take it from lib.
test("SetUsBuyersRead takes buyButtonClass from a non-client module", () => {
  const src = readFileSync("src/components/sets/SetUsBuyersRead.tsx", "utf8");
  assert.ok(!src.startsWith('"use client"'));
  assert.ok(!src.includes("CardMarketSection"));
  assert.ok(!readFileSync("src/lib/buy-button-class.ts", "utf8").startsWith('"use client"'));
});
