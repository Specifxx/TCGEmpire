// Owner, 2026-11-12: "we just want eBay and TCGplayer as the paid links at the top". A pinned paid row is eBay or TCGplayer
// only, then Fetch TCG in Australia since it pays us (2026-12-14); Amazon shows only with a real price, never as a
// search-link row. These source guards fail the build if any of that comes back.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const root = new URL("../src/", import.meta.url).pathname;
function walk(d: string, out: string[] = []): string[] {
  for (const f of readdirSync(d)) {
    const p = path.join(d, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx$/.test(f)) out.push(p);
  }
  return out;
}
const files = walk(root).map((p) => ({ p, s: readFileSync(p, "utf8") }));

test("Fetch TCG is a paid row (owner, 2026-12-14), unpinned until it earns (2026-12-16, FETCH_PINNED): when pinned it sits with the marketplaces; Ad tag, referral link, never Cheapest", () => {
  const card = files.find((f) => f.p.endsWith("components/CardMarketSection.tsx"))!.s;
  const fn = card.slice(card.indexOf("const renderFetchRow"), card.indexOf("const fetchItems"));
  assert.match(fn, />Ad</);
  assert.match(fn, /affiliateUrl\(r\.url, "fetchtcg"/);
  assert.match(fn, /FETCH_PINNED \? "table_pinned" : "table"/);
  assert.doesNotMatch(fn, /BestPriceTag|>\s*Cheapest\s*</);
  // Inside the marketplaces block, never sorted among the stores.
  assert.match(card, /\{FETCH_PINNED && fetchItems\.map\(\(x\) => x\.node\)\}\n\s*<\/ul>/);
  assert.doesNotMatch(card, /\.\.\.fetchItems\]/);
  const qv = files.find((f) => f.p.endsWith("components/QuickView.tsx"))!.s;
  assert.match(qv, /\{ fetch: true as const \}/);
  assert.match(qv, /affiliateUrl\(r\.url, "fetchtcg"/);
  for (const { p, s } of files) assert.doesNotMatch(s, /Fetch TCG<\/span>\s*<span[^>]*>Marketplace/, `${p}: Fetch wears the Ad tag`);
});

test("Amazon has no search-link row: the slot draws nothing without a real price", () => {
  const slot = readFileSync(new URL("../src/components/AmazonLiveSlot.tsx", import.meta.url), "utf8");
  assert.match(slot, /if \(!live\) return null;/);
  assert.doesNotMatch(slot, /Check Amazon →/);
  for (const { p, s } of files) {
    assert.doesNotMatch(s, /surface="amazon_search"/, `${p}: an unpriced Amazon link row`);
    assert.doesNotMatch(s, /Also on Amazon: we don/, p);
  }
});

test("Check on Amazon: an affiliated row at the top, under eBay, on the sealed page and the quick view (owner, 2026-11-17)", () => {
  const q = readFileSync(new URL("../src/components/SealedQuickView.tsx", import.meta.url), "utf8");
  assert.match(q, /const checkRow = amazonStore && amazonHref \? \(\s+<AmazonCheckRow/);
  assert.match(q, /\{checkRow\}/);

  assert.match(q, /lookup=\{source === "sealed-page"\}/);
  const slot = readFileSync(new URL("../src/components/AmazonLiveSlot.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(slot, /amazon_also/);
});
