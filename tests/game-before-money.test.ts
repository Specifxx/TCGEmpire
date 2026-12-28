import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NAV_GROUPS } from "../src/components/nav-groups";

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const readCode = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");

// ─────────────────────────────────────────────────────────────────────────────
// "Simply a too greedy/capitalistic/money focused site for a card GAME for me."
//
// Said more than once by the site's single most engaged feedback-giver, and the
// site's own structure was the evidence. Measured on production 2026-09-16,
// before this pass:
//
//   • /premium was the 2nd internal link on the page; the first game was the 34th
//   • `box-ev` (booster-box gambling EV) and `selling-fees` both outranked every
//     one of the ten playable things this site has
//   • the homepage ran FIVE consecutive price sections before anything playable
//   • "How RiftCompare works" was Search → Compare → Buy, full stop: the site's
//     own three-word story about itself ended at the till
//   • all eleven `popular` nav links — the phone Explore overlay's default view —
//     were prices, tools, Premium or the blog. Not one game.
//
// Prices stay the product. What this file pins is that the game is not an
// afterthought in the furniture around them, because every one of these is a
// one-line edit away from silently reverting.
// ─────────────────────────────────────────────────────────────────────────────

const titles = NAV_GROUPS.map((g) => g.title);
const at = (t: string) => {
  const i = titles.indexOf(t);
  assert.ok(i >= 0, `expected a "${t}" nav group, found: ${titles.join(", ")}`);
  return i;
};

test("the rail leads with Prices, Deals & value, then Your collection (owner, 2026-10-20)", () => {
  // Reverses the 2026-09-16 "games before money" order of the rail, on the
  // owner's instruction: "it should be prices, then deals and value, then your
  // collection, then everything else".
  assert.ok(at("Prices") < at("Deals & value") && at("Deals & value") < at("Your collection"));
  assert.ok(at("Your collection") < at("Decks") && at("Your collection") < at("Games"));
});

test("…but Prices still leads, because that IS the product", () => {
  assert.equal(titles[0], "Prices", "this pass rebalances the framing; it does not demote the thing people come for");
  assert.ok(at("Prices") < at("Games"));
});

test("the phone Explore overlay has a Games group with something to play", () => {
  // This used to check the overlay's curated "Popular" default view — that
  // subset was removed 2026-09-16 (it duplicated the same links' entries in
  // the full grid below them, see CinematicNavMenu.tsx), so the overlay now
  // always renders every NAV_GROUPS category and the guarantee simplifies to
  // "the Games group exists and is reachable", not "…and is in the glance view".
  const games = NAV_GROUPS.find((g) => g.title === "Games");
  assert.ok(games, "expected a Games nav group");
  assert.ok(games.links.some((l) => l.href === "/riftle"), "the free daily puzzle must be reachable: no account, no purchase");
});

// AMENDED THREE TIMES, each by explicit owner instruction, and each time
// narrowed rather than deleted — so the current homepage order reads as a
// decision in this file too, not as a gap where an assertion used to be.
//
//   2026-09-17: eBay Picks moved into the top slot (vacated by Market Pulse,
//               removed the same pass), putting one affiliate section above
//               the playable ones.
//   2026-09-21: Today's Top Deals moved above BOTH, to the top content slot,
//               directly under the Recently viewed rail — which also moved up
//               from the foot of the page. That is the larger commercial
//               block, and the one this file's own header counted among the
//               "FIVE consecutive price sections", so the page-order half of
//               the 2026-09-16 pass is now fully reversed.
//   2026-09-26: the editorial run (guides, news, market updates) left the foot
//               of HomeSections for a band ABOVE the whole component, directly
//               under the price table — the owner's answer to an AdSense "low
//               value content" rejection ("Blog and tools, joined up" in
//               DECISIONS.md; tests/home-editorial.test.ts pins it). Inside
//               HomeSections nothing moved: the order below still holds.
//
// See DECISIONS.md for both. What this file still pins is everything that pass
// won which does NOT depend on this page's section order — the nav ranking,
// the "how it works" story ending past the till, the binder's vocabulary, and
// that nothing was deleted to make room. Those are the durable half; the
// homepage's running order is the owner's to set, and now says so explicitly.
test("the homepage's commercial-vs-playable order is the owner's, and is asserted rather than assumed", () => {
  const code = readCode("src/components/home/HomeSections.tsx");
  // The deals are boards of the moving section above HomeSections since 2026-12-28 (owner); the cards still come before the ads.
  const deals = code.indexOf("<PopularCardsCarousel");
  const ebay = code.indexOf('arm="low" at="bottom"'); // the lower block (the phone's compact top strip, 2026-12-10, sits under the hero)
  assert.ok(deals > 0 && ebay > 0, "expected the cards and the one ad block to render");

  // The 2026-09-21 order, top down: Top Deals → the ad block. Recently viewed
  // sat above Top Deals until 2026-09-28, when the owner took it off the
  // homepage (tests/homepage-declutter.test.ts).
  assert.ok(!code.includes("<RecentlyViewedRail"), "Recently viewed is off the homepage (owner, 2026-09-28)");
  assert.ok(ebay > deals, "the cards come first and the ad banners follow, below the content (owner, 2026-11-19)");

  // AMENDED 2026-11-13 (owner: "we're making things too complicated … cull the features that we show"; DECISIONS.md
  // "Minimal redesign"). The three return-visit cards (pack simulator, Riftle, watch a card) used to be pinned
  // between the ad block and the set grid. They left the home pages with the rest of the promo blocks; what is
  // pinned now is that they are not on the page AND that each game is still one click away in the menu, which is
  // the part of "game before money" that does not depend on this page's order.
  assert.ok(!code.includes("<ReturnVisitCards"), "the return-visit cards are off the home pages (owner, 2026-11-13)");
  const groups = readCode("src/components/nav-groups.ts");
  for (const href of ["/riftle", "/games/pack-sim", "/games"]) {
    assert.ok(groups.includes(`href: "${href}"`), `${href} stays in the menu and the footer`);
  }
  assert.ok(!code.includes("<HowItWorks"), "the explainer is gone (owner, 2026-10-19)");
  assert.ok(ebay < code.indexOf("Explore the database"), "the set grid closes the product run");
  assert.doesNotMatch(code, /<LatestPosts/, "the editorial run moved above HomeSections (owner, 2026-09-26), not back under the games");
});

test("the site's story about itself no longer ends at the purchase", () => {
  const src = read("src/components/home/HowItWorks.tsx");
  const buy = src.indexOf("Buy for the best price");
  assert.ok(buy > 0, "step 3 should still be there — this adds to the story, it doesn't remove a step");
  assert.ok(src.indexOf("n: 4") > buy, "there must be a step AFTER buying");
  // …and that step has to actually go somewhere playable.
  for (const href of ["/deck", "/learn", "/riftle"]) {
    assert.ok(src.slice(buy).includes(href), `the final step must link to ${href}`);
  }
  assert.doesNotMatch(src, /in three steps/, "the count in the subheading has to keep up with the steps");
});

test("the binder page does not talk like a trading desk", () => {
  const src = read("src/app/portfolio/page.tsx");
  // Split off the header comment: it NAMES the old words to explain the change,
  // and a test that failed on its own rationale would be self-defeating.
  const body = src.slice(src.indexOf("function Delta"));
  for (const word of ["Profit & Loss", "Profit &amp; Loss", "Invested", '"Return"', "My portfolio"]) {
    assert.ok(!body.includes(word), `"${word}" is finance vocabulary for a shoebox of cardboard`);
  }
  // "holding" only as COPY. `portfolio.holdings` is the data field and renaming
  // it would be churn with no reader-visible effect — this bans the rendered
  // forms ("3 priced holdings", "holdings you've recorded") and nothing else.
  for (const rendered of [/priced holding/, /holding\{/, />\s*Holdings/, /holdings you/]) {
    assert.doesNotMatch(body, rendered, `"${rendered.source}" reads as a brokerage statement`);
  }
  for (const plain of ["You paid", "Worth now", "Up / down", "My binder"]) {
    assert.ok(body.includes(plain), `expected the plain-English label "${plain}"`);
  }
});

test("the rename costs nothing: the route is unchanged and the old word still finds it", () => {
  // /portfolio is noindex, so no SEO rides on the label — but bookmarks and
  // every existing internal link ride on the URL.
  const nav = NAV_GROUPS.flatMap((g) => g.links).find((l) => l.href === "/portfolio");
  assert.ok(nav, "the route must stay /portfolio");
  assert.equal(nav.label, "My Binder");
  assert.ok(nav.keywords?.includes("portfolio"), "typing the old word must still land here in ⌘K");
  assert.match(read("src/app/portfolio/page.tsx"), /robots: \{ index: false/, "still a personal page, still noindex");
});

test("nothing was taken away to make room", () => {
  // The complaint was about proportion, not about the money features existing.
  // Removing them would be a different (and worse) change than the one asked for.
  const hrefs = NAV_GROUPS.flatMap((g) => g.links).map((l) => l.href);
  for (const kept of ["/tools/box-ev", "/tools/selling-fees", "/tools/deal-finder", "/premium", "/portfolio", "/market"]) {
    assert.ok(hrefs.includes(kept), `${kept} must still be reachable — this pass reorders, it does not delete`);
  }
});
