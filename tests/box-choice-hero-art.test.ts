import test from "node:test";
import assert from "node:assert/strict";
import { BOX_CHOICE_ARTICLES } from "../src/lib/content/box-choice-articles";

// Owner, 2026-12-17: guide thumbnails show real card art, not drawn price cards. The price card stays the share image only.
test("box-choice guides use real card art as the hero", () => {
  for (const a of BOX_CHOICE_ARTICLES) {
    assert.ok(a.hero, a.slug);
    assert.doesNotMatch(a.hero!.src, /riftbound-radiance-(vs-vendetta-booster-box|vault-bundle-vs-booster-box)\.jpg$/, a.slug);
  }
});
