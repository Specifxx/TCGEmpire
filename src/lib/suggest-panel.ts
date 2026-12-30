// SUGGESTED FOR YOU (owner, 2026-12-27: "maybe the pop-up ads are actually a good thing. It's just that … we probably shouldn't put a
// timer on that, and we should make it more friendly, like … suggested products for you … something that like people can minimize off
// to the side on like a mobile phone or like on PC as well"; 2026-12-28: "let's bring back the pop-up ads for non-premium users … some
// eBay pop-up ads and some TCG Player pop-up ads … they should be lighter … also look much nicer"). The same file on RiftCompare,
// DexCompare, MTG Compare and TCG Prices; the panel is components/SuggestPanel.tsx (shared too), each site's tiles are its own
// components/SuggestedForYou.tsx.
//
//   • Who: every visitor who is not a Premium member, in every market. Test sg1 (half saw nothing) was closed by the owner on
//     2026-12-28, before its first day: there is no coin and no control any more. The `suggest` events below still count its use.
//   • What: a small card of products picked for this visitor (the sets and kinds of product they opened here, then what is popular;
//     never the product whose page they are on, so it adds a choice instead of taking a click off that page's own price list).
//     TCGplayer (always US$) and eBay (the visitor's own eBay) take turns, never the same product twice (mixStores). Never Amazon.
//   • When: it opens itself ONCE a visit, from the visit's SECOND page. Never on the landing page, never while typing, never over
//     another dialog or prompt, never for Premium, never on the pages in deals-bubble.ts NEVER. If another prompt already had the
//     visit (lib/prompt-slot.ts) it starts minimised.
//   • Never on a buy button of the page's own, at any width: it waits as a tab until none is near, a card that opened itself becomes
//     the tab as soon as one scrolls under it, and the tab hides while it would lie on one.
//   • No timer and no lock: ✕ and "minimise" work at once. No backdrop, no scroll lock, no focus taken: the page stays usable.
//   • Minimised it is a small tab on the right edge, phone and desktop. A visitor who minimised it keeps it minimised on later pages
//     and later visits until they open it. On a phone, scrolling a screen past it minimises it too. ✕ removes it for the visit,
//     "Don't show again" for good.
//   • Drawn in the browser only: no server HTML, no layout shift, nothing a crawler sees. Labelled Ad, every link rel sponsored.
//
// `?sfy=1` on any page shows it in that tab (for checking). Pure apart from the small storage helpers.

export const SUGGEST = {
  /** On every event, so a later change of settings reads apart. */
  VERSION: "s2",
  /** The visit's page it may first show on (1 = landing). */
  FROM_VIEW: 2,
  /** Wait after a page draws before it comes in. */
  APPEAR_MS: 1500,
  MAX: 10,
  /** Fewer products than this and nothing shows. */
  MIN: 3,
  PHONE_MAX_W: 767,
  /** From this width the card sits beside the page, not over it. */
  CLEAR_W: 1840,
  /** It opens only with no buy button this many px below the screen either. */
  CLEAR_BELOW: 240,
} as const;

export type SuggestStore = "tcgplayer" | "ebay";

/**
 * One list from both shops, taking turns from the start (eBay first since 2026-12-30), each shop's own order kept, no product twice; when one
 * runs out the other goes on. Pure.
 */
export function mixStores<T extends { key: string }>(tcg: readonly T[], ebay: readonly T[]): (T & { store: SuggestStore })[] {
  const out: (T & { store: SuggestStore })[] = [];
  const taken = new Set<string>();
  const left = { tcgplayer: [...tcg], ebay: [...ebay] };
  const next = (store: SuggestStore): boolean => {
    let t = left[store].shift();
    while (t && taken.has(t.key)) t = left[store].shift();
    if (!t) return false;
    taken.add(t.key);
    out.push({ ...t, store });
    return true;
  };
  for (let more = true; more; ) {
    const a = next("ebay");
    const b = next("tcgplayer");
    more = a || b;
  }
  return out;
}

export type SuggestMode = "off" | "tab" | "card";

/** How it starts on a page. Pure. */
export function startMode(s: { view: number; off: boolean; minimised: boolean; openedThisVisit: boolean }): SuggestMode {
  if (s.off || s.view < SUGGEST.FROM_VIEW) return "off";
  return s.minimised || s.openedThisVisit ? "tab" : "card";
}

/** The product a page is about, by its last path part: never suggested on its own page. Pure. */
export function withoutThisPage<T extends { slug: string }>(items: readonly T[], path: string): T[] {
  const last = (path || "/").split("?")[0].split("/").filter(Boolean).pop() ?? "";
  return items.filter((i) => i.slug !== last);
}

/** The product, card and set slugs in a page's address ("/us/p/<product>", "/sets/<set>", "/card-prices/<set>/<card>"), or none. Pure. */
export function slugsOf(path: string): string[] {
  const m = /^\/(?:[a-z]{2}\/)?(?:p|card|sealed|sets|card-prices)\/([a-z0-9-]{2,160})(?:\/([a-z0-9-]{2,160}))?\/?$/.exec((path || "/").split("?")[0]);
  return m ? [m[2], m[1]].filter((x): x is string => !!x) : [];
}

/** What was opened, newest first, no repeats, twelve at most. Pure. */
export function addSeen(seen: readonly string[], path: string): string[] {
  return [...new Set([...slugsOf(path), ...seen])].slice(0, 12);
}

/** First words that name a kind of product, not a set. */
const GENERIC = new Set(["commander", "universes", "assorted", "secret", "magic", "pokemon", "pokmon", "riftbound", "japanese", "booster"]);
/** Two slugs open with the same set name ("foundations-play-booster-box", "foundations-bundle"). Pure. */
export function sameSet(a: string, b: string): boolean {
  const x = a.split("-");
  const y = b.split("-");
  let n = 0;
  while (n < x.length && n < y.length && x[n] === y[n]) n++;
  return n >= 2 || (n === 1 && x[0].length >= 7 && !GENERIC.has(x[0]));
}

export interface Suggestable {
  slug: string;
  /** The product's set as the site writes it in an address: a slug, or a short code that stands in card addresses ("ogn"). */
  set?: string | null;
}

/**
 * Products of the sets this visitor opened come first, the most recently opened set first; then the site's own order (most popular).
 * `personal` is true only when at least one product earned its place that way: the panel says "Like what you viewed" only then.
 * Pure.
 */
export function suggestOrder<T extends Suggestable>(pool: readonly T[], seen: readonly string[]): { items: T[]; personal: boolean } {
  const rank = (t: T) => {
    const i = seen.findIndex((s) => s === t.slug || (!!t.set && (s === t.set || s.split("-").includes(t.set))) || sameSet(s, t.slug));
    return i < 0 ? seen.length : i;
  };
  const ranked = pool.map((t, i) => ({ t, i, r: rank(t) })).sort((a, b) => a.r - b.r || a.i - b.i);
  return { items: ranked.map((x) => x.t), personal: ranked.some((x) => x.r < seen.length) };
}

const OFF_KEY = "sfy-off"; // localStorage: "Don't show again" (the date)
const MIN_KEY = "sfy-min"; // localStorage: minimised by the visitor
const VISIT_OFF_KEY = "sfy-visit-off"; // sessionStorage: ✕ this visit
const OPENED_KEY = "sfy-opened"; // sessionStorage: it opened itself once this visit
const VIEWS_KEY = "sfy-views"; // sessionStorage: pages this visit
const PREVIEW_KEY = "sfy-preview"; // sessionStorage: ?sfy=1
const SEEN_KEY = "sfy-seen"; // localStorage: the slugs this browser opened here; never sent anywhere

type Which = "local" | "session";
function get(where: Which, key: string): string | null {
  try {
    return (where === "local" ? localStorage : sessionStorage).getItem(key);
  } catch {
    return null;
  }
}
function put(where: Which, key: string, value: string | null): void {
  try {
    const s = where === "local" ? localStorage : sessionStorage;
    if (value === null) s.removeItem(key);
    else s.setItem(key, value);
  } catch {
    /* storage refused: it is remembered for this page only */
  }
}

export function readStart(view: number): SuggestMode {
  return startMode({
    view,
    off: !!get("local", OFF_KEY) || !!get("session", VISIT_OFF_KEY),
    minimised: !!get("local", MIN_KEY),
    openedThisVisit: !!get("session", OPENED_KEY),
  });
}
export const noteOpened = () => put("session", OPENED_KEY, "1");
export const noteMinimised = (on: boolean) => put("local", MIN_KEY, on ? "1" : null);
export function noteOff(forGood: boolean): void {
  if (forGood) put("local", OFF_KEY, new Date().toISOString().slice(0, 10));
  else put("session", VISIT_OFF_KEY, "1");
}

/** Counts this page in the visit; returns its number (1 = landing). Without storage every page is the landing: it never shows. */
export function countSuggestView(): number {
  const n = (Number(get("session", VIEWS_KEY)) || 0) + 1;
  put("session", VIEWS_KEY, String(n));
  return Number(get("session", VIEWS_KEY)) || 1;
}

/** `?sfy=1` was opened in this tab. */
export function suggestPreview(): boolean {
  if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("sfy") === "1") put("session", PREVIEW_KEY, "1");
  return get("session", PREVIEW_KEY) === "1";
}

export function readSeen(): string[] {
  try {
    const v: unknown = JSON.parse(get("local", SEEN_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 12) : [];
  } catch {
    return [];
  }
}
/** Notes this page and returns what was opened, newest first. */
export function noteSeen(path: string): string[] {
  const seen = addSeen(readSeen(), path);
  put("local", SEEN_KEY, JSON.stringify(seen));
  return seen;
}
