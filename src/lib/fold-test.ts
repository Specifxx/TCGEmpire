// f1, the store fold A/B: the browser side. The rules and dates are in lib/fold-test-boot.ts.
import { trackEvent } from "./analytics";
import { F1_END, F1_KEY, F1_START } from "./fold-test-boot";

/** The arm the boot script gave this browser, "" outside the dates or before it ran (never assigns one). */
export function f1ArmNow(now: number = Date.now()): string {
  if (now < Date.parse(F1_START) || now >= Date.parse(F1_END)) return "";
  try {
    const v = localStorage.getItem(F1_KEY);
    return v === "off" || v === "fold" ? v : "";
  } catch {
    return "";
  }
}

/** Once a visit: a price list with stores to fold was drawn. */
export function f1Seen(): void {
  const arm = f1ArmNow();
  if (!arm) return;
  try {
    if (sessionStorage.getItem("f1-seen")) return;
    sessionStorage.setItem("f1-seen", "1");
  } catch {
    return;
  }
  trackEvent("f1_seen", { f1_arm: arm });
  trackEvent("rift_f1", { k: `${arm}:seen` });
}

/**
 * A buy click (OutboundLink): the visit's first click of any kind ("buy") and its first paid one ("paid"), only on a visit that was
 * counted as seen. `f1_arm` on buy_click cannot be read as a rate (every click of every visit carries it, seen or not), so the reader
 * (lib/earnings/experiments.ts, "rc-f1") counts these: visits that clicked out of visits that saw, like OP Compare's op_f1.
 */
export function f1Click(paid: boolean): void {
  const arm = f1ArmNow();
  if (!arm) return;
  try {
    if (!sessionStorage.getItem("f1-seen")) return;
    for (const kind of paid ? ["buy", "paid"] : ["buy"]) {
      if (sessionStorage.getItem(`f1-${kind}`)) continue;
      sessionStorage.setItem(`f1-${kind}`, "1");
      trackEvent("rift_f1", { k: `${arm}:${kind}` });
    }
  } catch {
    return;
  }
}

export function f1Opened(): void {
  trackEvent("f1_open", { f1_arm: f1ArmNow() });
}
