// tg1, the TCGplayer row glow A/B: the browser side. The rules and dates are in lib/tcg-glow-boot.ts.
import { trackEvent } from "./analytics";
import { OUT_TCGPLAYER_PATH } from "./affiliate";
import { TG1_END, TG1_KEY, TG1_START, TG1_SURFACES } from "./tcg-glow-boot";

/** The arm the boot script gave this browser, "" outside the dates or before it ran (never assigns one). */
export function tg1ArmNow(now: number = Date.now()): string {
  if (now < Date.parse(TG1_START) || now >= Date.parse(TG1_END)) return "";
  try {
    const v = localStorage.getItem(TG1_KEY);
    return v === "off" || v === "glow" ? v : "";
  } catch {
    return "";
  }
}

/** A TCGplayer link: our /out/tcgplayer redirect, tcgplayer.com or its Impact host (partner.tcgplayer.com). Pure. */
export function isTcgHref(href: string | null | undefined): boolean {
  if (!href) return false;
  try {
    const u = new URL(href, "https://riftcompare.com");
    return u.pathname === OUT_TCGPLAYER_PATH || /(?:^|\.)tcgplayer\.com$/i.test(u.hostname);
  } catch {
    return false;
  }
}

/** Is this link a TCGplayer row of a price list (the glow's target)? Pure. */
export function isTg1Row(href: string | null | undefined, surface: string | undefined): boolean {
  return !!surface && TG1_SURFACES.has(surface) && isTcgHref(href);
}

/** Once a visit: a price list with a TCGplayer row was drawn. */
export function tg1Seen(): void {
  const arm = tg1ArmNow();
  if (!arm) return;
  try {
    if (sessionStorage.getItem("tg1-seen")) return;
    sessionStorage.setItem("tg1-seen", "1");
  } catch {
    return;
  }
  trackEvent("rift_tg1", { k: `${arm}:seen` });
}

/** A buy click: the visit's first click ("buy"), first paid one ("paid") and first TCGplayer one ("tcg"), on a visit counted as seen. */
export function tg1Click(paid: boolean, tcg: boolean): void {
  const arm = tg1ArmNow();
  if (!arm) return;
  try {
    if (!sessionStorage.getItem("tg1-seen")) return;
    const kinds = ["buy", ...(paid ? ["paid"] : []), ...(tcg ? ["tcg"] : [])];
    for (const kind of kinds) {
      if (sessionStorage.getItem(`tg1-${kind}`)) continue;
      sessionStorage.setItem(`tg1-${kind}`, "1");
      trackEvent("rift_tg1", { k: `${arm}:${kind}` });
    }
  } catch {
    return;
  }
}
