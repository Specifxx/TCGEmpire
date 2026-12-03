import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { score } from "../scripts/gsc-keyword-scoreboard";

const rows = [
  { keys: ["riftbound card prices", "https://riftcompare.com/"], clicks: 5, impressions: 100, position: 12 },
  { keys: ["Riftbound card prices australia", "https://riftcompare.com/au"], clicks: 2, impressions: 50, position: 6 },
  { keys: ["riftbound prices", "https://riftcompare.com/"], clicks: 1, impressions: 10, position: 20 },
];

test("exact counts only the query as typed; family sums every query holding all the words, impression-weighted", () => {
  const e = score(rows, "riftbound card prices", false);
  assert.deepEqual([e.clicks, e.impressions, e.position], [5, 100, 12]);
  const f = score(rows, "riftbound card prices", true);
  assert.deepEqual([f.clicks, f.impressions], [7, 150]);
  assert.equal(f.position, 10);
  assert.equal(f.page, "https://riftcompare.com/");
});

test("a target Google showed nothing for is not seen, never position 0", () => {
  assert.equal(score(rows, "compare riftbound card prices", true).position, null);
});

test("every property in the target list has keywords and is a Search Console property string", () => {
  const t = JSON.parse(readFileSync("scripts/seo-target-keywords.json", "utf8")) as Record<string, unknown>;
  for (const [k, v] of Object.entries(t)) {
    if (k.startsWith("_")) continue;
    assert.ok(/^(https:\/\/[a-z0-9.-]+\/|sc-domain:[a-z0-9.-]+)$/.test(k), k);
    assert.ok(Array.isArray(v) && v.length > 0, k);
  }
});
