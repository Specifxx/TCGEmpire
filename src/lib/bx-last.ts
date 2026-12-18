// Boxes and cases programme, W4 step 2 (plan 2026-12-18, Bill's idea: "last viewed"): the browser remembers the last sealed
// products the visitor opened, and on a later visit the home page and the sealed lists show ONE inline card above the grid:
// "Still looking at <product>?" linking its own page. The SAME FILE in every card repo; pure browser code, no React.
//
// - localStorage `bx-last`: at most 5 entries {slug, n, href, img, t}, newest first; nothing leaves the browser, no cookie.
// - From PERSONAL_FROM (2 Jan 2027) only, and only for the programme's "on" arm (the card is `bx-only` too).
// - "Later visit": the newest entry is at least RETURN_AFTER_MS old, so a visitor never sees it for what they just opened.
// - No price is claimed: a stored price may be a week old, so the card names the product and links to today's prices.
export const BX_LAST_KEY = "bx-last";
export const BX_LAST_MAX = 5;
export const PERSONAL_FROM = "2027-01-02T00:00:00Z";
export const RETURN_AFTER_MS = 30 * 60 * 1000;

export interface LastSeen {
  slug: string;
  n: string;
  href: string;
  img?: string | null;
  t: number;
}

const ok = (x: unknown): x is LastSeen => {
  const e = x as LastSeen;
  return !!e && typeof e.slug === "string" && typeof e.n === "string" && typeof e.href === "string" && e.href.startsWith("/") && !e.href.startsWith("//") && typeof e.t === "number" && (e.img == null || (typeof e.img === "string" && e.img.startsWith("https://")));
};

/** The stored list, newest first, malformed entries dropped. Pure on its input. */
export function parseLast(raw: string | null): LastSeen[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    return Array.isArray(v) ? v.filter(ok).slice(0, BX_LAST_MAX) : [];
  } catch {
    return [];
  }
}

/** The list after opening `item`: it moves to the front, at most BX_LAST_MAX. Pure. */
export function withSeen(list: readonly LastSeen[], item: LastSeen): LastSeen[] {
  return [item, ...list.filter((e) => e.slug !== item.slug)].slice(0, BX_LAST_MAX);
}

/** The entry the return card shows now, or null (before 2 Jan, nothing stored, or opened too recently). Pure. */
export function returnPick(list: readonly LastSeen[], now: number): LastSeen | null {
  if (now < Date.parse(PERSONAL_FROM)) return null;
  const top = list[0];
  return top && now - top.t >= RETURN_AFTER_MS ? top : null;
}

export function rememberSealed(item: Omit<LastSeen, "t">, now: number = Date.now()): void {
  try {
    const e: LastSeen = { ...item, img: item.img && item.img.startsWith("https://") ? item.img : null, t: now };
    if (!ok(e)) return;
    const list = withSeen(parseLast(localStorage.getItem(BX_LAST_KEY)), e);
    localStorage.setItem(BX_LAST_KEY, JSON.stringify(list));
  } catch {
    /* private mode, full storage: never in the page's way */
  }
}

/** Inline, before the card's slot: marks <html data-bxl="1"> before paint when a card will show, so CSS reserves its height. */
export const BX_LAST_BOOT = `(function(){try{var n=Date.now();if(n<${Date.parse(PERSONAL_FROM)})return;var l=JSON.parse(localStorage.getItem("${BX_LAST_KEY}")||"[]");if(l&&l[0]&&typeof l[0].href==="string"&&l[0].href.charAt(0)==="/"&&l[0].href.charAt(1)!=="/"&&n-l[0].t>=${RETURN_AFTER_MS})document.documentElement.setAttribute("data-bxl","1");}catch(e){}})();`;
