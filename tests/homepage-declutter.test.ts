import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const readCode = (p: string) => read(p).replace(/(^|[^:])\/\/.*$/gm, "$1").replace(/\/\*[\s\S]*?\*\//g, "");

// ─────────────────────────────────────────────────────────────────────────────
// Homepage declutter pass — direct user feedback: too many numbers, broken
// card images in Today's Top Deals, clicking a deal should preview it instead
// of navigating away, Undervalued isn't worth the space, and Market Pulse's
// 8-card grid should be a smaller, slowly-animating marquee.
// ─────────────────────────────────────────────────────────────────────────────

test("Today's Top Deals no longer fetches or renders an Undervalued column", () => {
  const dealsCode = readCode("src/lib/top-deals.ts");
  assert.doesNotMatch(dealsCode, /getUndervalued\(/, "top-deals.ts must not call getUndervalued() — Value Finder calls it directly now");
  assert.doesNotMatch(dealsCode, /dealType:\s*"undervalued"/, "no branch may still produce an undervalued deal");
  assert.doesNotMatch(dealsCode, /undervalued:\s*Deal\[\]/, "TopDeals must not declare an undervalued field");

  const uiCode = readCode("src/lib/home-moving.ts");
  assert.doesNotMatch(uiCode, /undervalued/, "the boards must not include an undervalued entry");
});

test("the Value Finder left the product with its loader — the homepage feed never took it back", () => {
  // Until 2026-09-25 this pinned that getUndervalued survived for the Value
  // Finder page after the homepage stopped calling it. The Value Finder then
  // left the product (its URL 301s to /movers), and screener.ts with it; the
  // undervalued column must not come back through the homepage feed either.
  const cfg = readFileSync(join(process.cwd(), "next.config.js"), "utf8");
  assert.match(cfg, /source: "\/tools\/value-finder", destination: "\/movers", permanent: true/);
  assert.doesNotMatch(readCode("src/lib/top-deals.ts"), /from "\.\/screener"/);
});

test("the deal badge is a plain percentage — no 'was $X' reference price cluttering the row", () => {
  const code = readCode("src/components/home/MovingBoards.tsx");
  assert.doesNotMatch(code, /was \$\{formatMoney/, 'no "was $X" text anywhere in the component');
});

test("Deal carries a QuickView-ready card object for the two card-based deal types", () => {
  const code = readCode("src/lib/top-deals.ts");
  assert.match(code, /card:\s*CardTileData\s*\|\s*null/, "Deal must carry an optional full card-tile payload");
  // savings-vs-market and price-drops both hydrate `card` from data that's
  // already a full CardTileData (cardTileSelect); cheapest-sealed isn't a
  // card and must stay null.
  const savingsAt = code.indexOf('dealType: "savings-vs-market"');
  const dropsAt = code.indexOf('dealType: "price-drops"');
  const sealedAt = code.indexOf('dealType: "cheapest-sealed"');
  assert.match(code.slice(savingsAt, savingsAt + 500), /card:\s*it\.card/);
  assert.match(code.slice(dropsAt, dropsAt + 500), /card:\s*m\.card/);
  assert.match(code.slice(sealedAt, sealedAt + 600), /card:\s*null/);
});

test("clicking a card deal opens QuickView instead of always navigating, matching CardTile/MarketPulse", () => {
  const code = readCode("src/components/home/MovingBoards.tsx");
  assert.match(code, /useQuickView/, "must import and use the shared QuickView hook");
  assert.match(code, /open\(row\.card\)/, "a plain click on a card deal must open the popup");
  assert.match(code, /e\.preventDefault\(\)/, "navigation must be prevented when the popup opens");
  assert.match(
    code,
    /e\.metaKey \|\| e\.ctrlKey \|\| e\.shiftKey \|\| e\.altKey \|\| e\.button !== 0/,
    "a modified click (new-tab intent) must fall through to normal navigation"
  );
  assert.match(code, /Math\.abs\(e\.clientX - d\.x\) > 8/, "a scroll/drag gesture on touch must not be mistaken for a tap that opens the popup");
  assert.match(code, /if \(!row\.card\) return;/, "a deal with no QuickView payload (e.g. a fallback row) must fall through to a normal navigation, not silently no-op");
});

test("deal images render as a plain <img>, not next/image — any CDN host works, matching the bug this fixes", () => {
  const code = readCode("src/components/home/MovingBoards.tsx");
  assert.doesNotMatch(code, /from "next\/image"/, "must not import next/image — its host allow-list is exactly what broke Vendetta/legacy-hosted deal images");
  assert.match(code, /<img\b/, "must render the thumbnail with a plain img tag");
});

// ─────────────────────────────────────────────────────────────────────────────
// The three Market Pulse tests that used to live here (3+3 trim, the slow
// marquee + prefers-reduced-motion, the inert duplicated track half) were
// removed on 2026-09-17: the owner had Market Pulse taken off the homepage, and
// with no other page rendering it the component was deleted rather than left as
// unrendered code guarded by tests. tests/market-pulse-quickview.test.ts went
// with it for the same reason. Git history has both if it ever comes back.
//
// What this file still guards — Today's Top Deals' declutter (no Undervalued
// column, no "was $X" badge, QuickView on click, plain <img> thumbnails) — is
// untouched by that removal and all still renders.
// ─────────────────────────────────────────────────────────────────────────────

test("Market Pulse is gone from the homepage, and left nothing dangling behind it", () => {
  const home = readCode("src/components/home/HomeSections.tsx");
  assert.ok(!/<MarketPulse/.test(home), "the homepage must not render Market Pulse");
  assert.ok(!/toPulseMovers/.test(home), "its server/client trim helper must not be imported either");
  // The helper existed only for this component; it went with it, so nothing in
  // src/ may still reference it.
  assert.ok(
    !/export function toPulseMovers/.test(readCode("src/lib/price-history.ts")),
    "toPulseMovers had exactly one caller and must not linger as a helper with none",
  );
});

test("Recently viewed is not on the homepage, and stays where it helps", () => {
  // It was the first thing in HomeSections from 2026-09-19 (owner request);
  // on 2026-09-28 the owner took it off: "get rid of recently viewed from the
  // homepage". Only the homepage: the search box's empty state and the card
  // page still show a returning visitor the cards they were looking at.
  for (const f of ["src/components/home/HomeSections.tsx", "src/app/page.tsx", "src/components/home/RegionHome.tsx"]) {
    assert.ok(!readCode(f).includes("RecentlyViewedRail"), `${f}: no Recently viewed rail on a homepage`);
  }
  assert.match(read("src/components/SearchBar.tsx"), /<RecentlyViewedRail \/>/, "the search box keeps it");
  assert.match(read("src/app/card/[id]/page.tsx"), /<RecentlyViewedRail exclude=\{card\.id\}/, "the card page keeps it");
});

test("where the rail remains, a new visitor and a crawler see nothing of it", () => {
  // The rail reads localStorage through useSyncExternalStore, so the server
  // snapshot is empty and it returns null on a first-ever visit: the card
  // page and the search box's prerendered HTML carry no rail.
  const rail = read("src/components/home/RecentlyViewedRail.tsx");
  assert.match(rail, /useRecentCards\(\)/, "the rail must read from the client-only store");
  assert.match(rail, /if \(recent\.length === 0\) return null;/, "an empty history must render nothing at all");

  const store = read("src/lib/recently-viewed.ts");
  assert.match(
    store,
    /useSyncExternalStore\(subscribe, getSnapshot, getServerSnapshot\)/,
    "a server snapshot is what keeps the prerendered pages rail-free",
  );
});

test("Premium on the home page is inside the moving section: real rows, its own surface, no second block (owner, 2026-12-28)", () => {
  assert.match(readCode("src/lib/home-moving.ts"), /previewOf\(g\.tool, gold!\)/, "the first rows only, from the prepared file");
  assert.doesNotMatch(readCode("src/components/home/HomeMoving.tsx") + readCode("src/lib/home-moving.ts"), /prisma|unstable_cache/, "no query");
  const boards = readCode("src/components/home/MovingBoards.tsx");
  assert.match(boards, /planClick\("nav:home"\)/);
  assert.doesNotMatch(boards, /no ads|ad-free|remove ads/i, "Premium does not remove ads");
  for (const f of ["src/app/page.tsx", "src/components/home/RegionHome.tsx"]) assert.doesNotMatch(readCode(f), /<HomePremiumBand|<PremiumPeek/, f);
});
