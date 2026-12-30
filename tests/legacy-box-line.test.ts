import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The Legacy landing pages answer the visit first (DECISIONS.md, 2026-12-22): the lowest open box price, then every store's row.
const read = (p: string) => readFileSync(p, "utf8");

test("the Legacy line gives a price and opens the comparison; it names and links no store (owner, 2026-12-30)", () => {
  const view = read("src/components/LegacyPreorderCtaView.tsx");
  assert.doesNotMatch(view, /retailerName|offer\.href|preorder_cta_box/);
  assert.match(view, /href="\/legacy-preorders"/);
  assert.match(read("src/lib/radiance-cta.ts"), /headlineOffer\(box\.listings\)/, "never a sold-out or stale offer");
});

test("/sets/legacy shows the line above the reveal gallery", () => {
  const page = read("src/app/sets/[set]/page.tsx");
  const line = page.indexOf('<LegacyPreorderCta placement="top" page="/sets/legacy"');
  assert.ok(line > 0 && line < page.indexOf("<LegacyRevealGallery"));
});

test("/legacy-preorders: prices with no store named, then the email sign-up, then the table", () => {
  const page = read("src/app/legacy-preorders/page.tsx");
  assert.doesNotMatch(page, /<OutboundLink|bestBox\.retailerName/);
  const signup = page.indexOf("<MsrpAlertSignup");
  assert.ok(signup > page.indexOf("Booster box from") && signup < page.indexOf("<PreorderPriceTable groups"));
});

test("a Legacy post never opens with another set's box", () => {
  // The row that named a Radiance box above the Legacy one left every article on 22 Dec 2026 (no lift; lib/us-row.ts).
  assert.doesNotMatch(read("src/components/ArticleView.tsx"), /UsCheapestRow|getUsRowPick/);
});
