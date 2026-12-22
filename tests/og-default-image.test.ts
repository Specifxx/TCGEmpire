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

/** Every `openGraph: { … }` and `pageOpenGraph({ … })` in a file, braces matched. */
function shareObjects(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/openGraph: \{|pageOpenGraph\(\{/g)) {
    let depth = 0;
    let end = m.index + m[0].length - 1;
    for (; end < src.length; end++) {
      if (src[end] === "{") depth += 1;
      else if (src[end] === "}" && --depth === 0) break;
    }
    out.push(src.slice(m.index, end + 1));
  }
  return out;
}

test("a page beside its own opengraph-image never uses siteOpenGraph; one without never shares with no picture", () => {
  for (const f of pages) {
    const src = readFileSync(f, "utf8");
    const own = readdirSync(dirname(f)).some((x) => x.startsWith("opengraph-image"));
    if (own) assert.doesNotMatch(src, /siteOpenGraph\(/, f);
    // A bare object counts too: it replaces the root's, picture and all (21 more pages had none, 2026-12-22).
    else for (const o of shareObjects(src)) assert.match(o, /images\s*[:,]|\.\.\.base\.openGraph/, `${f} shares with no picture: ${o.slice(0, 80)}`);
  }
});

test("a page's metadata built in a component or a library carries a picture too", () => {
  for (const f of ["src/components/HolidaySalePage.tsx", "src/components/SaleSeasonPage.tsx"]) {
    const src = readFileSync(f, "utf8");
    assert.match(src, /openGraph: siteOpenGraph\(/, f);
    assert.doesNotMatch(src, /openGraph: (pageOpenGraph|\{)/, f);
  }
});
