import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getArticles } from "../src/lib/articles";
import { SETS } from "../src/lib/constants";
import { articleHref } from "../src/lib/content/tool-guides";
import { BLOG_PICKS, GUIDE_PICKS } from "../src/lib/content/featured";

// The home pages' one guides section (HomeReads) and the curated lists on /blog and /guides. The bottom band
// (EditorialHub) went on 2026-12-25 (owner: "why do we have 2 guide sections … get rid of the guides at the bottom").

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");

test("every home has one guides section, HomeReads, and no band at the bottom (owner, 2026-12-25)", () => {
  assert.ok(!existsSync(join(process.cwd(), "src/components/home/EditorialHub.tsx")));
  for (const f of ["src/app/page.tsx", "src/components/home/RegionHome.tsx"]) {
    const src = code(f);
    assert.equal(src.split("<HomeReads").length - 1, 1, `${f}: one guides section`);
    assert.doesNotMatch(src, /<EditorialHub|<PriceGuideCallout|<PriceTodayTable|getPriceTable\(/);
    assert.doesNotMatch(src, /<TodaysTopDeals/, "the deals render once, inside HomeSections, under the chase cards");
  }
});

test("the newest guides and posts sit high on every home, under the box shelf and before HomeSections (owner, 2026-12-20)", () => {
  for (const f of ["src/app/page.tsx", "src/components/home/RegionHome.tsx"]) {
    const src = code(f);
    const order = ["<CinematicHero", "<HomeBoxShelf", "<HomeReads", "<HomeSections"].map((t) => src.indexOf(t));
    assert.ok(order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])), `${f}: ${order}`);
  }
  const reads = code("src/components/home/HomeReads.tsx");
  assert.match(reads, /articlePhotos\(a\)/, "a real product or card photo, never a drawn cover");
  assert.match(reads, /absolute inset-0/, "the photo is out of flow in its aspect box");
  assert.match(reads, /prefetch=\{false\}/);
});

test("HomeSections renders no second list of posts", () => {
  assert.doesNotMatch(code("src/components/home/HomeSections.tsx"), /<LatestPosts|getArticles\(/);
});

const redirectSources = () => new Set([...read("next.config.js").matchAll(/source:\s*"(\/[^"]*)"/g)].map((m) => m[1]));
const words = (body: string) => body.replace(/\[\[[^\]]*\]\]/g, "").split(/\s+/).filter(Boolean).length;
const SET_WORDS = SETS.flatMap((s) => [s.slug, s.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")]);

test("every curated pick is published, in its list's category, substantial, set-agnostic and not redirected", () => {
  const published = new Map(getArticles().map((a) => [a.slug, a]));
  const sources = redirectSources();
  const lists: [string, readonly string[], "blog" | "guide" | null][] = [
    ["BLOG_PICKS", BLOG_PICKS, "blog"],
    ["GUIDE_PICKS", GUIDE_PICKS, "guide"],
  ];
  for (const [name, slugs, category] of lists) {
    assert.ok(slugs.length >= 2, `${name} is empty`);
    assert.equal(new Set(slugs).size, slugs.length, `${name} repeats a slug`);
    for (const slug of slugs) {
      const a = published.get(slug);
      assert.ok(a, `${name}: ${slug} is not a published article`);
      if (category) assert.equal(a.category, category, `${name}: ${slug} is a ${a.category}`);
      assert.ok(!sources.has(articleHref(a)), `${name}: ${articleHref(a)} is a next.config.js redirect source`);
      assert.ok(words(a.body) >= 600, `${name}: ${slug} is ${words(a.body)} words; picks are the first thing a reviewer opens`);
      for (const set of SET_WORDS) assert.ok(!slug.includes(set), `${name}: ${slug} names the set "${set}" and will go stale`);
      // A pick is how the site introduces itself: no invest/flip framing in what
      // the band and the index cards show (the title and excerpt).
      assert.doesNotMatch(`${a.title} ${a.excerpt}`, /invest|flip|profit|resell/i, `${name}: ${slug} reads as investment advice`);
    }
  }
});

test("/blog and /guides introduce themselves, say who writes them and link the tools", () => {
  for (const f of ["src/app/blog/page.tsx", "src/app/guides/page.tsx"]) {
    const src = read(f);
    assert.match(src, /drafted with AI assistance, then edited and fact-checked/, f);
    for (const href of ["/editorial-policy", "/authors", "/methodology"]) assert.match(src, new RegExp(`href="${href}"`), `${f} → ${href}`);
    for (const href of ["/browse", "/tools/best-basket", "/tools/box-ev", "/movers", "/market"]) {
      assert.match(src, new RegExp(`href: "${href}"`), `${f}: tool line → ${href}`);
    }
    // Only list fields cross into the client component, never a markdown body.
    assert.match(src, /articles=\{items\}/, f);
    assert.doesNotMatch(src, /articles=\{articles\}/, f);
  }
  assert.match(read("src/app/blog/page.tsx"), /featured=\{BLOG_PICKS\}/);
  assert.match(read("src/app/guides/page.tsx"), /featured=\{GUIDE_PICKS\}/);
  assert.match(read("src/components/FilterableArticles.tsx"), /export type ArticleListItem = Pick<Article, [^>]*>/);
  assert.doesNotMatch(read("src/components/FilterableArticles.tsx").match(/export type ArticleListItem = Pick<Article, [^>]*>/)![0], /"body"/);
});

test("the blog's JSON-LD no longer promises the removed daily market report", () => {
  assert.doesNotMatch(read("src/app/blog/page.tsx").replace(/\/\/[^\n]*/g, ""), /Daily Market Report|daily Riftbound market report/i);
});
