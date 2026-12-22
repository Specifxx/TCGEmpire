// THE DEALS BUBBLE, A/B TESTED AGAINST THE POP-UP ON PHONES (owner, 2026-12-19: "a little bubble in the bottom left that I can tap
// … it opens and shows me the stuff, but then I can also click the three dots and then dismiss … we shouldn't include it when we
// have pop-up ads … it's either the pop-up ads or that … the bubble just says like TCG player deals … do it on our flagship
// websites … make sure it's pretty beautiful"). The same file on RiftCompare, DexCompare, MTG Compare and TCG Prices.
//
//   • Test pb1, phones only (under 768px), browsers the takeover's holdout did not take: arm "popup" (the control) keeps the toned-down
//     takeover (k3: pages 2 and 4 of a visit, 2 s lock); arm "bubble" never gets the pop-up and gets this bubble instead. Desktop is
//     untouched (always the pop-up). The holdout (no pop-up, no bubble) stays as it is, so each format also reads against nothing.
//   • When: from the visit's SECOND page (never on the landing page, the same pages the pop-up may use), on every page after, until
//     the visitor dismisses it. Floats bottom-left, above the bottom menu and any bar fixed at the foot of the screen (never covers
//     a buy bar), drawn only in the browser: no server HTML, no layout shift, nothing a crawler sees.
//   • Never: while typing (a field is focused or a key was pressed in the last 5 s), over another open dialog, while the phone ad
//     dock is up, for Premium (NoPopupsForPremium), in the Android app, on the pages the takeover never opens on (kitPathAllowed),
//     outside the test's dates or the takeover's own window and switches.
//   • Tap: a bottom sheet of TCGplayer deals (sealed only, cases first, then boxes, then bundles; the site's own takeover picks),
//     scrollable, closed by ✕, Escape, the backdrop or a swipe down; no lock, no countdown. ⋮: "Hide for this visit" or "Don't
//     show again" (kept in this browser for good). Never Amazon. Every tile a tagged TCGplayer link (rel sponsored), labelled Ad.
//   • Read: event `bubble` {k: shown|open|click|close|dismiss, v: "<site>:<settings>[:detail]"} for how the bubble is used; the
//     test's own exposure and goals (buy, paid, tcg, deep, back per arm) through each site's test kit (lib/xp.ts pb1 on Dex, MTG and
//     TCG Prices; lib/pb1.ts on RiftCompare), read by RiftCompare's lib/earnings/experiments.ts (pb1 lines).
//
// db1, THE BUBBLE ON ITS OWN, PHONES AND DESKTOP (owner, 2026-12-21, after the pop-ups were switched off on 20 Dec: "Yes let's do that
// and we can also have something similar on the desktops websites"). No pop-up runs, so the bubble is tested against nothing: arm
// "hold" (the control: no bubble) or "bubble", 50/50, a coin per browser and per device so phones and desktops read apart (db1p under
// 768px, db1d from 768px). On a desktop the pill sits bottom-left and opens a small panel anchored above it: no backdrop, the page
// keeps scrolling and stays clickable, Escape or a click elsewhere closes it. Everything else is as above (from the 2nd page, never
// while typing, never for Premium, ⋮ to hide it for the visit or for good). Exposure: the visit's 2nd page on an allowed path, both
// arms. Paid clicks decide, buy guards, tcg, deep and back are read beside them. Never while a takeover runs (it is either or).
// Pure apart from the small storage helpers.

export const PB1 = {
  id: "pb1",
  arms: ["popup", "bubble"] as const,
  start: "2026-12-20T00:00:00Z",
  end: "2026-12-20T23:00:00Z", // ended early (owner, 2026-12-20: pop-ups off, so the test has no control arm)
};
export type Pb1Arm = (typeof PB1.arms)[number];

/** db1: the bubble against nothing, per device (db1p phones, db1d desktops). 14 days, sequential. */
export const DB1 = {
  phone: "db1p",
  desk: "db1d",
  arms: ["hold", "bubble"] as const,
  start: "2026-12-21T00:00:00Z",
  end: "2026-12-22T01:00:00Z", // ended early (owner, 2026-12-22: "I want all the intrusive stuff removed"; a floating pill is one)
};
export type Db1Arm = (typeof DB1.arms)[number];

export function db1Live(now: number): boolean {
  return now >= Date.parse(DB1.start) && now < Date.parse(DB1.end);
}

/** The db1 test id for a window `w` px wide. Pure. */
export function db1Id(w: number): string {
  return isPhoneWidth(w) ? DB1.phone : DB1.desk;
}

export const BUBBLE = {
  /** On every event, so a later change of settings reads apart (b2: the desktop panel, db1; b3: the eBay / TCGplayer split). */
  VERSION: "b3",
  /** The visit's page it first shows on (1 = landing). */
  FROM_VIEW: 2,
  /** Delay after a page draws before it slides in. */
  APPEAR_MS: 1200,
  /** Tiles in the sheet, and the fewest worth a bubble. */
  SHEET_MAX: 12,
  MIN_TILES: 4,
  /** Phone width (px): the test runs below it. */
  PHONE_MAX_W: 767,
} as const;

/**
 * THE STORE SPLIT (owner, 2026-12-21, card "Add eBay picks to the new deals bubble, half and half with TCGplayer?" -> "Yes, 50/50 eBay
 * and TCGplayer"; eBay clicks fell when the pop-ups went off on 20 Dec). A second coin per browser, kept in localStorage `pbub-store`:
 * half the browsers that get the bubble get "TCGplayer deals" (as before), the other half "eBay deals": the same sealed products, cases
 * first, each a tagged eBay search (no eBay price of ours: eBay shows its own listings). It never changes WHO gets a bubble (db1's
 * coin), only which store fills it; the store rides on every `bubble` event (`<site>:b3-<store>`) so the halves read apart.
 */
export const BUBBLE_STORES = ["tcgplayer", "ebay"] as const;
export type BubbleStore = (typeof BUBBLE_STORES)[number];
const STORE_KEY = "pbub-store";

/** The store for a coin `r` in [0, 1): below one half TCGplayer, else eBay. Pure. */
export function storeForCoin(r: number): BubbleStore {
  return r < 0.5 ? "tcgplayer" : "ebay";
}

/** This browser's bubble store: drawn once, then kept. Storage refused: TCGplayer (the bubble as it was). */
export function bubbleStore(): BubbleStore {
  try {
    const v = localStorage.getItem(STORE_KEY);
    if (v === "tcgplayer" || v === "ebay") return v;
    const s = storeForCoin(Math.random());
    localStorage.setItem(STORE_KEY, s);
    return s;
  } catch {
    return "tcgplayer";
  }
}

export function pb1Live(now: number): boolean {
  return now >= Date.parse(PB1.start) && now < Date.parse(PB1.end);
}

/** Phones only. Pure. */
export function isPhoneWidth(w: number): boolean {
  return w > 0 && w <= BUBBLE.PHONE_MAX_W;
}

/** Whether the visit's `view`-th page (1 = landing) may show the bubble. Pure. */
export function bubbleDue(view: number): boolean {
  return view >= BUBBLE.FROM_VIEW;
}

/** How far (px) the bubble must rise from its resting place to clear a bar fixed at the foot of the screen whose top edge is at
 *  `obstacleTop` (null: none) in a viewport `vh` high; `rest` is its own distance from the bottom. Pure. */
export function bubbleLift(vh: number, obstacleTop: number | null, rest: number): number {
  if (obstacleTop == null || obstacleTop >= vh) return 0;
  const need = vh - obstacleTop + 10 - rest;
  return need > 0 ? Math.min(Math.round(need), Math.round(vh * 0.5)) : 0;
}

/** Pages it never shows on: paying us, signing in, writing to us, the cart, admin, embeds, redirects and APIs (the takeover's list). */
const NEVER =
  /^\/(?:[a-z]{2}\/)?(?:premium|pricing|account|login|sign-?in|signup|auth|cart|basket|checkout|advertise|list-your-store|contact|feedback|report|watches|watching|collection|portfolio|vault|profile|dashboard|giveaway|admin|embed|go|out|api|alerts?\/action)(?:\/|$)/;
export function bubblePathAllowed(path: string): boolean {
  return !NEVER.test((path || "/").split("?")[0]);
}

const OFF_KEY = "pbub-off"; // localStorage: dismissed for good (the date)
const VISIT_OFF_KEY = "pbub-visit-off"; // sessionStorage: hidden for this visit
const VIEWS_KEY = "pbub-views"; // sessionStorage: pages this visit

export function bubbleDismissed(): boolean {
  try {
    if (localStorage.getItem(OFF_KEY)) return true;
  } catch {
    /* storage refused */
  }
  try {
    return !!sessionStorage.getItem(VISIT_OFF_KEY);
  } catch {
    return false;
  }
}

export function dismissBubble(forGood: boolean): void {
  try {
    if (forGood) localStorage.setItem(OFF_KEY, new Date().toISOString().slice(0, 10));
    else sessionStorage.setItem(VISIT_OFF_KEY, "1");
  } catch {
    /* storage refused: it stays hidden for this page only */
  }
}

/** Counts this page view in the visit; returns its number (1 = landing). */
export function countBubbleView(): number {
  try {
    const n = (Number(sessionStorage.getItem(VIEWS_KEY)) || 0) + 1;
    sessionStorage.setItem(VIEWS_KEY, String(n));
    return n;
  } catch {
    return 1;
  }
}
