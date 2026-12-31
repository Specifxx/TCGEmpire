import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { caseKeyFor } from "../src/lib/case-link";

test("a set's box and bundle point at that set's case group", () => {
  assert.equal(caseKeyFor({ productType: "Booster Box", setCode: "UNL" }), "UNL|Booster Case");
  assert.equal(caseKeyFor({ productType: "Bundle", setCode: "VEN" }), "VEN|Bundle Case");
});

test("no case for a case, another type or a set-less product", () => {
  assert.equal(caseKeyFor({ productType: "Booster Case", setCode: "UNL" }), null);
  assert.equal(caseKeyFor({ productType: "Booster Pack", setCode: "UNL" }), null);
  assert.equal(caseKeyFor({ productType: "Booster Box", setCode: null }), null);
});

test("the sealed page offers the case only when the case group is listed", () => {
  const src = readFileSync("src/app/sealed/[slug]/page.tsx", "utf8");
  assert.match(src, /caseKeyFor\(g\)/);
  assert.match(src, /caseBuyFor\(caseByMarket, c\)/);
  assert.match(readFileSync("src/components/CaseBuy.tsx", "utf8"), /data-case-link/);
});
