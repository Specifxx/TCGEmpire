import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The Legacy landing pages answer the visit first (DECISIONS.md, 2026-12-22): the cheapest open box, its store and a link.
const read = (p: string) => readFileSync(p, "utf8");

test("the Legacy line names the store, links it and keeps the comparison link", () => {
  const view = read("src/components/LegacyPreorderCtaView.tsx");
  assert.match(view, /surface="preorder_cta_box"/);
  assert.match(view, /offer\.paid && <PaidLinkTag/, "a paid link carries its tag");
  assert.match(view, /href="\/legacy-preorders"/);
  assert.match(read("src/lib/radiance-cta.ts"), /headlineOffer\(box\.listings\)/, "never a sold-out or stale offer");
});

test("/sets/legacy shows the line above the reveal gallery", () => {
  const page = read("src/app/sets/[set]/page.tsx");
  const line = page.indexOf('<LegacyPreorderCta placement="top" page="/sets/legacy"');
  assert.ok(line > 0 && line < page.indexOf("<LegacyRevealGallery"));
});

test("/legacy-preorders: the box price and button, then the email sign-up, then the table", () => {
  const page = read("src/app/legacy-preorders/page.tsx");
  const button = page.indexOf('surface="preorder_cta_box"');
  const signup = page.indexOf("<MsrpAlertSignup");
  assert.ok(button > 0 && button < signup && signup < page.indexOf("<PreorderPriceTable groups"));
});

test("a Legacy post never opens with another set's box", () => {
  // The row that named a Radiance box above the Legacy one left every article on 22 Dec 2026 (no lift; lib/us-row.ts).
  assert.doesNotMatch(read("src/components/ArticleView.tsx"), /UsCheapestRow|getUsRowPick/);
});
