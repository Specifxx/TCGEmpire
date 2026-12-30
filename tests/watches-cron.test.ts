import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { isPremiumClickSource, TIP_SURFACES, WATCH_GATE_SURFACES } from "../src/lib/premium-surface";
import { TIER_COMPARISON } from "../src/components/TierComparisonTable";
import { DECK_WATCH_LIMIT, FREE_SEALED_WATCH_LIMIT, SEALED_WATCH_LIMIT_PLUS } from "../src/lib/alert-limits";
import { PREMIUM_COPY_VERSION } from "../src/lib/site";
import { planBullets, planTagline } from "../src/lib/premium-plan-copy";

// ─────────────────────────────────────────────────────────────────────────────
// "Premium works while you're away" (2026-09-29): the cron wiring, the tier
// copy, and the in-context discovery lines — inline, never a popup.
// ─────────────────────────────────────────────────────────────────────────────

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1");
function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e)) out.push(p);
  }
  return out;
}

test("the paid alert step runs AFTER the sealed import, and the paid route runs the four passes independently", () => {
  const wf = read(".github/workflows/refresh-prices.yml");
  const sealedImport = wf.indexOf("- name: Import sealed products");
  const paid = wf.indexOf("- name: Paid price alerts");
  assert.ok(sealedImport > 0 && paid > sealedImport, "the sealed watches read the groups the sealed import just wrote");
  const route = read("src/app/api/cron/price-alerts/paid/route.ts");
  assert.match(route, /runPriceAlerts\(\{\}, \{ scope: "paid" \}\)/);
  assert.match(route, /await runDeckWatches\(\{ sendCap: afterCards \}\)[\s\S]*\.catch\(failed\)/, "a failed deck pass is reported, not fatal to the others");
  assert.match(route, /await runSealedWatches\(\{ sendCap: afterDecks, freshen: fresh \? bustSealedGroups : undefined \}\)[\s\S]*\.catch\(failed\)/);
  assert.match(route, /await runGradedWatches\(\{ sendCap: afterSealed \}\)[\s\S]*\.catch\(failed\)/, "graded watches (2026-10-09) last, on what is left of the cap");
  assert.match(route, /decks, sealed, graded \}/, "every pass's summary is in the response");
  // The deck run reads only entitled owners' rows and prices each with one bounded listing read.
  const deck = read("src/lib/deck-watch.ts");
  assert.match(deck, /premiumUntil: \{ gt: now \}/, "the read is trimmed to paid owners");
  assert.match(deck, /isPremium\(user, "premium"\)/, "…and the Premium minimum is the real check");
  assert.match(deck, /loadStoreListings\(\[\.\.\.wanted\.keys\(\)\], opts\.market, Object\.keys\(stores\), db, opts\.minCondition \?\? "any"\)/, "Best Basket's own listing read, at the watch's own minimum condition");
  assert.match(deck, /optimizeBasket\(cards, stores\)/, "…and its optimiser");
  assert.match(deck, /basketStoresFor\(opts\.market, postageOptionsFrom\(/, "…with the measured postage for the saved delivery");
  const sealed = read("src/lib/sealed-watch.ts");
  assert.match(sealed, /isPremium\(user\)/, "any paid tier");
  assert.match(sealed, /sealedWatchCeiling\(user \? premiumTierOf\(user\) : null\)/, "the Plus cap (and Premium's sanity ceiling) is honoured in the run too");
});

test("the tier table carries both watches, from the constants; the copy version is bumped", () => {
  const features = TIER_COMPARISON.map((r) => r.feature);
  const sealed = TIER_COMPARISON.find((r) => r.feature.startsWith("Sealed watches"))!;
  const deck = TIER_COMPARISON.find((r) => r.feature.startsWith("Deck price watch"))!;
  assert.ok(sealed && deck);
  assert.deepEqual([sealed.account, sealed.plus, sealed.premium], [`${FREE_SEALED_WATCH_LIMIT} product`, `${SEALED_WATCH_LIMIT_PLUS} products`, "Unlimited"]);
  assert.deepEqual([deck.account, deck.plus, deck.premium], [false, false, true]);
  // Sealed then deck watches, then (2026-10-09) the history, graded and auction rows, last.
  assert.ok(features.indexOf(sealed.feature) < features.indexOf(deck.feature) && features.indexOf(deck.feature) < features.length - 1);
  assert.ok(!features.includes("Ad-free experience"), "no ad-free row (owner, 2026-12-01)");
  // "nudges-2026-09-29" since the value-first nudges, then "trial-2026-09-30" for the $1 first month (DECISIONS.md, "A $1 first month for both tiers"),
  // then "signup-inline-2026-09-30" when the sign-up slider was removed ("The sign-up slider is gone"); plans and prices unchanged;
  // then "search-caps-2026-10-09" when search was metered again and the plans gained history, graded and auction rows.
  // then "search-caps-2026-10-15" when the allowance was loosened to 25 / 100 / 500,
  // then "signup-card-2026-10-16" when the sign-up card moved to the 2nd page,
  // then "akali-slider-2026-10-17" when one Akali slider replaced both corner cards,
  // then "premium-simple-2026-10-17" when /premium became plan cards and a ticks-only table,
  // then "premium-limits-2026-10-22" when the table showed real limits, the cards
  // regained taglines and bullets, and Best Basket gave 3 free plans a month.
  // then "one-plan-2026-10-23" when Plus went off sale and Premium went back to $9.99
  // then "rebrand-2026-10-23": the "Never overpay" promise, live proof and outcome cards
  // then "one-table-2026-10-25": /premium is the plan table and the comparison, nothing else
  // then "pro-theme-2026-11-02": the page restyled in the site theme
  // then "pro-trial-2026-11-03": a free 3-day trial
  assert.equal(PREMIUM_COPY_VERSION, "dashboard-499-7day-2026-12-30");
  // Every surface that quotes a watch number reads the constant.
  for (const f of ["src/app/premium/page.tsx", "src/app/llms.txt/route.ts", "src/lib/email.ts", "src/lib/articles.ts", "src/app/watching/page.tsx"]) {
    assert.match(read(f), /DECK_WATCH_LIMIT/, `${f} quotes the deck watch limit from the constant`);
    // The Premium explainer quotes no Plus limit since Plus went off sale (2026-10-23).
    if (f !== "src/lib/articles.ts") assert.match(read(f), /SEALED_WATCH_LIMIT_PLUS/, `${f} quotes the sealed watch limit from the constant`);
  }
  assert.doesNotMatch(read("src/lib/articles.ts"), /up to \d+ (sealed )?products/, "no typed sealed watch limit in the articles");
  // Premium's card says what it adds in one short tagline (the long one went on
  // 2026-09-29: "Plans the order: which stores, what postage, at the condition you'll play, and a deck price watch").
  // Since 2026-10-22 the tagline and bullets live in lib/premium-plan-copy.ts, and
  // the deck price watch is one of Premium's bullets in every market.
  assert.match(read("src/components/PremiumPricingCards.tsx"), /tagline=\{planTagline\("premium", market\)\}/);
  assert.equal(planTagline("premium", "AU"), "Never overpay for Riftbound again", "one plan since 2026-10-23: the promise is the tagline");
  // One plan (2026-10-23): the deck watch is inside the alerts outcome bullet.
  for (const m of ["US", "AU"]) assert.ok(planBullets("premium", m).some((b) => /whole deck/.test(b)), `deck watch bullet (${m})`);
  // The definitions a newcomer needs, on /premium (2026-10-17, "/premium, 70%
  // simpler"): the FAQ's first answer, the ticks rows, and the long read linked
  // for every feature in detail. The "What you get" lines went.
  const page = read("src/app/premium/page.tsx");
  assert.match(page, /riftcompare-premium-explained/, "the long read is linked");
  assert.equal(DECK_WATCH_LIMIT, 10);
});

test("the discovery lines are inline — no Dialog, no overlay, no portal — and render only for a signed-in non-member", () => {
  const tip = code("src/components/DiscoveryTip.tsx");
  assert.doesNotMatch(tip, /Dialog|createPortal|position:\s*fixed|\bfixed\b|z-overlay|z-modal|role="dialog"/, "an inline line, never a popup");
  assert.match(tip, /if \(!loaded \|\| !user \|\| dismissed\) return null;/, "nothing for a signed-out visitor, or before the session is known");
  assert.match(tip, /const has = tier === "plus" \? premium : premium && mine === "premium";\s*if \(has\) return null;/, "nothing for a member who has the tier");
  assert.match(tip, /<p\s/, "a paragraph in the page's flow");
  assert.match(tip, /localStorage\.setItem\(key, "1"\)/, "dismissable, remembered per browser");
  assert.match(tip, /<PremiumButton tier=\{tier\} surface=\{surface\}/, "the same button every gate uses, attributed to its placement");
  // Every placement uses a registered surface, and each registered surface is placed.
  const used = new Set<string>();
  for (const f of walk(join(ROOT, "src"))) {
    const src = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1");
    for (const m of src.matchAll(/surface="(tip:[a-z0-9-]+)"/g)) used.add(m[1]!);
  }
  for (const s of TIP_SURFACES) {
    assert.ok(isPremiumClickSource(s), `${s} is accepted`);
    assert.ok(used.has(s), `${s} is placed somewhere`);
  }
  for (const s of used) assert.ok((TIP_SURFACES as readonly string[]).includes(s), `${s} is registered in lib/premium-surface.ts`);
  for (const s of WATCH_GATE_SURFACES) assert.ok(isPremiumClickSource(s));
  assert.match(code("src/components/DeckWatchForm.tsx"), /<PremiumButton surface="gate:deck-watch" \/>/);
  // Signed out, the button is the email form, not a gate (2026-11-06): the sale is the free-watch-in-use spot below.
  assert.doesNotMatch(code("src/components/SealedWatchButton.tsx"), /tier="plus" surface="gate:sealed-watch"/);
  assert.match(code("src/components/SealedWatchButton.tsx"), /if \(!user\) \{[\s\S]*?<AnonymousSealedWatchForm /);
  assert.match(code("src/components/SealedWatchButton.tsx"), /href=\{`\$\{sealedPath\(groupKey\)\}#sealed-watch`\}/);
  // The placements the owner asked for: /sealed, the sealed quick view, the Best Basket result, /watching, the card watch button.
  assert.match(code("src/components/SealedMarketBoard.tsx"), /<DiscoveryTip id="sealed" surface="tip:sealed" tier="plus"/);
  // The quick view is an overlay whose watch button already sells Plus: no second, tip line there.
  assert.doesNotMatch(code("src/components/SealedQuickView.tsx"), /DiscoveryTip|tip:sealed-quickview/);
  assert.match(code("src/components/SealedQuickView.tsx"), /<SealedWatchButton /);
  assert.match(code("src/components/BestBasket.tsx"), /surface="tip:basket" tier="premium"/);
  assert.match(code("src/app/watching/page.tsx"), /surface="tip:watching"/);
  assert.match(code("src/components/PriceWatchButton.tsx"), /Plus adds your own target price and sealed-product watches; Premium watches a whole deck/);
  // The /watching explainer teaches all three kinds, inline.
  const watching = code("src/app/watching/page.tsx");
  assert.match(watching, /data-watch-explainer/);
  for (const k of ["Cards", "Sealed products", "A whole deck"]) assert.match(watching, new RegExp(`<strong className="text-white">${k}</strong>`));
  // The welcome checklist's watch step names what the paid tiers watch.
  assert.match(code("src/components/WelcomeChecklist.tsx"), /Plus also watches sealed products/);
});

test("the watch buttons never nest a button in a button, and sell the right tier below it", () => {
  const tile = code("src/components/SealedTile.tsx");
  // The tile is a link to the product page since 2026-11-03 (a click still opens the quick view).
  const linkAt = tile.indexOf("<a\n");
  const watchAt = tile.indexOf("<SealedWatchButton");
  assert.ok(linkAt >= 0 && watchAt >= 0 && watchAt < linkAt, "the heart is a sibling before the tile's link, never inside it");
  assert.doesNotMatch(tile, /<button/, "the tile itself is a link, not a button");
  const btn = code("src/components/SealedWatchButton.tsx");
  assert.match(btn, /if \(!user\) \{/, "signed out, the same spot sells the tier (sign in first)");
  assert.match(btn, /const freeInUse = !!user && !premium && !watching && \(refused \|\| \(rows\?\.length \?\? 0\) >= FREE_SEALED_WATCH_LIMIT\)/, "a free account's first watch works; the upgrade shows only once it is in use");
  assert.match(btn, /if \(freeInUse\) \{[\s\S]*?<PremiumButton surface="gate:sealed-watch"/);
  assert.match(btn, /e\.stopPropagation\(\)/, "a tap on the heart never opens the quick view");
  const form = code("src/components/DeckWatchForm.tsx");
  assert.match(form, /const isPremium = !!user && premium && tier === "premium";/, "Plus is not enough for a deck watch");
  assert.match(form, /friendlyTargetCents\(totalCents\)/, "the default target is today's total rounded down");
});
