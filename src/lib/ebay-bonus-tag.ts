// THE EBAY PURCHASE BONUS, IN THE BROWSER (2026-12-22; rules in RiftCompare's src/lib/ebay-bonus.ts). THE SAME FILE lives in
// TCGEmpire (RiftCompare), CompareEmpire (DexCompare) and mtgcompare: keep them byte for byte alike.
//
// A signed-in entrant's giveaway page gets a random mark for the account ("gw" + eight characters) and keeps it here. While they stay
// signed in, every eBay link they open carries it in `customid`, the one field eBay reports back with a sale. Only eBay links are
// touched: never Amazon (its programme forbids rewarding a purchase), TCGplayer or a store. A signed-out visitor has no mark.

const KEY = "ce_gw_ebay";
const VALID = /^gw[a-z0-9]{8}$/;
const EVENTS = ["mousedown", "touchstart", "click", "auxclick", "contextmenu"];

/** Pure: `href` with `mark` added to its eBay `customid`; null when it isn't one of our eBay links or already has the mark. */
export function ebayMarkHref(href: string, mark: string): string | null {
  if (!VALID.test(mark) || !/^https:\/\/([a-z0-9-]+\.)*ebay\.[a-z.]{2,6}\//i.test(href)) return null;
  const m = /([?&]customid=)([^&#]+)/.exec(href);
  if (!m) return null;
  // An older mark (another account on this browser) is replaced, never added to.
  const bare = m[2].replace(/(^|[-_])gw[a-z0-9]{8}(?=[-_]|$)/g, "").replace(/[-_]+$/, "");
  const next = `${m[1]}${bare}-${mark}`;
  return next === m[0] ? null : href.replace(m[0], () => next);
}

/** Client: keep the account's mark until `until` (ISO), or forget it (null: signed out, not entered, or the bonus is off). */
export function rememberEbayMark(mark: string | null | undefined, until?: string): void {
  try {
    if (mark && VALID.test(mark) && until) localStorage.setItem(KEY, JSON.stringify({ m: mark, u: until }));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: links simply carry no mark */
  }
}

function currentMark(): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as { m?: string; u?: string } | null;
    return v && typeof v.m === "string" && VALID.test(v.m) && Date.parse(v.u ?? "") > Date.now() ? v.m : null;
  } catch {
    return null;
  }
}

let installed = false;

/** Client: call once per page load. `signedIn` is asked at each click, so a signed-out browser never marks a link. */
export function installEbayBonusTagger(signedIn: () => boolean): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const onPointer = (e: Event) => {
    const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!a) return;
    const mark = currentMark();
    if (!mark || !signedIn()) return;
    const next = ebayMarkHref(a.getAttribute("href") ?? "", mark);
    if (next) a.setAttribute("href", next);
  };
  for (const t of EVENTS) document.addEventListener(t, onPointer, { capture: true, passive: true });
}
