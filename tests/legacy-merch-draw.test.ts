import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ARTICLES } from "../src/lib/articles";
import { LEGACY_FAQ, LEGACY_FROM_RIOT_FAQ, legacyDrawState } from "../src/lib/sets/legacy";

// Riot's Merch Store drawing for the Legacy box (announced 14 Dec 2026). The guide said there was none until 29 Dec.

test("the guide and the set page give the one answer, and nothing says there is no drawing", () => {
  const a = ARTICLES.find((x) => x.slug === "where-to-buy-riftbound-legacy")!;
  assert.ok(a.faq!.some((f) => f.q === LEGACY_FROM_RIOT_FAQ.q && f.a === LEGACY_FROM_RIOT_FAQ.a));
  assert.match(a.body, /6 to 8 January 2027/);
  assert.ok(LEGACY_FAQ.includes(LEGACY_FROM_RIOT_FAQ));
  for (const x of ARTICLES) assert.doesNotMatch(JSON.stringify(x), /not announced a Merch Store sale or draw for Legacy/, x.slug);
});

test("the pre-order page stops inviting sign-ups once they close", () => {
  assert.equal(legacyDrawState(Date.parse("2026-12-29T00:00:00Z")), "before");
  assert.equal(legacyDrawState(Date.parse("2027-01-07T00:00:00Z")), "open");
  assert.equal(legacyDrawState(Date.parse("2027-01-08T17:00:00Z")), "closed");
  const page = readFileSync("src/app/legacy-preorders/page.tsx", "utf8");
  assert.match(page, /draw === "closed"/);
  assert.match(page, /RELEASED_FAQS[\s\S]*FAQS\[4\],\s*FAQS\[7\],/);
});
