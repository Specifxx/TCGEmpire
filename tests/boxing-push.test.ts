import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { boxingPush, pushForMarket, usTimeZone } from "../src/lib/boxing-push";

// The Boxing Day push (owner, 2026-12-25: "boxing day deals need to be more fancy and more ads").
test("the Boxing Day band runs from Christmas Eve in Australia to New Year's Eve, and not outside it", () => {
  assert.equal(boxingPush(Date.parse("2026-12-20T00:00:00Z")), null);
  assert.equal(boxingPush(Date.parse("2026-12-25T09:00:00Z"))?.label, "Boxing Day");
  assert.equal(boxingPush(Date.parse("2026-12-27T09:00:00Z"))?.label, "Boxing Day"); // still the 26th in Honolulu
  assert.equal(boxingPush(Date.parse("2026-12-27T10:00:00Z")), null); // over everywhere: the default look (owner, 2026-12-27)
  assert.equal(boxingPush(Date.parse("2026-12-29T00:00:00Z")), null);
  assert.equal(boxingPush(Date.parse("2027-01-03T00:00:00Z")), null);
});

test("the band is in the page, on its own page type, and never invents a price", () => {
  const src = readFileSync(new URL("../src/components/BoxingDayBand.tsx", import.meta.url), "utf8");
  assert.match(src, /<InlineAds pageType="boxing-home" boxing \/>/);
  assert.doesNotMatch(src, /position:\s*fixed|<dialog|window\.open|<h2/);
  assert.doesNotMatch(src, /was \$/i);
  const home = readFileSync(new URL("../src/app/page.tsx", import.meta.url), "utf8");
  assert.match(home, /<BoxingDayBand part="band"[\s\S]*?<CinematicHero/, "the band sits above the hero");
  const ads = readFileSync(new URL("../src/components/InlineAds.tsx", import.meta.url), "utf8");
  assert.match(ads, /if \(props\.boxing \|\| props\.home\) return <InlineAdsOn/);
});

test("US visitors read After-Christmas, everyone else keeps Boxing Day (owner, 2026-12-25: focused on the US)", () => {
  const push = boxingPush(Date.parse("2026-12-26T15:00:00Z"))!;
  assert.equal(pushForMarket(push, "us").label, "After-Christmas");
  assert.equal(pushForMarket(push, "US").label, "After-Christmas");
  for (const m of ["ca", "au", "uk", "GB", "nz", "eu", "sg"]) assert.equal(pushForMarket(push, m).label, "Boxing Day", m);
  for (const z of ["America/New_York", "America/Los_Angeles", "America/Indiana/Indianapolis", "Pacific/Honolulu"]) assert.equal(usTimeZone(z), true, z);
  for (const z of ["America/Toronto", "America/Vancouver", "Australia/Sydney", "Europe/London", undefined]) assert.equal(usTimeZone(z), false, String(z));
});
