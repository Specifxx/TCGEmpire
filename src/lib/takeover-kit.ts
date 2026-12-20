// THE TAKEOVER POP-UP, ON EVERY SITE (owner, 2026-12-16: "Since the pop up ads were a great success … apply the optimal
// recommendation to all our other sites too … Riftcompare now gets pop ups too", "deploy these urgently. All sites should have
// popups", "Depending on what they have access to - e.g. opcompare has TCGPlayer and eBay whilst compareempire only has eBay").
// The same file in every repo that runs it (DexCompare's and MTG Compare's 11-16 Dec tests are the model: Dex tagged earnings
// A$37/day vs 19 before, Google flat; results /mnt/project-files/ads/tcg-takeover-dex-2026-12-11/results-2026-12-16.html).
//
//   • Who: every visitor, phone and desktop, from KIT.start to KIT.end; never Premium (the layout wraps it in NoPopupsForPremium
//     where the site has members), never while typing, never over another open dialog, never in a background tab, never on the
//     pages where a visitor pays us, signs in or writes to us (kitPathAllowed).
//   • When: KIT.FIRST_PAGE_MS into the visit's first page, then every KIT.REPEAT_EVERY-th page view, at most KIT.MAX_PER_VISIT a
//     visit; a close is never undone on the same page (KIT.REOPENS_PER_PAGE 0).
//   • Escape: the ✕ is locked KIT.CLOSE_LOCK_S seconds (countdown), then ✕, Escape and "No thanks" close it; a tile click unlocks it.
//   • CALMER "k2" from 19 Dec 2026 (owner, after a visitor wrote "a really annoying site with mandatory pop up ads, with countdown
//     timers … avoid it": "make the pop-ups less mandatory … like 3 seconds"): lock 5 s -> 3 s, every page -> every second page,
//     the same-page reopen after 45 s is gone, at most 6 a visit (was 12). "k1" events are the old settings; read the two apart.
//   • TONED DOWN "k3" from 19 Dec 2026 (owner, after the pop-up retention read: pages per phone visit fell 19-57% on card sites,
//     a quarter to two thirds of shows ended with the tab hidden; "Tone it down then please. And also reduce the time - make it
//     less than 5 seconds"): never on the visit's first (landing) page, only on its 2nd and 4th page, at most 2 a visit, lock 2 s.
//     Card sites with weak tile clicks (OP, Lorcana) and every eBay-only site switched it off (`on: false` in SiteTakeover).
//   • NO TIMER "k4" from 20 Dec 2026 (owner: "I think it's scaring a lot of people away … make it more subtle … maybe we even just get
//     rid of the timer altogether"): no countdown at all (CLOSE_LOCK_S 0), so ✕, Escape, "No thanks" and a tap on the dimmed page
//     around it close it at once; the dim is lighter and unblurred. Timing (pages 2 and 4, at most 2) is k3's. Read k4 apart.
//   • Arms: each browser is dealt one of the site's programmes at random and keeps it (localStorage `tko-arm`): TCGplayer and eBay
//     50/50 on card sites until one wins, eBay alone where the site has no TCGplayer programme. A site with `holdout` deals that
//     share "hold" (never sees it) so net earnings stay measurable (a pop-up took about a third of other buy clicks on Dex).
//   • Never Amazon. Every tile is a tagged paid link (rel sponsored), labelled Ad. TCGplayer prices are US$, shown ≈ in the
//     visitor's currency where the site converts. No user-agent check: Googlebot gets what a visitor gets (no cloaking).
//   • Off: `on: false` in the site's SiteTakeover config, the core-update quiet switch (CORE_QUIET), or the clock.
//   • Read: Vercel event `takeover` {k: arm|shown|click|close|leave|empty, v: "<arm>:<device>:k1…"}; earnings by the per-site tags
//     the tiles carry (EPN customid / Impact sub id ending "takeover").
// Pure apart from the small storage helpers.

export type KitStore = "tcgplayer" | "ebay";
export type KitArm = KitStore | "hold";

export const KIT = {
  start: Date.parse("2026-12-16T00:00:00Z"),
  end: Date.parse("2027-01-16T00:00:00Z"),
  FIRST_PAGE_MS: 2500,
  LATER_PAGE_MS: 1500,
  /** No countdown since k4 (owner, 20 Dec 2026). Never raise it again without the owner. */
  CLOSE_LOCK_S: 0,
  REPEAT_EVERY: 2,
  MAX_PER_VISIT: 2,
  REOPEN_AFTER_MS: 45_000,
  REOPENS_PER_PAGE: 0,
  SHOW: 8,
  MIN_TILES: 4,
  /** On every event, so a later change of settings reads apart. */
  VERSION: "k4",
} as const;

export function kitLive(now: number, on: boolean, quiet: boolean, env?: string): boolean {
  if (!on || quiet || (env ?? "").trim().toLowerCase() === "off") return false;
  return now >= KIT.start && now < KIT.end;
}

/** One draw: `holdout` (0..1) of browsers get "hold", the rest split evenly between the site's stores. Pure. */
export function drawArm(stores: readonly KitStore[], holdout: number, r: number): KitArm {
  if (!stores.length) return "hold";
  const h = Math.min(Math.max(holdout, 0), 0.9);
  if (r < h) return "hold";
  const i = Math.min(stores.length - 1, Math.floor(((r - h) / (1 - h)) * stores.length));
  return stores[i];
}

const ARM_KEY = "tko-arm";
/** This browser's arm, kept in localStorage; a kept arm the site no longer offers is drawn again. */
export function kitArm(stores: readonly KitStore[], holdout: number, rand: () => number = Math.random): KitArm {
  try {
    const kept = localStorage.getItem(ARM_KEY);
    if (kept === "hold" && holdout > 0) return "hold";
    if ((kept === "tcgplayer" || kept === "ebay") && stores.includes(kept)) return kept;
  } catch {
    /* storage refused */
  }
  const arm = drawArm(stores, holdout, rand());
  try {
    localStorage.setItem(ARM_KEY, arm);
  } catch {
    /* storage refused */
  }
  return arm;
}

/** Whether the visit's `view`-th page (1 = landing) opens it, given how many it already showed. Never the landing page (k3). */
export function kitDue(view: number, shown: number): boolean {
  if (view < 2 || shown >= KIT.MAX_PER_VISIT) return false;
  return view % KIT.REPEAT_EVERY === 0;
}

/** Pages it never opens on: paying us, signing in, writing to us, the cart, admin, embeds, redirects and APIs. */
const NEVER =
  /^\/(?:[a-z]{2}\/)?(?:premium|pricing|account|login|sign-?in|signup|auth|cart|basket|checkout|advertise|list-your-store|contact|feedback|report|watches|watching|collection|portfolio|vault|profile|dashboard|giveaway|admin|embed|go|out|api|alerts?\/action)(?:\/|$)/;
export function kitPathAllowed(path: string): boolean {
  return !NEVER.test((path || "/").split("?")[0]);
}

/** Seconds open before it was closed, in buckets. */
export function closeBucket(ms: number): string {
  const s = ms / 1000;
  if (s < 6) return "5s";
  if (s < 10) return "6-9s";
  if (s < 20) return "10-19s";
  if (s < 60) return "20-59s";
  return "60s+";
}

function readN(key: string): number {
  try {
    return Number(sessionStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
}
function writeN(key: string, n: number): void {
  try {
    sessionStorage.setItem(key, String(n));
  } catch {
    /* storage refused */
  }
}
/** Counts this page view in the visit; returns its number (1 = landing). */
export function countKitView(): number {
  const n = readN("tko-views") + 1;
  writeN("tko-views", n);
  return n;
}
export const kitShown = () => readN("tko-shown");
export const noteKitShown = () => writeN("tko-shown", readN("tko-shown") + 1);
/** The once-a-visit `arm` event (so visits per arm, holdout included, can be counted). */
export function firstInVisit(): boolean {
  if (readN("tko-armsent")) return false;
  writeN("tko-armsent", 1);
  return true;
}

/** This browser's arm once dealt ("tcgplayer", "ebay", "hold"), else "": for a buy_click property, so the holdout reads net. */
export function tkoArmNow(): string {
  if (typeof document === "undefined") return "";
  return document.documentElement.dataset.tko ?? "";
}
