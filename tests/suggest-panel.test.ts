// "Suggested for you" (owner, 2026-12-27; lib/suggest-panel.ts): never on the landing page, no timer, minimised stays minimised.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SG1, SUGGEST, addSeen, sg1Id, sg1Live, slugsOf, startMode, suggestOrder, withoutThisPage } from "../src/lib/suggest-panel";

const src = (f: string) => readFileSync(f, "utf8");

test("it opens itself once a visit, from the 2nd page, and remembers being minimised or closed", () => {
  const s = { view: 2, off: false, minimised: false, openedThisVisit: false };
  assert.equal(startMode({ ...s, view: 1 }), "off", "never on the landing page");
  assert.equal(startMode(s), "card");
  assert.equal(startMode({ ...s, view: 3, openedThisVisit: true }), "tab");
  assert.equal(startMode({ ...s, minimised: true }), "tab");
  assert.equal(startMode({ ...s, off: true }), "off");
});

test("the visitor's own sets come first, the page's own product never", () => {
  const pool = ["prismatic-evolutions-elite-trainer-box", "surging-sparks-booster-box", "surging-sparks-booster-bundle", "151-booster-bundle"].map((slug) => ({ slug }));
  const seen = addSeen([], "/us/p/surging-sparks-booster-box");
  assert.deepEqual(seen, ["surging-sparks-booster-box"]);
  const got = suggestOrder(withoutThisPage(pool, "/us/p/surging-sparks-booster-box"), seen);
  assert.deepEqual(got.items.map((t) => t.slug), ["surging-sparks-booster-bundle", "prismatic-evolutions-elite-trainer-box", "151-booster-bundle"]);
  assert.equal(got.personal, true);
  assert.equal(suggestOrder(pool, ["journey-together"]).personal, false, "never claims a reason it does not have");
  assert.equal(suggestOrder(pool, []).personal, false);
  assert.equal(suggestOrder([{ slug: "ogn-booster-box", set: "ogn" }], ["jinx-ogn-251s-298"]).personal, true, "a card's address names its set");
});

test("slugs are read from product, card and set pages only", () => {
  assert.deepEqual(slugsOf("/us/p/x-box"), ["x-box"]);
  assert.deepEqual(slugsOf("/card-prices/bloomburrow/ral"), ["ral", "bloomburrow"]);
  assert.deepEqual(slugsOf("/blog/x-box"), []);
  assert.deepEqual(slugsOf("/"), []);
  assert.equal(addSeen(Array.from({ length: 12 }, (_, i) => `s${i}`), "/sets/new-set").length, 12);
});

test("sg1: phones and desktops apart, 14 days", () => {
  assert.equal(sg1Id(390), "sg1p");
  assert.equal(sg1Id(1440), "sg1d");
  assert.equal(Date.parse(SG1.end) - Date.parse(SG1.start), 14 * 864e5);
  assert.equal(sg1Live(Date.parse(SG1.start) - 1), false);
  assert.equal(sg1Live(Date.parse(SG1.start)), true);
  assert.equal(SUGGEST.FROM_VIEW, 2);
});

test("never left on a buy button: the card gives way at every width, the tab hides (ExCo, 2026-12-28)", () => {
  const panel = src("src/components/SuggestPanel.tsx");
  assert.match(panel, /mode === "card" && !byVisitor\.current && onBuy\) minimise\("buy"\)/);
  assert.match(panel, /mode === "tab" && onBuy/);
  assert.match(panel, /how !== "scroll" && how !== "buy"/, "giving way is not the visitor's choice to minimise");
  assert.ok(SUGGEST.CLEAR_BELOW > 0);
});

test("no timer, no lock, no backdrop; Ad label; never Amazon, never Premium, one prompt a visit", () => {
  const panel = src("src/components/SuggestPanel.tsx");
  assert.doesNotMatch(panel, /aria-modal|overflow = "hidden"|disabled=/, "not a dialog, nothing locked");
  assert.match(panel, />Ad<\/span>/);
  assert.match(panel, /rel="sponsored nofollow noopener"/);
  assert.match(panel, /typing\(\) \|\| interrupted\(\)/);
  const site = src("src/components/SuggestedForYou.tsx");
  assert.match(site, /<NoPopupsForPremium>/);
  assert.match(site, /claimPromptSlot\("suggest"\)|rc_prompt_slot/);
  assert.doesNotMatch(site, /amazon/i);
});

test("sg1 (Rift): half and half, every buy click counted, read per device and per site group", async () => {
  const { drawSg1 } = await import("../src/lib/sg1");
  assert.equal(drawSg1(0.1), "hold");
  assert.equal(drawSg1(0.9), "suggest");
  assert.match(src("src/components/OutboundLink.tsx"), /sg1Click\(isPaidLink\(href\), isTcgHref\(href\)\)/);
  for (const id of ["sg1p", "sg1d", "rc-sg1p", "rc-sg1d"]) assert.match(src("src/lib/earnings/experiments.ts"), new RegExp(`id: "${id}"`));
});
