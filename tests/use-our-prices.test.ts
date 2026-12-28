import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The "Use our prices" box (owner, 2026-12-28; DECISIONS.md).
const read = (p: string) => readFileSync(p, "utf8");
const box = read("src/components/advertise/UseOurPrices.tsx");

test("the box is on /advertise, and the contact page and the footer lead to it", () => {
  assert.match(read("src/app/advertise/page.tsx"), /<UseOurPrices /);
  assert.match(box, /id="use-our-prices"/);
  for (const p of ["src/app/contact/page.tsx", "src/app/layout.tsx"]) assert.ok(read(p).includes("/advertise#use-our-prices"), p);
});

test("the box offers only shop prices, agrees to nothing by itself and links to no other site of ours", () => {
  assert.match(box, /Never eBay, TCGplayer or Amazon prices, and never anything about our visitors/);
  assert.match(box, /Nothing is agreed or charged until we reply/);
  assert.doesNotMatch(box, /href=/);
});
