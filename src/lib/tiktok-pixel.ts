// TIKTOK'S TRACKING CODE, FOR TIKTOK AD VISITS ONLY (2027-01-02, owner's card: "Pause and aim at buyers").
// The same file as DexCompare's, and the same TikTok pixel: one ad account, one record of who buys.
//
// The first TikTok ad asked TikTok for page loads and got people who loaded the page and left: of 120 sampled phone visits 9 did
// anything. To look for buyers instead, TikTok has to be told which of ITS visitors opened a product or pressed a buy button.
//
//   • Loaded ONLY in a tab that landed from a paid TikTok link (ttclid, or utm_source=tiktok with a paid medium). Nobody else ever
//     asks TikTok's server for anything: no cost to speed, nothing shared.
//   • Never where the browser sends Global Privacy Control, nor in a European time zone (the ad is US only; no consent box here).
//   • TikTok optimises for STANDARD events only, so ours borrow two names: ViewContent = a product opened (page or quick view),
//     InitiateCheckout = a buy button pressed (the shop's checkout is next; we never see an order). Plus Search. No price, name,
//     email or search words are sent.
//
// The steps come from lib/visit-signals.ts visitStep(), which every buy link, quick view and search box already calls.
// Off while TIKTOK_PIXEL_ID is empty. The id is public (it is in the page of every site that uses one).

export const TIKTOK_PIXEL_ID: string = "DCS2HQ3C77UB8VN21V6G";

const KEY = "ce_ttad";

/** Pure: did this landing come from a paid TikTok link? */
export function isTikTokAdLanding(search: string): boolean {
  const q = new URLSearchParams(search);
  if (q.get("ttclid")) return true;
  return /^tiktok/i.test(q.get("utm_source") ?? "") && /^(paid|cpc|ppc|paid_social|paidsocial)$/i.test(q.get("utm_medium") ?? "");
}

/** Pure: may this browser load it? */
export function pixelAllowed(o: { gpc?: unknown; timeZone?: string }): boolean {
  return o.gpc !== true && !/^(Europe\/|Atlantic\/(Reykjavik|Canary|Madeira|Azores|Faroe))/.test(o.timeZone ?? "");
}

/** Pure: TikTok's event for a visit step, or null for a step it is not told about. */
export function tiktokEventFor(step: string): "ViewContent" | "InitiateCheckout" | "Search" | null {
  if (step === "qv" || step === "product") return "ViewContent";
  if (step === "buy") return "InitiateCheckout";
  if (step === "search") return "Search";
  return null;
}

type Method = (...args: unknown[]) => void;
type Queue = unknown[] & Record<string, unknown>;

// TikTok's own base code, written out (its method list and its `_i`, `_t`, `_o` bookkeeping are what events.js looks for): a queue
// that its script replays once it has loaded.
const METHODS = ["page", "track", "identify", "instances", "debug", "on", "off", "once", "ready", "alias", "group", "enableCookie", "disableCookie", "holdConsent", "revokeConsent", "grantConsent"];
function defer(q: Queue): Queue {
  for (const m of METHODS) q[m] = (...args: unknown[]) => void q.push([m, ...args]);
  return q;
}

let on = false;

/** Client: start it for a TikTok ad visit. True when it is running in this tab. */
export function startTikTokPixel(id = TIKTOK_PIXEL_ID): boolean {
  if (on) return true;
  if (typeof window === "undefined" || !/^[A-Z0-9]{12,30}$/.test(id)) return false;
  try {
    if (isTikTokAdLanding(window.location.search)) sessionStorage.setItem(KEY, "1");
    if (sessionStorage.getItem(KEY) !== "1") return false;
    const gpc = (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl;
    if (!pixelAllowed({ gpc, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })) return false;
    const w = window as unknown as { TiktokAnalyticsObject?: string; ttq?: Queue };
    const src = "https://analytics.tiktok.com/i18n/pixel/events.js";
    w.TiktokAnalyticsObject = "ttq";
    const ttq = (w.ttq = defer([] as unknown as Queue));
    ttq.methods = METHODS;
    ttq.setAndDefer = (t: Queue, m: string) => void (t[m] = (...args: unknown[]) => void t.push([m, ...args]));
    const one = defer([] as unknown as Queue);
    one._u = src;
    ttq._i = { [id]: one };
    ttq._t = { [id]: Date.now() };
    ttq._o = { [id]: {} };
    ttq.instance = () => one;
    const s = document.createElement("script");
    s.async = true;
    s.src = `${src}?sdkid=${id}&lib=ttq`;
    document.head.appendChild(s);
    (ttq.page as Method)();
    on = true;
  } catch {
    /* storage or script blocked: the visit goes on without it */
  }
  return on;
}

export function tiktokTrack(step: string): void {
  const name = tiktokEventFor(step);
  if (!on || !name) return;
  try {
    ((window as unknown as { ttq?: Queue }).ttq?.track as Method | undefined)?.(name);
  } catch {
    /* never in the link's way */
  }
}
