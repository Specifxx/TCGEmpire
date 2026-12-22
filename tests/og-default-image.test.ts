import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { HOME_OG_IMAGE, siteOpenGraph } from "../src/lib/seo";

const pages = (readdirSync("src/app", { recursive: true }) as string[]).filter((f) => f.endsWith("page.tsx")).map((f) => join("src/app", f));

test("siteOpenGraph always carries a picture", () => {
  const og = siteOpenGraph({ title: "t", description: "d", url: "/stores/x" }) as { images: { url: string }[] };
  assert.equal(og.images[0].url, HOME_OG_IMAGE);
});

test("a page beside its own opengraph-image never uses siteOpenGraph; one without never uses a bare pageOpenGraph", () => {
  for (const f of pages) {
    const src = readFileSync(f, "utf8");
    const own = readdirSync(dirname(f)).some((x) => x.startsWith("opengraph-image"));
    if (own) assert.doesNotMatch(src, /siteOpenGraph\(/, f);
    else if (/pageOpenGraph\(/.test(src)) assert.match(src, /images\s*[:,]/, `${f} shares with no picture`);
  }
});
