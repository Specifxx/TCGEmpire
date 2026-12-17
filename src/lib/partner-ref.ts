// PARTNER LINKS: ?via=<code> (2026-12-17, the partner programme; rules in RiftCompare's
// src/lib/partners/rules.ts, DECISIONS.md "Partner programme").
//
// THE SAME FILE lives in TCGEmpire (RiftCompare), CompareEmpire (DexCompare), mtgcompare,
// OpCompare and tcgcompare (TCG Prices); keep them byte for byte alike except SITE_KEY's caller.
//
// In the browser only, and nothing personal is stored:
//   • a landing with ?via=<code> remembers the code for 30 days (localStorage; the last partner wins);
//   • after the visitor's first real interaction (a tap, scroll or key) that page view is reported
//     once a day as a VISIT to riftcompare.com/api/partners/event;
//   • the first store, eBay, TCGplayer or Amazon link they open that day is reported as a SHOPPER,
//     and every affiliate link they open carries the partner's marker ("pt" + six letters) in its
//     sub-id, so what those visitors earn can be read on the networks' own reports.
// The server counts each visitor once per partner per day and only counts a shopper it saw arrive.

export const PARTNER_ENDPOINT = "https://riftcompare.com/api/partners/event";
const PARAM = "via";
const KEY = "ce_partner";
const SENT = "ce_partner_sent";
const DAYS = 30;
const SUB_PARAMS = ["customid", "sharedid", "subId1", "ascsubtag", "clickref"];
/** Hosts that are not shops: social, search, and our own sites. */
const NOT_A_SHOP = /(^|\.)(riftcompare\.com|dexcompare\.(io|app)|mtgcompare\.app|opcompare\.app|tcgprices\.app|instagram\.com|facebook\.com|x\.com|twitter\.com|discord\.(gg|com)|reddit\.com|youtube\.com|youtu\.be|tiktok\.com|t\.me|google\.[a-z.]+|apple\.com|github\.com|linkedin\.com|threads\.net|bsky\.app|stripe\.com|vercel\.app)$/i;

/** Pure: the partner code in a query string, or null. Same format as normalisePartnerCode. */
export function partnerCodeFrom(search: string): string | null {
  const v = new URLSearchParams(search).get(PARAM);
  if (!v) return null;
  const c = v.trim().toLowerCase();
  return /^[a-z][a-z0-9-]{2,19}$/.test(c) && !/--|-$/.test(c) ? c : null;
}

/** Pure: "pt" + the code's first six letters/digits. */
export const partnerMarkOf = (code: string) => `pt${code.replace(/[^a-z0-9]/g, "").slice(0, 6)}`;

/** Pure: is this link a shop link (another host that is not social/search/ours, or our /go and /out redirects)? */
export function isShopHref(href: string, here: string): boolean {
  if (/^\/(go|out)(\/|\?|$)/.test(href)) return true;
  let u: URL;
  try {
    u = new URL(href, here);
  } catch {
    return false;
  }
  if (!/^https?:$/.test(u.protocol)) return false;
  if (u.host === new URL(here).host) return /^\/(go|out)(\/|\?|$)/.test(u.pathname);
  return !NOT_A_SHOP.test(u.host);
}

/** Pure: `href` with `mark` added to each affiliate sub-id it carries; null when it carries none or has it already. */
export function markHref(href: string, mark: string): string | null {
  let changed = false;
  const out = href.replace(new RegExp(`([?&](?:${SUB_PARAMS.join("|")})=)([^&#]*)`, "g"), (whole, key: string, value: string) => {
    let v = value;
    try {
      v = decodeURIComponent(value);
    } catch {
      /* keep it raw */
    }
    if (new RegExp(`(^|[-_])${mark}([-_]|$)`).test(v.toLowerCase())) return whole;
    changed = true;
    const base = v.slice(0, 60 - mark.length - 1).replace(/-+$/, "");
    return `${key}${encodeURIComponent(base ? `${base}-${mark}` : mark)}`;
  });
  return changed ? out : null;
}

interface Stored {
  c: string;
  t: number;
}

function readStored(now = Date.now()): Stored | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Stored | null;
    if (!s || typeof s.c !== "string" || typeof s.t !== "number" || now - s.t > DAYS * 86_400_000) return null;
    return s;
  } catch {
    return null;
  }
}

const today = () => new Date().toISOString().slice(0, 10);

function sentToday(kind: string, code: string): boolean {
  try {
    return localStorage.getItem(`${SENT}_${kind}`) === `${today()}:${code}`;
  } catch {
    return true;
  }
}

function markSent(kind: string, code: string) {
  try {
    localStorage.setItem(`${SENT}_${kind}`, `${today()}:${code}`);
  } catch {
    /* storage blocked */
  }
}

function send(site: string, code: string, kind: "visit" | "shopper" | "both", referrer?: string) {
  if (sentToday(kind === "both" ? "shopper" : kind, code)) return;
  if (kind !== "shopper") markSent("visit", code);
  if (kind !== "visit") markSent("shopper", code);
  const body = JSON.stringify({ code, site, kind, referrer: referrer || undefined });
  try {
    // text/plain keeps it a "simple" cross-origin request (no preflight); the server reads JSON from it.
    void fetch(PARTNER_ENDPOINT, { method: "POST", body, keepalive: true, mode: "cors", credentials: "omit", headers: { "Content-Type": "text/plain" } }).catch(() => null);
  } catch {
    /* never breaks the page */
  }
}

let installed = false;

/** Client: call once per page load (it installs once). `site` is this site's key: rift | dex | mtg | op | tcgprices. */
export function installPartnerRef(site: string): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const landed = partnerCodeFrom(window.location.search);
  if (landed) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ c: landed, t: Date.now() } satisfies Stored));
    } catch {
      /* storage blocked: nothing to remember */
    }
  }
  const stored = readStored();
  const code = landed ?? stored?.c;
  if (!code) return;
  const mark = partnerMarkOf(code);
  if (landed) {
    const referrer = document.referrer;
    const onFirst = () => {
      for (const t of ["pointerdown", "scroll", "keydown", "touchstart"]) window.removeEventListener(t, onFirst, true);
      send(site, code, "visit", referrer);
    };
    for (const t of ["pointerdown", "scroll", "keydown", "touchstart"]) window.addEventListener(t, onFirst, { capture: true, passive: true });
  }
  const onPointer = (e: Event) => {
    const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!a) return;
    const raw = a.getAttribute("href") ?? "";
    if (!isShopHref(raw, window.location.href)) return;
    const next = markHref(raw, mark);
    if (next) a.setAttribute("href", next);
    // On the landing page itself the visit and the shopper go together, so the shopper never races its visit.
    if (e.type !== "mousedown" && e.type !== "touchstart") send(site, code, landed ? "both" : "shopper", landed ? document.referrer : undefined);
  };
  for (const t of ["mousedown", "touchstart", "click", "auxclick", "contextmenu"]) document.addEventListener(t, onPointer, { capture: true, passive: true });
}
