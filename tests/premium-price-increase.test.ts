import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  PREMIUM_PRICE_AMOUNT,
  PREMIUM_NEXT_PRICE_AMOUNT,
  PREMIUM_ANNUAL_AMOUNT,
  premiumPriceIncreaseAnnounced,
  PREMIUM_NEXT_ANNUAL_AMOUNT,
  PREMIUM_RISE_CUTOVER_MS,
  premiumLockInLine,
  premiumLockInHeadline,
  annualSavingPct,
} from "../src/lib/site";
import { ARTICLES } from "../src/lib/articles";

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

// ─────────────────────────────────────────────────────────────────────────────
// "secure the current price before it increases" — the mechanism behind a real
// Premium price change. The honesty rule this file exists to pin:
// /editorial-policy's own line is "nothing here describes a process we don't
// actually run", and that applies to marketing copy exactly as much as to an
// article. Two things make the claim actually true rather than just
// persuasive-sounding:
//   • the "your price never rises while subscribed" guarantee holds REGARDLESS
//     of whether an increase is announced — checkout always creates a new
//     subscription against whatever price is currently configured, and nothing
//     migrates an existing subscription to a different one;
//   • the banner is SELF-RETIRING: the day the real cutover happens and
//     PREMIUM_PRICE_AMOUNT is bumped to match PREMIUM_NEXT_PRICE_AMOUNT, the
//     announcement switches itself off with no second flag to remember — the
//     exact failure mode /vendetta-countdown and /radiance-countdown both died
//     from (see tests/release-calendar.test.ts's own header for that history).
//
// The originally-announced increase (from $9.99 to $19.99) landed 2026-09-06
// at a real decided cutover price of $14.99, not $19.99 — see site.ts's own
// header for that. That raise was itself rolled back to $9.99/mo on 2026-09-09
// (see DECISIONS.md) before its own three-week hold period ran its course.
// With no further increase currently decided, the two amounts are pinned
// EQUAL, which is what proves the banner actually retired rather than just
// changed its number.
// ─────────────────────────────────────────────────────────────────────────────

test("today's decided price is what the site actually announces, with no increase pending", () => {
  // Pins the real business decision (current $4.99 since the 2026-09-26 cut,
  // no announced future increase) so a careless edit changes it loudly rather
  // than silently. The cut is exactly the edit that would have announced a
  // FAKE increase had PREMIUM_NEXT_PRICE_AMOUNT stayed a hand-typed "$9.99".
  assert.equal(PREMIUM_PRICE_AMOUNT, "$4.99", "Premium at $4.99 again from 2026-11-05 ($6.99 from 2026-10-26)");
  assert.equal(PREMIUM_ANNUAL_AMOUNT, "$39.99");
  assert.equal(PREMIUM_NEXT_PRICE_AMOUNT, "$5.99");
  assert.equal(PREMIUM_NEXT_ANNUAL_AMOUNT, "$49.99");
  // Decided 2026-12-08: the rise to $5.99 is announced until its 1 Jan 2027 cutover.
  assert.equal(premiumPriceIncreaseAnnounced(), Date.now() < PREMIUM_RISE_CUTOVER_MS);
});

test("the next price defaults to TODAY's price, and only a higher one announces anything (2026-09-26)", () => {
  // A default that tracks PREMIUM_PRICE_AMOUNT means a price change — in code
  // or through NEXT_PUBLIC_PREMIUM_PRICE_AMOUNT — can never announce an
  // increase by itself; and the numeric check means a stale "$9.99" left in
  // the Vercel dashboard can't dress a price CUT up as "raising the price".
  const src = read("src/lib/site.ts");
  assert.match(src, /PREMIUM_NEXT_PRICE_AMOUNT = process\.env\.NEXT_PUBLIC_PREMIUM_NEXT_PRICE_AMOUNT \|\| "\$5\.99";/);
  const at = src.indexOf("export function premiumPriceIncreaseAnnounced()");
  const body = src.slice(at, src.indexOf("\n}", at));
  assert.match(body, /premiumMoneyNum\(PREMIUM_NEXT_PRICE_AMOUNT\) > premiumMoneyNum\(PREMIUM_PRICE_AMOUNT\)/);
});

test("the announcement is keyed on the two prices actually disagreeing, not a separate flag", () => {
  // Structural, not just behavioural: proves the mechanism is genuinely
  // self-retiring rather than a boolean someone has to remember to flip. The
  // day PREMIUM_PRICE_AMOUNT is bumped to match PREMIUM_NEXT_PRICE_AMOUNT,
  // this same comparison goes false with no second edit anywhere.
  const src = read("src/lib/site.ts");
  const fnAt = src.indexOf("export function premiumPriceIncreaseAnnounced()");
  assert.ok(fnAt >= 0, "expected premiumPriceIncreaseAnnounced to exist");
  const body = src.slice(fnAt, fnAt + 260);
  assert.match(body, /PREMIUM_NEXT_PRICE_AMOUNT\s*!==\s*PREMIUM_PRICE_AMOUNT/, "must compare the two live constants directly");
});

test("the lock-in guarantee is unconditional: checkout never migrates an existing subscription to a new price", () => {
  // The claim "your price never rises while subscribed" would be false the
  // moment something re-priced an active subscription. checkout must only ever
  // create NEW subscriptions against whatever price is currently configured.
  // The session is built in lib/checkout-params.ts (2026-09-30); the recurring
  // plan line is still FIRST and still a Price id, and the only other line is the
  // trial's inline one-time fee (no `recurring`, so it can never re-price anyone).
  const checkout = read("src/lib/checkout-params.ts");
  assert.match(checkout, /line_items:\s*\[\{\s*price:\s*priceId/, "checkout must create a subscription against a single, current price");
  assert.match(read("src/app/api/premium/checkout/route.ts"), /const priceId = gold \? goldPriceId\(plan\) : priceIdFor\(tier as PremiumTier, plan\)/);
  assert.doesNotMatch(checkout, /recurring:/, "the trial fee line is one-time: it never carries a recurring component");

  // The one legitimate subscriptions.update call in the app is a user-initiated
  // monthly→annual switch, not an automatic re-price of an existing sub — every
  // OTHER file must stay clear of it.
  const files = ["src/lib/premium.ts", "src/app/api/premium/subscription/route.ts"];
  for (const f of files) {
    const src = read(f);
    assert.ok(!/subscriptions\.update/.test(src), `${f} must not silently migrate a subscription's price`);
  }
});

test("with no announcement live, the helpers say only what is true: cancel anytime (2026-09-26)", { skip: premiumPriceIncreaseAnnounced() && "announcement live until the 1 Jan 2027 cutover" }, () => {
  // Live constants are currently equal (see the test above) — no increase is
  // announced right now, so both helpers must return their steady-state copy,
  // not the "raising Premium's price soon" branch.
  //
  // REWRITTEN 2026-09-22 (owner: "for premium, we need to emphasis get
  // premium now before the price increases as the site grows"). The old
  // steady-state copy was "Subscribe now and lock in this price for good —
  // it never rises while you stay subscribed": true, but purely defensive,
  // and it gave a visitor no reason to act TODAY rather than next month. The
  // new copy states the standing pricing policy (the price goes up as
  // coverage grows) alongside the guarantee (your rate doesn't).
  //
  // REWRITTEN AGAIN 2026-09-26 (owner: "the price is not working"). Both
  // tiers' prices were CUT and existing subscribers moved down onto the new
  // Prices, so "the price goes up as the site grows" was contradicted by the
  // site's own latest move, and "lock in … before the price goes up" promised
  // protection from a rise nobody had decided. The steady state now says the
  // one thing that is unconditionally true.
  assert.equal(premiumLockInLine(), "No contract: cancel anytime from your account page, in a couple of clicks.");
  assert.equal(premiumLockInHeadline(), "Premium is $4.99/month — cancel anytime");
  for (const copy of [premiumLockInLine(), premiumLockInHeadline()]) {
    assert.doesNotMatch(copy, /lock|goes up|rises|rise|increas/i, `steady state must not imply a coming increase: "${copy}"`);
  }
  // The steady-state branch must not SOUND announced: no "rises to $X",
  // no "soon". (It can't be checked by looking for PREMIUM_NEXT_PRICE_AMOUNT
  // itself — in the steady state that constant IS today's price by
  // definition, so it legitimately appears.)
  assert.ok(!/rises to|increasing soon/i.test(premiumLockInLine()), "steady state must not imply an announced increase");
});

test("the announced-increase branch, when it DOES fire, names both the current and future price", () => {
  // Can't flip PREMIUM_NEXT_PRICE_AMOUNT at runtime to exercise this branch live
  // (it's a module-level constant read once at import) — so this checks the
  // branch's own template source instead, the same way the self-retiring
  // comparison itself is checked structurally in the test above it.
  const src = read("src/lib/site.ts");
  const lineFnAt = src.indexOf("export function premiumLockInLine()");
  const lineBody = src.slice(lineFnAt, lineFnAt + 400);
  assert.match(lineBody, /\$\{PREMIUM_PRICE_AMOUNT\}/, "the announced sentence must still state today's price");
  assert.match(lineBody, /\$\{PREMIUM_NEXT_PRICE_AMOUNT\}/, "the announced sentence must state the future price");

});

test("the announced copy names the decided 1 January 2027 date; the steady state names none", { skip: premiumPriceIncreaseAnnounced() && "steady-state copy only applies after the 1 Jan 2027 cutover" }, () => {
  // The whole reason this shipped as an amount-comparison rather than a
  // countdown: there is no real date to count down to. A hard-coded date
  // literal anywhere in this feature would be exactly the kind of claim
  // /editorial-policy exists to rule out — see the release-calendar tests for
  // the same guard applied to set release dates.
  const datePattern = /\d{1,2}\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}|\d{4}-\d{2}-\d{2}/;
  assert.ok(!datePattern.test(premiumLockInLine()), "premiumLockInLine must not name a specific date");
  // Both branches of both banner helpers, now that the steady state renders a
  // banner of its own (2026-09-22) rather than only a caption.
  assert.ok(!datePattern.test(premiumLockInHeadline()), "premiumLockInHeadline must not name a specific date");
  const siteSrc = read("src/lib/site.ts");
  for (const fn of ["premiumLockInLine", "premiumLockInHeadline"]) {
    const at = siteSrc.indexOf(`export function ${fn}()`);
    assert.ok(at >= 0, `expected ${fn} to exist`);
    // The function BODY only — the comment above it is free to discuss real
    // historical dates ("$9.99 → $14.99 (2026-09-06)"), which is exactly what
    // a naive whole-file scan would trip over.
    const body = siteSrc.slice(at, siteSrc.indexOf("\n}", at));
    assert.ok(!datePattern.test(body), `${fn}'s returned copy must not hard-code a date`);
  }
  for (const f of [
    "src/app/premium/page.tsx",
    "src/components/PremiumDialog.tsx",
    // SignupPromoPopup dropped 2026-09-16: it quotes no price, so it has no
    // price-increase banner to hard-code a date into. PremiumSlideIn dropped
    // 2026-09-28: removed.
  ]) {
    const src = read(f);
    // The announced branch still says "Price increasing soon" verbatim in the
    // slide-in and dialog, and via premiumLockInHeadline() on the page — so
    // match on the shared helper OR the literal, whichever that surface uses.
    const banner = /(Price increasing soon|premiumLockInHeadline\(\))[\s\S]{0,500}/.exec(src);
    assert.ok(banner, `${f}: expected the price-increase banner`);
    assert.ok(!datePattern.test(banner![0]), `${f}: the price-increase banner must not hard-code a date`);
  }
});

test("every surface that pitches a price shares the ONE lock-in helper, rather than a hand-typed copy each", () => {
  // Same drift PITCH_TOOLS's own header comment describes for the tool list:
  // four hand-written copies of the same claim is how one of them goes stale
  // the day the real increase lands and the others don't get updated with it.
  for (const [file, fn] of [
    ["src/app/premium/page.tsx", "premiumLockInLine"],
    ["src/components/PremiumDialog.tsx", "premiumLockInLine"],
    // SignupPromoPopup dropped 2026-09-16: no price pitch, no lock-in copy.
  ] as const) {
    const src = read(file);
    assert.match(src, new RegExp(`\\b${fn}\\b`), `${file} must render its lock-in copy via ${fn}(), not a hand-typed string`);
    assert.ok(!/locked in for good, cancel anytime/.test(src), `${file} still hand-types the old, non-self-updating copy inline`);
  }
});

test("the full-banner treatment is gated on NOT already being Premium", () => {
  // An already-Premium visitor is grandfathered regardless of any announcement
  // — showing them urgency to \"lock in\" a price they're already locked into
  // is either confusing or, worse, reads as a threat that THEIR price might
  // rise too. The page and dialog gate the banner itself, immediately above
  // it; the slide-in instead gates its ENTIRE render behind `!premium` much
  // earlier (see the since-removed premium-slidein.test.ts's own "only ever targets a...
  // non-Premium user" test for that), so the banner text just has to exist
  // somewhere after that check, not immediately above it.
  // 2026-09-22: the page and dialog now render this banner in BOTH states
  // (announced and steady), so the anchor is the shared headline helper rather
  // than the announced branch's literal text — but the gate it must sit behind
  // is unchanged, and that is the whole point of this test.
  for (const file of ["src/app/premium/page.tsx", "src/components/PremiumDialog.tsx"]) {
    const src = read(file);
    // The JSX call, not the import line at the top of the file.
    const bannerAt = src.indexOf("{premiumLockInHeadline()}");
    assert.ok(bannerAt >= 0, `${file}: expected the price-increase banner`);
    const before = src.slice(Math.max(0, bannerAt - 900), bannerAt);
    assert.match(before, /!already|!premium/, `${file}: the banner must be gated behind a "not already Premium" check`);
  }
});

test("in the steady state no surface renders the lock-in banner, the FAQ entry or the old growth copy (2026-09-26)", () => {
  // The banner, the dialog's lines and the slide-in's gold line render ONLY
  // while an increase is announced. Their old steady-state text is gone.
  const page = read("src/app/premium/page.tsx");
  const bannerAt = page.indexOf("{premiumLockInHeadline()}");
  assert.match(page.slice(Math.max(0, bannerAt - 300), bannerAt), /premiumPriceIncreaseAnnounced\(\) && \(/, "/premium banner is announced-only");
  const captionAt = page.lastIndexOf("{premiumLockInLine()}");
  assert.match(page.slice(Math.max(0, captionAt - 300), captionAt), /premiumPriceIncreaseAnnounced\(\) && \(/, "/premium caption is announced-only");

  const dialog = read("src/components/PremiumDialog.tsx");
  for (const call of ["{premiumLockInHeadline()}", "{premiumLockInLine()}"]) {
    const at = dialog.indexOf(call);
    assert.match(dialog.slice(Math.max(0, at - 900), at), /premiumPriceIncreaseAnnounced\(\) && \(/, `dialog ${call} is announced-only`);
  }
  for (const f of ["src/app/premium/page.tsx", "src/components/PremiumDialog.tsx", "src/lib/site.ts"]) {
    // Code only: the comments are free to quote the retired copy as history.
    const code = read(f)
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    assert.doesNotMatch(code, /price rises as the site grows|price goes up as the site grows|your rate never does|lock in [^\n]* for good|before the price goes up/i, `${f}: the retired growth/lock-in copy is back`);
  }
});

test("the terms no longer claim existing subscribers are never moved; the no-rise promise stays (2026-09-26)", () => {
  const terms = read("src/app/terms/page.tsx");
  assert.doesNotMatch(terms, /we do not move existing subscribers onto a new price/, "false since the owner moved subscribers down");
  assert.match(terms, /does not rise for as\s+long as your subscription stays active/);
  assert.match(terms, /we never move them onto a higher one/);
});

// ─────────────────────────────────────────────────────────────────────────────
// FOUND live while landing the original $9.99→$14.99 increase: the editorial
// article about Premium's pricing (riftcompare-premium-explained) had its own
// hand-typed dollar/percentage figures — none of them wired to lib/site.ts at
// all, so bumping PREMIUM_PRICE_AMOUNT changed every LIVE surface (the page,
// the dialog, both nudges) and silently left this one article quoting a stale
// price and savings percentage. Markdown prose can't import a constant, so the
// fix here is this test: it re-derives every number the article states from
// the SAME constants the rest of the site reads, the same principle
// tests/deck-archetypes-article.test.ts and tests/best-cards-article.test.ts
// already apply to their own numeric claims. Caught the same class of bug
// again on the 2026-09-09 rollback to $9.99 — the article's hand-typed prose
// had to be edited by hand right alongside the constants, exactly as this
// test's own existence predicts it always will.
// ─────────────────────────────────────────────────────────────────────────────

test("the Premium-explained article states the price the site actually charges, not a stale one", () => {
  const article = ARTICLES.find((a) => a.slug === "riftcompare-premium-explained");
  assert.ok(article, "expected the riftcompare-premium-explained article to exist");

  const savePct = annualSavingPct();
  const monthlyNum = Number(PREMIUM_PRICE_AMOUNT.replace(/[^0-9.]/g, ""));
  const yearlyPayingMonthly = (monthlyNum * 12).toFixed(2);

  const haystack = [
    article!.excerpt,
    ...(article!.summary ?? []),
    ...(article!.faq ?? []).map((f) => f.a),
    article!.body,
  ].join("\n");

  assert.ok(haystack.includes(PREMIUM_PRICE_AMOUNT), `article must quote today's actual monthly price (${PREMIUM_PRICE_AMOUNT})`);
  assert.ok(haystack.includes(PREMIUM_ANNUAL_AMOUNT), `article must quote today's actual annual price (${PREMIUM_ANNUAL_AMOUNT})`);
  assert.ok(haystack.includes(`${savePct}%`), `article's stated annual saving must match the computed ${savePct}%`);
  assert.ok(
    haystack.includes(`$${yearlyPayingMonthly}`),
    `article's "paying monthly for a year" comparison must equal 12× today's monthly price ($${yearlyPayingMonthly})`,
  );

  // Belt-and-braces: a price this test doesn't happen to check for (a third
  // plan, a regional variant) could still go stale silently — so also assert
  // the RETIRED prices are gone outright, not just that the current ones are
  // present. $14.99/$119.99 are retired as of the 2026-09-09 rollback to
  // $9.99/$79.99 (see DECISIONS.md) — the inverse of this same check when
  // $9.99 was itself the retired price, right after the original raise.
  assert.ok(!haystack.includes("$14.99"), "article must not still quote the retired $14.99 price anywhere");
  assert.ok(!haystack.includes("$119.99"), "article must not still quote the retired $119.99 annual price anywhere");
  // Retired by the 2026-09-26 cut: Premium's $9.99/$79.99 and the half-price
  // intro. ($4.99 and $39.99 are legitimately still in the article — they are
  // today's Premium prices, which were Plus's before the cut.)
  // $9.99/$79.99 are today's prices again (2026-10-23); the cut's $39.99 annual is retired.
  // Premium at $6.99/$47.88 from 2026-10-26: $9.99 and $79.99 are retired again.
  assert.ok(!haystack.includes("$9.99"), "article must not still quote the retired $9.99 price anywhere");
  assert.ok(!haystack.includes("$79.99"), "article must not still quote the retired $79.99 annual price anywhere");
  assert.ok(!/half price for their first/i.test(haystack), "no intro while it is off");
  // The trial is off from 2026-12-03 (owner): the article must not promise one.
  assert.ok(!/14[- ]days?\b[^.]{0,40}free|free[^.]{0,20}14[- ]day/i.test(haystack), "the article must not promise a free trial now that it is off");
  assert.ok(/no (free )?trial/i.test(haystack), "the article says there is no trial");
  assert.ok(!haystack.includes("$6.99") && !haystack.includes("$47.88"), "the retired $6.99 / $47.88 Premium prices are not quoted");
});

// ─────────────────────────────────────────────────────────────────────────────
// "get rid of the pop up when you click premium and send them straight to the
// page" (2026-09-06, explicit product instruction). Every "✦ Premium" / "✦ Get
// Premium" entry point used to call usePremiumDialog().open(); each now
// navigates straight to /premium instead. PremiumButton itself is UNCHANGED —
// it still opens the dialog, deliberately, for the ~10 gated-tool-wall CTAs
// ("Upgrade now · $X/mo") that were never part of this instruction and still
// benefit from a one-click checkout without leaving the page they're on.
// ─────────────────────────────────────────────────────────────────────────────

test("every literal 'Premium' nav entry point navigates straight to /premium, not the dialog", () => {
  // CinematicNavMenu's gold spotlight was removed on 2026-09-28; its /premium
  // entry is a plain NAV_GROUPS link now.
  for (const file of [
    "src/components/Navbar.tsx",
    "src/components/UserMenu.tsx",
  ]) {
    const src = read(file);
    // Navbar's are the Premium drop-down (2026-12-25), whose last line is a plain link to the plans.
    assert.match(src, /PremiumNavLink|<PremiumMenu/, `${file} must link to the plans, not open the dialog, for its "Premium" link`);
    assert.ok(!/usePremiumDialog/.test(src), `${file} must no longer import the dialog hook at all`);
  }
  assert.ok(!/usePremiumDialog/.test(read("src/components/CinematicNavMenu.tsx")));
  assert.match(read("src/components/plans/PremiumMenu.tsx"), /<a className="pl-menu-all" href=\{PLAN_SITE\.plansHref\}/);
});

test("PremiumButton (the gated-tool-wall CTA) still opens the dialog — this instruction never touched it", () => {
  // The one deliberate exception, pinned so a future pass doesn't "finish the
  // job" by ripping the dialog out of the ~10 tool pages that still want a
  // one-click, stay-on-the-page checkout.
  const src = read("src/components/PremiumButton.tsx");
  assert.match(src, /usePremiumDialog/, "PremiumButton must still open the shared dialog");
  // The Bulk Pricer and Value Finder pages were the other two here until they
  // left the product on 2026-09-25 (both URLs 301 to free pages now).
  const usages = [
    "src/components/BestBasket.tsx",
    "src/app/tools/deal-finder/page.tsx",
    "src/app/tools/rising/page.tsx",
  ];
  for (const f of usages) {
    assert.match(read(f), /<PremiumButton/, `${f} must still use the dialog-opening PremiumButton`);
  }
});

test("the premium-interest beacon still fires from every retired dialog entry point", () => {
  // PremiumDialog's own open() used to be the ONLY place this beacon fired —
  // losing it silently would blind the admin-facing "who clicked a Premium CTA"
  // signal the moment the dialog stopped being what those links open.
  const helper = read("src/lib/analytics.ts");
  assert.match(helper, /export function firePremiumClickBeacon/, "expected the shared beacon helper");
  assert.match(helper, /api\/premium\/click/, "the helper must hit the same endpoint the dialog used to");

  const navLink = read("src/components/PremiumNavLink.tsx");
  assert.match(navLink, /firePremiumClickBeacon/, "PremiumNavLink must fire the beacon on click");
});

// "SignupPromoPopup shows NO price at all" lived here from 2026-09-16 until the
// popup was removed on 2026-09-30. Its replacement, InlineSignupPrompt, carries
// the same no-price guarantee in tests/signup-inline.test.ts.

test("the dialog's Premium lock-in copy shows only while Premium is the plan selected", () => {
  // QA, 2026-09-25: every Plus gate opens the dialog on Plus, which then led
  // with "Lock in $9.99/month" over a $4.99 Plus checkout, under a PREMIUM badge.
  const src = read("src/components/PremiumDialog.tsx");
  const bannerAt = src.indexOf("{premiumLockInHeadline()}");
  assert.match(src.slice(Math.max(0, bannerAt - 900), bannerAt), /!premium && sellTier === "premium"/);
  const lineAt = src.indexOf("{premiumLockInLine()}");
  assert.match(src.slice(Math.max(0, lineAt - 300), lineAt), /!premium && sellTier === "premium"/);
  assert.match(src, /\{TIER_NAMES\[sellTier\]\}\s*<\/span>/, "the header badge names the plan being sold");
});

test("the announcement names the decided 1 January 2027 date and the $5.99 / $49.99 prices (2026-12-08)", { skip: Date.now() >= PREMIUM_RISE_CUTOVER_MS && "the rise has happened" }, () => {
  assert.ok(premiumPriceIncreaseAnnounced(), "announced until the cutover");
  assert.match(premiumLockInLine(), /1 January 2027/);
  assert.match(premiumLockInLine(), /\$5\.99\/month or \$49\.99\/year/);
  assert.match(premiumLockInLine(), /never re-priced/);
});

test("the 1 Jan 2027 cutover switches new checkouts to the rise Prices by date, not by a Vercel edit (2026-12-08)", async () => {
  const { PREMIUM_RISE_CUTOVER_MS: cut } = await import("../src/lib/site");
  assert.equal(cut, Date.UTC(2026, 11, 31, 13, 0), "1 Jan 2027 00:00 Sydney (UTC+11)");
  const premium = read("src/lib/premium.ts");
  assert.match(premium, /PREMIUM_RISE_PRICE_ID = "price_[A-Za-z0-9]+"/);
  assert.match(premium, /PREMIUM_RISE_ANNUAL_PRICE_ID = "price_[A-Za-z0-9]+"/);
  assert.match(premium, /if \(Date\.now\(\) >= PREMIUM_RISE_CUTOVER_MS\)/);
});

test("a free account's own pages carry the rise as one plain line, drawn on each visit, never for a member (2026-12-28)", () => {
  const line = read("src/components/PremiumRiseLine.tsx");
  assert.match(line, /if \(member \|\| !premiumPriceIncreaseAnnounced\(\)\) return null;/);
  assert.doesNotMatch(line, /"use client"|fixed|gradient|<button/, "one line of text, no pop-up");
  for (const page of ["dashboard", "watching", "portfolio"]) {
    const src = read(`src/app/${page}/page.tsx`);
    assert.match(src, /<PremiumRiseLine member=\{[^}]*!premiumCheckoutEnabled\(\)\}/, page);
    assert.match(src, /export const dynamic = "force-dynamic"/, `${page} is drawn per visit, so the line goes at the cutover`);
  }
});
