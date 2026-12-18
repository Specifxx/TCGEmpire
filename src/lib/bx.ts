// The boxes and cases programme's holdout: the browser side. Rules and dates in lib/bx-boot.ts. The SAME FILE in every card repo
// (each site passes its own trackEvent).
import { BX_KEY, BX_START, type BxArm } from "./bx-boot";

type Track = (name: string, params: Record<string, string | number | boolean | undefined>) => void;
const SEEN = "bx-seen";

/** The arm the boot script gave this browser, null before the start or without one (never assigns one). */
export function bxArmNow(now: number = Date.now()): BxArm | null {
  if (now < Date.parse(BX_START)) return null;
  try {
    const v = localStorage.getItem(BX_KEY);
    return v === "on" || v === "hold" ? v : null;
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

/** Count the visit once (both arms). Called on every page by the layout's tracker. */
export function bxSeen(track: Track): BxArm | null {
  const arm = bxArmNow();
  if (!arm) return null;
  once(SEEN, () => track("bx", { k: `${arm}:seen` }));
  return arm;
}

/** A buy click: the visit's first buy, paid, sealed-paid and case click (OutboundLink / the site's buy-click hook). */
export function bxClick(track: Track, c: { paid: boolean; sealed: boolean; tier: string | undefined }): void {
  const arm = bxArmNow();
  if (!arm) return;
  try {
    if (!sessionStorage.getItem(SEEN)) return;
  } catch {
    return;
  }
  once(`${SEEN}-buy`, () => track("bx", { k: `${arm}:buy` }));
  if (c.paid) once(`${SEEN}-paid`, () => track("bx", { k: `${arm}:paid` }));
  if (c.paid && c.sealed) once(`${SEEN}-sealed`, () => track("bx", { k: `${arm}:sealed` }));
  if (c.tier === "case") once(`${SEEN}-case`, () => track("bx", { k: `${arm}:case` }));
}
