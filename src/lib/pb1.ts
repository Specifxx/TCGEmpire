// pb1 on RiftCompare: the deals bubble against the pop-up on phones (lib/deals-bubble.ts has the rules and why). RiftCompare has
// no test kit (lib/xp.ts lives on Dex, MTG and TCG Prices), so this is its twin, the way lib/tcg-glow.ts is tg1's:
//   coin   localStorage `pb1-arm` = popup | bubble, 50/50, dealt only to a phone the takeover's holdout did not take, in the dates;
//   event  `rift_pb1` k = "<arm>:<stage>": seen (the visit reached its 2nd page on a phone: the first page either format may use),
//          first (a browser's first exposure), deep (a 3rd page in a seen visit), then the seen visit's first buy, paid and TCGplayer
//          click, and back (came back on a later day within 14 days of `first`). Read by lib/earnings/experiments.ts (rc-pb1).
// Buy clicks reach it from OutboundLink and from the pop-up's and bubble's own tiles (plain tagged links).
import { trackEvent } from "./analytics";
import { PB1, pb1Live, type Pb1Arm } from "./deals-bubble";

export const PB1_KEY = "pb1-arm";
const FIRST_KEY = "pb1-first"; // localStorage: first exposure day (YYYY-MM-DD), then "|1" once `back` was sent
const BACK_DAYS = 14;

/** One draw. Pure. */
export function drawPb1(r: number): Pb1Arm {
  return r < 0.5 ? "popup" : "bubble";
}

/** This browser's arm, dealt on first call in the dates (only call it for an eligible phone). */
export function pb1Arm(now: number = Date.now(), rand: () => number = Math.random): Pb1Arm | null {
  if (!pb1Live(now)) return null;
  try {
    const kept = localStorage.getItem(PB1_KEY);
    if (kept === "popup" || kept === "bubble") return kept;
    const arm = drawPb1(rand());
    localStorage.setItem(PB1_KEY, arm);
    return arm;
  } catch {
    return null;
  }
}

/** The kept arm, without dealing one ("" outside the dates or for a browser never dealt). */
export function pb1ArmNow(now: number = Date.now()): string {
  if (!pb1Live(now)) return "";
  try {
    const v = localStorage.getItem(PB1_KEY);
    return v === "popup" || v === "bubble" ? v : "";
  } catch {
    return "";
  }
}

function once(key: string): boolean {
  try {
    if (sessionStorage.getItem(key)) return false;
    sessionStorage.setItem(key, "1");
    return true;
  } catch {
    return false;
  }
}

export const dayOf = (now: number) => new Date(now).toISOString().slice(0, 10);

/** A page of an eligible phone visit: from the 2nd page `seen` (once a visit), from the 3rd `deep`. */
export function pb1Page(view: number, now: number = Date.now()): void {
  const arm = pb1ArmNow(now);
  if (!arm || view < 2) return;
  if (once("pb1-seen")) {
    trackEvent("rift_pb1", { k: `${arm}:seen` });
    try {
      if (!localStorage.getItem(FIRST_KEY)) {
        localStorage.setItem(FIRST_KEY, dayOf(now));
        trackEvent("rift_pb1", { k: `${arm}:first` });
      }
    } catch {
      /* no storage: no first, no back */
    }
  }
  if (view >= 3 && once("pb1-deep")) trackEvent("rift_pb1", { k: `${arm}:deep` });
}

/** A buy click: the seen visit's first buy, paid and TCGplayer click. */
export function pb1Click(paid: boolean, tcg: boolean): void {
  const arm = pb1ArmNow();
  if (!arm) return;
  try {
    if (!sessionStorage.getItem("pb1-seen")) return;
  } catch {
    return;
  }
  for (const kind of ["buy", ...(paid ? ["paid"] : []), ...(tcg ? ["tcg"] : [])]) {
    if (once(`pb1-${kind}`)) trackEvent("rift_pb1", { k: `${arm}:${kind}` });
  }
}

/** Whether a return on `today` counts as `back` for an exposure kept as `kept`. Pure. */
export function backDue(kept: string | null, today: string): boolean {
  if (!kept) return false;
  const [day, done] = kept.split("|");
  if (done || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day >= today) return false;
  return (Date.parse(today) - Date.parse(day)) / 864e5 <= BACK_DAYS;
}

/** Every page load: a browser exposed on an earlier day is back (counted after the test ends too; the coin stays). */
export function pb1Return(now: number = Date.now()): void {
  try {
    const kept = localStorage.getItem(FIRST_KEY);
    if (!backDue(kept, dayOf(now))) return;
    const arm = localStorage.getItem(PB1_KEY);
    localStorage.setItem(FIRST_KEY, `${kept}|1`);
    if (arm === "popup" || arm === "bubble") trackEvent("rift_pb1", { k: `${arm}:back` });
  } catch {
    /* no storage */
  }
}

export { PB1 };
