// bb1, "open the set" on the card list: the browser side. The rules and dates are in lib/browse-box-boot.ts.
import { trackEvent } from "./analytics";
import { BB1_END, BB1_KEY, BB1_START, type Bb1Arm } from "./browse-box-boot";

const SEEN = "bb1-seen";

/** The arm the boot script gave this browser, null outside the dates or when it has none (never assigns one). */
export function bb1ArmNow(now: number = Date.now()): Bb1Arm | null {
  if (now < Date.parse(BB1_START) || now >= Date.parse(BB1_END)) return null;
  try {
    const v = localStorage.getItem(BB1_KEY);
    return v === "off" || v === "box" ? v : null;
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

/** /browse drew with an open box in the visitor's market: count the visit once (both arms). */
export function bb1Seen(): Bb1Arm | null {
  const arm = bb1ArmNow();
  if (!arm) return null;
  once(SEEN, () => trackEvent("browse_box", { k: `${arm}:seen` }));
  return arm;
}

/** A visit that saw such a list: its first buy click, and its first paid one (OutboundLink). */
export function bb1Click(paid: boolean): void {
  try {
    if (!sessionStorage.getItem(SEEN)) return;
  } catch {
    return;
  }
  const arm = bb1ArmNow();
  if (!arm) return;
  once(`${SEEN}-buy`, () => trackEvent("browse_box", { k: `${arm}:buy` }));
  if (paid) once(`${SEEN}-paid`, () => trackEvent("browse_box", { k: `${arm}:paid` }));
}
