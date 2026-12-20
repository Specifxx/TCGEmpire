"use client";
// The takeover pop-up (lib/takeover-kit.ts has the rules and why; the same file in every repo that runs it). A full-screen
// "Picked for you" sheet of up to eight tagged TCGplayer or eBay tiles; no countdown since k4 (✕, Escape, "No thanks" or a tap
// on the dim around it close it at once). Mounted once in
// the root layout through the site's own SiteTakeover (its tiles, tags and name); browser only, nothing in the server HTML, so it
// never shifts the page's own layout. Labelled Ad, every link rel sponsored. Never Amazon.
// Colours are literal hex (bg-[#ffffff]) on purpose: RiftCompare and OP Compare theme `white` through a CSS variable, so bg-white turns
// dark in their light theme.
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { track } from "@vercel/analytics";
import {
  KIT,
  closeBucket,
  countKitView,
  firstInVisit,
  kitArm,
  kitDue,
  kitLive,
  kitPathAllowed,
  kitShown,
  noteKitShown,
  type KitArm,
  type KitStore,
} from "@/lib/takeover-kit";
import { POPUP_UPSELL_TEXT, notePopupUpsellClick } from "@/lib/popup-upsell";

export interface KitTile {
  key: string;
  href: string;
  image: string | null;
  name: string;
  /** Shown under the name (already formatted, "≈" where converted); none on an eBay search tile. */
  price?: string | null;
}

export interface KitConfig {
  /** On / off for this site (the kill switch). */
  on: boolean;
  /** The core-update quiet switch. */
  quiet: boolean;
  /** The programmes this site has, in the order they are dealt. */
  stores: readonly KitStore[];
  /** Share of browsers that never see it (0 for none). */
  holdout: number;
  /** "One Piece Compare": "No thanks, continue to …". */
  siteName: string;
  /** "sealed One Piece": the line under the title ("Sealed One Piece in stock on TCGplayer today"). */
  what: string;
  /** Whether TCGplayer prices are ≈ converted for this visitor (shown in the line under the title). */
  converted?: boolean;
  /** "Shop all" link per store, already tagged. */
  allHref: (store: KitStore) => string;
  /** Extra pages this site keeps it off (on top of kitPathAllowed). */
  pathAllowed?: (path: string) => boolean;
  /**
   * The small Premium line at the foot (owner, 2026-12-17; lib/popup-upsell.ts): `href` is the site's own /premium, `text` replaces
   * the network wording where this site's Premium covers only itself, `onClick` is the site's own Premium beacon. None where the
   * site has no Premium.
   */
  premium?: { href: string; text?: string; onClick?: () => void };
}

function send(k: string, v: string): void {
  try {
    const w = window as unknown as { va?: (...a: unknown[]) => void; vaq?: unknown[][] };
    // Vercel's track() drops an event sent before its script has loaded; this is the queue its own inject() makes.
    if (!w.va) w.va = (...a: unknown[]) => void (w.vaq = w.vaq || []).push(a);
    track("takeover", { k, v });
  } catch {
    /* analytics never gets in the way */
  }
}

const isPhone = () => typeof window !== "undefined" && window.innerWidth < 768;

let lastKey = 0;
let typingWatched = false;
/** A field is focused or a key was pressed in the last 5 s: the visitor is busy. */
function busy(): boolean {
  if (!typingWatched && typeof window !== "undefined") {
    typingWatched = true;
    window.addEventListener("keydown", () => (lastKey = Date.now()), { capture: true, passive: true });
  }
  const a = document.activeElement as HTMLElement | null;
  const field = !!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  return field || Date.now() - lastKey < 5000;
}

function otherDialogOpen(): boolean {
  return [...document.querySelectorAll('[role="dialog"][aria-modal="true"], dialog[open]')].some(
    (d) => !d.hasAttribute("data-takeover") && !d.closest('[aria-hidden="true"], [inert]') && d.getClientRects().length > 0 && getComputedStyle(d).visibility !== "hidden",
  );
}

export function TakeoverKit({ cfg, load }: { cfg: KitConfig; load: (store: KitStore, path: string) => Promise<KitTile[]> }) {
  const path = usePathname() || "/";
  const [tiles, setTiles] = useState<KitTile[] | null>(null);
  const [store, setStore] = useState<KitStore>("tcgplayer");
  const [left, setLeft] = useState<number>(KIT.CLOSE_LOCK_S);
  const openedAt = useRef(0);
  const clicked = useRef(false);
  const sheet = useRef<HTMLDivElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const again = useRef<(() => void) | null>(null);
  const reopenTimer = useRef(0);
  const reopens = useRef(0);
  const open = tiles !== null;
  const loadRef = useRef(load);
  loadRef.current = load;
  const tag = (s: KitArm) => `${s}:${isPhone() ? "phone" : "desktop"}:${KIT.VERSION}`;

  useEffect(() => {
    if (!kitLive(Date.now(), cfg.on, cfg.quiet, process.env.NEXT_PUBLIC_TAKEOVER)) return;
    if (document.documentElement.matches(".capacitor-native")) return;
    const arm = kitArm(cfg.stores, cfg.holdout);
    document.documentElement.dataset.tko = arm;
    if (firstInVisit()) send("arm", tag(arm));
    if (arm === "hold") return;
    if (!kitPathAllowed(path) || (cfg.pathAllowed && !cfg.pathAllowed(path))) return;
    let dead = false;
    let timer = 0;
    again.current = null;
    reopens.current = 0;
    const view = countKitView();
    if (!kitDue(view, kitShown())) return;
    // The tiles are asked for when it is due to open, through the latest `load`: the site's market or region provider often settles
    // in an effect after this one (a first render says "US"), and the first page must still get the visitor's own market.
    const fetchAndOpen = () => {
      if (dead) return;
      void loadRef.current(arm, path).then((got) => {
        if (dead) return;
        const list = got.filter((t) => t.href && t.name).slice(0, KIT.SHOW);
        if (list.length < KIT.MIN_TILES) return void send("empty", tag(arm));
        const tryOpen = () => {
          if (dead || !kitLive(Date.now(), cfg.on, cfg.quiet, process.env.NEXT_PUBLIC_TAKEOVER)) return;
          if (document.visibilityState !== "visible" || busy() || otherDialogOpen()) {
            timer = window.setTimeout(tryOpen, 1500);
            return;
          }
          noteKitShown();
          openedAt.current = Date.now();
          clicked.current = false;
          returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          setStore(arm);
          setLeft(KIT.CLOSE_LOCK_S);
          setTiles(list);
          send("shown", `${tag(arm)}:v${Math.min(view, 9)}`);
        };
        tryOpen();
      });
    };
    again.current = () => {
      if (!dead && kitShown() < KIT.MAX_PER_VISIT) fetchAndOpen();
    };
    timer = window.setTimeout(fetchAndOpen, view <= 1 ? KIT.FIRST_PAGE_MS : KIT.LATER_PAGE_MS);
    return () => {
      dead = true;
      window.clearTimeout(timer);
      window.clearTimeout(reopenTimer.current);
      again.current = null;
    };
    // One count per page: the path is the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  useEffect(() => {
    if (!open || left <= 0) return;
    const t = window.setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [open, left]);

  const close = useCallback(
    (how: string) => {
      if (left > 0 && !clicked.current) return;
      send("close", `${tag(store)}:${how}:${closeBucket(Date.now() - openedAt.current)}`);
      setTiles(null);
      if (reopens.current < KIT.REOPENS_PER_PAGE && again.current) {
        reopens.current += 1;
        window.clearTimeout(reopenTimer.current);
        reopenTimer.current = window.setTimeout(() => again.current?.(), KIT.REOPEN_AFTER_MS);
      }
      const back = returnTo.current;
      if (back?.isConnected) back.focus({ preventScroll: true });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [left, store],
  );

  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    const stops = () => [...(sheet.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])") ?? [])];
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close("esc");
      if (e.key !== "Tab") return;
      const f = stops();
      const at = f.indexOf(document.activeElement as HTMLElement);
      const next = e.shiftKey ? (at <= 0 ? f.length - 1 : at - 1) : at < 0 || at === f.length - 1 ? 0 : at + 1;
      e.preventDefault();
      (f[next] ?? sheet.current)?.focus();
    };
    const hide = () => document.visibilityState === "hidden" && !clicked.current && send("leave", `${tag(store)}:${closeBucket(Date.now() - openedAt.current)}`);
    window.addEventListener("keydown", key);
    document.addEventListener("visibilitychange", hide);
    if (!sheet.current?.contains(document.activeElement)) sheet.current?.focus({ preventScroll: true });
    return () => {
      html.style.overflow = prev;
      window.removeEventListener("keydown", key);
      document.removeEventListener("visibilitychange", hide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, close]);

  if (!tiles) return null;
  const EBAY = store === "ebay";
  const locked = left > 0 && !clicked.current;
  const onPick = (i: number) => {
    clicked.current = true;
    setLeft(0);
    send("click", `${tag(store)}:${i < 0 ? "all" : i + 1}`);
  };
  const rel = "sponsored nofollow noopener";
  const btn = EBAY ? "bg-[#0064d2] hover:bg-[#0053ad]" : "bg-[#1f6fe5] hover:bg-[#1859bd]";
  return (
    <div className="fixed inset-0 z-[90] flex items-stretch justify-center text-neutral-900 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={EBAY ? "Picked for you on eBay (ad)" : "Picked for you on TCGplayer (ad)"} data-takeover>
      <div className="absolute inset-0 bg-black/50" aria-hidden onClick={() => close("backdrop")} />
      <div ref={sheet} tabIndex={-1} className="relative flex max-h-[100dvh] w-full max-w-5xl flex-col overflow-y-auto border-t-[6px] border-t-[#1f6fe5] bg-[#ffffff] p-4 shadow-2xl outline-none focus-visible:ring-2 focus-visible:ring-[#1f6fe5] sm:max-h-[92vh] sm:rounded-2xl sm:p-6">
        <div className="sticky -top-4 z-10 -mx-4 -mt-4 flex items-start gap-3 bg-[#ffffff] px-4 pb-2 pt-4 sm:-top-6 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2">
              <span className="rounded border border-neutral-300 px-1 text-[10px] font-semibold uppercase leading-4 tracking-wide text-neutral-500">Ad</span>
              {EBAY ? (
                <span className="text-lg font-black leading-none tracking-tight" aria-label="eBay">
                  <span className="text-[#e53238]">e</span>
                  <span className="text-[#0064d2]">b</span>
                  <span className="text-[#f5af02]">a</span>
                  <span className="text-[#86b817]">y</span>
                </span>
              ) : (
                <span className="text-lg font-black leading-none tracking-tight" aria-label="TCGplayer">
                  TCG<span className="text-[#1f6fe5]">player</span>
                </span>
              )}
            </p>
            <h2 className="mt-1.5 text-3xl font-black leading-tight sm:text-4xl">Picked for you</h2>
            <p className="mt-0.5 text-sm text-neutral-600">
              {EBAY
                ? `${cap(cfg.what)} you might like, Buy It Now on eBay.`
                : `${cap(cfg.what)} in stock on TCGplayer today${cfg.converted ? " · prices ≈ converted from US$" : ""}.`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => close("x")}
            disabled={locked}
            aria-label={locked ? `Close in ${left} seconds` : "Close"}
            className="-mr-1 -mt-1 grid h-11 min-w-11 shrink-0 place-items-center rounded-full border border-neutral-300 px-2 text-sm font-bold text-neutral-600 enabled:hover:bg-neutral-100 disabled:cursor-wait"
          >
            {locked ? (
              <span className="tabular-nums" aria-hidden>
                {left}
              </span>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            )}
          </button>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
          {tiles.map((t, i) => (
            <a
              key={t.key}
              href={t.href}
              target="_blank"
              rel={rel}
              onClick={() => onPick(i)}
              onAuxClick={() => onPick(i)}
              title={t.price ? `${t.name} · ${t.price}` : t.name}
              className="group flex h-full flex-col rounded-xl border border-neutral-200 bg-[#ffffff] p-2 text-neutral-900 no-underline transition-colors hover:border-[#1f6fe5]"
            >
              <span className="relative block aspect-square w-full overflow-hidden rounded-lg bg-[#ffffff]">
                {t.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={t.image} alt={t.name} loading={i < 4 ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-contain p-1" />
                ) : null}
              </span>
              <span className="mt-1.5 line-clamp-2 h-8 text-xs font-semibold leading-4">{t.name}</span>
              {t.price && !EBAY ? <span className="mt-1 text-lg font-black tabular-nums">{t.price}</span> : null}
              <span className={`${btn} mt-1.5 flex justify-center rounded-lg px-2 py-2 text-sm font-bold text-[#ffffff]`}>{EBAY ? "See deals on eBay" : "View on TCGplayer"}</span>
            </a>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <a href={cfg.allHref(store)} target="_blank" rel={rel} onClick={() => onPick(-1)} onAuxClick={() => onPick(-1)} className={`${btn} rounded-lg px-5 py-2.5 text-base font-bold text-[#ffffff] no-underline`}>
            {EBAY ? `Shop all ${cfg.what} on eBay →` : `Shop all ${cfg.what} on TCGplayer →`}
          </a>
          <button type="button" onClick={() => close("no-thanks")} disabled={locked} className="text-sm font-semibold text-neutral-600 underline-offset-2 enabled:hover:text-neutral-900 enabled:hover:underline disabled:cursor-wait">
            {locked ? `Continue to ${cfg.siteName} in ${left}…` : `No thanks, continue to ${cfg.siteName}`}
          </button>
        </div>
        {cfg.premium ? (
          <p className="mt-3 text-xs leading-snug text-neutral-600">
            <a
              href={cfg.premium.href}
              onClick={() => {
                notePopupUpsellClick(store);
                try {
                  cfg.premium?.onClick?.();
                } catch {
                  /* a beacon never blocks the link */
                }
              }}
              data-popup-upsell
              className="font-semibold text-neutral-700 underline decoration-neutral-300 underline-offset-2 hover:text-neutral-900 hover:decoration-neutral-500"
            >
              <span aria-hidden className="text-[#b7791f]">
                ★{" "}
              </span>
              {cfg.premium.text ?? POPUP_UPSELL_TEXT}
            </a>
          </p>
        ) : null}
        <p className={`${cfg.premium ? "mt-2" : "mt-3"} text-[11px] leading-tight text-neutral-500`}>
          Paid links: {cfg.siteName} may earn a commission from {EBAY ? "eBay" : "TCGplayer"} purchases, at no cost to you.
        </p>
      </div>
    </div>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
