"use client";

import { track as vercelTrack } from "@vercel/analytics";
import { rememberPremiumSurface } from "./premium-surface";

// Shared custom-event helper — the single place a UI handler fires an event to
// BOTH Vercel Analytics (track()) and GA4 (window.gtag('event', ...)), so the
// two never drift out of sync the way OutboundLink's hand-inlined pair once
// risked. `window.gtag` is declared global in lib/use-consent.ts; calling it
// with `?.` makes this a no-op when GA hasn't loaded (ad blocker, consent
// denied, GA_ENABLED off) rather than throwing.
//
// Params may be `undefined` (e.g. OutboundLink's optional card_id/price/etc.,
// present only at the call sites that already have that data) — stripped
// before either destination sees them, rather than sent through as a literal
// `undefined`, which Vercel Analytics' own type rejects and which would show
// up as a real (if empty) dimension in GA4's event parameter report.
// Events that go to GA4 ONLY, never to Vercel Analytics.
//
// Vercel bills custom events against a monthly quota, so a single high-volume
// event can crowd out every low-volume one that actually drives decisions.
// The sign-up popup's signup_promo_shown was an IMPRESSION — it fired for a
// large share of visitors (26% at its peak, the site's #1 event by volume), and
// _dismissed tracked it closely. Between them they were consuming the allowance
// that buy_click, sign_up and price_alert_subscribed need, and those are the
// events worth paying for: a handful of them a day decide whether the site works.
// The popup was removed on 2026-09-30; its replacement's impression,
// signup_inline_view (InlineSignupPrompt, one per placement seen), is the same
// shape and sits here for the same reason. signup_inline_click is low-volume and
// is deliberately NOT here, so it reaches Vercel beside sign_up.
//
// GA4 still receives every event in this set. GA4 has no per-event billing,
// which makes it the right home for a high-cardinality impression.
//
// Add to this set rather than dropping a trackEvent() call: keeping the call
// site intact is what keeps the two destinations from silently diverging, which
// is the whole reason this dispatcher exists.
//
// premium_slidein_shown/_dismissed are the same shape as the signup pair: an
// impression that fires for a share of logged-in visitors, plus its close
// companion. They go to GA4 only for the same billing reason. The valuable low-
// volume leg — premium_slidein_click — is deliberately NOT here, so it still
// reaches Vercel alongside buy_click and sign_up. (Off the list while
// PremiumSlideIn was removed, 2026-09-28 to 2026-09-29.) The at-the-limit
// upgrade prompts fire free_limit_hit, which is low-volume — one per refused
// add — and so stays dual-destination.
//
// Same rule, stated once for the whole checkout funnel: premium_signin_step
// (a signed-out visitor clicking a buy button, 2026-09-13) and
// premium_checkout_started are both LOW-VOLUME conversion steps — a handful a
// day — so they stay dual-destination and must not be added below.
// scroll_depth/watch_add/watch_remove/collection_add/recent_viewed_click/
// notification_open/riftle_start (2026-09-16): the retention pass's own
// telemetry — every one fires per-scroll-threshold, per-tile-tap or per-poll
// across a large share of sessions, exactly the volume profile that burns the
// Vercel quota fastest. None of them decide a go/no-go the way buy_click or
// sign_up do; GA4 (no per-event billing) is where high-cardinality usage
// telemetry like this belongs.
const GA4_ONLY_EVENTS = new Set([
  // The card page's after-click follow-up (BuyFollowUp, 2026-11-22): GA4 only.
  "buy_followup_shown",
  "buy_followup_collection",
  "buy_followup_signin",
  // /premium's per-view and per-interaction events (2026-10-23): GA4 only, like
  // the slide-in impressions; its CTA clicks and demo runs go to both.
  "premium_page_view",
  "premium_faq_open",
  "premium_billing_toggle",
  "signup_inline_view",
  "premium_slidein_shown",
  "premium_slidein_dismissed",
  "annual_switch_shown",
  "annual_switch_dismissed",
  "scroll_depth",
  "watch_add",
  "watch_remove",
  "collection_add",
  "recent_viewed_click",
  "notification_open",
  "riftle_start",
  // creator_click / creator_tip_click / creator_code_click go to Vercel too since
  // 2026-10-22 (owner: track each creator's clicks in Vercel). They are outbound
  // clicks on one page, a handful a day, not usage telemetry.
  "creator_apply",
  // Ad placement impressions (PlacementSeen, 2026-12-06): GA4 only, one per placement mount.
  "placement_seen",
]);

// VERCEL DROPS AN EVENT WITH MORE THAN 16 PROPERTIES, silently and whole (measured 2026-11-20 with probe events: 16
// arrived, 17, 18 and 19 never did). From 18 Nov the A/B arms on buy_click pushed card-row clicks to 19-21 properties,
// so every quick-view and card-table buy click vanished from Vercel while sealed rows (fewer properties) still counted.
// Vercel gets at most VERCEL_MAX_PROPS: the keys in VERCEL_DROP_FIRST go first, then any key past the limit. GA4 still
// gets every key. tests/analytics-props.test.ts pins it.
export const VERCEL_MAX_PROPS = 16;
const VERCEL_DROP_FIRST = ["transport_type", "card_id", "condition", "variant", "dock_arm", "ebay_btn", "in_stock", "campaign"];
export function forVercel(data: Record<string, string | number | boolean> | undefined): Record<string, string | number | boolean> | undefined {
  if (!data) return data;
  const keys = Object.keys(data);
  if (keys.length <= VERCEL_MAX_PROPS) return data;
  const drop = new Set<string>();
  for (const k of VERCEL_DROP_FIRST) if (keys.length - drop.size > VERCEL_MAX_PROPS && k in data) drop.add(k);
  const kept = keys.filter((k) => !drop.has(k)).slice(0, VERCEL_MAX_PROPS);
  return Object.fromEntries(kept.map((k) => [k, data[k]]));
}

export function trackEvent(name: string, params?: Record<string, string | number | boolean | undefined>): void {
  const cleaned = params
    ? (Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined)) as Record<string, string | number | boolean>)
    : undefined;
  vaQueue();
  if (!GA4_ONLY_EVENTS.has(name)) vercelTrack(name, forVercel(cleaned));
  if (typeof window !== "undefined") window.gtag?.("event", name, cleaned);
  // A buy click by a visitor a creator sent counts toward that creator's revenue
  // share (lib/creator-payout.ts). Only those visitors carry the cookie.
  if (name === "buy_click" && typeof document !== "undefined" && document.cookie.includes("rc_creator=")) {
    try {
      navigator.sendBeacon?.("/api/creators/buy-click");
    } catch {
      /* best effort */
    }
  }
}

// Fire-and-forget "someone clicked a Premium CTA" beacon, recorded server-side
// to the PremiumClick table for the admin to see who's interested before they
// convert (api/premium/click/route.ts). Was only ever called from inside
// PremiumDialog's open() — every "Premium" link now navigates straight to
// /premium instead of opening that dialog (2026-09-06), so each of those links
// calls this directly to keep the same signal alive. `source` must pass
// isPremiumClickSource (lib/premium-surface.ts, the route's allow-list); an
// unrecognised value is coerced server-side to "dialog" rather than rejected,
// but pass a real one anyway.
//
// SURFACES (2026-09-23): `source` is now the SURFACE that was clicked —
// "slidein", "nav:navbar", "gate:deal-finder", "nudge:watchlist" … — not the
// old catch-all "button". See lib/premium-surface.ts for the vocabulary and
// why. A surface is also remembered for the tab so checkout can say which one
// led to it.
export function firePremiumClickBeacon(source: string): void {
  rememberPremiumSurface(source);
  try {
    fetch("/api/premium/click", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* never let the beacon break the click it's attached to */
  }
}

/**
 * Vercel's track() drops an event when `window.va` does not exist yet (it calls `window.va?.(…)`), and `window.va` only exists once
 * <Analytics /> has injected its script, which ConsentGatedAnalytics renders after the consent check, i.e. after the page's own
 * mount effects. So an event sent on mount (top_seen, 2026-11-19: 0 in Vercel while buy_click carried its arm) was lost every time.
 * This sets up the same queue the library's own inject() makes (`window.vaq`, drained by the script when it loads); without consent
 * the script never loads and nothing is sent.
 */
export function vaQueue(): void {
  if (typeof window === "undefined") return;
  const w = window as unknown as { va?: (...a: unknown[]) => void; vaq?: unknown[][] };
  if (w.va) return;
  w.va = (...params: unknown[]) => {
    (w.vaq = w.vaq || []).push(params);
  };
}
