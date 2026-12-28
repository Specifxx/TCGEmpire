// sg1 on RiftCompare: the "Suggested for you" panel against nothing, phones and desktop (lib/suggest-panel.ts has the rules and why).
// RiftCompare has no test kit (lib/xp.ts lives on Dex, MTG and TCG Prices), so this is its twin, as lib/db1.ts was db1's:
//   coin   localStorage `sg1p-arm` (a phone, under 768px) or `sg1d-arm` (a desktop) = hold | suggest, 50/50, dealt in the dates;
//   event  `rift_sg1p` / `rift_sg1d`, k = "<arm>:<stage>": seen (the visit reached its 2nd page on an allowed path, both arms), first
//          (a browser's first exposure), deep (a 3rd page in a seen visit), then the seen visit's first buy, paid and TCGplayer click,
//          and back (came back on a later day within 14 days of `first`). Read by lib/earnings/experiments.ts (rc-sg1p, rc-sg1d).
// Buy clicks reach it from OutboundLink and from the panel's own tiles (plain tagged links).
import { trackEvent } from "./analytics";
import { SG1, sg1Live, type Sg1Arm } from "./suggest-panel";

const BACK_DAYS = 14;
const armKey = (id: string) => `${id}-arm`;
const firstKey = (id: string) => `${id}-first`; // first exposure day (YYYY-MM-DD), then "|1" once `back` was sent
const IDS = [SG1.phone, SG1.desk];
const isArm = (v: string | null): v is Sg1Arm => v === "hold" || v === "suggest";

/** One draw. Pure. */
export function drawSg1(r: number): Sg1Arm {
  return r < 0.5 ? "hold" : "suggest";
}

/** This browser's arm for test `id` (sg1p or sg1d), dealt on first call in the dates (only call it for an eligible browser). */
export function sg1Arm(id: string, now: number = Date.now(), rand: () => number = Math.random): Sg1Arm | null {
  if (!sg1Live(now)) return null;
  try {
    const kept = localStorage.getItem(armKey(id));
    if (isArm(kept)) return kept;
    const arm = drawSg1(rand());
    localStorage.setItem(armKey(id), arm);
    return arm;
  } catch {
    return null;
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

/** The test this visit was exposed to (the first page that counted), or "". */
function seenId(): string {
  try {
    return sessionStorage.getItem("sg1-seen") ?? "";
  } catch {
    return "";
  }
}

/** A page of an eligible visit to test `id` with arm `arm`: from the 2nd page `seen` (once a visit), from the 3rd `deep`. */
export function sg1Page(id: string, arm: string, view: number, now: number = Date.now()): void {
  if (!sg1Live(now) || view < 2 || !isArm(arm)) return;
  const seen = seenId();
  if (seen && seen !== id) return; // the window was resized across 768px mid-visit: the visit stays with its first test
  if (!seen) {
    try {
      sessionStorage.setItem("sg1-seen", id);
    } catch {
      return;
    }
    trackEvent(`rift_${id}`, { k: `${arm}:seen` });
    try {
      if (!localStorage.getItem(firstKey(id))) {
        localStorage.setItem(firstKey(id), dayOf(now));
        trackEvent(`rift_${id}`, { k: `${arm}:first` });
      }
    } catch {
      /* no storage: no first, no back */
    }
  }
  if (view >= 3 && once("sg1-deep")) trackEvent(`rift_${id}`, { k: `${arm}:deep` });
}

/** A buy click: the seen visit's first buy, paid and TCGplayer click. */
export function sg1Click(paid: boolean, tcg: boolean): void {
  const id = seenId();
  if (!id) return;
  let arm: string | null = null;
  try {
    arm = localStorage.getItem(armKey(id));
  } catch {
    return;
  }
  if (!isArm(arm)) return;
  for (const kind of ["buy", ...(paid ? ["paid"] : []), ...(tcg ? ["tcg"] : [])]) {
    if (once(`sg1-${kind}`)) trackEvent(`rift_${id}`, { k: `${arm}:${kind}` });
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
export function sg1Return(now: number = Date.now()): void {
  for (const id of IDS) {
    try {
      const kept = localStorage.getItem(firstKey(id));
      if (!backDue(kept, dayOf(now))) continue;
      const arm = localStorage.getItem(armKey(id));
      localStorage.setItem(firstKey(id), `${kept}|1`);
      if (isArm(arm)) trackEvent(`rift_${id}`, { k: `${arm}:back` });
    } catch {
      /* no storage */
    }
  }
}
