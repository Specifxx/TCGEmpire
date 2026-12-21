import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { caseLineOn, caseLineText } from "../src/components/CaseLine";

test("case line starts 2 Jan 2027 only", () => {
  assert.equal(caseLineOn(Date.parse("2027-01-01T23:59:00Z")), false);
  assert.equal(caseLineOn(Date.parse("2027-01-02T00:00:00Z")), true);
});

test("count and per box only from the case's own title", () => {
  const a = caseLineText({ box: { priceCents: 10000 }, kase: { name: "Origins Booster Box Case (6 Boxes)", url: "https://www.tcgplayer.com/product/1", priceCents: 54000, inStock: true } });
  assert.deepEqual(a, { label: "Case of 6", price: "US$540.00", perBox: "US$90.00" });
  const b = caseLineText({ box: { priceCents: 10000 }, kase: { name: "Origins Booster Case", url: "https://www.tcgplayer.com/product/1", priceCents: 54000, inStock: true } });
  assert.deepEqual(b, { label: "Origins Booster Case", price: "US$540.00", perBox: null });
  assert.equal(caseLineText({ box: { priceCents: 1 }, kase: { name: "X Case", url: "", priceCents: 500, inStock: true } }), null);
});

test("the line is bx-only, Ad-tagged, tracked, and sits on box pages only", () => {
  const src = readFileSync("src/components/CaseLine.tsx", "utf8");
  assert.match(src, /bx-only/);
  assert.match(src, /data-ad="case-line"/);
  assert.match(src, /surface="case_line"/);
  assert.match(src, />Ad</);
  const page = readFileSync("src/app/sealed/[slug]/page.tsx", "utf8");
  assert.match(page, /productType === "Booster Box" \? tcgRow\(caseByMarket\.US\)/);
});
