import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GOOGLE_QUIET_CARDS, NOT_FOR_GOOGLE } from "../src/lib/google-quiet-cards";

// The owner, 31 December 2026: "lets cut down on stuff to make our SEO better - less is more".

const cards = (() => {
  const j = JSON.parse(readFileSync("data/public/cards.json", "utf8"));
  return (Array.isArray(j) ? j : j.rows ?? Object.values(j).find(Array.isArray)) as { slug: string | null; name: string; setCode: string }[];
})();
const base = (name: string) => name.replace(/\s*\([^)]*\)\s*$/, "").toLowerCase().trim();

test("no card loses its last page in Google, and no Legacy card is on the list", () => {
  const kept = new Set(cards.filter((c) => !GOOGLE_QUIET_CARDS.has(c.slug ?? "")).map((c) => base(c.name)));
  for (const c of cards) {
    if (!GOOGLE_QUIET_CARDS.has(c.slug ?? "")) continue;
    assert.ok(kept.has(base(c.name)), `${c.slug} is the only page of its card`);
    assert.notEqual(c.setCode, "LGC", c.slug ?? "");
  }
  assert.ok(GOOGLE_QUIET_CARDS.size < cards.length * 0.2, "a light trim, not a cull");
});

test("Google alone is told; the page and the card sitemap follow the one list", () => {
  assert.deepEqual(NOT_FOR_GOOGLE, { index: true, follow: true, googleBot: { index: false, follow: true } });
  assert.match(readFileSync("src/app/card/[id]/page.tsx", "utf8"), /GOOGLE_QUIET_CARDS\.has\(card\.slug \?\? ""\) \? \{ robots: NOT_FOR_GOOGLE \}/);
  assert.match(readFileSync("src/lib/sitemap-sections.ts", "utf8"), /!GOOGLE_QUIET_CARDS\.has\(c\.slug \?\? ""\)/);
});
