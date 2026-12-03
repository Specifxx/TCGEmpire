// The pop-up advertiser test's pure half (no imports, so tests can load it). See popup-ab.ts for the rules.
export const POPUP_SITE = "rift";
export const POPUP_ARM_KEY = "pop-arm";
export const POPUP_TEST = { start: Date.UTC(2026, 11, 3, 3, 0), end: Date.UTC(2026, 11, 10, 3, 0) };
export const MIN_TILES = 2;
export const MAX_TILES = 4;

export type PopupArm = "tcg" | "ebay";
export interface PopupTile {
  key: string;
  href: string;
  image: string;
  name: string;
  price: string;
  cents: number;
}

export const popupTestOn = (now = Date.now()) => now >= POPUP_TEST.start && now < POPUP_TEST.end;

/** The visitor's arm, 50/50 and sticky; "tcg" outside the window or when storage is refused. Never throws. */
export function popupArm(now = Date.now()): PopupArm {
  if (!popupTestOn(now)) return "tcg";
  try {
    const had = localStorage.getItem(POPUP_ARM_KEY);
    if (had === "tcg" || had === "ebay") return had;
    const arm: PopupArm = Math.random() < 0.5 ? "tcg" : "ebay";
    localStorage.setItem(POPUP_ARM_KEY, arm);
    return arm;
  } catch {
    return "tcg";
  }
}

