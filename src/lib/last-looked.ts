// LAST LOOKED AT (owner, 2027-01-01, on the "Suggested for you" pop-up's 8 clicks in 1,349 showings: "Find a better way to show these ads
// then that you think will actually get clicks"). The same file on RiftCompare, DexCompare and MTG Compare; the bar is
// components/LastLooked.tsx (shared too), each site's own products are components/LastLookedBar.tsx.
//
//   • What: one slim bar at the foot of the screen with the ONE product this visitor just opened: its photo, its name, and its own eBay
//     and TCGplayer price, each a button straight to that listing. Never another product, never a guess at what they might like.
//     In three days half of all paid clicks came from listings of the product being looked at; suggestions of other products got none.
//   • When: after they close a quick view, or leave a product page, without having clicked through to a shop. Nothing opened, nothing
//     shown. It changes to the newest product opened, and goes once they click a shop, or after MAX_AGE_MS.
//   • Never: on a product page (its own rows are there), over a dialog or another prompt, while typing, on one of the page's own buy
//     buttons, for Premium (NoPopupsForPremium), on the pages in NEVER below. Never Amazon.
//   • ✕ closes it until another product is opened; closing it twice ends it for the visit. No timer, no lock, no backdrop.
//   • An eBay price is a held listing's own (never an estimate); without one the button is a search and says no price. TCGplayer stays US$.
//     With no price from either shop there is no bar.
//   • Drawn in the browser only: no server HTML, no layout shift, nothing a crawler sees. Labelled Ad, every link rel sponsored.
// What was opened stays in this tab (sessionStorage) and is never sent anywhere. Pure apart from the small storage helpers.

export const LOOKED = {
  /** On every event, so a later change of settings reads apart. */
  VERSION: "l1",
  MAX_AGE_MS: 3 * 3600_000,
  /** ✕ this many times and it stays away for the visit. */
  CLOSES: 2,
} as const;

export type LookedShop = "ebay" | "tcgplayer";

export interface LookedLink {
  /** Our tagged link. */
  href: string;
  /** Already formatted, in the seller's own currency; null: the link is a search. */
  price: string | null;
}

export interface LookedItem {
  /** The product's slug or id on this site. */
  key: string;
  name: string;
  image: string;
  /** Its own page here. */
  page: string;
  ebay: LookedLink | null;
  tcgplayer: LookedLink | null;
  /** Why it is worth another look ("15% under shops"); absent: "Last viewed". */
  note?: string;
  kind?: "single" | "sealed";
}

interface Kept extends LookedItem {
  at: number;
}

/** Worth a bar: a photo, a name, and a real price from at least one of the two shops. Pure. */
export function worthABar(i: LookedItem | null | undefined): i is LookedItem {
  return !!i && !!i.key && !!i.name && !!i.image && !!(i.ebay?.price || i.tcgplayer?.price);
}

/** The buttons, TCGplayer first (owner, 2027-01-02). Pure. */
export function lookedLinks(i: LookedItem): (LookedLink & { shop: LookedShop })[] {
  const out: (LookedLink & { shop: LookedShop })[] = [];
  if (i.tcgplayer?.href) out.push({ ...i.tcgplayer, shop: "tcgplayer" });
  if (i.ebay?.href) out.push({ ...i.ebay, shop: "ebay" });
  return out;
}

/** Still the product to show. Pure. */
export function stillLooked(s: { at: number; now: number; closes: number }): boolean {
  return s.closes < LOOKED.CLOSES && s.now >= s.at && s.now - s.at < LOOKED.MAX_AGE_MS;
}

/** Product pages (their own rows do this job) and pages where no ad belongs: paying us, accounts, the cart, writing to us, admin. */
const PRODUCT = /^\/(?:[a-z]{2}\/p|card|sealed|card-prices\/[^/]+|pokemon\/sealed)\/[^/]+\/?$/;
const NEVER =
  /^\/(?:[a-z]{2}\/)?(?:premium|pricing|account|login|sign-?in|signup|auth|cart|basket|checkout|advertise|list-your-store|contact|feedback|report|watches|watching|collection|portfolio|vault|profile|dashboard|giveaway|admin|embed|go|out|api|alerts?\/action)(?:\/|$)/;
export function lookedPathAllowed(path: string): boolean {
  const p = (path || "/").split("?")[0];
  return !PRODUCT.test(p) && !NEVER.test(p);
}

/** How far (px) the bar rises from `rest` to clear whatever is fixed at the foot of a screen `vh` high, its top at `top`. Pure. */
export function liftOver(vh: number, top: number | null, rest: number): number {
  if (top == null || top >= vh) return 0;
  const need = vh - top + 8 - rest;
  return need > 0 ? Math.min(Math.round(need), Math.round(vh * 0.5)) : 0;
}

const ITEM_KEY = "llk-item"; // sessionStorage: the product last opened
const CLOSES_KEY = "llk-closes"; // sessionStorage: ✕ presses this visit
export const LOOKED_EVENT = "lastlooked";

function read(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, v: string | null): void {
  try {
    if (v === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, v);
    window.dispatchEvent(new Event(LOOKED_EVENT));
  } catch {
    /* storage refused: no bar */
  }
}

/** The product to show, or null. */
export function readLooked(now = Date.now()): LookedItem | null {
  try {
    const k = JSON.parse(read(ITEM_KEY) ?? "null") as Kept | null;
    return k && stillLooked({ at: k.at, now, closes: Number(read(CLOSES_KEY)) || 0 }) && worthABar(k) ? k : null;
  } catch {
    return null;
  }
}
/** A product was opened. One with no price anywhere takes the last one's place too: the bar never shows an older product as the newest. */
export function noteLooked(i: LookedItem, now = Date.now()): void {
  write(ITEM_KEY, worthABar(i) ? JSON.stringify({ ...i, at: now }) : null);
}
/** They clicked through to a shop: it has done its job. */
export const dropLooked = () => write(ITEM_KEY, null);
export function closeLooked(): void {
  const n = (Number(read(CLOSES_KEY)) || 0) + 1;
  write(CLOSES_KEY, String(n));
  dropLooked();
}
