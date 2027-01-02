// The small region switches (owner, 2027-01-02: "there should be some more small areas that helps the users switch regions in our websites").
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("the small region switch reads the site's own region list, never a list of its own", () => {
  const line = src("src/components/RegionLine.tsx");
  assert.match(line, /\bCOUNTRY_LIST\b/);
  // A country written into the markup or an option would outlive the region list it came from.
  assert.doesNotMatch(line, />\s*(United States|Australia|Singapore|Canada|Europe|United Kingdom)\s*</);
  assert.match(line, /aria-label="Change region"/);
});

test("it stands where prices are read", () => {
  for (const f of ["src/app/layout.tsx", "src/components/HubIntro.tsx", "src/components/ItemLayout.tsx", "src/components/QuickView.tsx", "src/components/SealedQuickView.tsx"]) assert.match(src(f), /<Region(Line|Select)\b/, f);
});
