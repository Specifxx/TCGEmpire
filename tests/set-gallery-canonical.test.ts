import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// "One page per set in Google" (DECISIONS.md, 2026-10-27): Google split "<set> card list"
// between /sets/<slug> and its gallery, so the gallery canonicalises to the set page and
// only the set page is in the sitemap.
const read = (p: string) => readFileSync(p, "utf8");

test("the set gallery canonicalises to its set page", () => {
  const gallery = read("src/app/sets/[set]/gallery/page.tsx");
  // Legacy is the one exception (owner, 2026-12-30): its gallery of large reveal and leak pictures is its own page in Google.
  assert.ok(
    gallery.includes('const ownPath = set.slug === "legacy" ? LEGACY_GALLERY_PATH : `/sets/${set.slug}`;') && gallery.includes("alternates: pageAlternates(ownPath"),
    "every other gallery's canonical must be /sets/<slug>",
  );
  assert.ok(!gallery.includes("pageAlternates(`/sets/${set.slug}/gallery`"), "gallery must not self-canonicalise");
});

test("the sitemap submits the set page, not its gallery", () => {
  const sitemap = read("src/lib/sitemap-sections.ts");
  assert.ok(!/\/sets\/\$\{s\.slug\}\/gallery/.test(sitemap), "no /sets/<slug>/gallery URL in the sitemap");
});
