"use client";
// The "last looked at" bar (lib/last-looked.ts has the rules and why; the same file on RiftCompare, DexCompare and MTG Compare). One
// line at the foot of the screen, like a video's mini player: the product just opened, its eBay and TCGplayer price, and ✕. Not a dialog:
// focus is never taken, nothing is locked. Its styles are its own (`llk…`); it follows the page's light or dark theme.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { LOOKED, LOOKED_EVENT, closeLooked, dropLooked, liftOver, lookedLinks, lookedPathAllowed, readLooked, type LookedItem, type LookedLink, type LookedShop } from "@/lib/last-looked";

export interface LastLookedProps {
  /** Event value prefix ("rc", "dex", "mtg"). */
  site: string;
  path: string;
  /** Shown while nothing was opened in this visit: a product opened before that is now cheaper. */
  fallback?: LookedItem | null;
  /** The site's own outbound link (its buy-click tracking), rel sponsored. */
  renderLink: (item: LookedItem, l: LookedLink & { shop: LookedShop }, className: string, children: ReactNode) => ReactNode;
  /** `looked` {k: shown|click|open|close, v: "<site>:<version>-<shop or bar>:<phone|desk>[:find]"}. */
  onEvent: (k: string, v: string) => void;
}

const PHONE_MAX_W = 767;
/** Pixels between the bar and whatever is below it. */
const REST = 8;

let lastKey = 0;
let typingWatched = false;
function typing(): boolean {
  if (!typingWatched) {
    typingWatched = true;
    window.addEventListener("keydown", (e) => { if (e.key.length === 1 || e.key === "Backspace") lastKey = Date.now(); }, { capture: true, passive: true });
  }
  const a = document.activeElement as HTMLElement | null;
  return (!!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) || Date.now() - lastKey < 5000;
}

/** Something else has the visitor's attention: an open dialog, or one of the sites' own corner prompts. */
const OTHERS = '[role="dialog"], dialog[open], [data-rate-card], [data-return-nudge], [data-leave-nudge], [data-hot-nudge], .premium-slide-in, .above-bottombar';
function interrupted(): boolean {
  return [...document.querySelectorAll<HTMLElement>(OTHERS)].some((d) => {
    if (d.closest('[aria-hidden="true"], [inert]')) return false;
    const r = d.getBoundingClientRect();
    const s = getComputedStyle(d);
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth && s.visibility !== "hidden" && Number(s.opacity) > 0;
  });
}

/** One of the page's own buy buttons lies under the bar: those links earn more than this. Read from its size, as it may be sliding. */
function onBuyButton(self: HTMLElement | null, lift: number): boolean {
  const el = self?.querySelector<HTMLElement>(".llk-bar");
  if (!el) return false;
  const bottom = window.innerHeight - REST - lift;
  const top = bottom - el.offsetHeight;
  const left = (window.innerWidth - el.offsetWidth) / 2;
  const right = left + el.offsetWidth;
  return [...document.querySelectorAll<HTMLElement>('a[target="_blank"]')].some((a) => {
    if (self!.contains(a)) return false;
    const r = a.getBoundingClientRect();
    if (r.width < 52 || r.height < 30 || r.bottom <= top || r.top >= bottom || r.right <= left || r.left >= right) return false;
    const s = getComputedStyle(a);
    return s.backgroundImage !== "none" || !/^(transparent|rgba\(.*, 0\))$/.test(s.backgroundColor);
  });
}

function pageIsDark(): boolean {
  const rgb = (el: Element) => {
    const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
    if (!m || m.length < 3 || (m.length > 3 && Number(m[3]) === 0)) return null;
    return m.slice(0, 3).map(Number);
  };
  const [r, g, b] = rgb(document.body) ?? rgb(document.documentElement) ?? [255, 255, 255];
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.45;
}

/** The top of the highest bar fixed at the foot of the screen (the bottom menu, an ad dock), or null. */
function footBarTop(self: HTMLElement | null): number | null {
  const vh = window.innerHeight;
  const vw = window.innerWidth;
  let best: number | null = null;
  for (const x of [Math.max(24, vw / 2 - 250), vw / 2, Math.min(vw - 24, vw / 2 + 250)]) {
    for (const y of [vh - 6, vh - 40, vh - 80]) {
      for (const el of document.elementsFromPoint(x, y)) {
        if (self?.contains(el)) continue;
        for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
          const pos = getComputedStyle(n).position;
          if (pos !== "fixed" && pos !== "sticky") continue;
          const r = n.getBoundingClientRect();
          if (r.bottom >= vh - 48 && r.height < vh * 0.5 && r.height > 0) best = best == null ? r.top : Math.min(best, r.top);
          break;
        }
      }
    }
  }
  return best;
}

/** Products whose showing was already counted on this page load. */
const counted = new Set<string>();

export function LastLooked({ site, path, fallback = null, renderLink, onEvent }: LastLookedProps) {
  const [looked, setLooked] = useState<LookedItem | null>(null);
  const [closedFallback, setClosedFallback] = useState(false);
  const [lift, setLift] = useState(0);
  const [dark, setDark] = useState(false);
  // Out of the way until the first measure says the screen is free.
  const [aside, setAside] = useState(true);
  const root = useRef<HTMLDivElement>(null);
  const ev = useRef(onEvent);
  ev.current = onEvent;

  useEffect(() => {
    const sync = () => setLooked(readLooked());
    sync();
    window.addEventListener(LOOKED_EVENT, sync);
    return () => window.removeEventListener(LOOKED_EVENT, sync);
  }, [path]);

  const found = !looked && !closedFallback && !!fallback;
  const item = looked ?? (closedFallback ? null : fallback);
  const on = !!item && lookedPathAllowed(path) && (typeof document === "undefined" || !document.documentElement.matches(".capacitor-native"));
  const key = on ? item!.key : null;

  const say = useCallback(
    (k: string, what: LookedShop | "bar" = "bar") => {
      const device = window.innerWidth > PHONE_MAX_W ? "desk" : "phone";
      ev.current(k, `${site}:${LOOKED.VERSION}-${what}:${device}${found ? ":find" : ""}`);
    },
    [site, found],
  );

  useEffect(() => {
    if (!key) {
      setAside(true);
      return;
    }
    let raf = 0;
    const measure = () => {
      raf = 0;
      const up = liftOver(window.innerHeight, footBarTop(root.current), REST);
      const hide = typing() || interrupted() || onBuyButton(root.current, up);
      setLift(up);
      setDark(pageIsDark());
      setAside(hide);
      if (!hide && document.visibilityState === "visible" && !counted.has(key)) {
        counted.add(key);
        say("shown");
      }
    };
    const ask = () => {
      if (!raf) raf = window.requestAnimationFrame(measure);
    };
    ask();
    const iv = window.setInterval(ask, 500);
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    document.addEventListener("focusin", ask);
    return () => {
      window.clearInterval(iv);
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", ask);
      window.removeEventListener("resize", ask);
      document.removeEventListener("focusin", ask);
    };
  }, [key, say]);

  if (!on || !item) return null;

  const gone = () => {
    setClosedFallback(true);
    dropLooked();
  };
  // The link opens first: the bar leaves after the browser has followed it.
  const pick = (shop: LookedShop) => {
    say("click", shop);
    window.setTimeout(gone, 300);
  };

  return (
    <div ref={root} className={`llk ${dark ? "llk-dark" : ""}${aside ? " llk-aside" : ""}`} style={{ bottom: `calc(${REST + lift}px + env(safe-area-inset-bottom))` }} data-llk={aside ? "aside" : "shown"}>
      <style>{CSS}</style>
      <section className="llk-bar" aria-label="The product you last looked at (ad)">
        <Link href={item.page} prefetch={false} className="llk-item" onClick={() => say("open")}>
          <span className="llk-img">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item.image} alt={item.name} decoding="async" referrerPolicy="no-referrer" />
          </span>
          <span className="llk-text">
            <span className="llk-name">{item.name}</span>
            <span className="llk-sub">
              <span className="llk-ad">Ad</span> <span className={item.note ? "llk-note" : undefined}>{item.note ?? "Last viewed"}</span>
            </span>
          </span>
        </Link>
        {lookedLinks(item).map((l) => (
          <span key={l.shop} className="llk-cell" onClickCapture={() => pick(l.shop)} onAuxClickCapture={(e) => e.button === 1 && pick(l.shop)}>
            {renderLink(
              item,
              l,
              `llk-buy llk-${l.shop}`,
              <>
                <span className="llk-shop">{l.shop === "ebay" ? "eBay" : "TCGplayer"}</span>
                <b className="llk-price">{l.price ?? (l.shop === "ebay" ? "Search" : "See price")}</b>
              </>,
            )}
          </span>
        ))}
        <button
          type="button"
          className="llk-x"
          aria-label="Close"
          onClick={() => {
            say("close");
            setClosedFallback(true);
            closeLooked();
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </section>
    </div>
  );
}

// Transform and opacity only, none with prefers-reduced-motion.
const CSS = `
.llk{--b:#fff;--i:#14181f;--m:#5b6472;--l:#dfe3e9;--k:#14181f;--ki:#fff;position:fixed;left:0;right:0;z-index:40;display:flex;justify-content:center;padding:0 8px;pointer-events:none;color:var(--i);font:inherit;line-height:1.25;transition:transform .24s cubic-bezier(.2,.8,.3,1),opacity .18s ease}
.llk-dark{--b:#1b1f27;--i:#f2f4f8;--m:#a6afbd;--l:#363d4a;--k:#f2f4f8;--ki:#14181f}
.llk-aside{opacity:0;visibility:hidden;transform:translate3d(0,24px,0)}
.llk *{box-sizing:border-box}
.llk-bar{pointer-events:auto;display:flex;align-items:center;gap:6px;width:100%;max-width:600px;height:62px;padding:0 0 0 6px;border:1px solid var(--l);border-radius:16px;background:var(--b);box-shadow:0 10px 30px rgba(10,14,22,.2),0 1px 3px rgba(10,14,22,.1)}
.llk-dark .llk-bar{box-shadow:0 12px 34px rgba(0,0,0,.55)}
.llk .llk-item{display:flex;align-items:center;gap:8px;flex:1;min-width:0;height:100%;color:var(--i);text-decoration:none}
.llk-img{flex:none;display:grid;place-items:center;width:48px;height:48px;border-radius:11px;background:#fff;overflow:hidden}
.llk-img img{width:46px;height:46px;object-fit:contain}
.llk-text{display:flex;flex-direction:column;gap:2px;min-width:0}
.llk-name{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:12px;font-weight:600;line-height:1.2}
.llk-sub{display:flex;align-items:center;gap:4px;font-size:11px;line-height:14px;color:var(--m);white-space:nowrap;overflow:hidden}
.llk-ad{flex:none;padding:0 4px;border:1px solid currentColor;border-radius:4px;font-size:10px;font-weight:600;line-height:12px}
.llk-note{font-weight:700;color:var(--i)}
.llk-cell{flex:none;display:flex}
.llk .llk-buy{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:78px;height:46px;padding:0 8px;border-radius:11px;text-decoration:none;white-space:nowrap;transition:filter .15s ease}
.llk .llk-buy:hover{filter:brightness(1.12)}
.llk .llk-ebay{background:#0064d2;color:#fff}
.llk .llk-tcgplayer{background:var(--k);color:var(--ki)}
.llk-shop{font-size:11px;font-weight:500;line-height:14px}
.llk-price{font-size:14px;font-weight:700;line-height:17px;font-variant-numeric:tabular-nums}
.llk .llk-x{display:grid;place-items:center;flex:none;width:34px;height:60px;margin:0;padding:0 4px 0 0;border:0;background:none;color:var(--m);cursor:pointer}
.llk .llk-x:hover{color:var(--i)}
.llk a:focus-visible,.llk button:focus-visible{outline:2px solid #3b7cf5;outline-offset:1px}
@media (min-width:768px){
.llk-bar{max-width:640px;height:68px;gap:8px;padding-left:9px}
.llk .llk-item{gap:12px}
.llk-img{width:52px;height:52px}
.llk-img img{width:50px;height:50px}
.llk-name{font-size:14px}
.llk-sub{font-size:12px}
.llk .llk-buy{min-width:108px;height:50px;padding:0 14px}
.llk-shop{font-size:12px}
.llk-price{font-size:16px;line-height:19px}
.llk .llk-x{width:40px}
}
@media (prefers-reduced-motion:reduce){.llk,.llk .llk-buy{transition:none}}
`;
