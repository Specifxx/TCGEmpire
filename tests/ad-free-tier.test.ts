import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { TIER_COMPARISON } from "../src/components/TierComparisonTable";
import { TICK_ROWS, cellValue } from "../src/components/PremiumTicks";
import { planBullets, planTagline } from "../src/lib/premium-plan-copy";

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const code = (p: string) =>
  read(p)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/^\s*\/\/.*$/gm, "");

// ─────────────────────────────────────────────────────────────────────────────
// AD-FREE IS GONE (owner, 2026-12-02). Premium users see ALL ads on all
// sites — eBay rows, TCGplayer rows, Amazon affiliate rows and display ads —
// and ad-free / no-ads is no longer a Premium benefit anywhere: not on the
// pricing pages, not in a benefit table, not in a FAQ, and not in code that
// gates ad display on premium status. This file pins that removal: the tier
// table lists no ad-free row, no plan copy sells it, no component gates on
// it, the boot script never stamps data-adfree, and globals.css carries no
// rule that could hide an ad placement for a paying member.
//
// History: ad-free moved from Plus to Premium on 2026-09-14, back to both
// paid tiers on 2026-09-25 ("Plus is ad-free again"), was made dead at
// runtime on 2026-12-01 (/api/me adFree: false), and was removed entirely on
// 2026-12-02. The `adFree` field still travels in /api/me and useMe (the API
// contract), and PremiumProvider still reads it — only so syncAdFree can
// clear a stale rc_adfree cookie from before the decision. Nothing gates an
// ad on it any more.
// ─────────────────────────────────────────────────────────────────────────────
test("the tier table no longer lists an ad-free row (owner, 2026-12-01: Premium keeps the ads)", () => {
  assert.ok(!TIER_COMPARISON.some((r) => /ad-free|no ads/i.test(r.feature)));
});

test("adFree is always false, and no ad component gates on it (owner, 2026-12-02: Premium sees all ads)", () => {
  const me = code("src/app/api/me/route.ts");
  assert.match(me, /adFree: false/, "/api/me never hides ads: Premium keeps them (owner, 2026-12-01)");
  assert.match(me, /premium: isPremium\(user\)/, "`premium` must stay at the default (plus) minimum — other gates depend on it");

  const useMe = code("src/lib/use-me.ts");
  assert.match(useMe, /adFree: boolean/, "the Me type must carry adFree");
  assert.match(useMe, /adFree: !!d\.adFree/, "fetchMe must map it");

  const provider = code("src/components/PremiumProvider.tsx");
  assert.match(provider, /const \{ adFree(, [a-z]+)* \} = useMe\(\)/, "the ad provider must read adFree, not premium");
  assert.doesNotMatch(provider, /\bpremium\b[^,}]*\} = useMe/, "…and not premium");
  assert.ok(!/const \{ premium \} = useMe\(\)/.test(provider), "reading `premium` here would give ad-free back to every Plus account");

  // No ad surface may read the flag at all any more: Premium sees every ad.
  for (const f of ["EbayPicksLive", "TcgplayerPicksLive", "EbayAdCarouselLive", "EbaySearchPanel", "InlineAds", "InlineAdsZone", "GutterAds", "PhoneDockAds", "AdSlot", "MediavineLoader", "EbayPanelIntro"]) {
    assert.doesNotMatch(code(`src/components/${f}.tsx`), /usePremium\(\)|adFree/, `${f} must not gate on premium/ad-free`);
  }
});

test("no plan card, tagline or tick row sells ad-free (owner, 2026-12-01)", () => {
  const cards = code("src/components/PremiumPricingCards.tsx");
  assert.match(cards, /tier="plus"[\s\S]{0,80}tagline=\{planTagline\("plus", market\)\}/, "Plus's card takes its tagline from the shared copy");
  for (const market of ["US", "AU", "GB", null]) {
    assert.doesNotMatch(planTagline("plus", market), /no ads/i, `Plus's tagline names no ads (${market})`);
    assert.ok(!planBullets("plus", market).some((b) => /no ads/i.test(b)), `Plus's bullets do not say "No ads" (${market})`);
    assert.ok(!planBullets("premium", market).some((b) => /no ads/i.test(b)), `Premium's bullets do not say "No ads" (${market})`);
  }
  assert.match(planBullets("plus", "US")[0], /^Target-price alerts/, "in the US, target alerts lead (the market's own pitch)");
  assert.equal(TICK_ROWS[1].name, "Best Basket & Buy this list plans");
  assert.ok(!TICK_ROWS.some((r) => r.name === "No ads"));
});

// ─────────────────────────────────────────────────────────────────────────────
// NO SURFACE MAY SELL AD-FREE AS PREMIUM-ONLY (2026-09-25). The /premium
// caption said "Premium adds no ads" for a day after Plus went ad-free again,
// because each surface was checked by hand. This sweeps every component and
// page, the articles and the email templates, with comments stripped (the
// history of the 09-14 move is recorded in comments on purpose).
// ─────────────────────────────────────────────────────────────────────────────
const PREMIUM_ONLY_AD_FREE = /Premium adds (no ads|an ad-free|ad-free)|ad-free for Premium/i;

function tsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...tsxFiles(rel));
    else if (entry.name.endsWith(".tsx")) out.push(rel);
  }
  return out;
}

test("nothing sells ad-free as a Premium-only benefit", () => {
  const files = [...tsxFiles("src"), "src/lib/articles.ts", "src/lib/email.ts"];
  assert.ok(files.length > 100, `fixture check: expected the whole src tree, found ${files.length} files`);
  const offenders = files.filter((f) => PREMIUM_ONLY_AD_FREE.test(code(f)));
  assert.deepEqual(offenders, [], `these files say ad-free is Premium-only: ${offenders.join(", ")}`);
  // The regex must actually catch the shapes it was written for.
  for (const bad of ["Premium adds no ads", "Premium adds an ad-free site", "Premium adds ad-free browsing", "ad-free for Premium members"]) {
    assert.match(bad, PREMIUM_ONLY_AD_FREE, bad);
  }
});

test("the ad placements show to paying members: the carousel's only fallback is no listings (owner, 2026-12-02)", () => {
  // The card page's eBay carousel is labelled "Ad" and renders for everyone,
  // Premium members included — the 2026-09-25 leak (a Plus buyer's first card
  // page showed it) is the intended behaviour now, not a bug.
  const carousel = code("src/components/EbayAdCarouselLive.tsx");
  assert.doesNotMatch(carousel, /usePremium|adFree/, "the carousel must not read the ad-free flag");
  assert.match(carousel, /if \(items\.length === 0\) \{/, "the only fallback is no listings at all");
  const fallbackAt = carousel.indexOf("if (items.length === 0) {");
  assert.match(carousel.slice(fallbackAt, fallbackAt + 400), /<EbayBuyCta /, "…the non-ad EbayBuyCta, as EbayPicksLive does");
  assert.doesNotMatch(read("src/components/EbayBuyCta.tsx"), /Ad ·/, "the fallback CTA itself carries no 'Ad' label");

  // The native app's AdMob banner (test ids, shown to paying members too) is gone since 2026-11-19: the app shows the phone
  // site's ad strip, which shows to everyone like the web, and takes down any banner an older page left up.
  const shell = code("src/components/NativeShell.tsx");
  assert.doesNotMatch(shell, /showBanner\(/, "the app never shows a native banner");
  assert.match(shell, /removeBanner\?\.\(\)/, "a banner left from before is taken down");
  assert.match(code("src/lib/use-me.ts"), /window\.dispatchEvent\(new Event\(ME_INVALIDATED_EVENT\)\)/);
});

test("the grandfather script is idempotent, floors rather than rewrites the billed tier, and prints no PII", () => {
  const src = read("scripts/grandfather-plus-adfree.ts");
  assert.match(src, /premiumTierFloor: "premium"/, "must set the floor, not premiumTier — billing keeps writing the real tier");
  assert.ok(!/premiumTier:/.test(src.replace(/premiumTier: true/g, "")), "must never write premiumTier itself");
  assert.match(src, /effectiveTier\(u\) === "plus"/, "must decide who is on Plus with the same helper the runtime uses");
  assert.match(src, /APPLY === "1"/, "must be report-only by default");
  // Comment-stripped: the script's own comment explains that it prints no
  // emails, and that sentence must not read as the thing it forbids.
  const body = code("scripts/grandfather-plus-adfree.ts").split("async function main")[1] ?? "";
  assert.ok(body.length > 0, "fixture check: expected a main()");
  assert.ok(!/email/i.test(body), "must not select or print emails — this runs in collaborator-visible CI logs");
});

test("the funnel report never writes, and resolves its connection the approved way", () => {
  const src = read("scripts/funnel-report.ts");
  for (const forbidden of [/prisma\.[a-zA-Z]+\.create/, /prisma\.[a-zA-Z]+\.update/, /prisma\.[a-zA-Z]+\.upsert/, /prisma\.[a-zA-Z]+\.delete/, /\$executeRaw/]) {
    assert.ok(!forbidden.test(src), `the report must never write (${forbidden})`);
  }
  assert.ok(!/subscriptions\.(update|cancel|create)/.test(src), "must never mutate Stripe");
  assert.match(src, /from "\.\.\/src\/lib\/db"/, "must go through lib/db (which resolves via db-chains), never a hand-rolled connection string");
  // One definition of "currently paying", shared with the admin page.
  assert.match(src, /isActive/, "must reuse subscription-metrics' isActive rather than restating which statuses count");
  assert.match(read("src/lib/subscription-metrics.ts"), /export function isActive/, "isActive must be exported for that reuse");
  // The caveats are the point — a number read without them is misleading.
  for (const caveat of [/3 -> 14 days/, /past_due/, /premium_cta/, /2026-08-20\.\.22/]) {
    assert.match(src, caveat, `the report must print its own caveat (${caveat})`);
  }
});

test("both maintenance tasks are registered and runnable", () => {
  const wf = read(".github/workflows/maintenance.yml");
  for (const task of ["funnel-report", "grandfather-plus-adfree"]) {
    assert.ok(wf.includes(`          - ${task}`), `${task} must be in the task choice list`);
    assert.match(wf, new RegExp(`if: inputs\\.task == '${task}'`), `${task} must have a step that runs on it`);
    assert.match(wf, new RegExp(`scripts/${task}\\.ts`), `${task} must invoke its script`);
  }
  // The write-capable one must be gated behind the same dry_run input every
  // other writing task uses, not run unconditionally.
  const grandfatherStep = wf.slice(wf.indexOf("if: inputs.task == 'grandfather-plus-adfree'"));
  assert.match(grandfatherStep.slice(0, 400), /inputs\.dry_run/, "the write half must respect the dry_run input");
});

// ── No ad-free state from the first byte (owner, 2026-12-02) ─────────────────
// The AdSense loader stays ungated, and there is no adFree to resolve from
// /api/me any more: the boot script never stamps data-adfree, and syncAdFree
// only clears a stale rc_adfree cookie. The rc_adfree hint cookie + inline
// boot script remain only for the route-based pause (arcade, phone list
// builders), which applies to every visitor.

test("the ad-free boot script never marks <html> ad-free, whatever the cookie says", async () => {
  const { AD_FREE_BOOT_SCRIPT, AD_FREE_ATTR, ADS_PAUSED_ATTR } = await import("../src/lib/ad-free-boot");
  const run = (cookie: string) => {
    const attrs: Record<string, string> = {};
    const window: { adsbygoogle?: unknown[] & { pauseAdRequests?: number } } = {};
    const document = { cookie, documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v) } };
    new Function("window", "document", AD_FREE_BOOT_SCRIPT)(window, document);
    return { attrs, paused: window.adsbygoogle?.pauseAdRequests };
  };
  // data-ads-paused (2026-10-16) goes with every pause: globals.css hides a
  // Google slot that will now never fill.
  // Premium keeps the ads (owner, 2026-12-01): a leftover rc_adfree cookie pauses nothing.
  assert.deepEqual(run("theme=light; rc_adfree=1"), { attrs: {}, paused: undefined });
  assert.deepEqual(run("rc_adfree=1"), { attrs: {}, paused: undefined });
  assert.deepEqual(run("theme=dark"), { attrs: {}, paused: undefined }, "no hint: the loader runs untouched");
  assert.deepEqual(run("xrc_adfree=1; rc_adfree=0"), { attrs: {}, paused: undefined });
});

test("the boot script runs before the (still ungated) AdSense loader, and /api/me's answer only clears the stale hint", () => {
  const layout = code("src/app/layout.tsx");
  const boot = layout.indexOf("__html: AD_FREE_BOOT_SCRIPT");
  const loader = layout.indexOf("<AdSenseLoader />");
  assert.ok(boot > 0 && loader > boot, "inline boot script before the loader");
  assert.match(code("src/components/AdSenseLoader.tsx"), /return <script async src=\{ADSENSE_LOADER_SRC\}/, "the loader itself is not gated");
  const provider = code("src/components/PremiumProvider.tsx");
  assert.match(provider, /const \{ adFree, loaded, answered \} = useMe\(\);/, "reads adFree, not premium");
  assert.match(provider, /if \(loaded && answered\) syncAdFree\(adFree\);/, "only a real /api/me answer writes or clears the hint");
  assert.match(read("src/lib/use-me.ts"), /r\.ok \? r\.json\(\)\.then\(\(d\) => \(\{ \.\.\.d, answered: true \}\)\) : EMPTY_ME/);
});

test("no site ad placement can be hidden for a paying member: no hiding rule, no marker", () => {
  assert.doesNotMatch(read("src/app/globals.css"), /:root\[data-adfree\] \[data-ad-placement\]/, "the hiding rule is gone");
  for (const f of ["AdSlot", "InlineAds", "InlineAdsZone", "EbayPicksLive", "EbayAdCarouselLive"]) {
    // code(): comments stripped — the comments still record that the marker was removed.
    const src = code(`src/components/${f}.tsx`);
    assert.doesNotMatch(src, /data-ad-placement/, `${f} carries no hiding marker`);
    assert.match(src, /data-ad="[a-z-]*"/, `${f} still carries the neutral dock-yield marker`);
  }
});

// ── The arcade pauses Auto ads for everyone (2026-10-16, owner: "get rid of
// all the ads on the games pages and Seraphine's Piano") ─────────────────────
// Its own placements were already gone (2026-10-02); Auto ads came from the
// ungated loader, so the boot script and every client navigation pause them.

test("the boot script pauses ad requests on /games and /riftle for every visitor, and nowhere else", async () => {
  const { AD_FREE_BOOT_SCRIPT, AD_FREE_ATTR, ADS_PAUSED_ATTR } = await import("../src/lib/ad-free-boot");
  const run = (pathname: string, cookie = "") => {
    const attrs: Record<string, string> = {};
    const window: { location: { pathname: string }; adsbygoogle?: unknown[] & { pauseAdRequests?: number } } = { location: { pathname } };
    const document = { cookie, documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v) } };
    new Function("window", "document", AD_FREE_BOOT_SCRIPT)(window, document);
    return { attrs, paused: window.adsbygoogle?.pauseAdRequests };
  };
  for (const p of ["/games", "/games/", "/games/seraphines-piano", "/games/pack-sim", "/riftle"]) {
    assert.deepEqual(run(p), { attrs: { [ADS_PAUSED_ATTR]: "1" }, paused: 1 }, `${p}: paused, marked paused, not ad-free`);
  }
  for (const p of ["/", "/card/x", "/gamestop", "/riftles", "/blog/games"]) {
    assert.deepEqual(run(p), { attrs: {}, paused: undefined }, `${p}: the loader runs untouched`);
  }
  assert.deepEqual(run("/", "rc_adfree=1"), { attrs: {}, paused: undefined }, "a member is paused nowhere: Premium keeps the ads (owner, 2026-12-01)");
});

test("a client navigation re-decides the pause, and the arcade never un-pauses for a non-member", async () => {
  const { syncAdPause, isAdFreeRoute } = await import("../src/lib/ad-free-boot");
  const g = globalThis as unknown as { window?: unknown; document?: unknown };
  const had = { window: g.window, document: g.document };
  const w: { adsbygoogle?: unknown[] & { pauseAdRequests?: number } } = {};
  g.window = w;
  g.document = { cookie: "" };
  try {
    syncAdPause("/games/seraphines-piano");
    assert.equal(w.adsbygoogle?.pauseAdRequests, 1);
    syncAdPause("/sets/radiance");
    assert.equal(w.adsbygoogle?.pauseAdRequests, 0, "leaving the arcade releases them");
    syncAdPause("/riftle", false);
    assert.equal(w.adsbygoogle?.pauseAdRequests, 1, "not ad-free, but in the arcade");
    syncAdPause("/", true);
    assert.equal(w.adsbygoogle?.pauseAdRequests, 0, "a member's ad requests are never held now (owner, 2026-12-02)");
  } finally {
    g.window = had.window;
    g.document = had.document;
  }
  assert.equal(isAdFreeRoute("/gamestop"), false);
  const provider = code("src/components/PremiumProvider.tsx");
  assert.match(provider, /const pathname = usePathname\(\);\s*useEffect\(\(\) => \{\s*syncAdPause\(pathname\);\s*\}, \[pathname\]\);/);
  assert.match(read("src/lib/ad-free-boot.ts"), /syncAdPause\(typeof window === "undefined" \? null : window\.location\.pathname\);/, "the /api/me answer no longer passes adFree: the pause is route-only now");
});
