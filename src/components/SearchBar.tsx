"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cardHref } from "@/lib/card-url";
import { cardDisplayName } from "@/lib/card-name";
import { trackEvent } from "@/lib/analytics";
import { sendCardView, type CardViewKind } from "@/lib/card-views";
import { useQuickView } from "./QuickView";
import { bxArmNow } from "@/lib/bx";
import { useSealedQuickView } from "./SealedQuickView";
import type { SealedGroup } from "@/lib/sealed-import";
import { formatMoney } from "@/lib/format";
import { useCountry } from "./CountryProvider";
import type { CardTileData } from "./CardTile";
import { cardImageAlt } from "@/lib/image-alt";
import { ebayLabel, ebaySearchUrl, riftboundEbayQuery } from "@/lib/affiliate";
import { RecentlyViewedRail } from "./home/RecentlyViewedRail";
import { OutboundLink } from "./OutboundLink";
import { AffiliateDisclosure } from "./AffiliateDisclosure";
import { cardThumbProps } from "@/lib/card-image-url";
import { SearchLimitPanel } from "./SearchLimitPanel";
import type { SearchTier } from "@/lib/search-quota";
import { missWords } from "@/lib/visit-signals";

// How long a focused-but-not-yet-typing field has to stay focused before it
// counts as "focus with intent" for search_initiated below — long enough that
// a tab-through or an accidental click-and-immediate-blur doesn't count, short
// enough that a visitor who focused the box and is composing what to type
// still gets counted before they've necessarily typed anything.
const FOCUS_INTENT_MS = 1200;

// Baymard's autocomplete audit: cap suggestions at 10 on desktop, 4-8 on
// mobile — more causes choice paralysis, and an uncapped list is also how you
// end up needing a scrollbar inside the dropdown (Baymard: never do that;
// show fewer rows instead). 6 sits in the middle of the mobile range.
const DESKTOP_SUGGESTION_CAP = 10;
const MOBILE_SUGGESTION_CAP = 6;

// Recent searches (per-browser, no account needed) — the other half of
// Baymard's zero-state guidance, alongside trending chips.
const RECENT_SEARCHES_KEY = "rc_recent_searches";
const MAX_RECENT_SEARCHES = 5;

type Result = CardTileData;
// A sealed match is the whole SealedGroup (listings and all, /api/search sends
// it for the top few), so a dropdown row opens the sealed quick view in place
// with no second request. Over JSON, firstSeenAt arrives as a string; nothing
// the quick view or this list reads depends on it.
type SealedResult = SealedGroup;

function loadRecentSearches(): string[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((t): t is string => typeof t === "string" && t.length > 0).slice(0, MAX_RECENT_SEARCHES);
  } catch {
    // Storage unavailable/corrupt (private browsing, quota, hand-edited value)
    // — the feature is inert, not broken. Same fail-open shape as Riftle's
    // and TradeCalculator's localStorage reads elsewhere in this codebase.
    return [];
  }
}

function persistRecentSearch(term: string): string[] {
  const trimmed = term.trim();
  const next = [trimmed, ...loadRecentSearches().filter((t) => t.toLowerCase() !== trimmed.toLowerCase())].slice(0, MAX_RECENT_SEARCHES);
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    /* best-effort only — a full/blocked store just means it isn't remembered next time */
  }
  return next;
}

// Cap follows the viewport, per Baymard (10 desktop / 4-8 mobile — see the
// constants above). Defaults to the desktop cap so the very first client
// render (before this effect's matchMedia read) never has to invent a number
// — the dropdown itself only ever renders after a user interaction anyway
// (`open` starts false), so this can't cause a hydration mismatch.
function useSuggestionCap(): number {
  const [cap, setCap] = useState(DESKTOP_SUGGESTION_CAP);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setCap(mq.matches ? MOBILE_SUGGESTION_CAP : DESKTOP_SUGGESTION_CAP);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return cap;
}

// Bold ONLY the predicted remainder of a suggestion, never the part the
// visitor already typed — the reverse of what most sites do, and the pattern
// Baymard's testing found actually helps: the visitor already knows what they
// typed, so the useful new information is what comes after it. No match (a
// typo/fuzzy hit that isn't a literal substring, or an empty query in the
// zero-state) just renders plain.
function HighlightedLabel({ label, query }: { label: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{label}</>;
  const idx = label.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return <>{label}</>;
  const typedEnd = idx + q.length;
  return (
    <>
      {label.slice(0, typedEnd)}
      <strong className="font-bold text-white">{label.slice(typedEnd)}</strong>
    </>
  );
}

// Small "recent search" glyph — a plain clock, not a card thumbnail, so a
// recalled query never looks like it points at one specific card.
function RecentIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Search with a live preview dropdown (debounced + abortable so typing stays
// snappy). Submitting still does a real navigation to the results page.
//
// `variant="hero"` is the same component, just sized up for the homepage hero
// (wider, larger type/touch target, higher-contrast fill — see the `isHero`
// input classes below) with the hero's own placeholder copy — there's exactly
// one search implementation, wired once, reused in both spots.
//
// `autoFocusDesktop` focuses the input on mount, but ONLY when BOTH hold:
// viewport ≥1024px AND the primary pointer is "fine" (mouse/trackpad, per
// `matchMedia('(pointer: fine)')`) — not just the width gate this used to
// have alone. A touch tablet or phone-in-desktop-mode browser can be ≥1024px
// wide; stealing focus there still pops the on-screen keyboard and eats a
// third of the viewport before the visitor has read anything, which is
// exactly what a screen-width check alone doesn't catch. A laptop with BOTH a
// touchscreen and a trackpad still passes — matchMedia('pointer') reports the
// PRIMARY pointer, and a trackpad/mouse is that device's primary input even
// though touch is also available, so autofocus correctly still fires there.
// This is deliberately never the HTML `autofocus` attribute — MDN's a11y
// guidance is explicit that it teleports screen-reader users with no warning;
// focusing via an effect after mount, gated like this, is what Scryfall does.
export function SearchBar({
  variant = "nav",
  autoFocusDesktop = false,
  trendingCards,
}: {
  // A "rail" variant existed for a few hours on 2026-09-21, when the desktop
  // sidebar briefly carried card search. The card search moved back into the
  // header (and the sidebar itself was removed on 2026-11-13), so the variant
  // and its sideways-opening dropdown are gone rather than left behind unused.
  variant?: "nav" | "hero";
  autoFocusDesktop?: boolean;
  // Zero-state suggestions (focused + empty box) alongside recent searches.
  // Only ever passed by the hero, which already has this data server-side for
  // the always-visible TrendingChips row below the box — see CinematicHero's
  // doc comment on why the nav variant doesn't get it. Undefined degrades
  // gracefully to "recent searches only" in the zero-state dropdown.
  trendingCards?: CardTileData[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { open: openQuickView } = useQuickView();
  const { open: openSealedQuickView } = useSealedQuickView();
  const { fmt, price, country, currency: countryCurrency } = useCountry();
  // Starts EMPTY on purpose, and the ?q= prefill arrives in the effect below.
  //
  // This used to be useState(useSearchParams().get("q") ?? ""). In the App
  // Router a useSearchParams() call inside a statically rendered route bails
  // the whole subtree out to client-side rendering: the server HTML carried a
  // <template data-dgst="BAILOUT_TO_CLIENT_SIDE_RENDERING"> and an EMPTY BOX
  // where this input should be, on every page, until every JS chunk had
  // downloaded and React had hydrated. The site's one core control — the
  // thing the H1 tells you to use — was the last thing on the page to exist,
  // and on a slow connection that read as "the site is still loading" long
  // after the text had painted (2026-09-22, owner: "why is the website taking
  // so long to load"). Reading the query string after mount instead keeps the
  // real <input> (icon, placeholder, border) in the first HTML byte; the
  // prefill lands one effect tick after hydration, which is also the first
  // moment the field could have accepted a keystroke anyway.
  const [value, setValue] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [sealed, setSealed] = useState<SealedResult[]>([]);
  // How many of `sealed` lead the dropdown as "Boxes and cases" (a set or sealed-type query; lib/search-box-first.ts, 2026-12-18).
  const [sealedLead, setSealedLead] = useState(0);
  // The currency the sealed prices are in: the visitor's market, or the default
  // market's when theirs has no sealed rows of its own (/api/search).
  const [sealedCurrency, setSealedCurrency] = useState<string | null>(null);
  // Near-miss card names the route offers when a query matched nothing.
  const [suggest, setSuggest] = useState<string[]>([]);
  // The no-match fallback: the most widely stocked sealed products (/api/search, UX review 2026-11-24).
  const [popular, setPopular] = useState<{ name: string; href: string }[]>([]);
  // Guides whose title matches a query no card or product does ("kda", "legacy"); lib/search-words.ts.
  const [guides, setGuides] = useState<{ title: string; href: string }[]>([]);
  // Set when the day's search allowance is used up (lib/search-quota.ts).
  const [limited, setLimited] = useState<SearchTier | null>(null);
  // The set the words name on their own ("origins", "OGN"), drawn as a link to its page above the list.
  const [setHit, setSetHit] = useState<{ code: string; name: string; href: string } | null>(null);
  const [open, setOpen] = useState(false);
  // Tracked ONLY so the close button can appear the moment the field takes
  // focus. Tapping Search on a phone focuses the box and raises the keyboard,
  // but the dropdown stays shut until there is something to put in it (no
  // recent searches on a first visit, no matches yet while typing) — and that
  // in-between state was the one with a keyboard up and no way out.
  const [focused, setFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  // search_initiated fires exactly once per mount — the first sign a visitor
  // is actually trying to search, not every keystroke/focus after that.
  const initiatedRef = useRef(false);
  const focusIntentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Set right before the autofocus effect below calls .focus() programmatically,
  // and read (then cleared) by onFocus — see that effect's own comment for why
  // this exists: without it, autoFocusDesktop's own focus() call triggered
  // onFocus's normal "open the zero-state dropdown" behavior, popping the
  // trending-suggestions panel open on every desktop page load before the
  // visitor did anything at all — covering the trending chips/stats/link/region
  // toggle underneath it with an already-open dropdown showing the exact same
  // six trending cards a second time. A REAL subsequent focus (the visitor
  // clicking or tabbing back into the box) is untouched: this flag is
  // one-shot, consumed by the very next onFocus regardless of cause.
  const suppressNextFocusOpenRef = useRef(false);
  const suggestionCap = useSuggestionCap();
  // Safety-net cap for the dropdown's own height, independent of
  // suggestionCap's ROW-count limiting above. suggestionCap is the primary
  // no-scrollbar mechanism (Baymard: never scroll inside the dropdown — show
  // fewer rows instead), and it's normally enough on its own. But it caps by
  // COUNT, not by measured space, so on the hero — where the input sits well
  // down the page, below the H1/subhead — even a capped row count can still
  // run past the bottom of a short window: no visible rounded bottom border,
  // shadow or footer link, and nothing to scroll it into view, just a hard
  // cut-off. This measures the space actually left below the input and, only
  // in that rare case where the capped list still doesn't fit, lets the list
  // scroll within a bounded height rather than visually overflow the
  // viewport — a graceful degradation, not the common-case UX. 320 is the
  // pre-measurement fallback for the first paint.
  const [dropdownMaxHeight, setDropdownMaxHeight] = useState(320);
  // Stable per-instance id prefix — up to 3 SearchBars are mounted on the same
  // page at once (nav desktop, nav mobile, hero), and their listbox/option ids
  // must not collide.
  const uid = useId();
  const listboxId = `search-listbox-${uid}`;
  const optionId = (i: number) => `search-option-${uid}-${i}`;

  // search_initiated: "first keystroke OR focus-with-intent" per the
  // measurement brief — two different signals feeding one event, because both
  // are evidence of the same thing (a visitor engaging with search), just
  // with different timing. A keystroke is unambiguous and fires immediately.
  // A bare focus is not on its own (tabbing past the field, or a click that's
  // about to become something else, both focus it) — so a focus only counts
  // once it's been held for FOCUS_INTENT_MS without either blurring or typing
  // (typing marks `initiated` itself, so the pending timer below becomes a
  // no-op when it eventually fires).
  function markInitiated(trigger: "keystroke" | "focus_dwell") {
    if (initiatedRef.current) return;
    initiatedRef.current = true;
    trackEvent("search_initiated", { trigger, variant });
  }

  function clearFocusIntentTimer() {
    if (focusIntentTimerRef.current != null) {
      clearTimeout(focusIntentTimerRef.current);
      focusIntentTimerRef.current = null;
    }
  }

  // ?q= prefill — see the `value` declaration for why this is an effect and
  // not the initial state. Mount-only: a later in-app navigation that changes
  // ?q= goes through this component's own submit path, which already sets it.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) setValue(q);
  }, []);

  useEffect(() => {
    if (autoFocusDesktop && window.matchMedia("(min-width: 1024px)").matches && window.matchMedia("(pointer: fine)").matches) {
      // The whole point of autoFocusDesktop is "let the visitor start typing
      // immediately" — it is not itself a signal that they want to BROWSE the
      // zero-state dropdown, so the onFocus handler below must not treat this
      // programmatic focus like a real one.
      suppressNextFocusOpenRef.current = true;
      inputRef.current?.focus();
    }
    // Mount-only: re-focusing on every re-render would steal focus back from
    // whatever the visitor moved to next.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The "/" key focuses whichever SearchBar instance is actually on screen —
  // there are 2-3 mounted at once (nav desktop, nav mobile, hero) — skipped
  // while focus is already in a field.
  //
  // The phone bottom tab bar's Search tab used to dispatch a custom event
  // into this same handler rather than navigate: it briefly opened the ⌘K
  // command launcher (which searches pages/tools, wrong for a card lookup),
  // then an in-place focus of whichever box was visible. Reported directly:
  // "the search bar should open to like a new page… just like when you click
  // on portfolio, it opens to a new page" — that tab is now a plain
  // `Link href="/browse"` (BottomTabBar.tsx), consistent with Watch/Binder,
  // so the event path is gone and this hook only serves the "/" shortcut.
  useEffect(() => {
    function isVisible(el: HTMLElement): boolean {
      // offsetParent is null for display:none (and its ancestors) — catches
      // the Navbar's own `hidden .../xl:block` breakpoint swap.
      if (el.offsetParent === null && getComputedStyle(el).position !== "fixed") return false;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return false;
      // Also require on-screen right now, not just "not display:none" — an
      // instance that's merely scrolled out of view (e.g. the hero's box
      // after scrolling past it) still has a non-null offsetParent, so
      // without this a scrolled-away hero box could still "win" the
      // shortcut over the now-visible header box.
      const vw = window.innerWidth || document.documentElement.clientWidth;
      const vh = window.innerHeight || document.documentElement.clientHeight;
      return r.bottom > 0 && r.right > 0 && r.top < vh && r.left < vw;
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const active = document.activeElement;
      const tag = active?.tagName;
      const isEditable = tag === "INPUT" || tag === "TEXTAREA" || (active instanceof HTMLElement && active.isContentEditable);
      if (isEditable) return;
      const el = inputRef.current;
      if (!el || !isVisible(el)) return;
      e.preventDefault();
      el.focus();
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  // Tear down a pending focus-intent timer if the component unmounts while
  // it's running (e.g. navigating away right after focusing the box).
  useEffect(() => clearFocusIntentTimer, []);

  // Debounced fetch of preview results.
  useEffect(() => {
    const q = value.trim();
    if (q.length < 2) {
      setResults([]);
      setSealed([]);
      setSealedLead(0);
      setSuggest([]);
      setPopular([]);
      setLimited(null);
      setSetHit(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    let missTimer: ReturnType<typeof setTimeout> | undefined;
    let left = false;
    const t = setTimeout(async () => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        const data = await res.json();
        // Over the day's allowance: show what the next tier gives instead of results.
        if (data.limited) {
          setLimited((data.tier as SearchTier) ?? "anon");
          setResults([]);
          setSealed([]);
          setSealedLead(0);
          setSuggest([]);
          setPopular([]);
          setGuides([]);
          trackEvent("search_limit_shown", { tier: data.tier, variant });
          return;
        }
        setLimited(null);
        setSetHit(data.set ?? null);
        const nextResults: Result[] = data.results ?? [];
        const nextSealed: SealedResult[] = data.sealed ?? [];
        setResults(nextResults);
        setSealed(nextSealed);
        // The programme's holdout (lib/bx-boot.ts) keeps today's order.
        setSealedLead(typeof data.sealedLead === "number" && bxArmNow() !== "hold" ? Math.min(2, data.sealedLead) : 0);
        setSealedCurrency(typeof data.sealedCurrency === "string" ? data.sealedCurrency : null);
        setSuggest(Array.isArray(data.suggest) ? data.suggest : []);
        setPopular(Array.isArray(data.popular) ? data.popular : []);
        const nextGuides: { title: string; href: string }[] = Array.isArray(data.guides) ? data.guides : [];
        setGuides(nextGuides);
        // A free product-gap report: a query that came back completely empty, once its words have stood for 1.5 s (as on
        // the sister sites). At the 180 ms of the search itself, half-typed words filled the hundred rows Vercel lists
        // ("orianna pilt", "orianna pilto"...) and hid the searches people meant (2026-12-28).
        if (!left && nextResults.length === 0 && nextSealed.length === 0) {
          missTimer = setTimeout(() => trackEvent("search_no_results", { query: missWords(q), variant, guides: nextGuides.length }), 1500);
        }
      } catch {
        /* aborted or failed — ignore */
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => {
      left = true;
      clearTimeout(t);
      clearTimeout(missTimer);
    };
  }, [value, variant]);

  // Close on outside click.
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  // Fit the dropdown to the space actually left below the input, recomputed
  // whenever it opens (the window may have been resized while it was closed)
  // and live while it's open (window resize, or the page scrolling under it —
  // this box is `position: absolute`, so it moves with the page, not with the
  // viewport). 480 caps how tall it gets on a very tall window; below ~120px
  // available there's no good layout left, so that's the floor rather than
  // letting it shrink to near-nothing. See dropdownMaxHeight's own doc
  // comment for why this exists alongside (not instead of) suggestionCap.
  useEffect(() => {
    if (!open) return;
    function recompute() {
      if (!boxRef.current) return;
      // The measured edge is the INPUT box's own bottom; the dropdown then
      // adds `mt-2` (8px) before it starts, and DROPDOWN_MARGIN is the
      // breathing room left below the dropdown itself once it's placed —
      // both have to come out of the available space, or the dropdown ends
      // up sized to sit flush against the very edge of the viewport.
      const GAP_ABOVE_DROPDOWN = 8; // mt-2
      const DROPDOWN_MARGIN = 24;
      // The VISUAL viewport, not innerHeight (2026-09-23): a phone's on-screen
      // keyboard shrinks only the visual viewport (iOS Safari, and Chrome
      // Android >=108 under the default interactive-widget=resizes-visual), so
      // innerHeight sized this list to run under the keyboard with nothing to
      // scroll — at 390x844 the 425px list hid its 6th result and "See all
      // results" behind a ~300-340px keyboard. offsetTop + height is in the
      // same layout-viewport coordinates getBoundingClientRect() uses. A
      // one-shot SIZE measurement while the list is open, not the fixed-bar
      // position tracking HeaderMenuButton.tsx's history warns about.
      const vv = window.visualViewport;
      const viewportBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
      const available =
        viewportBottom - boxRef.current.getBoundingClientRect().bottom - GAP_ABOVE_DROPDOWN - DROPDOWN_MARGIN;
      setDropdownMaxHeight(Math.max(120, Math.min(available, 480)));
    }
    recompute();
    // The visualViewport 'scroll' listener is required, not optional: with the
    // keyboard up, iOS PANS the visual viewport — offsetTop changes and it
    // fires 'scroll', not 'resize' — and without it the budget goes stale.
    const vv = window.visualViewport;
    window.addEventListener("resize", recompute);
    window.addEventListener("scroll", recompute, true);
    vv?.addEventListener("resize", recompute);
    vv?.addEventListener("scroll", recompute);
    return () => {
      window.removeEventListener("resize", recompute);
      window.removeEventListener("scroll", recompute, true);
      vv?.removeEventListener("resize", recompute);
      vv?.removeEventListener("scroll", recompute);
    };
  }, [open]);

  // A pick from typed results counts as a SEARCH (the demand signal Rising
  // Cards and the /movers "Most searched" strip rank on); a click on a Trending
  // row counts as a VIEW. Trending is the top cards by all-time searches, so
  // counting those clicks as searches fed the list back into itself
  // (2026-09-25). Both go out at most once per card per day in this browser
  // (lib/card-views.ts).
  function trackCardView(card: Result, kind: CardViewKind) {
    sendCardView(card.slug ?? card.id, kind, card.id);
  }

  // Shared by both the card-result and trending rows (same underlying
  // CardTileData shape) and by both the mouse plain-click branch AND the
  // keyboard Enter path — a MODIFIER mouse click does NOT go through this
  // (it lets the real `<a href>` open a new tab natively; see each row's
  // onClick below), only a modifier held on keyboard Enter does, since there
  // Enter has no native href-click to fall back on.
  //
  // Opens QuickView, not a real navigation — this used to push to the full
  // card page instead, on the reasoning that the modal "never changed the URL
  // and left the back button doing nothing useful." That reasoning doesn't
  // hold up against what QuickView.tsx actually does: `open()` pushes
  // /card/slug via history.pushState (so the URL bar, copy-link and
  // share-this-card all work exactly as if it were a real navigation) and a
  // popstate listener closes the modal on Back — see that file's own comment.
  // What a search click SHOULD optimise for is what quickview_open's own
  // tracking comment already says elsewhere in this codebase: query → result
  // → looking at the card, with nothing in between. A full-page navigation
  // means a slower page load AND leaving the search results (and whatever
  // else was on screen) to get there; the modal keeps both. Every other
  // QuickView entry point on the site (CardTile, Market Pulse, trending
  // chips) already opens the modal for exactly this reason — search is the
  // one surface that had drifted from that pattern.
  function activateCardLike(card: Result, rank: number, resultType: "card" | "trending", newTab: boolean) {
    trackCardView(card, resultType === "trending" ? "view" : "search");
    trackEvent("search_suggestion_selected", { suggestion_rank: rank, result_type: resultType, query: value.trim(), card_id: card.id, variant });
    if (newTab) {
      window.open(cardHref(card), "_blank", "noopener");
      return;
    }
    setOpen(false);
    setActiveIndex(-1);
    openQuickView(card);
  }

  // The sealed twin of activateCardLike: a plain click or Enter opens the sealed
  // quick view in place (2026-10-04, owner: "sealed products should also use the
  // quick view open"), where it used to navigate away to /sealed?q=. A modifier
  // click (mouse) lets the row's real link open /sealed in a new tab natively;
  // a modifier on keyboard Enter does it here, since Enter has no href-click.
  function activateSealed(s: SealedResult, rank: number, newTab: boolean) {
    trackEvent("search_suggestion_selected", { suggestion_rank: rank, result_type: "sealed", query: value.trim(), variant });
    if (leadSealed.includes(s)) trackEvent("search_sealed", { k: "click" });
    if (newTab) {
      window.open(`/sealed?q=${encodeURIComponent(s.name)}`, "_blank", "noopener");
      return;
    }
    setOpen(false);
    setActiveIndex(-1);
    openSealedQuickView(s, sealedCurrency ?? countryCurrency);
  }

  // The single place a query actually gets "submitted" — Enter/"See all
  // results" in the form, and selecting a recent-search suggestion (which is,
  // functionally, resubmitting that exact past query). `resultsCount`, when
  // passed, is the preview dropdown's count AT THE MOMENT OF SUBMIT — folded
  // in as enrichment on search_submitted rather than a second `card_search`
  // event (an earlier, independent pass at this file built exactly that;
  // reconciled the same way as OutboundLink's buy_click/store_click overlap —
  // one event per real action, not two, see DECISIONS.md). Only the direct-
  // submit path has a real count to give (the debounced fetch has resolved by
  // the time a visitor can act on it); a recent-search resubmit doesn't wait
  // for its own fetch before navigating, so it has none to report.
  function commitSearch(term: string, opts?: { newTab?: boolean; resultsCount?: number }) {
    const q = term.trim();
    trackEvent("search_submitted", { query: q, variant, results_count: opts?.resultsCount });
    setRecentSearches(persistRecentSearch(q));
    const href = q ? `/browse?q=${encodeURIComponent(q)}` : "/browse";
    if (opts?.newTab) {
      window.open(href, "_blank", "noopener");
      return;
    }
    setOpen(false);
    setActiveIndex(-1);
    router.push(href);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    // A pasted store link goes to the price checker, not a search for its words.
    if (/^https?:\/\/\S+\.\S+/i.test(value.trim())) {
      setOpen(false);
      router.push(`/tools/is-this-a-good-price#link=${encodeURIComponent(value.trim())}`);
      return;
    }
    commitSearch(value, { resultsCount: results.length + sealed.length });
  }

  const trimmed = value.trim();
  const isZeroState = trimmed.length < 2;

  // No scrollbar in the dropdown, ever (Baymard) — achieved by construction:
  // cap the row COUNT per breakpoint rather than capping the panel's height
  // and letting it scroll. Cards/trending come first (the higher-intent
  // signal), sealed/recent fill whatever budget is left.
  // A set or sealed-type query: the set's case and box lead, above the cards (boxes and cases plan W3).
  const leadSealed = useMemo(() => sealed.slice(0, sealedLead), [sealed, sealedLead]);
  const visibleResults = useMemo(() => results.slice(0, Math.max(0, suggestionCap - leadSealed.length)), [results, suggestionCap, leadSealed.length]);
  const visibleSealed = useMemo(() => sealed.slice(leadSealed.length, leadSealed.length + Math.max(0, suggestionCap - leadSealed.length - visibleResults.length)), [sealed, leadSealed.length, suggestionCap, visibleResults.length]);
  useEffect(() => {
    if (leadSealed.length) trackEvent("search_sealed", { k: "seen" });
  }, [leadSealed]);
  const visibleTrending = useMemo(() => (trendingCards ?? []).slice(0, suggestionCap), [trendingCards, suggestionCap]);
  const visibleRecent = useMemo(() => recentSearches.slice(0, Math.max(0, suggestionCap - visibleTrending.length)), [recentSearches, suggestionCap, visibleTrending.length]);

  const suggestionCount = isZeroState ? visibleTrending.length + visibleRecent.length : leadSealed.length + visibleResults.length + visibleSealed.length;
  // Zero-state only opens when there's actually something to show (trending
  // and/or recent) — an empty dropdown flashing open on focus with nothing in
  // it would be worse than not opening at all. Query-state always opens once
  // ≥2 chars are typed, even with zero matches, so the "no matches — press
  // Enter anyway" message has somewhere to render.
  const showDropdown = open && (isZeroState ? suggestionCount > 0 : trimmed.length >= 2);

  // What's currently "active" (arrowed-to) — resolved against whichever list
  // is actually showing, so Enter and the highlight/aria-activedescendant
  // always agree with what the visitor sees.
  const activeSuggestion = useMemo(() => {
    if (activeIndex < 0) return null;
    if (isZeroState) {
      if (activeIndex < visibleTrending.length) return { kind: "trending" as const, card: visibleTrending[activeIndex], rank: activeIndex + 1 };
      const ri = activeIndex - visibleTrending.length;
      if (ri < visibleRecent.length) return { kind: "recent" as const, term: visibleRecent[ri], rank: activeIndex + 1 };
      return null;
    }
    if (activeIndex < leadSealed.length) return { kind: "sealed" as const, sealed: leadSealed[activeIndex], rank: activeIndex + 1 };
    const ci = activeIndex - leadSealed.length;
    if (ci < visibleResults.length) return { kind: "card" as const, card: visibleResults[ci], rank: activeIndex + 1 };
    const si = ci - visibleResults.length;
    if (si < visibleSealed.length) return { kind: "sealed" as const, sealed: visibleSealed[si], rank: activeIndex + 1 };
    return null;
  }, [activeIndex, isZeroState, visibleTrending, visibleRecent, leadSealed, visibleResults, visibleSealed]);

  // One sealed suggestion row (the lead "Boxes and cases" block and the "Sealed products" block share it).
  function renderSealedRow(s: SealedResult, idx: number) {
    const active = activeIndex === idx;
    return (
                      <li key={s.groupKey} role="presentation" data-place={idx < leadSealed.length ? "search-sealed" : undefined}>
                        <Link
                          id={optionId(idx)}
                          role="option"
                          aria-selected={active}
                          tabIndex={-1}
                          href={`/sealed?q=${encodeURIComponent(s.name)}`}
                          onClick={(e) => {
                            // Continues the card list's rank rather than restarting
                            // at 1 — see the comment on the card suggestions above.
                            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                              trackEvent("search_suggestion_selected", { suggestion_rank: idx + 1, result_type: "sealed", query: trimmed, variant });
                              return;
                            }
                            e.preventDefault();
                            activateSealed(s, idx + 1, false);
                          }}
                          className={rowCls(active)}
                        >
                          <div className="grid h-12 w-9 shrink-0 place-items-center overflow-hidden rounded bg-ink-900">
                            {s.imageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={s.imageUrl} alt={s.name} aria-hidden="true" className="h-full w-full object-contain" loading="lazy" decoding="async" />
                            ) : (
                              <span className="text-[8px] font-semibold text-slate-600">SEALED</span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-semibold text-white">
                              <HighlightedLabel label={s.name} query={trimmed} />
                            </div>
                            <div className="text-xs text-slate-500">
                              {s.productType}{s.setCode ? ` · ${s.setCode}` : ""}
                            </div>
                          </div>
                          <div className="shrink-0 text-sm font-bold text-accent">
                            {s.lowestPriceCents != null ? formatMoney(s.lowestPriceCents, sealedCurrency ?? countryCurrency) : "—"}
                          </div>
                        </Link>
                      </li>
                    );
  }

  // The arrowed-to suggestion's plain text copies into the field so the
  // visitor can keep editing from it — the underlying `value` (what's
  // actually driving the debounced fetch) is untouched until they actually
  // type, which is what onChange below resets activeIndex for.
  const displayValue = activeSuggestion
    ? activeSuggestion.kind === "sealed"
      ? activeSuggestion.sealed.name
      : activeSuggestion.kind === "recent"
        ? activeSuggestion.term
        : cardDisplayName(activeSuggestion.card.name, activeSuggestion.card)
    : value;

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open) return;
    if (e.key === "ArrowDown") {
      if (suggestionCount === 0) return;
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % suggestionCount);
    } else if (e.key === "ArrowUp") {
      if (suggestionCount === 0) return;
      e.preventDefault();
      setActiveIndex((i) => (i <= 0 ? suggestionCount - 1 : i - 1));
    } else if (e.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
    } else if (e.key === "Enter" && activeSuggestion) {
      e.preventDefault();
      const newTab = e.metaKey || e.ctrlKey || e.shiftKey;
      if (activeSuggestion.kind === "card") activateCardLike(activeSuggestion.card, activeSuggestion.rank, "card", newTab);
      else if (activeSuggestion.kind === "trending") activateCardLike(activeSuggestion.card, activeSuggestion.rank, "trending", newTab);
      else if (activeSuggestion.kind === "sealed") activateSealed(activeSuggestion.sealed, activeSuggestion.rank, newTab);
      else {
        trackEvent("search_suggestion_selected", { suggestion_rank: activeSuggestion.rank, result_type: "recent", query: activeSuggestion.term, variant });
        commitSearch(activeSuggestion.term, { newTab });
      }
    }
    // Enter with no active suggestion falls through to the form's own
    // onSubmit (native behavior) — commitSearch(value) via submit() above.
  }

  const isHero = variant === "hero";
  // The active (arrowed-to) row gets a ring on top of the same background a
  // mouse hover would give it — Baymard flagged the absence of a visible
  // active-suggestion highlight as a real, measured source of hesitation and
  // mis-selection, so this needs to read as distinct, not just "hovered".
  const rowCls = (active: boolean) =>
    `flex items-center gap-3 px-3 py-2 ${active ? "bg-ink-800 ring-1 ring-inset ring-brand-500/50" : "hover:bg-ink-800"}`;

  return (
    // data-primary-cta: the audit script's (scripts/homepage-audit.mjs)
    // selector for "the page's one primary above-the-fold action" — per the
    // redesign brief, that's the hero search box itself, not a button, so it
    // needs an explicit marker rather than a `.btn-primary`-style class this
    // component was never going to have. Only the hero instance carries it;
    // the nav variant is a secondary, always-available convenience, not THE
    // primary CTA (there can be only one, and it moves to the hero the moment
    // the hero is on screen — see HeaderSearchSlot for the desktop scroll gate
    // that keeps the two from ever both claiming the role at once).
    <div ref={boxRef} data-primary-cta={isHero ? "true" : undefined} className={`relative ${isHero ? "rb-search-aura mx-auto w-full max-w-2xl" : "w-full max-w-xl"}`}>
      <form onSubmit={submit}>
        <svg
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-slate-500 ${
            isHero ? "left-4 h-5 w-5" : "left-3 h-4 w-4"
          }`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <input
          ref={inputRef}
          value={displayValue}
          onChange={(e) => {
            const next = e.target.value;
            setActiveIndex(-1);
            if (next.length > 0) {
              clearFocusIntentTimer();
              markInitiated("keystroke");
            }
            setValue(next);
            setOpen(true);
          }}
          onFocus={() => {
            // Consume the one-shot flag the autoFocusDesktop effect set right
            // before calling .focus() itself — that focus is the app putting
            // the cursor somewhere useful, not a visitor asking to browse the
            // zero-state dropdown, and it isn't evidence of search intent
            // either (a visitor who hasn't done anything yet gets "focus_dwell"
            // for free after 1200ms of simply not having typed, which isn't
            // what that event is supposed to mean). Any focus after this one —
            // a real click, a real Tab back into the box — is untouched.
            setFocused(true);
            if (suppressNextFocusOpenRef.current) {
              suppressNextFocusOpenRef.current = false;
              return;
            }
            setOpen(true);
            // Pick up anything saved by another SearchBar instance (or this
            // one, on a prior visit) since the last time this mounted.
            if (value.trim().length < 2) setRecentSearches(loadRecentSearches());
            if (!initiatedRef.current && focusIntentTimerRef.current == null) {
              focusIntentTimerRef.current = setTimeout(() => {
                focusIntentTimerRef.current = null;
                markInitiated("focus_dwell");
              }, FOCUS_INTENT_MS);
            }
          }}
          onBlur={() => {
            setFocused(false);
            clearFocusIntentTimer();
          }}
          onKeyDown={onKeyDown}
          placeholder={isHero ? "Search a card, set, number or box…" : "Search cards & boxes"}
          className={isHero ? "input border-ink-600 bg-ink-900 py-3.5 pl-11 pr-14 text-base shadow-glow sm:pr-11 sm:text-lg" : "input pl-9 pr-12 sm:pr-10 sm:placeholder-shown:pr-1 lg:placeholder:text-[0.8125rem]"}
          aria-label="Search cards and sealed products"
          autoComplete="off"
          enterKeyHint="search"
          role="combobox"
          aria-expanded={showDropdown}
          aria-haspopup="listbox"
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeSuggestion ? optionId(activeIndex) : undefined}
        />
        {/* "/" shortcut hint — visible only while the field is empty (whether
            focused or not), so it doubles as an idle-state affordance and
            never collides with typed text. Decorative only: the actual
            listener is the document-level keydown effect above, not a click
            handler on this badge, so it's aria-hidden and doesn't count
            against the page's interactive-target budget. Hidden below `sm`
            — a touch keyboard has no physical "/" key worth advertising. */}
        {value.length === 0 && !showDropdown && !focused && (
          <kbd
            aria-hidden="true"
            className={`pointer-events-none absolute top-1/2 hidden -translate-y-1/2 items-center justify-center rounded border border-ink-700 bg-ink-900 font-mono text-slate-500 ${
              isHero ? "sm:flex right-4 h-6 min-w-[1.5rem] px-1.5 text-xs" : "min-[1600px]:flex right-3 h-5 min-w-[1.25rem] px-1 text-[10px]"
            }`}
          >
            /
          </kbd>
        )}

        {/* CLOSE. Reported directly: "you also need to be able to close the
            search bar on phone". Until this, the only ways out were Escape
            (no such key on a phone) and a tap outside the box — and once the
            suggestions and the on-screen keyboard are both up there is often
            no "outside" left to tap. `type="button"` so it never submits the
            form it sits in.

            Shown whenever there is something TO close: a focused field, an open
            dropdown, or text. FOCUS is the important one — tapping Search
            raises the keyboard but the dropdown stays shut until it has
            something to show, and that gap was the stuck state.

            `onMouseDown` preventDefault stops the input blurring before the
            click lands, which on a phone would close the dropdown first and
            leave the tap hitting whatever was underneath. */}
        {(focused || showDropdown || value.length > 0) && (
          <button
            type="button"
            aria-label="Close search"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setValue("");
              setActiveIndex(-1);
              setOpen(false);
              clearFocusIntentTimer();
              // Put the keyboard away too — on a phone a dismissed dropdown
              // with the keyboard still up is only half closed.
              inputRef.current?.blur();
            }}
            className={`tap-icon absolute top-1/2 -translate-y-1/2 rounded-full text-slate-400 transition-colors hover:bg-ink-800 hover:text-white ${
              isHero ? "right-2" : "right-1"
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        )}
      </form>

      {showDropdown && (
        // xl:min-w-[26rem] (2026-09-23): at 1280 the inline header input is
        // ~269-285px, and a dropdown that wide truncated the top results to
        // "Ahri, Nine…" / "Ahri, Inquisi…", so printings of one card could not
        // be told apart. 416px keeps it left-anchored to the input and over
        // page content only (right edge ~x=814 at 1280); from 1440 the input
        // is already wider and the rule does nothing. xl only: below it the
        // nav search is its own full-width row, and a phone cannot afford
        // 416px. The hero/not-found boxes (variant="hero") are unaffected.
        <div className={`absolute z-50 mt-2 w-full ${isHero ? "" : "xl:min-w-[26rem]"} overflow-hidden rounded-xl border border-ink-700 bg-ink-850 shadow-2xl`}>
          {!isZeroState && setHit && !limited ? (
            <Link
              href={setHit.href}
              prefetch={false}
              onClick={() => {
                trackEvent("search_suggestion_selected", { suggestion_rank: 0, result_type: "set", query: trimmed, variant });
                setOpen(false);
              }}
              data-place="search-set"
              className="flex min-h-11 items-center gap-3 border-b border-ink-800 px-3 py-2 text-sm hover:bg-ink-800"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded bg-ink-800 font-mono text-[10px] font-bold text-slate-300" aria-hidden="true">{setHit.code}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-white">{setHit.name}</span>
                <span className="block text-xs text-slate-500">Set · every card with prices</span>
              </span>
            </Link>
          ) : null}
          {isZeroState ? (
            <>
            {/* overflow-y-auto + a measured maxHeight is a safety net, not the
                primary no-scrollbar mechanism — see dropdownMaxHeight's own
                doc comment. In the common case suggestionCap's row limiting
                already keeps this list shorter than dropdownMaxHeight, so no
                scrollbar appears; this only engages when the input sits low
                enough on a short-enough viewport that even the capped row
                count wouldn't otherwise fit. overscroll-contain keeps
                scrolling through a long list from chaining into the page
                behind it once you ARE inside the list. */}
            <ul
              id={listboxId}
              role="listbox"
              aria-label="Search suggestions"
              className="overflow-y-auto overscroll-contain py-1"
              style={{ maxHeight: dropdownMaxHeight }}
            >
              {visibleTrending.length > 0 && (
                <li className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500" role="presentation">
                  Trending
                </li>
              )}
              {visibleTrending.map((c, i) => {
                const active = activeIndex === i;
                return (
                  <li key={`trend-${c.id}`} role="presentation">
                    <Link
                      id={optionId(i)}
                      role="option"
                      aria-selected={active}
                      tabIndex={-1}
                      href={cardHref(c)}
                      prefetch={false}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                          trackCardView(c, "view");
                          trackEvent("search_suggestion_selected", { suggestion_rank: i + 1, result_type: "trending", query: trimmed, card_id: c.id, variant });
                          return;
                        }
                        e.preventDefault();
                        activateCardLike(c, i + 1, "trending", false);
                      }}
                      className={rowCls(active)}
                    >
                      <div className="h-12 w-9 shrink-0 overflow-hidden rounded bg-ink-900">
                        {c.imageThumbUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img {...cardThumbProps({ imageThumbUrl: c.imageThumbUrl }, "36px")} alt={cardImageAlt(c)} className="h-full w-full object-cover" loading="lazy" decoding="async" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-white">{cardDisplayName(c.name, c)}</div>
                        <div className="text-xs text-slate-500">
                          {c.setCode} · {c.collectorNumber}
                        </div>
                      </div>
                      <div className="shrink-0 text-sm font-bold text-accent">{price(c) != null ? fmt(price(c)!) : "—"}</div>
                    </Link>
                  </li>
                );
              })}
              {visibleRecent.length > 0 && (
                <li className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500" role="presentation">
                  Recent searches
                </li>
              )}
              {visibleRecent.map((term, i) => {
                const idx = visibleTrending.length + i;
                const active = activeIndex === idx;
                return (
                  <li key={`recent-${term}`} role="presentation">
                    <button
                      type="button"
                      id={optionId(idx)}
                      role="option"
                      aria-selected={active}
                      tabIndex={-1}
                      onClick={() => {
                        trackEvent("search_suggestion_selected", { suggestion_rank: idx + 1, result_type: "recent", query: term, variant });
                        commitSearch(term);
                      }}
                      className={`w-full text-left ${rowCls(active)}`}
                    >
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink-900 text-slate-500">
                        <RecentIcon />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm text-slate-200">{term}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {/* Sibling row, NOT inside the listbox above — this has its own
                links, not options, so it must stay out of the roving
                aria-activedescendant/optionId() contract those <li role="option">
                rows implement. role="presentation" keeps it out of the
                accessibility tree as a list. */}
            <div role="presentation" className="border-t border-ink-800 px-3 py-2">
              <RecentlyViewedRail />
            </div>
            </>
          ) : limited && !loading ? (
            <SearchLimitPanel tier={limited} next={typeof window === "undefined" ? undefined : window.location.pathname} compact />
          ) : results.length === 0 && sealed.length === 0 ? (
            <div>
              <div className="px-4 py-3 text-sm text-slate-400">
                {loading ? "Searching…" : guides.length > 0 ? "No card by that name. These guides cover it:" : "No matches — press Enter to search anyway."}
              </div>
              {!loading && guides.length > 0 && (
                <ul className="px-2 pb-2">
                  {guides.map((g, i) => (
                    <li key={g.href}>
                      <a
                        href={g.href}
                        onClick={() => trackEvent("search_guide_click", { query: value.trim(), rank: i + 1, href: g.href, variant })}
                        className="flex min-h-11 items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold text-brand-400 hover:bg-ink-800 hover:underline"
                      >
                        <span aria-hidden="true">→</span>
                        <span className="min-w-0">{g.title}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              {!loading && suggest.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 pb-2 text-sm text-slate-400">
                  <span>Did you mean</span>
                  {suggest.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => {
                        setValue(name);
                        inputRef.current?.focus();
                      }}
                      className="min-h-11 font-semibold text-brand-400 hover:underline"
                    >
                      {name}
                    </button>
                  ))}
                  <span>?</span>
                </div>
              )}
              {!loading && suggest.length === 0 && guides.length === 0 && popular.length > 0 && (
                <div className="px-2 pb-2">
                  <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Popular right now</p>
                  <ul>
                    {popular.map((p, i) => (
                      <li key={p.href}>
                        <Link
                          href={p.href}
                          prefetch={false}
                          onClick={() => trackEvent("search_popular_click", { query: value.trim(), rank: i + 1, variant })}
                          className="flex min-h-11 items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-200 hover:bg-ink-800 hover:text-white"
                        >
                          <span aria-hidden="true" className="text-brand-400">→</span>
                          <span className="min-w-0 truncate">{p.name}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {/* NO MATCHES → SEARCH EBAY (2026-09-26, "Pushing eBay clicks" in
                  DECISIONS.md). A query our database has no card for — a typo,
                  a card from a set we have not loaded, a non-card product — was
                  a dead end; eBay's search is the one place it can still go,
                  and the click is an affiliate click. A SEARCH link: it claims
                  no listing exists. Outside any listbox and outside the
                  option loop (activeIndex / optionId never reach it), so arrow
                  keys and Enter behave exactly as before; Tab reaches it as an
                  ordinary link. Its disclosure sits directly under it. Built on
                  the client because the dropdown only ever renders after a
                  keystroke, never in server HTML. */}
              {!loading && trimmed && (
                <div className="border-t border-ink-800 px-4 pb-2.5 pt-1">
                  <OutboundLink
                    href={ebaySearchUrl(country, riftboundEbayQuery(trimmed), "header-search")}
                    retailer="ebay_search"
                    country={country}
                    pageType="search"
                    surface="search_box"
                    className="block min-h-11 py-3 text-sm font-semibold text-sky-300 [overflow-wrap:anywhere] hover:underline"
                  >
                    Search {ebayLabel(country)} for “{trimmed}” →
                  </OutboundLink>
                  <AffiliateDisclosure partner="ebay" tight />
                </div>
              )}
            </div>
          ) : (
            /* overflow-y-auto + a measured maxHeight is a safety net, not the
                primary no-scrollbar mechanism — see dropdownMaxHeight's own
                doc comment. In the common case suggestionCap's row limiting
                already keeps this list shorter than dropdownMaxHeight, so no
                scrollbar appears; this only engages when the input sits low
                enough on a short-enough viewport that even the capped row
                count wouldn't otherwise fit. overscroll-contain keeps
                scrolling through a long list from chaining into the page
                behind it once you ARE inside the list. */
            <ul
              id={listboxId}
              role="listbox"
              aria-label="Search suggestions"
              className="overflow-y-auto overscroll-contain py-1"
              style={{ maxHeight: dropdownMaxHeight }}
            >
              {leadSealed.length > 0 && (
                <li className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500" role="presentation">
                  Boxes and cases
                </li>
              )}
              {leadSealed.map((s, idx) => renderSealedRow(s, idx))}
              {visibleResults.map((r, j) => {
                const i = leadSealed.length + j;
                const active = activeIndex === i;
                return (
                  <li key={r.id} role="presentation">
                    <Link
                      id={optionId(i)}
                      role="option"
                      aria-selected={active}
                      tabIndex={-1}
                      href={cardHref(r)}
                      prefetch={false}
                      onClick={(e) => {
                        // A search-result click is the key demand signal (drives eBay
                        // priority) — record it however they open the card.
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                          trackCardView(r, "search");
                          trackEvent("search_suggestion_selected", { suggestion_rank: i + 1, result_type: "card", query: trimmed, card_id: r.id, variant });
                          return;
                        }
                        e.preventDefault();
                        activateCardLike(r, i + 1, "card", false);
                      }}
                      className={rowCls(active)}
                    >
                      <div className="h-12 w-9 shrink-0 overflow-hidden rounded bg-ink-900">
                        {r.imageThumbUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img {...cardThumbProps({ imageThumbUrl: r.imageThumbUrl }, "36px")} alt={cardImageAlt(r)} className="h-full w-full object-cover" loading="lazy" decoding="async" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-white">
                          <HighlightedLabel label={cardDisplayName(r.name, r)} query={trimmed} />
                        </div>
                        <div className="text-xs text-slate-500">
                          {r.setCode} · {r.collectorNumber}
                        </div>
                      </div>
                      <div className="shrink-0 text-sm font-bold text-accent">
                        {price(r) != null ? fmt(price(r)!) : "—"}
                      </div>
                    </Link>
                  </li>
                );
              })}
              {visibleSealed.length > 0 && (
                <>
                  <li className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500" role="presentation">
                    Sealed products
                  </li>
                  {visibleSealed.map((s, i) => renderSealedRow(s, leadSealed.length + visibleResults.length + i))}
                </>
              )}

              <li className="border-t border-ink-800" role="presentation">
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    submit(e as unknown as React.FormEvent);
                  }}
                  className="w-full px-4 py-2 text-left text-xs text-brand-400 hover:bg-ink-800"
                >
                  See all results for “{trimmed}” →
                </button>
              </li>
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
