import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

// Premium stays quiet (owner, 2026-12-28: "premium has too much now and looks way too flashy. I want it more subtle and the same vibe
// as mtgstocks"): plain names, flat cards, one solid button. DECISIONS.md, 2026-12-28.
const read = (f: string) => readFileSync(new URL(`../src/components/plans/${f}`, import.meta.url), "utf8");
const css = (read("plans.css") + read("member.css")).replace(/\/\*[\s\S]*?\*\//g, "");

test("no gradient but the fade over a locked list, and nothing moves by itself", () => {
  const gradients = css.split("\n").filter((l) => /gradient\(/.test(l));
  assert.equal(gradients.length, 1, gradients.join("\n"));
  assert.match(gradients[0], /^\.pl-lock \{/);
  assert.doesNotMatch(css, /@keyframes|animation:(?! none)/);
});

test("no medals, drawings or photos on the plans, the menu or the dashboard", () => {
  for (const f of ["PlanPage.tsx", "PremiumMenu.tsx", "PremiumPeek.tsx", "ToolPage.tsx", "MemberHome.tsx"]) {
    assert.doesNotMatch(read(f), /HeroArt|Medal|PlanIcon|pl-fan|photos=/, f);
  }
});

test("the menu is one short column of names, then the plans", () => {
  const menu = read("PremiumMenu.tsx");
  const short = /const SHORT = \[([^\]]*)\]/.exec(menu);
  assert.ok(short, "the short list");
  assert.ok(short[1].split(",").length <= 6);
  assert.match(menu, /PLAN_SITE\.silver\.slice\(0, 4\)/);
  assert.match(menu, /See Premium plans/);
});

test("the full comparison is on the plan page, folded until it is asked for", () => {
  assert.match(read("PlanPage.tsx"), /<details className="pl-compare" id="compare"/);
});

test("the header's own Premium link is plain text, never a coloured pill", () => {
  const f = new URL("../src/components/premium/AccountHeaderLink.tsx", import.meta.url);
  if (!existsSync(f)) return;
  assert.doesNotMatch(readFileSync(f, "utf8"), /href="\/premium"[\s\S]{0,300}(?:gradient|bg-\[#|bg-amber)/);
});

test("the plans, the tools and the dashboard sit on the plain page, without the site's coloured glow", () => {
  assert.match(css, /^body:has\(\.pl-cards, \.pl-tool, \.pl-home\) \{ background-image: none !important; \}$/m);
});
