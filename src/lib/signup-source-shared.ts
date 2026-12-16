// Signup-source attribution — the SHARED, import-anywhere half.
//
// No "use client" directive on purpose: the OAuth callback (a route handler)
// validates the cookie's value with parseSignupSource(), and a server module
// cannot import from a client-marked file. The client half (markSignupSource,
// which needs document.cookie and the analytics dispatcher) lives in
// signup-source.ts and imports these constants, so both sides agree on the
// cookie name and the allowed values without duplicating either.
//
// The whitelist mirrors api/premium/click's SOURCES pattern: attribution is
// only ever one of these known strings, so a tampered cookie can't inject
// arbitrary text into the User table or the admin breakdown.
export const SIGNUP_SOURCE_COOKIE = "rc_signup_src";

// The in-page sign-up prompts (InlineSignupPrompt, 2026-09-30, "The sign-up
// slider is gone: sign-up prompts live in the page"). One value per placement,
// so User.signupSource and signup_inline_click{surface} read per page. Each is
// the prompt's `surface` and rides its /login link as ?src=.
export const INLINE_SIGNUP_SURFACES = [
  "inline_browse", // /browse, after the first rows of the card grid
  "inline_deck", // /deck, under a priced list
  "inline_published_deck", // /decks/[slug], under the deck's list
  "inline_movers", // /movers, after the lists
  "inline_champion", // /champions/[slug], after the champion's printings
  "inline_card", // /card/[id], under the markets table (2026-10-20)
  "inline_black_friday", // /black-friday and /cyber-monday (components/HolidaySalePage.tsx), under the real drops (Cyber Weekend, 2026-11-21)
  "inline_rising", // /rising/[token] (the Hot 40 snapshot Reddit posts link), after the chart (owned audience, 2026-11-20)
  "inline_set", // /sets/[set], under the set's cards and guides, before the other-sets links ("Turn visitors into watchers", 2026-12-03)
] as const;
export type InlineSignupSurface = (typeof INLINE_SIGNUP_SURFACES)[number];

export const SIGNUP_SOURCES = new Set<string>([
  "navbar",
  // The Collector 2026 Wrapped landing page, where a shared Wrapped sends people (2026-12-14, app/portfolio/wrapped).
  "wrapped",
  // A one-off Premium pass's "Sign in to buy" on /premium (2026-12-11, lib/premium-pass.ts).
  "premium_pass",
  // The card scanner's sign-in card on /scan (2026-11-19).
  "scan",
  // The Stores plan (2026-10-23): the subscribe form on /stores and the
  // signed-out /stores/account page.
  "stores_plan",
  // An account created by a guest Premium checkout (2026-10-20, lib/guest-checkout.ts).
  "guest_checkout",
  // An account created by an emailed sign-in link (2026-11-06, lib/email-sign-in.ts).
  "email_link",
  // /featured's "Sign in to feature a listing" (2026-11-07, lib/featured/).
  "featured",
  // The card page's after-click follow-up (BuyFollowUp, 2026-11-22).
  "buy_followup",
  // The Android app's Premium page, which sells nothing there (2026-11-19, components/AppPremiumNotice.tsx).
  "app_premium",
  // RETIRED 2026-09-30 with the sign-up popup ("The sign-up slider is gone").
  // Kept, like "gate" below, so accounts that carry it and a cookie set just
  // before the deploy still parse.
  "popup",
  "alert_modal",
  "alert_success",
  "card_cta",
  "home",
  "alerts_page",
  "login",
  "email",
  // RETIRED — no surface sets this any more. The search-limit gate that did was
  // removed (see api/search/route.ts). Kept in the whitelist deliberately: real
  // accounts created during the day it shipped carry "gate" in User.signupSource,
  // and a cookie set just before the deploy must still parse rather than fall
  // back to null and silently mis-attribute a signup.
  "gate",
  "deal_alert", // the Deal Finder's "Email me new deals" box (components/DealAlertBox.tsx, 2026-12-16)
  "referral",
  // The daily search allowance's "Sign up free" (2026-10-09, lib/search-quota.ts),
  // on the typeahead dropdown and /browse. Separate from the retired "gate".
  "search_limit",
  // The signed-out sign-up card (SignupSlideIn), restored 2026-10-15 after
  // the 4th page of a visit. Its own value, not the retired "popup", so the
  // two eras never read as one series.
  "signup_card",
  // The Akali slider (2026-10-17): one Premium card for everyone, whose
  // signed-out Google/Discord buttons go straight into Premium checkout.
  "premium_slider",
  // The Premium funnel's own two surfaces (2026-09-13). Before these existed,
  // /premium's signed-out CTA linked straight to /login and its signups recorded
  // as "login" — indistinguishable from someone who typed /login themselves, so
  // the highest-intent signups on the site were the least attributable.
  "premium_cta", // the /premium pricing-card button
  "pro_free", // the Premium page's Free card, "Create a free account" (2026-10-26)
  "premium_dialog", // the tool blur-wall upsell dialog
  "coins", // /coins' "Sign in" for a signed-out visitor (2026-10-16, RiftCompare Coins)
  "radiance_watch", // "Follow Radiance's chase cards" on Radiance posts and set pages (2026-10-16 growth pass)
  "pull_tracker", // the pull tracker's "Save to my binder" (2026-10-16 growth pass)
  // "Create a free account" on Deal Finder / Rising Cards' signed-out preview,
  // which promises the top three (2026-09-23). Separate from "gate", which is
  // retired, so the two can never be read as one series.
  "tool_preview",
  // 2026-09-24 growth pass: the header's "Sign up free", the card page's
  // one-click price-drop alert, and the two article-template CTAs.
  "header",
  "card_alert",
  "article_intro",
  "article_end",
  // 2026-09-25: the /login links that carried no source at all, so their
  // sign-ups recorded as "login". Each rides the link as ?src=, which AuthForm
  // stashes on landing (tests/login-links-attributed.test.ts keeps it so).
  "games", // the games hub and each game's save-your-score prompt
  "tool_gate", // "Sign in free" on the gated tools (Value Finder, Demand, …)
  "watchlist_drawer",
  "quickview", // QuickView's "Sign in to track your collection"
  "shared_collection", // a shared binder's "Start your collection"
  "feedback",
  // The same one-click alert, compact, inside QuickView (2026-09-25), where a
  // CardTile tap lands. Its own value so it can be weighed against QuickView's
  // buy_click rather than blended into card_alert.
  "quickview_alert",
  // "Sign in to publish" under the deck builder (2026-09-26, public decks).
  "deck_publish",
  // The set tracker's "I own this" tick and "Sign up free" line on a released
  // /sets/[set] page (2026-09-29): the free front door, judged on sign-ups.
  "set_tracker",
  // The prize draw's "Sign in free to enter" on /giveaway (2026-11-18): judged on sign-ups.
  "giveaway",
  ...INLINE_SIGNUP_SURFACES,
  "other",
]);

/** The cookie's value if it's a known source, else null (never a raw string). */
export function parseSignupSource(value: string | null | undefined): string | null {
  return value && SIGNUP_SOURCES.has(value) ? value : null;
}

// localStorage key for a watch that was mid-flight when a signed-out visitor
// chose the account path in PriceAlertModal. Defined here (not in the modal)
// because SignupWelcome — statically imported by the root layout — also reads
// it, and importing the modal for one constant would drag the whole
// dynamically-imported (ssr:false) modal into the layout's eager bundle.
export const PENDING_WATCH_KEY = "rc_pending_watch";
