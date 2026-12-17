// cb1, "open the set" on card pages: the browser side. The rules and dates are in lib/card-box-boot.ts.
import { trackEvent } from "./analytics";
import { CB1_END, CB1_KEY, CB1_START, type Cb1Arm } from "./card-box-boot";

const SEEN = "cb1-seen";

/** The arm the boot script gave this browser, null outside the dates or when it has none (never assigns one). */
export function cb1ArmNow(now: number = Date.now()): Cb1Arm | null {
  if (now < Date.parse(CB1_START) || now >= Date.parse(CB1_END)) return null;
  try {
    const v = localStorage.getItem(CB1_KEY);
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

/** A card page whose set has an open box in the visitor's market was drawn: count the visit once (both arms). */
export function cb1Seen(): Cb1Arm | null {
  const arm = cb1ArmNow();
  if (!arm) return null;
  once(SEEN, () => trackEvent("card_box", { k: `${arm}:seen` }));
  return arm;
}

/** A visit that saw such a card page: its first buy click, and its first paid one (OutboundLink). */
export function cb1Click(paid: boolean): void {
  try {
    if (!sessionStorage.getItem(SEEN)) return;
  } catch {
    return;
  }
  const arm = cb1ArmNow();
  if (!arm) return;
  once(`${SEEN}-buy`, () => trackEvent("card_box", { k: `${arm}:buy` }));
  if (paid) once(`${SEEN}-paid`, () => trackEvent("card_box", { k: `${arm}:paid` }));
}
