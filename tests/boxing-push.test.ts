import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { boxingPush } from "../src/lib/boxing-push";

// The Boxing Day push (owner, 2026-12-25: "boxing day deals need to be more fancy and more ads").
test("the Boxing Day band runs from Christmas Eve in Australia to New Year's Eve, and not outside it", () => {
  assert.equal(boxingPush(Date.parse("2026-12-20T00:00:00Z")), null);
  assert.equal(boxingPush(Date.parse("2026-12-25T09:00:00Z"))?.label, "Boxing Day");
  assert.equal(boxingPush(Date.parse("2026-12-29T00:00:00Z"))?.label, "Boxing Week");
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
