import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the Case available chip: Booster Box tiles with a live case, from 2 Jan, a real link beside the tile's link", async () => {
  const { caseChipOn } = await import("../src/lib/case-link");
  assert.equal(caseChipOn(Date.parse("2027-01-01T23:00:00Z")), false);
  assert.equal(caseChipOn(Date.parse("2027-01-02T00:00:00Z")), true);
  const view = readFileSync("src/lib/sealed-view.ts", "utf8");
  assert.match(view, /if \(caseChipOn\(\)\)/);
  assert.match(view, /g\.productType !== "Booster Box"/);
  const tile = readFileSync("src/components/SealedTile.tsx", "utf8");
  assert.match(tile, /data-ad="case-chip"/);
  assert.match(tile, /className="bx-only chip/);
  // The chip sits outside the tile's own <a>: it comes before it, beside the watch heart.
  assert.ok(tile.indexOf('data-ad="case-chip"') < tile.indexOf("href={sealedPath(g.groupKey)}"));
});
