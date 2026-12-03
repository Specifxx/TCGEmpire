import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BF_MODE, bfHref, bfModeOn, bfPhase } from "../src/lib/bf-mode";

test("the sale bar runs from Black Friday to the end of TCGplayer's sale, and is off before and after", () => {
  assert.equal(bfModeOn(Date.parse("2026-11-26T23:59:59Z")), false);
  assert.equal(bfModeOn(Date.parse("2026-11-27T06:00:00Z")), true);
  assert.equal(bfModeOn(Date.parse("2026-11-28T10:00:00Z")), true);
  assert.equal(bfModeOn(Date.parse("2026-12-01T03:59:59Z")), true);
  assert.equal(bfModeOn(Date.parse("2026-12-01T04:00:00Z")), false);
  assert.equal(bfModeOn(Date.parse("2027-11-26T12:00:00Z")), false);
  assert.ok(BF_MODE.end - BF_MODE.start <= 4 * 24 * 3600 * 1000 + 4 * 3600 * 1000, "never past the sale weekend");
});

test("the label follows the weekend, and Cyber Monday links the Cyber Monday page", () => {
  assert.equal(bfPhase(Date.parse("2026-11-27T20:00:00Z")), "blackFriday");
  assert.equal(bfPhase(Date.parse("2026-11-29T12:00:00Z")), "cyberWeekend");
  assert.equal(bfPhase(Date.parse("2026-11-30T12:00:00Z")), "cyberMonday");
  assert.equal(bfHref("/us/black-friday", "cyberMonday"), "/us/cyber-monday");
  assert.equal(bfHref("/black-friday", "cyberWeekend"), "/black-friday");
});

test("the bar re-reads the clock in the browser and is never a pop-up", () => {
  const src = readFileSync("src/components/BfModeBar.tsx", "utf8");
  assert.match(src, /bfModeOn\(now\)/);
  assert.match(src, /Date\.now\(\)/);
  assert.doesNotMatch(src, /position:\s*["']?fixed|className="[^"]*\bfixed\b|window\.open|<dialog/);
});

test("LAST CHANCE runs only in the final stretch of TCGplayer's sale and counts down to its end", async () => {
  const { lastChanceOn, formatCountdown } = await import("../src/lib/bf-mode");
  assert.equal(lastChanceOn(Date.parse("2026-11-29T19:59:59Z")), false);
  assert.equal(lastChanceOn(Date.parse("2026-11-30T12:00:00Z")), true);
  assert.equal(lastChanceOn(Date.parse("2026-12-01T03:59:59Z")), true);
  assert.equal(lastChanceOn(Date.parse("2026-12-01T04:00:00Z")), false);
  assert.ok(BF_MODE.lastChance < BF_MODE.end);
  assert.equal(formatCountdown(31 * 3600e3 + 5 * 60e3 + 9e3), "31h 05m 09s");
  assert.equal(formatCountdown(12 * 60e3 + 5e3), "12m 05s");
  assert.equal(formatCountdown(-5), "0s");
});

test("the LAST CHANCE card never navigates by itself, counts down off the sale's end, and opens only when nobody is typing", () => {
  const src = readFileSync("src/components/TcgSalePopup.tsx", "utf8");
  assert.match(src, /BF_MODE\.end - Date\.now\(\)/);
  assert.match(src, /typingTarget\(document\.activeElement\)/);
  // Calm (owner, 2026-11-30): nothing flashes, moves or turns red.
  assert.doesNotMatch(src, /animation|@keyframes|#e11d2e/);
  assert.doesNotMatch(src, /window\.open|location\.(href|assign|replace)\s*=/);
});

test("LAST CHANCE can never outlive TCGplayer's sale, and the bar only flashes it where the sale link is carried", async () => {
  const { lastChanceOn } = await import("../src/lib/bf-mode");
  const { tcgSaleOn } = await import("../src/components/TcgSaleChip");
  for (let t = BF_MODE.lastChance - 3600e3; t < BF_MODE.end + 3600e3; t += 15 * 60e3) {
    if (lastChanceOn(t)) assert.equal(tcgSaleOn(t), true, new Date(t).toISOString());
  }
  assert.match(readFileSync("src/components/BfModeBar.tsx", "utf8"), /Boolean\(ad\) && lastChanceOn/);
});
