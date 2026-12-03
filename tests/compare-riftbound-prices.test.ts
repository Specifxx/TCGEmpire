import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
  COMPARE_REGIONS,
  comparePricesDescription,
  comparePricesHreflang,
  comparePricesPath,
  comparePricesTitle,
} from "../src/lib/compare-prices";

// ─────────────────────────────────────────────────────────────────────────────
// Per-region "Compare Riftbound Card Prices" landing pages (2026-12-02).
// Five pages only: /au, /uk, /sg, /ca, /eu + /compare-riftbound-card-prices.
// There is deliberately NO US head page — the phrase stays pinned to "/" and
// the region homepages (docs/seo-keyword-map.md, tests/keyword-ownership.test.ts).
//
// SOURCE-LEVEL on purpose, matching tests/seo-landing-pages.test.ts: `npm test`
// runs with no server and no database, so rendered-HTML checks cannot gate a PR.
// ─────────────────────────────────────────────────────────────────────────────

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

test("exactly five region compare pages exist, one per non-US market", () => {
  for (const region of COMPARE_REGIONS) {
    const p = `src/app/${region.toLowerCase()}/compare-riftbound-card-prices/page.tsx`;
    assert.ok(existsSync(join(process.cwd(), p)), `${p} must exist`);
    const src = read(p);
    assert.ok(src.includes(`"${region}"`), `${p} must render its own region`);
    assert.ok(src.includes("CompareRiftboundPricesPage"), `${p} must use the shared page`);
    assert.ok(src.includes("export const revalidate = 21600"), `${p} must revalidate every 6h like the region homes`);
    assert.ok(!src.includes('dynamic = "force-dynamic"'), `${p} must stay statically renderable`);
    assert.ok(!src.includes("getCountry("), `${p} must not read cookies via getCountry()`);
  }
});

test("no US head compare page exists", () => {
  assert.ok(
    !existsSync(join(process.cwd(), "src/app/compare-riftbound-card-prices/page.tsx")),
    "a US /compare-riftbound-card-prices page would cannibalise the homepage — it must not exist",
  );
  assert.ok(
    !read("src/components/CompareRiftboundPrices.tsx").includes('region="US"'),
    "the shared page must never be rendered for the US market",
  );
});

test("compare titles fit the 60-character budget and are distinct per region", () => {
  const titles = COMPARE_REGIONS.map((r) => comparePricesTitle(r));
  assert.equal(new Set(titles).size, titles.length, "titles must differ per region");
  for (const [i, t] of titles.entries()) {
    assert.ok(t.length <= 60, `${COMPARE_REGIONS[i]} title is ${t.length} chars: "${t}"`);
    assert.match(t, /^Compare Riftbound Card Prices in /, "title must lead with the exact phrase");
  }
});

test("compare descriptions fit 160 characters, are distinct, and never claim delivered-cost ranking", () => {
  const descs = COMPARE_REGIONS.map((r) => comparePricesDescription(r, 1234, 24));
  assert.equal(new Set(descs).size, descs.length, "descriptions must differ per region");
  for (const [i, d] of descs.entries()) {
    assert.ok(d.length <= 160, `${COMPARE_REGIONS[i]} description is ${d.length} chars: "${d}"`);
  }
  // Count-free fallback must also fit and stay honest (no printed zero).
  for (const r of COMPARE_REGIONS) {
    const d = comparePricesDescription(r, null, null);
    assert.ok(d.length <= 160, `${r} count-free description is ${d.length} chars`);
    assert.ok(!d.includes("0 "), `${r} count-free description must not print a zero count`);
  }
  const all = read("src/components/CompareRiftboundPrices.tsx");
  assert.ok(!/cheapest delivered|with delivered cost|ranked by delivered cost/i.test(all),
    "compare page copy must not claim delivered-cost ranking (tests/site-claims.test.ts)");
});

test("compare hreflang covers all five regions and points nowhere near a US page", () => {
  const map = comparePricesHreflang();
  for (const region of COMPARE_REGIONS) {
    assert.ok(
      Object.values(map).includes(`https://riftcompare.com${comparePricesPath(region)}`),
      `hreflang must include the ${region} compare URL`,
    );
  }
  assert.ok(!("x-default" in map), "no x-default: there is no US compare page for it to point at");
  assert.ok(!("en-US" in map), "no en-US tag: there is no US compare page");
  assert.ok(!Object.values(map).some((u) => u === "https://riftcompare.com/compare-riftbound-card-prices"),
    "hreflang must not reference a US head compare URL");
});

test("all five compare pages are in the sitemap core section", () => {
  const src = read("src/lib/sitemap-sections.ts");
  assert.ok(src.includes("comparePricesPath"), "sitemap core() must emit the compare URLs via comparePricesPath");
  assert.ok(src.includes("COMPARE_REGIONS"), "sitemap core() must iterate COMPARE_REGIONS");
});

test("region home pages link to their own compare page", () => {
  const src = read("src/components/home/RegionHome.tsx");
  assert.ok(src.includes("comparePricesPath(region)"), "RegionHome must link to its market's compare page");
});

test("compare page emits FAQPage, BreadcrumbList and ItemList JSON-LD with a canonical", () => {
  const src = read("src/components/CompareRiftboundPrices.tsx");
  assert.ok(src.includes("faqPage(faqs)"), "page must emit FAQPage JSON-LD from the same FAQs it renders");
  assert.ok(src.includes('"@type": "BreadcrumbList"') || src.includes("breadcrumb(["), "page must emit BreadcrumbList JSON-LD");
  assert.ok(src.includes('"@type": "ItemList"'), "page must emit an ItemList of its most-popular cards");
  const meta = read("src/lib/compare-prices-metadata.ts");
  assert.ok(meta.includes("pageAlternates(path"), "metadata must declare a canonical via the shared helper");
  assert.ok(meta.includes("comparePricesHreflang()"), "metadata must carry the compare hreflang map");
});

test("compare page fails open on a database error, never 500s an indexed URL", () => {
  const src = read("src/components/CompareRiftboundPrices.tsx");
  assert.match(src, /getHomeStats\(\)\.catch\(\(\) => null\)/, "stats read must fail open");
  assert.match(src, /getPopularCards\(12, region\)\.catch\(\(\) => \[\]\)/, "popular-cards read must fail open");
  assert.match(src, /getCheapestCards\(12, region\)\.catch\(\(\) => \[\]\)/, "cheapest-cards read must fail open");
  assert.match(src, /getValuableCards\(12, region\)\.catch\(\(\) => \[\]\)/, "valuable-cards read must fail open");
  assert.match(src, /getPriceMovers\(region, 6\)\.catch\(\(\) =>/, "movers read must fail open");
});
