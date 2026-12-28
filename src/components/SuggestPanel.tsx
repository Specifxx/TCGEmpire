"use client";
// "Suggested for you" (lib/suggest-panel.ts has the rules and why; the same file on RiftCompare, DexCompare, MTG Compare and TCG
// Prices). A small card that opens once a visit and minimises to a tab on the right edge: on a phone a low card above the bottom menu
// with a sideways row of products, on a desktop a low corner card with two large photos in view and an arrow to the rest. Not a dialog: no backdrop, no scroll lock, focus is
// never taken, and it steps aside while the visitor types or another dialog or prompt is open. Its styles are its own (`sfy…`) and it
// follows the page's light or dark theme by reading the page's background.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { SUGGEST, countSuggestView, noteMinimised, noteOff, noteOpened, noteSeen, readStart, suggestPreview, type SuggestMode, type SuggestStore } from "@/lib/suggest-panel";
import { bubbleLift, bubblePathAllowed } from "@/lib/deals-bubble";

export interface SuggestItem {
  key: string;
  href: string;
  image: string | null;
  name: string;
  store: SuggestStore;
  /** Already formatted, in the seller's own currency; null: the link is a search. */
  price?: string | null;
}

/**
 * The visit's page count: the page's number and what this browser opened (newest first) where the panel may show, else null.
 * `ready` false: this page is about to be replaced (a region redirect), so it is not counted.
 */
export function useSuggest(path: string, ready: () => boolean = () => true): { view: number; seen: string[] } | null {
  const [state, setState] = useState<{ path: string; view: number; seen: string[] } | null>(null);
  const ok = useRef(ready);
  ok.current = ready;
  useEffect(() => {
    if (!ok.current() || document.documentElement.matches(".capacitor-native")) return;
    suggestPreview();
    const view = countSuggestView();
    const seen = noteSeen(path);
    setState(bubblePathAllowed(path) ? { path, view, seen } : null);
  }, [path]);
  return state && state.path === path ? state : null;
}

export interface SuggestPanelProps {
  /** Event value prefix ("rc", "dex", "mtg", "tcgp"). */
  site: string;
  path: string;
  /** The page's number in the visit (1 = landing). */
  view: number;
  load: () => Promise<{ items: SuggestItem[]; personal: boolean }>;
  /** Takes the visit's one prompt; false: another prompt had it, so this starts minimised. */
  claim: () => boolean;
  /** The site's own outbound link (its buy-click tracking); a plain tagged <a> without it. */
  renderLink?: (t: SuggestItem, i: number, className: string, children: ReactNode) => ReactNode;
  onEvent: (k: string, v: string) => void;
  /** A product was clicked. */
  onPick?: (i: number) => void;
}

/** Pixels between the panel and whatever is below it. */
const REST = 10;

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

/** Something else is asking for the visitor's attention: an open dialog, or one of the sites' own corner prompts. */
const OTHERS = '[role="dialog"], dialog[open], [data-rate-card], [data-return-nudge], [data-leave-nudge], [data-hot-nudge], .premium-slide-in, .above-bottombar';
function interrupted(): boolean {
  return [...document.querySelectorAll<HTMLElement>(OTHERS)].some((d) => {
    if (d.closest('[aria-hidden="true"], [inert]')) return false;
    const r = d.getBoundingClientRect();
    const s = getComputedStyle(d);
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth && s.visibility !== "hidden" && Number(s.opacity) > 0;
  });
}

/** One of the page's own buy buttons (the best price's, a price row's) lies in this box of the screen: those links earn more than this. */
function buyButtonIn(left: number, top: number, bottom: number): boolean {
  return [...document.querySelectorAll<HTMLElement>('a[target="_blank"]')].some((a) => {
    if (a.closest(".sfy")) return false;
    const r = a.getBoundingClientRect();
    if (r.width < 52 || r.height < 30 || r.bottom <= top || r.top >= bottom || r.right <= left) return false;
    const s = getComputedStyle(a);
    return s.backgroundImage !== "none" || !/^(transparent|rgba\(.*, 0\))$/.test(s.backgroundColor);
  });
}

/** Where the card would open, and a little below it: a button about to scroll in would close it again at once. */
function overBuyButton(lift: number): boolean {
  const phone = window.innerWidth <= SUGGEST.PHONE_MAX_W;
  const bottom = window.innerHeight - REST - lift;
  return buyButtonIn(phone ? 0 : window.innerWidth - 372, bottom - (phone ? 186 : 306), window.innerHeight + SUGGEST.CLEAR_BELOW);
}

/** The card or tab as it stands lies on a buy button. Read from its size, not its place: it may be sliding in or out. */
function onBuyButton(self: HTMLElement | null, lift: number): boolean {
  const el = self?.querySelector<HTMLElement>(".sfy-card, .sfy-tab");
  if (!el) return false;
  const s = getComputedStyle(el);
  const bottom = window.innerHeight - REST - lift - (parseFloat(s.marginBottom) || 0);
  return buyButtonIn(window.innerWidth - el.offsetWidth - (parseFloat(s.marginRight) || 0), bottom - el.offsetHeight, bottom);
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

/** The top of the highest bar fixed at the foot of the screen in the panel's columns (the bottom menu, a buy bar), or null. */
function footBarTop(self: HTMLElement | null): number | null {
  const vh = window.innerHeight;
  const vw = window.innerWidth;
  let best: number | null = null;
  for (const x of vw > SUGGEST.PHONE_MAX_W ? [vw - 30, vw - 180, vw - 340] : [24, vw / 2, vw - 24]) {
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

export function SuggestPanel(p: SuggestPanelProps) {
  const [items, setItems] = useState<SuggestItem[]>([]);
  const [personal, setPersonal] = useState(false);
  const [mode, setMode] = useState<SuggestMode>("off");
  const [lift, setLift] = useState(0);
  const [dark, setDark] = useState(false);
  const [aside, setAside] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const openedAt = useRef(0);
  const focusNext = useRef(false);
  const byVisitor = useRef(false);
  const pr = useRef(p);
  pr.current = p;

  const list = useRef<HTMLUListElement>(null);
  const [more, setMore] = useState(true);

  // Events `suggest` {k, v}: v = "<site>:<version>-<shop clicked, or mix>:<phone|desk>[:<detail>]".
  const say = useCallback((k: string, detail?: string, store: SuggestStore | "mix" = "mix") => {
    const q = pr.current;
    const device = window.innerWidth > SUGGEST.PHONE_MAX_W ? "desk" : "phone";
    q.onEvent(k, `${q.site}:${SUGGEST.VERSION}-${store}:${device}${detail ? `:${detail}` : ""}`);
  }, []);

  // One run per page. A card left open on the last page is a tab on this one: it only ever opens itself once a visit.
  useEffect(() => {
    const start = readStart(p.view);
    setMode("off");
    if (start === "off") return;
    let dead = false;
    let timer = 0;
    let waiting = false;
    void pr.current.load().then((got) => {
      const list = got.items.filter((t) => t.href && t.name && t.image).slice(0, SUGGEST.MAX);
      if (dead || list.length < SUGGEST.MIN) return;
      setItems(list);
      setPersonal(got.personal);
      const show = () => {
        if (dead) return;
        if (document.visibilityState !== "visible" || typing() || interrupted()) {
          timer = window.setTimeout(show, 1500);
          return;
        }
        // Waiting as a tab for the page's buy button to scroll away, and the visitor opened, minimised or closed it meanwhile.
        if (start === "card" && waiting && readStart(p.view) !== "card") return;
        const up = bubbleLift(window.innerHeight, footBarTop(root.current), REST);
        setDark(pageIsDark());
        setLift(up);
        if (start === "card" && overBuyButton(up)) {
          waiting = true;
          setMode("tab");
          timer = window.setTimeout(show, 600);
          return;
        }
        if (start === "card" && pr.current.claim()) {
          noteOpened();
          openedAt.current = window.scrollY;
          byVisitor.current = false;
          setMode("card");
          say("shown");
        } else setMode("tab");
      };
      timer = window.setTimeout(show, SUGGEST.APPEAR_MS);
    });
    return () => {
      dead = true;
      window.clearTimeout(timer);
    };
  }, [p.view, p.path, say]);

  const minimise = useCallback(
    (how: string) => {
      if (how !== "scroll" && how !== "buy") {
        noteMinimised(true);
        focusNext.current = true;
      }
      setMode("tab");
      say("minimise", how);
    },
    [say],
  );

  // Above any bar at the foot, out of the way while something else needs the screen, and minimised once the visitor scrolls a
  // screen past it (on a desktop only a card that opened itself and lies over the page, not beside it). At every width a card that
  // opened itself gives way as soon as a buy button scrolls under it, and the tab hides while it would lie on one.
  useEffect(() => {
    if (mode === "off") return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const up = bubbleLift(window.innerHeight, footBarTop(root.current), REST);
      const onBuy = onBuyButton(root.current, up);
      setLift(up);
      setAside(typing() || interrupted() || (mode === "tab" && onBuy));
      setDark(pageIsDark());
      if (mode === "card" && !byVisitor.current && onBuy) minimise("buy");
      else if (mode === "card" && (window.innerWidth <= SUGGEST.PHONE_MAX_W || (window.innerWidth < SUGGEST.CLEAR_W && !byVisitor.current)) && Math.abs(window.scrollY - openedAt.current) > window.innerHeight) minimise("scroll");
    };
    const ask = () => {
      if (!raf) raf = window.requestAnimationFrame(measure);
    };
    ask();
    const iv = window.setInterval(ask, 700);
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
  }, [mode, minimise]);

  // Focus follows the visitor's own press (tab ↔ card), never a card that opened itself.
  useEffect(() => {
    if (!focusNext.current || mode === "off") return;
    focusNext.current = false;
    root.current?.querySelector<HTMLElement>("[data-sfy-focus]")?.focus({ preventScroll: true });
  }, [mode]);

  if (mode === "off" || !items.length) return null;

  const off = (forGood: boolean) => {
    noteOff(forGood);
    setMode("off");
    say("close", forGood ? "forever" : "visit");
  };
  const open = () => {
    noteMinimised(false);
    noteOpened();
    openedAt.current = window.scrollY;
    focusNext.current = true;
    byVisitor.current = true;
    setMode("card");
    say("open");
  };
  const pick = (i: number) => {
    say("click", String(i + 1), items[i].store);
    try {
      p.onPick?.(i);
    } catch {
      /* a beacon never blocks the link */
    }
  };

  return (
    <div ref={root} className={`sfy ${dark ? "sfy-dark" : "sfy-light"}${aside ? " sfy-aside" : ""}`} style={{ bottom: `calc(${REST + lift}px + env(safe-area-inset-bottom))` }} data-sfy={mode}>
      <style>{CSS}</style>
      {mode === "tab" ? (
        <button type="button" className="sfy-tab" data-sfy-focus aria-expanded={false} aria-label="Open suggested products (ad)" onClick={open}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M15 5l-7 7 7 7" />
          </svg>
          <span className="sfy-tabimg">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={items[0].image!} alt={items[0].name} decoding="async" referrerPolicy="no-referrer" />
          </span>
          <span className="sfy-tabtext">For you</span>
        </button>
      ) : (
        <section
          className="sfy-card"
          aria-label="Suggested for you (ad)"
          onKeyDown={(e) => {
            if (e.key === "Escape") minimise("esc");
          }}
        >
          <header className="sfy-head">
            <div className="sfy-title">
              <p className="sfy-h">Suggested for you</p>
              <p className="sfy-sub">
                <span className="sfy-ad">Ad</span> {personal ? "Like what you viewed" : "Popular right now"}
              </p>
            </div>
            <button type="button" className="sfy-btn" data-sfy-focus aria-label="Minimise to the side" title="Minimise" onClick={() => minimise("button")}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12h10M11 7l5 5-5 5M20 5v14" />
              </svg>
            </button>
            <button type="button" className="sfy-btn" aria-label="Close" title="Close" onClick={() => off(false)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </header>
          <div className="sfy-shelf">
          <ul
            ref={list}
            className="sfy-list"
            onScroll={(e) => {
              const l = e.currentTarget;
              setMore(l.scrollLeft + l.clientWidth < l.scrollWidth - 8);
            }}
          >
            {items.map((t, i) => {
              const body = (
                <>
                  <span className="sfy-img">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={t.image!} alt={t.name} loading={i < 4 ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer" />
                  </span>
                  <span className="sfy-info">
                    <span className="sfy-name">{t.name}</span>
                    <span className="sfy-buy">
                      {t.price ? <b className="sfy-price">{t.price}</b> : <b className="sfy-find">See price</b>} <span className="sfy-shop">on {t.store === "ebay" ? "eBay" : "TCGplayer"}</span>
                    </span>
                  </span>
                </>
              );
              return (
                <li key={t.key} onClickCapture={() => pick(i)} onAuxClickCapture={(e) => e.button === 1 && pick(i)}>
                  {p.renderLink ? (
                    p.renderLink(t, i, "sfy-row", body)
                  ) : (
                    <a href={t.href} target="_blank" rel="sponsored nofollow noopener" className="sfy-row">
                      {body}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
          <button type="button" className="sfy-next" aria-label="More suggestions" hidden={!more || items.length < 3} onClick={() => list.current?.scrollBy({ left: list.current.clientWidth - 40, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
          </div>
          <p className="sfy-fine">
            <span>We may earn a commission.</span>
            <button type="button" onClick={() => off(true)}>
              Don&rsquo;t show again
            </button>
          </p>
        </section>
      )}
    </div>
  );
}

// Transform and opacity only, none with prefers-reduced-motion.
const CSS = `
.sfy{--b:#fff;--i:#14181f;--m:#5b6472;--l:#e6e9ee;--h:#f4f6f9;position:fixed;right:0;left:0;z-index:60;display:flex;justify-content:flex-end;pointer-events:none;color:var(--i);font:inherit;line-height:1.3;-webkit-font-smoothing:antialiased;transition:transform .22s ease,opacity .18s ease}
.sfy-dark{--b:#1b1f27;--i:#f2f4f8;--m:#a6afbd;--l:#313743;--h:#262b35}
.sfy-aside{opacity:0;visibility:hidden;transform:translate3d(40px,0,0)}
.sfy *{box-sizing:border-box}
.sfy p,.sfy ul{margin:0;padding:0}
.sfy button{margin:0;border:0;background:none;color:inherit;font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
.sfy button:focus-visible,.sfy a:focus-visible{outline:2px solid #3b7cf5;outline-offset:-2px}
.sfy-card,.sfy-tab{pointer-events:auto;background:var(--b);border:1px solid var(--l);box-shadow:0 10px 32px rgba(10,14,22,.2),0 1px 3px rgba(10,14,22,.1)}
.sfy-dark .sfy-card,.sfy-dark .sfy-tab{box-shadow:0 12px 36px rgba(0,0,0,.55)}
.sfy-card{display:flex;flex-direction:column;width:calc(100% - 16px);margin:0 8px;border-radius:16px;overflow:hidden;transform-origin:100% 80%;animation:sfy-in .26s cubic-bezier(.2,.8,.3,1) both}
.sfy-head{display:flex;align-items:center;gap:0;padding:6px 4px 2px 14px}
.sfy-title{flex:1;min-width:0}
.sfy .sfy-h{font-size:15px;font-weight:700;letter-spacing:-.01em;color:var(--i)}
.sfy .sfy-sub{display:flex;align-items:center;gap:5px;font-size:12px;color:var(--m);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sfy-ad{flex:none;padding:0 5px;border:1px solid currentColor;border-radius:4px;font-size:11px;font-weight:600;line-height:15px}
.sfy .sfy-btn{display:grid;place-items:center;flex:none;width:44px;height:44px;border-radius:12px;color:var(--m)}
.sfy .sfy-btn:hover{background:var(--h);color:var(--i)}
.sfy-shelf{position:relative}
.sfy-list{display:flex;gap:10px;list-style:none;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x proximity;scrollbar-width:none}
.sfy .sfy-list{padding:4px 12px 2px}
.sfy-list::-webkit-scrollbar{display:none}
.sfy-list li{flex:none;width:236px;margin:0;scroll-snap-align:start;scroll-margin-left:12px}
.sfy .sfy-row{display:flex;align-items:center;gap:11px;height:100%;color:var(--i);text-decoration:none}
.sfy-img{flex:none;display:grid;place-items:center;width:84px;height:84px;border-radius:12px;background:radial-gradient(90% 75% at 50% 30%,#fff 35%,#eef0f4 78%,#e2e6ec);overflow:hidden}
.sfy-img img{width:74px;height:74px;object-fit:contain;mix-blend-mode:multiply;transition:transform .25s ease}
.sfy-row:hover .sfy-img img{transform:scale(1.05)}
.sfy-info{display:flex;flex-direction:column;min-width:0;gap:4px}
.sfy-name{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:13px;font-weight:500;line-height:1.3}
.sfy-buy{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 5px;font-size:12px;color:var(--m)}
.sfy-price{font-size:15px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--i)}
.sfy-find{font-size:13px;font-weight:600;color:var(--i)}
.sfy-shop{flex-basis:100%;white-space:nowrap}
.sfy .sfy-next{display:none}
.sfy .sfy-fine{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 6px 0 14px;font-size:12px;color:var(--m)}
.sfy .sfy-fine button{white-space:nowrap;min-height:32px;padding:0 8px;text-decoration:underline;text-underline-offset:2px}
.sfy-tab{display:flex;align-items:center;gap:4px;height:52px;margin-bottom:64px!important;padding:0 7px 0 5px!important;border:1px solid var(--l)!important;border-right:0!important;border-radius:14px 0 0 14px;background:var(--b)!important;color:var(--m)!important;animation:sfy-tab .24s ease-out both}
.sfy-tabimg{display:grid;place-items:center;width:36px;height:36px;border-radius:8px;background:#fff;overflow:hidden}
.sfy-tabimg img{width:34px;height:34px;object-fit:contain}
.sfy-tabtext{display:none;padding:0 5px 0 3px;font-size:13px;font-weight:600;color:var(--i)}
@media (min-width:768px){
.sfy{left:auto}
.sfy-card{width:348px;margin:0 16px 8px 0;border-radius:18px}
.sfy-head{padding:10px 8px 8px 16px}
.sfy .sfy-btn{width:36px;height:36px}
.sfy .sfy-list{padding:0 16px 2px;scroll-padding-left:16px}
.sfy-list li{width:146px;scroll-margin-left:16px}
.sfy .sfy-row{flex-direction:column;align-items:stretch;gap:8px}
.sfy-img{width:146px;height:124px;border-radius:14px}
.sfy-img img{width:112px;height:112px}
.sfy .sfy-next{position:absolute;right:10px;top:44px;display:grid;place-items:center;width:36px;height:36px;border-radius:50%;background:var(--b);color:var(--i);box-shadow:0 0 0 1px var(--l),0 4px 14px rgba(10,14,22,.22)}
.sfy .sfy-next[hidden]{display:none}
.sfy .sfy-fine{margin-top:8px;padding:2px 8px 4px 16px;border-top:1px solid var(--l)}
.sfy-tabtext{display:block}
}
@keyframes sfy-in{from{opacity:0;transform:translate3d(24px,12px,0) scale(.96)}to{opacity:1;transform:none}}
@keyframes sfy-tab{from{opacity:0;transform:translate3d(100%,0,0)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.sfy,.sfy-card,.sfy-tab,.sfy-img img{animation:none!important;transition:none!important}}
`;
