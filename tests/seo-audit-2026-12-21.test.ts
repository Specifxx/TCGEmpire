import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { withThe } from "../src/lib/format";

// The share-card route (/api/og) is the og:image of deck, Riftle and pull-result pages; "/api/" in robots.txt hid it from
// Twitterbot, which obeys robots.txt (SEO audit, 2026-12-21).
test("robots.txt lets crawlers fetch the /api/og share images", () => {
  const robots = fs.readFileSync("src/app/robots.ts", "utf8");
  assert.match(robots, /OG_ALLOWS = \["\/api\/og"\]/);
  assert.match(robots, /\.\.\.OG_ALLOWS, /);
});

// "the The Reckoning Booster Case" in the sealed answer line, its meta description and FAQ JSON-LD.
test("withThe never doubles the article", () => {
  assert.equal(withThe("Origins Booster Box"), "the Origins Booster Box");
  assert.equal(withThe("The Reckoning Booster Case"), "The Reckoning Booster Case");
  assert.equal(withThe("Theatre Pack"), "the Theatre Pack");
});

// Three Worlds 2025 Bundle oversized promos shared the regular promo's title and h1.
test("an oversized promo names itself", async () => {
  const { cardCredentials, isOversizedPromo } = await import("../src/lib/card-name");
  assert.equal(isOversizedPromo("oversized,worlds bundle 2025"), true);
  assert.equal(isOversizedPromo(null), false);
  const base = { rarity: "Uncommon", variant: null, collectorNumber: "276a/298", isPromo: true };
  assert.deepEqual(cardCredentials({ ...base, tags: null }), ["Promo"]);
  assert.deepEqual(cardCredentials({ ...base, tags: "oversized,worlds bundle 2025" }), ["Oversized Promo"]);
});
