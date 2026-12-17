import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { brandPattern, change, mondayOf, toWeeks } from "../scripts/brand-awareness";

const re = (p: string) => new RegExp(brandPattern(p));

test("brand words: the site's own name, spaced or not, never a generic search", () => {
  assert.ok(re("sc-domain:riftcompare.com").test("riftcompare"));
  assert.ok(re("sc-domain:riftcompare.com").test("rift compare prices"));
  assert.ok(re("sc-domain:opcompare.com").test("op compare"));
  assert.ok(!re("sc-domain:opcompare.com").test("shop compare"));
  assert.ok(re("sc-domain:mtgcompare.app").test("mtg compare"));
  assert.ok(re("sc-domain:dexcompare.io").test("dexcompare"));
  assert.ok(re("sc-domain:compareempire.com").test("compare empire"));
  assert.ok(re("sc-domain:kaeyoung.com").test("kae young"));
  assert.ok(re("sc-domain:ripthebox.com").test("rip the box"));
  assert.ok(re("sc-domain:tcgreleasedates.com").test("tcg release dates"));
  assert.ok(re("sc-domain:tcgprices.app").test("tcgprices"));
  assert.ok(re("sc-domain:tcgprices.app").test("tcg prices app"));
  assert.ok(!re("sc-domain:tcgprices.app").test("tcg prices"), "'tcg prices' alone is generic, not our name");
  assert.ok(re("https://www.riftcompare.com/").test("riftcompare"));
});

test("weeks: day rows sum into Monday weeks; brand share and 4-week change", () => {
  assert.equal(mondayOf(Date.parse("2026-12-13")), "2026-12-07"); // a Sunday
  assert.equal(mondayOf(Date.parse("2026-12-14")), "2026-12-14");
  const weeks = ["2026-11-16", "2026-11-23", "2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28", "2027-01-04"];
  const days = weeks.map((w) => ({ date: w, clicks: 10, impressions: 100 }));
  const brand = weeks.map((w, i) => ({ date: w, clicks: i < 4 ? 2 : 3, impressions: 20 }));
  const rows = toWeeks(days, brand, weeks);
  assert.equal(rows[0].clicks, 10);
  assert.equal(rows[0].brandClicks, 2);
  assert.equal(change(rows, "brandClicks"), "+50%");
  assert.equal(change(rows.slice(-4), "brandClicks"), "new");
});

test("read-only, counts only: no search term printed, wired as a maintenance task", () => {
  const src = readFileSync("scripts/brand-awareness.ts", "utf8");
  assert.ok(!/keys\[1\]|dimensions: \["query"/.test(src), "never reads or prints the search terms themselves");
  assert.ok(src.includes("webmasters.readonly"));
  const wf = readFileSync(".github/workflows/maintenance.yml", "utf8");
  assert.ok(wf.includes("- brand-awareness"));
  assert.ok(wf.includes("scripts/brand-awareness.ts"));
});
