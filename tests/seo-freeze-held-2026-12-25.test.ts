import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// A31 (2026-12-25): the two Rift SEO fixes held for the December core-update freeze.
test("sealed product breadcrumb carries the set crumb between Sealed and the product", () => {
  const src = readFileSync("src/app/sealed/[slug]/page.tsx", "utf8");
  const trail = src.slice(src.indexOf("<Breadcrumbs"), src.indexOf("/>", src.indexOf("<Breadcrumbs")));
  const sealed = trail.indexOf('href: "/sealed"');
  const setCrumb = trail.indexOf("href: `/sets/${set.slug}`");
  const product = trail.indexOf("href: `/sealed/${params.slug}`");
  assert.ok(sealed >= 0 && setCrumb > sealed && product > setCrumb);
});

test("the US buying post points the general query at the where-to-buy guide before its first heading", async () => {
  const { ARTICLES } = await import("../src/lib/articles");
  const post = (ARTICLES as { slug: string; body: string }[]).find((a) => a.slug === "buy-riftbound-cards-us");
  assert.ok(post);
  const firstHeading = post.body.indexOf("\n## ");
  assert.ok(post.body.indexOf("(/guides/where-to-buy-riftbound-cards)") < firstHeading);
});
