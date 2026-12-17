// THE PREMIUM LINE IN THE POP-UP ADS (owner, 2026-12-17: "In our pop up ads we should have a little place saying get premium to get
// pop up ads removed across all our sites"). The same file in every repo whose pop-up carries the line.
//
//   • Where: one small line at the foot of the takeover pop-up (TakeoverKit, or the site's own takeover), under the ads and the
//     "No thanks" control, never above or beside a tile, so it neither shifts nor competes with the ad content. Premium members
//     never see a pop-up at all (NoPopupsForPremium, 2026-12-13), so they never see the line either.
//   • The link is a plain <a> to the site's own /premium (a full page load, so the pop-up is gone when /premium opens).
//   • Read (Vercel event `takeover`, the pop-up's own funnel): k=premium on the click; k=premium_checkout when the same tab then
//     opens a Premium or pass checkout; k=premium_paid when it comes back from Stripe paid (/premium?welcome=1). v = "<arm>:<device>:pu1"
//     (+ ":<plan>" on a checkout). Sites with their own Premium beacon also record the surface `gate:popup-upsell` (RiftCompare and
//     OP Compare stamp it on the checkout row and the Stripe subscription's metadata).
// The tab remembers the click in sessionStorage (`tko-premium`), which survives the Stripe round trip in the same tab.
import { track } from "@vercel/analytics";

export const POPUP_UPSELL_SURFACE = "gate:popup-upsell";
export const POPUP_UPSELL_VERSION = "pu1";
/** The line's words where one Premium covers the whole network. */
export const POPUP_UPSELL_TEXT = "Get Premium to remove pop-up ads across all our sites";

const KEY = "tko-premium";
const PAID_KEY = "tko-premium-paid";

const device = () => (typeof window !== "undefined" && window.innerWidth < 768 ? "phone" : "desktop");

function send(k: string, v: string): void {
  try {
    const w = window as unknown as { va?: (...a: unknown[]) => void; vaq?: unknown[][] };
    // Vercel's track() drops an event sent before its script has loaded; this is the queue its own inject() makes.
    if (!w.va) w.va = (...a: unknown[]) => void (w.vaq = w.vaq || []).push(a);
    track("takeover", { k, v });
  } catch {
    /* analytics never gets in the way */
  }
}

/** The pop-up's arm ("tcgplayer", "ebay" …) whose Premium line this tab clicked, else "". */
export function popupUpsellArm(): string {
  try {
    return sessionStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

/** The click on the line: remembered for the tab, and counted. */
export function notePopupUpsellClick(arm: string): void {
  const a = (arm || "unknown").replace(/[^a-z0-9-]/gi, "").slice(0, 16) || "unknown";
  try {
    sessionStorage.setItem(KEY, a);
  } catch {
    /* storage refused: the click still counts */
  }
  send("premium", `${a}:${device()}:${POPUP_UPSELL_VERSION}`);
}

/**
 * Called from the site's Premium funnel events (trackPremium) so a checkout the pop-up started reads in the pop-up's own funnel:
 * "premium_checkout_open" → k=premium_checkout; "premium_view" on /premium?welcome=1 → k=premium_paid (once a tab). Nothing is sent
 * unless this tab clicked the pop-up's Premium line.
 */
export function popupUpsellFunnel(event: string, params: Record<string, unknown> = {}): void {
  if (typeof window === "undefined") return;
  const arm = popupUpsellArm();
  if (!arm) return;
  const base = `${arm}:${device()}:${POPUP_UPSELL_VERSION}`;
  if (event === "premium_checkout_open") {
    const plan = String(params.plan ?? "").replace(/[^a-z0-9-]/gi, "").slice(0, 16);
    send("premium_checkout", plan ? `${base}:${plan}` : base);
    return;
  }
  if (event === "premium_view" && new URLSearchParams(window.location.search).get("welcome") === "1") {
    try {
      if (sessionStorage.getItem(PAID_KEY)) return;
      sessionStorage.setItem(PAID_KEY, "1");
    } catch {
      /* storage refused: count it anyway */
    }
    send("premium_paid", base);
  }
}
