import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Owner, 2026-12-29: "the scroll through demo should come after and all the ads and everything should still be the main focus on the homepage".
const PAGES: [string, string[]][] = [
  ["src/app/page.tsx", ["<BrowseAds", "<HomeMoving", "<HomeFeaturedListing", "<HomeSections"]],
  ["src/components/home/RegionHome.tsx", ["<BrowseAds", "<HomeMoving", "<HomeFeaturedListing", "<HomeSections"]],
];

test("the scroll story comes after the ads and the products on the home page", () => {
  for (const [file, before] of PAGES) {
    const src = readFileSync(file, "utf8");
    const at = src.indexOf("<HomeStory");
    assert.ok(at > 0, `${file}: no HomeStory`);
    for (const b of before) {
      const i = src.lastIndexOf(b);
      assert.ok(i > 0, `${file}: ${b} is gone`);
      assert.ok(i < at, `${file}: ${b} must come before the story`);
    }
  }
});
