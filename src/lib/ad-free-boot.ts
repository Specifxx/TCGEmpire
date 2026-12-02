// Premium keeps the ads (owner, 2026-12-02). There is no ad-free state any
// more: no Premium benefit promises "no ads", and no code may hide, suppress
// or replace an ad row for a paying member. What remains here is the
// route-based pausing that applies to EVERY visitor, not to members: Auto ads
// are paused on the arcade (they break the games) and on a phone's list
// builders and set pages (they broke the flows), and the site's own
// placements render nothing on those routes either. The boot script, the
// cookie and the data-adfree attribute below are dead machinery kept only so
// the names still resolve: syncAdFree now always CLEARS the cookie and the
// attribute (a stale rc_adfree cookie from before the decision must not be
// honoured), and hinted() always returns false.
export const AD_FREE_COOKIE = "rc_adfree";
export const AD_FREE_COOKIE_MAX_AGE = 60 * 60 * 24 * 31;
export const AD_FREE_ATTR = "data-adfree";
// Stamped on <html> whenever ad requests are paused, for any reason; globals.css
// then hides any Google slot that has not filled (2026-10-16).
export const ADS_PAUSED_ATTR = "data-ads-paused";

// The arcade is ad-free for EVERY visitor, not just paid members (2026-10-02 for
// the site's own placements; 2026-10-16, owner: "get rid of all the ads on the
// games pages and Seraphine's Piano as it may ruin the experience"). The site's
// placements already render nothing there (FooterAds, AdSlot), but Auto ads came
// from the ungated loader, so on these routes ad requests are paused too: in the
// boot script for a page load, and by syncAdPause on every client navigation.
// Each prefix covers itself and everything under it, never a longer word
// ("/gamestop" is not a game).
export const AD_FREE_GAME_ROUTES = ["/games", "/riftle"] as const;

export function isAdFreeRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return AD_FREE_GAME_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`));
}

// ── Phones and tablets (2026-10-16, owner: "reduce the impact of ads on a
// mobile phone … especially on a homepage … you have to constantly be clicking
// to get rid of it and you can't really even set up a cart") ─────────────────
// Measured on the live site at 390px the same day: Auto ads put a 390px unit
// ABOVE the homepage hero (an unfilled one became a "Discover more" search
// box), three more of the same size down the page, and an ad-intent anchor bar
// ("Read Economics ✕") along the bottom edge, right over a card page's Buy bar;
// ad intents also turned words in the site's own copy ("card", "deck",
// "prices") into links that open a search-ad dialog when tapped. So, below
// the desktop rail's breakpoint (the layout a phone or tablet gets; Google's own
// overlay settings draw their desktop line at 1000px):
//   1. no ad intents anywhere: MOBILE_AD_INTENTS_SCRIPT adds Google's
//      documented `google-anno-skip` class to <body>, which keeps ad intent
//      links, anchors and chips off the page;
//   2. no Google ads at all on the two list builders, where people build a
//      cart: Best Basket and the deck builder (each with everything under it).
//      The six market homepages were on this list for a few hours; the owner
//      brought their ads back the same day ("bring back the ads on the home
//      page"), so a phone's homepage has Auto ads again, still without ad
//      intents.
// Desktop is unchanged, and so are the site's own labelled affiliate units.
//
// 2026-10-17 (owner: "on mobile phone, it's like almost unusable … the ads are
// like overloading it"), two more, phones only (DECISIONS.md, "Phones: no
// vignette on a tap, no ads in the set grids"):
//   3. no vignette ads on a tap: MOBILE_NO_VIGNETTE_SCRIPT marks the link a
//      visitor taps with Google's documented data-google-vignette="false"
//      before Google's own click handler sees it, so tapping a card or a store
//      no longer throws a full-screen ad first;
//   4. no Google ads on the set pages (/sets and everything under it), where
//      Auto ads put eight units into the Radiance card grid at 390px.
export const MOBILE_AD_QUERY = "(max-width: 1023px)";
export const MOBILE_AD_FREE_ROUTES = ["/tools/best-basket", "/deck", "/sets"] as const;
export const NO_VIGNETTE_ATTR = "data-google-vignette";
export const AD_INTENTS_SKIP_CLASS = "google-anno-skip";

const under = (pathname: string, r: string) => pathname === r || pathname.startsWith(`${r}/`);

export function isMobileAdFreeRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return MOBILE_AD_FREE_ROUTES.some((r) => under(pathname, r));
}

function isMobileViewport(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(MOBILE_AD_QUERY).matches;
}

const esc = (r: string) => r.replace(/\//g, "\\/");
const ROUTE_PATTERN = `^(?:${AD_FREE_GAME_ROUTES.map(esc).join("|")})(?:\\/|$)`;
const MOBILE_PATTERN = `^(?:${MOBILE_AD_FREE_ROUTES.map(esc).join("|")})(?:\\/|$)`;
export const HINT_PATTERN = `(?:^|;\\s*)${AD_FREE_COOKIE}=1(?:;|$)`;
const MOBILE_TEST = `!!window.matchMedia&&window.matchMedia("${MOBILE_AD_QUERY}").matches`;

// Inlined in <head> by the root layout, BEFORE <AdSenseLoader />. Pauses ad
// requests for everyone in the arcade, and on a phone on the list builders
// above. Any pause stamps data-ads-paused on <html> (globals.css hides a
// Google slot that will now never fill). The member hint is gone: `h` is
// always false, so data-adfree is never stamped and no placement is ever
// hidden for a paying member (owner, 2026-12-02: Premium sees all ads).
export const AD_FREE_BOOT_SCRIPT = `(function(){try{var h=false,l=window.location,g=!!l&&/${ROUTE_PATTERN}/.test(l.pathname),m=!!l&&/${MOBILE_PATTERN}/.test(l.pathname)&&${MOBILE_TEST};if(h||g||m){(window.adsbygoogle=window.adsbygoogle||[]).pauseAdRequests=1;document.documentElement.setAttribute("${ADS_PAUSED_ATTR}","1");}if(h){document.documentElement.setAttribute("${AD_FREE_ATTR}","1");}}catch(e){}})();`;

// Inlined as the FIRST child of <body> (the class must be on <body> to keep ad
// intent anchors away, and <body> does not exist yet when the <head> script
// runs). Still ahead of anything AdSense does: the loader needs a fresh
// cross-origin connection, and ad intents come from the second script it loads.
// Decided once per page load, like the pause; <body> carries
// suppressHydrationWarning for this one class.
//
// The observer is not belt-and-braces. When a first visit's hydration fails
// (the live #418/#423; it happens with Auto ads blocked too, so its cause is
// still open, DECISIONS.md 2026-10-16), React re-renders the root and resets
// <body>'s attributes to its props, which dropped the class in the
// measurement. The observer puts it back on that <body>, or on a new one.
export const MOBILE_AD_INTENTS_SCRIPT = `(function(){try{if(${MOBILE_TEST}){var c="${AD_INTENTS_SKIP_CLASS}",d=document,k=function(){var b=d.body;if(b&&!b.classList.contains(c))b.classList.add(c)};k();var O=window.MutationObserver;if(O){var o=new O(k);o.observe(d.documentElement,{childList:true});o.observe(d.body,{attributes:true,attributeFilter:["class"]})}}}catch(e){}})();`;

// Inlined in <head> right after AD_FREE_BOOT_SCRIPT, so its listeners are
// registered before the AdSense loader (async) and therefore before Google's.
// On a phone, the link under a tap, press or click gets
// data-google-vignette="false" (AdSense Help: "add data-google-vignette=false
// to a link's anchor tag to prevent that link from triggering vignettes") in
// the CAPTURE phase on window, which runs before any listener Google adds on
// the document or the link. Marked at the moment of the tap rather than by
// rewriting every link up front, so nothing differs from the server HTML when
// React hydrates. Decided once per page load; a link already carrying the
// attribute is left alone.
export const MOBILE_NO_VIGNETTE_SCRIPT = `(function(){try{if(${MOBILE_TEST}){var m=function(e){var t=e.target;if(t&&t.nodeType===3)t=t.parentElement;var a=t&&t.closest?t.closest("a"):null;if(a&&!a.hasAttribute("${NO_VIGNETTE_ATTR}"))a.setAttribute("${NO_VIGNETTE_ATTR}","false")};["pointerdown","touchstart","mousedown","click"].forEach(function(n){window.addEventListener(n,m,{capture:true,passive:true})})}}catch(e){}})();`;

type AdsWindow = { adsbygoogle?: unknown[] & { pauseAdRequests?: number } };

function hinted(): boolean {
  return false; // No ad-free state any more (owner, 2026-12-02): the cookie no longer pauses anything.
}

/**
 * Hold ad requests on an arcade route or on a phone's ad-free pages; release
 * them otherwise. The adFree parameter is ignored now: there is no member
 * whose ad requests should be held (owner, 2026-12-02: Premium sees all ads).
 * Browser only.
 */
export function syncAdPause(pathname: string | null | undefined, _adFree?: boolean): void {
  try {
    const w = window as unknown as AdsWindow;
    const ads = (w.adsbygoogle = w.adsbygoogle ?? []) as NonNullable<AdsWindow["adsbygoogle"]>;
    const mobile = isMobileAdFreeRoute(pathname) && isMobileViewport();
    const paused = isAdFreeRoute(pathname) || mobile;
    ads.pauseAdRequests = paused ? 1 : 0;
    const root = document.documentElement;
    if (root) {
      if (paused) root.setAttribute(ADS_PAUSED_ATTR, "1");
      else root.removeAttribute(ADS_PAUSED_ATTR);
    }
  } catch {
    /* no window or cookies blocked: the boot script's choice stands */
  }
}

// Called by PremiumProvider once /api/me has answered. Browser only.
// Never sets the ad-free cookie or attribute any more: Premium members see
// all ads (owner, 2026-12-02), so this always clears both, in case a stale
// rc_adfree cookie from before that decision is still on the browser.
export function syncAdFree(_adFree: boolean): void {
  try {
    document.cookie = `${AD_FREE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
    document.documentElement.removeAttribute(AD_FREE_ATTR);
  } catch {
    /* cookies blocked — nothing to clear */
  }
  syncAdPause(typeof window === "undefined" ? null : window.location.pathname);
}
