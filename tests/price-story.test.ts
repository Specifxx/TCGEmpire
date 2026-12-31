// The home page's scroll story and the tap-to-try searches (owner, 2026-12-29).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pickStory, storyLine, storyRows, tryWords, type Story } from "../src/lib/price-story";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const cash = (c: number) => `$${(c / 100).toFixed(2)}`;
const offers = (...cents: number[]) => cents.map((c, i) => ({ store: `Shop ${i}`, cents: c }));

test("the rows: real shops from the cheapest up, one row a shop, no far-off price, and never the cheapest on top before the sort", () => {
  const rows = storyRows([...offers(12000, 10000, 11000, 13000, 12500, 14000, 90000), { store: "Shop 1", cents: 10500 }], cash)!;
  assert.deepEqual([rows.length, rows[0].price, rows[0].more, rows[4].price, rows[4].more], [5, "$100.00", "", "$140.00", "+$40.00"]);
  assert.equal(new Set(rows.map((r) => r.store)).size, 5);
  assert.deepEqual(rows.map((r) => r.from).sort(), [0, 1, 2, 3, 4]);
  for (const n of [4, 5]) assert.notEqual(storyRows(offers(100, 110, 120, 130, 140).slice(0, n), cash)![0].from, 0);
  assert.equal(rows[4].part, 1);
});

test("no story from too few shops, or when they all ask the same", () => {
  assert.equal(storyRows([], cash), null);
  assert.equal(storyRows(offers(100, 110, 120), cash), null);
  assert.equal(storyRows(offers(10000, 10000, 10100, 10200), cash), null);
});

test("the price line is the recorded days and no others", () => {
  assert.equal(storyLine([100, 100, null], cash), null, "under a week of prices");
  const l = storyLine([null, 1000, 1000, 900, null, 900, 1100, 1100, 1050], cash)!;
  assert.deepEqual([l.days, l.low, l.high], [8, "$9.00", "$11.00"]);
  assert.match(l.d, /^M0 [\d.]+H/);
  assert.doesNotMatch(l.d + l.area, /NaN|undefined/);
  assert.equal(storyLine(Array(9).fill(500), cash)!.end, 50, "a price that never moved is a flat line");
});

test("the first product whose price moved leads, and a chip's words are short and not repeated", () => {
  const s = (name: string, line: Story["line"]) => ({ name, line }) as Story;
  const flat = { low: "$1", high: "$1" } as Story["line"];
  const moved = { low: "$1", high: "$2" } as Story["line"];
  assert.equal(pickStory([null, s("a", null), s("b", flat), s("c", moved)])!.name, "c");
  assert.equal(pickStory([s("a", null), s("b", flat)])!.name, "b");
  assert.equal(pickStory([null]), null);
  assert.deepEqual(tryWords(["Box", "box", null, "a name that is far too long for a chip", "Deck"]), ["Box", "Deck"]);
});

test("the scene moves by opacity and transform, follows the scroll only through the shared stage, and is said in words", () => {
  const css = read("src/app/globals.css");
  const block = css.slice(css.indexOf("/* story:start"), css.indexOf("/* story:end"));
  const view = read("src/components/home/PriceStory.tsx");
  assert.ok(block.length > 500);
  assert.doesNotMatch(block, /filter:|mask|view\(\)/);
  assert.match(block, /prefers-reduced-motion: no-preference/);
  assert.match(block, /scripting: none/);
  assert.match(view, /useMovingStage\(/);
  assert.match(view, /className="ps-scene" aria-hidden="true"/);
  assert.match(view, /<StoryLink href=\{s\.href\}/);
  const tries = read("src/components/home/SearchTries.tsx");
  assert.doesNotMatch(tries, /\.submit\(|requestSubmit|router/, "a try fills the box; the visitor decides what to open");
  assert.match(tries, /prefers-reduced-motion/);
});

test("a fast scroll speeds the steps up and skips none (owner, 2026-12-31)", () => {
  const stage = read("src/components/home/use-moving-stage.ts");
  assert.match(stage, /set\(now\.current \+ Math\.sign\(want - now\.current\)\)/, "one step at a time, up or down");
  assert.equal(stage.split("set(want)").length, 2, "straight to the last only where nobody can see the stage");
  assert.match(stage, /updatePlaybackRate\(/, "the motion itself runs quicker, it is not cut short");
  assert.match(stage, /const LEAST_MS = 240;/);
});
