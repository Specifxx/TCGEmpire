import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SIGNUP_SOURCES } from "../src/lib/signup-source-shared";

// Sign-ups, 2026-09-24 growth pass. DECISIONS.md, "Growth pass: rank for
// 'riftbound card prices' and get more signups".

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

test("the five funnel events exist, each fired from where it happens", () => {
  const ev = read("src/lib/growth-events.ts");
  for (const e of ["signup_cta_click", "auth_start", "signup_complete", "alert_created", "newsletter_signup"]) {
    assert.match(ev, new RegExp(`trackEvent\\("${e}"`), e);
  }
  assert.match(read("src/components/AuthForm.tsx"), /trackAuthStart\(provider, placement\)/);
  assert.match(read("src/components/SignupWelcome.tsx"), /trackSignupComplete\(welcome\)/, "first login only: ?welcome= is new-account-only");
  assert.match(read("src/app/api/auth/oauth/[provider]/callback/route.ts"), /if \(isNew\) dest\.searchParams\.set\("welcome", provider\)/);
  assert.match(read("src/lib/use-watchlist.ts"), /trackAlertCreated\(true\)/);
  assert.match(read("src/components/PriceAlertModal.tsx"), /trackAlertCreated\(false\)/);
  assert.match(read("src/components/NewsletterSignup.tsx"), /trackNewsletterSignup\(source\)/);
  // None is an impression, so none is exiled to GA4-only.
  const analytics = read("src/lib/analytics.ts");
  const ga4Only = analytics.slice(analytics.indexOf("GA4_ONLY_EVENTS = new Set(["), analytics.indexOf("]);", analytics.indexOf("GA4_ONLY_EVENTS")));
  for (const e of ["signup_cta_click", "auth_start", "signup_complete", "alert_created", "newsletter_signup"]) assert.ok(!ga4Only.includes(`"${e}"`), e);
});

test("every new placement is an accepted signup source", () => {
  for (const s of ["header", "card_alert", "article_intro", "article_end"]) assert.ok(SIGNUP_SOURCES.has(s), s);
});

test("the header: Log in + Sign up free at every width; the market switcher is in the top bar from 360px", () => {
  // It folded into the menu overlay on phones from 2026-09-24 until the owner
  // asked for it back in the top bar (2026-09-30): "so I don't have to click
  // the three lines". In the header from 360px; below that the row cannot fit
  // it (measured: 19px overlap with Database at 320), so the overlay keeps it
  // there. Exact complements at the same breakpoint: never both, never neither.
  const nav = read("src/components/Navbar.tsx");
  assert.match(nav, /<CountrySwitcher className="hidden min-\[360px\]:block sm:ml-1" \/>/);
  assert.match(read("src/components/CinematicNavMenu.tsx"), /<CountrySwitcher className="ml-auto min-\[360px\]:hidden" anchored \/>/, "never unreachable");
  // Below sm the header's panel opens full width under the header, not hung
  // off a mid-row button (it started at x=-22 at 360px).
  assert.match(read("src/components/CountrySwitcher.tsx"), /"fixed inset-x-2 top-\[4\.25rem\] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-1\.5 sm:w-52"/);
});

test("the card page's primary CTA: one-click OAuth that creates the account and the alert together", () => {
  const c = read("src/components/PriceDropAlertCta.tsx");
  assert.match(c, /Get a price-drop alert/);
  assert.match(c, /localStorage\.setItem\(PENDING_WATCH_KEY, JSON\.stringify\(\{ cardId, market: country \}\)\)/, "stashed before the redirect");
  assert.match(c, /\/api\/auth\/oauth\/\$\{provider\}\?next=\$\{encodeURIComponent\(cardPath\)\}/, "returns to the card");
  assert.match(c, /await watch\(cardId, country, \{ onLimit: setLimit \}\)/, "signed in: one click (the free-limit panel shows on onLimit)");
  assert.match(c, /price-alert-open/, "email-only stays as the secondary");
  // SignupWelcome completes the stashed watch on return, for new and existing accounts alike.
  assert.match(read("src/components/SignupWelcome.tsx"), /localStorage\.getItem\(PENDING_WATCH_KEY\)/);
  const page = read("src/app/card/[id]/page.tsx");
  const metrics = page.indexOf("<CardPriceMetrics");
  const cta = page.indexOf("<PriceDropAlertCta");
  assert.ok(metrics > 0 && cta > metrics && cta - metrics < 600, "directly under the cheapest price");
});

test("articles: an intro CTA and an end CTA, Radiance-led until release, and the promise is kept", () => {
  const v = read("src/components/ArticleView.tsx");
  assert.match(v, /<ArticleSignupCta placement="article_intro"/);
  assert.match(v, /<ArticleSignupCta placement="article_end"/);
  const c = read("src/components/ArticleSignupCta.tsx");
  assert.match(c, /`Get \$\{season\} spoilers \+ price moves by email`/);
  assert.match(c, /radianceSeason \? "Radiance" : legacySeason \? "Legacy" : null/);
  // The email really carries the spoilers while the heading says so (Legacy since 2026-12-17).
  const nl = read("src/lib/newsletter.ts");
  assert.match(nl, /isBeforeRadianceRelease\(now\) \? "RAD" : isBeforeLegacyRelease\(now\) \? "LGC" : null/);
  assert.match(read("src/components/ArticleView.tsx"), /article\.tags\.includes\("legacy"\) && isBeforeLegacyRelease\(\)/);
  assert.match(nl, /\$\{revealsSection\(reveals\)\}/);
  assert.match(read("src/lib/user-digest.ts"), /buildDigest\(movers, r\.market, reveals(, extras)?\)/);
});
