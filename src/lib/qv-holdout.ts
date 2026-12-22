// qv0, the quick view holdout: the browser side. The rules and dates are in lib/qv-holdout-boot.ts.
import { trackEvent } from "./analytics";
import { QV0_END, QV0_KEY, QV0_START, type Qv0Arm } from "./qv-holdout-boot";

/** The arm the boot script gave this browser, "" outside the dates or before it ran (never assigns one). */
export function qv0ArmNow(now: number = Date.now()): Qv0Arm | "" {
  if (now < Date.parse(QV0_START) || now >= Date.parse(QV0_END)) return "";
  try {
    const v = localStorage.getItem(QV0_KEY);
    return v === "on" || v === "off" ? v : "";
  } catch {
    return "";
  }
}

/** Does this browser skip the quick view (go to the product page instead)? Only the "off" arm inside the dates. */
export function qv0Skips(now: number = Date.now()): boolean {
  return qv0ArmNow(now) === "off";
}

/** Once a visit: a quick view entry was tapped (both arms, before they differ). */
export function qv0Seen(): void {
  const arm = qv0ArmNow();
  if (!arm) return;
  try {
    if (sessionStorage.getItem("qv0-seen")) return;
    sessionStorage.setItem("qv0-seen", "1");
  } catch {
    return;
  }
  trackEvent("rift_qv0", { k: `${arm}:seen` });
}

/** A buy click anywhere later in a visit counted as seen: the visit's first click ("buy"), first paid ("paid"), first TCGplayer ("tcg"). */
export function qv0Click(paid: boolean, tcg: boolean): void {
  const arm = qv0ArmNow();
  if (!arm) return;
  try {
    if (!sessionStorage.getItem("qv0-seen")) return;
    const kinds = ["buy", ...(paid ? ["paid"] : []), ...(tcg ? ["tcg"] : [])];
    for (const kind of kinds) {
      if (sessionStorage.getItem(`qv0-${kind}`)) continue;
      sessionStorage.setItem(`qv0-${kind}`, "1");
      trackEvent("rift_qv0", { k: `${arm}:${kind}` });
    }
  } catch {
    return;
  }
}
