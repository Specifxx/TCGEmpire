// hb1, the box-first home A/B: the browser side. The rules and dates are in lib/home-box-boot.ts.
import { trackEvent } from "./analytics";
import { HB1_END, HB1_KEY, HB1_START, type Hb1Arm } from "./home-box-boot";

const SEEN = "hb1-seen";

/** The arm the boot script gave this browser, null outside the dates or when it has none (never assigns one). */
export function hb1ArmNow(now: number = Date.now()): Hb1Arm | null {
  if (now < Date.parse(HB1_START) || now >= Date.parse(HB1_END)) return null;
  try {
    const v = localStorage.getItem(HB1_KEY);
    return v === "off" || v === "box" || v === "all" ? v : null;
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

/** The home page was drawn: count the visit once. */
export function hb1Seen(): Hb1Arm | null {
  const arm = hb1ArmNow();
  if (!arm) return null;
  once(SEEN, () => trackEvent("home_box", { k: `${arm}:seen` }));
  return arm;
}

/** A visit that saw the home: its first buy click, and its first paid one (OutboundLink). */
export function hb1Click(paid: boolean): void {
  try {
    if (!sessionStorage.getItem(SEEN)) return;
  } catch {
    return;
  }
  const arm = hb1ArmNow();
  if (!arm) return;
  once(`${SEEN}-buy`, () => trackEvent("home_box", { k: `${arm}:buy` }));
  if (paid) once(`${SEEN}-paid`, () => trackEvent("home_box", { k: `${arm}:paid` }));
}

/** The home visitor followed a link to another page of ours (not a bounce). */
export function hb1Nav(): void {
  const arm = hb1ArmNow();
  if (!arm) return;
  once(`${SEEN}-nav`, () => trackEvent("home_box", { k: `${arm}:nav` }));
}
