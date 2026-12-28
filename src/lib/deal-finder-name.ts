// dfn1, the Deal Finder name A/B: the browser side. The rules and dates are in lib/deal-finder-name-boot.ts.
import { trackEvent } from "./analytics";
import { DFN1_END, DFN1_FLIP_END, DFN1_KEY, DFN1_START, type Dfn1Arm } from "./deal-finder-name-boot";

const SEEN = "dfn1-seen";

/** The arm the boot script gave this browser, null outside the dates or when it has none (never assigns one). */
export function dfn1ArmNow(now: number = Date.now()): Dfn1Arm | null {
  if (now < Date.parse(DFN1_START) || now >= Date.parse(DFN1_END)) return null;
  try {
    const v = localStorage.getItem(DFN1_KEY);
    if (v === "flip" && now >= Date.parse(DFN1_FLIP_END)) return null;
    return v === "deal" || v === "flip" || v === "arb" ? v : null;
  } catch {
    return null;
  }
}

function once(key: string, send: () => void): void {
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {
    return;
  }
  send();
}

/** The stage a page path is, if any: the Deal Finder itself, or the Premium page. Pure. */
export function dfn1PathStage(pathname: string): "open" | "prem" | null {
  if (pathname === "/tools/deal-finder" || pathname.startsWith("/tools/deal-finder/")) return "open";
  if (pathname === "/premium" || pathname.startsWith("/premium/")) return "prem";
  return null;
}

/** Every page view (components/DealFinderNameTracker.tsx): the visit is counted once, then the page's own stage once. */
export function dfn1Page(pathname: string): void {
  const arm = dfn1ArmNow();
  if (!arm) return;
  once(SEEN, () => trackEvent("dfn", { k: `${arm}:seen` }));
  const stage = dfn1PathStage(pathname);
  if (stage) once(`${SEEN}-${stage}`, () => trackEvent("dfn", { k: `${arm}:${stage}` }));
}

function stage(kind: "checkout" | "buy"): void {
  try {
    if (!sessionStorage.getItem(SEEN)) return;
  } catch {
    return;
  }
  const arm = dfn1ArmNow();
  if (!arm) return;
  once(`${SEEN}-${kind}`, () => trackEvent("dfn", { k: `${arm}:${kind}` }));
}

/** A Premium checkout was started (every premium_checkout_started call site). */
export const dfn1Checkout = () => stage("checkout");
/** Any buy click (OutboundLink): the guard. */
export const dfn1Buy = () => stage("buy");
