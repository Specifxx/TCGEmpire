import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ARTICLES, RAW_ARTICLES } from "../src/lib/articles";
import { articlePhotos, articleSharePhoto, isRealPhoto } from "../src/lib/article-photo";
import { ARTICLE_PHOTOS } from "../src/content/article-photos";
import { isPreorderSetCode } from "../src/lib/constants";

// Owner, 2026-12-18: "make sure all the guides we output have an image thumbnail of an actual product or card or
// item ... a requirement for any guide or blog we write in the future". A new article fails here until it has a
// real photo: run `npx tsx scripts/article-photos.ts` (or give it a photo hero).

const ROOT = process.cwd();

test("every guide and blog post, drafts too, has a real card or product photo", () => {
  const missing = RAW_ARTICLES.filter((a) => articlePhotos(a).length === 0).map((a) => a.slug);
  assert.deepEqual(missing, [], `no real photo: ${missing.join(", ")} (run npx tsx scripts/article-photos.ts)`);
});

test("the hero every page, card and feed shows is that real photo", () => {
  for (const a of ARTICLES) {
    assert.ok(a.hero && isRealPhoto(a.hero.src), `${a.slug}: hero ${a.hero?.src} is not a card or product photo`);
    assert.ok(a.hero.alt.trim().length > 0, `${a.slug}: hero has no alt text`);
  }
});

test("every article has a photo the share image can draw (JPG or PNG)", () => {
  const none = RAW_ARTICLES.filter((a) => !articleSharePhoto(a)).map((a) => a.slug);
  assert.deepEqual(none, [], `no JPG/PNG photo for the link preview: ${none.join(", ")}`);
});

test("article-photos.ts holds only real photos with alt text, local files exist, no stale slugs", () => {
  const slugs = new Set(RAW_ARTICLES.map((a) => a.slug));
  for (const [slug, photos] of Object.entries(ARTICLE_PHOTOS)) {
    assert.ok(slugs.has(slug), `${slug} is not an article`);
    assert.ok(photos.length >= 1 && photos.length <= 3, `${slug}: 1 to 3 photos`);
    for (const p of photos) {
      assert.ok(isRealPhoto(p.src), `${slug}: ${p.src} is not a card or product photo`);
      assert.ok(p.alt.trim().length > 0, `${slug}: empty alt`);
      if (p.src.startsWith("/")) assert.ok(existsSync(join(ROOT, "public", p.src)), `${slug}: public${p.src} missing`);
    }
  }
});

// 22 Dec 2026: eight Legacy guides opened on a TCGplayer address that answers 403. TCGplayer lists a set's products months
// before it has photos of them; the stores' own listings have them from the first day.
test("no guide shows TCGplayer's photo of a product whose set is still on pre-order", () => {
  const listings: { url: string; setCode: string | null }[] = JSON.parse(
    readFileSync(join(ROOT, "data/public/sealed-listings.json"), "utf8"),
  );
  const preorder = new Set<string>();
  for (const r of listings) {
    const id = isPreorderSetCode(r.setCode) ? String(r.url).match(/tcgplayer\.com\/product\/(\d+)/)?.[1] : undefined;
    if (id) preorder.add(id);
  }
  const dead: string[] = [];
  for (const a of RAW_ARTICLES) {
    for (const src of [...articlePhotos(a).map((p) => p.src), a.hero?.src ?? ""]) {
      const id = src.match(/tcgplayer-cdn\.tcgplayer\.com\/product\/(\d+)/)?.[1];
      if (id && preorder.has(id)) dead.push(`${a.slug}: ${id}`);
    }
  }
  assert.deepEqual(dead, [], "use a store's own photo (STORE_PHOTOS in scripts/article-photos.ts)");
});

test("the guide and blog link previews draw the real photo, and the pages set no other og:image", () => {
  for (const kind of ["guides", "blog"]) {
    const og = readFileSync(join(ROOT, `src/app/${kind}/[slug]/opengraph-image.tsx`), "utf8");
    assert.match(og, /articleSharePhotos\(a\)/);
    const page = readFileSync(join(ROOT, `src/app/${kind}/[slug]/page.tsx`), "utf8");
    assert.doesNotMatch(page, /a\.ogImage/);
  }
});
