"use client";
// The deals bubble (lib/deals-bubble.ts has the rules and why; the same file on RiftCompare, DexCompare, MTG Compare and TCG Prices).
// A small pill that floats bottom-left, "TCGplayer deals", with a ⋮ menu to hide it; on a phone a tap opens a bottom sheet of
// TCGplayer's sealed deals that scrolls; on a desktop (768px up, db1) a click opens a small panel anchored above the pill, with no
// backdrop: the page keeps scrolling and stays clickable, and Escape or a click anywhere else closes it. Browser only: nothing in the server HTML, so it never shifts the page or shows a crawler
// anything. Styles are its own (the `pbub` block below), so it looks the same on every site and follows the page's light or dark
// theme by reading the page's own background colour.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { BUBBLE, bubbleDismissed, bubbleLift, dismissBubble, type BubbleStore } from "@/lib/deals-bubble";

export interface BubbleTile {
  key: string;
  href: string;
  image: string | null;
  name: string;
  /** Already formatted ("≈" where converted). */
  price?: string | null;
}

export interface DealsBubbleProps {
  /** Event value prefix ("rc", "dex", "mtg", "tcgp"). */
  site: string;
  siteName: string;
  /** "sealed Riftbound": "Sealed Riftbound in stock on TCGplayer today". */
  what: string;
  converted?: boolean;
  /** Which store fills it (lib/deals-bubble.ts bubbleStore; owner, 2026-12-21: half eBay, half TCGplayer). Default TCGplayer. */
  store?: BubbleStore;
  /** "Shop all" on the bubble's store, already tagged. */
  allHref: string;
  /** The page's number in the visit (1 = landing): it never shows before BUBBLE.FROM_VIEW. */
  view: number;
  load: () => Promise<BubbleTile[]>;
  /** The site's own outbound link (its buy-click tracking); a plain tagged <a> without it. */
  renderLink?: (t: BubbleTile, i: number, className: string, children: ReactNode, onPick: () => void) => ReactNode;
  renderAll?: (className: string, children: ReactNode, onPick: () => void) => ReactNode;
  onEvent: (k: string, v: string) => void;
  /** A tile or "Shop all" was clicked (index, -1 for "Shop all"). */
  onPick?: (i: number) => void;
}

let lastKey = 0;
let typingWatched = false;
function busy(): boolean {
  if (!typingWatched) {
    typingWatched = true;
    window.addEventListener("keydown", () => (lastKey = Date.now()), { capture: true, passive: true });
  }
  const a = document.activeElement as HTMLElement | null;
  const field = !!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  return field || Date.now() - lastKey < 5000;
}

function otherDialogOpen(): boolean {
  return [...document.querySelectorAll('[role="dialog"][aria-modal="true"], dialog[open]')].some(
    (d) => !d.hasAttribute("data-pbub") && !d.closest('[aria-hidden="true"], [inert]') && d.getClientRects().length > 0 && getComputedStyle(d).visibility !== "hidden",
  );
}

/** The page's own background is dark (Dex and MTG open dark, TCG Prices light; every site has a toggle). */
function pageIsDark(): boolean {
  const rgb = (el: Element) => {
    const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
    if (!m || m.length < 3 || (m.length > 3 && Number(m[3]) === 0)) return null;
    return m.slice(0, 3).map(Number);
  };
  const c = rgb(document.body) ?? rgb(document.documentElement) ?? [255, 255, 255];
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.25;
}

/** The top edge of the highest bar fixed at the foot of the screen under the bubble's column (the bottom menu, a buy bar; a floating menu up to 48px off the foot counts), or null. */
function obstacleTop(self: HTMLElement | null): number | null {
  const vh = window.innerHeight;
  let best: number | null = null;
  for (const x of [24, 90, 160]) {
    for (const y of [vh - 6, vh - 40, vh - 80]) {
      for (const el of document.elementsFromPoint(x, y)) {
        if (self?.contains(el)) continue;
        let n: Element | null = el;
        while (n && n !== document.body) {
          const pos = getComputedStyle(n).position;
          if (pos === "fixed" || pos === "sticky") {
            const r = n.getBoundingClientRect();
            if (r.bottom >= vh - 48 && r.height < vh * 0.5 && r.height > 0) best = best == null ? r.top : Math.min(best, r.top);
            break;
          }
          n = n.parentElement;
        }
      }
    }
  }
  return best;
}

const REST = 16;

export function DealsBubble(p: DealsBubbleProps) {
  const [tiles, setTiles] = useState<BubbleTile[] | null>(null);
  const [visible, setVisible] = useState(false);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [lift, setLift] = useState(0);
  const [dark, setDark] = useState(false);
  const [drag, setDrag] = useState(0);
  const [wide, setWide] = useState(false);
  const pill = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const openBtn = useRef<HTMLButtonElement>(null);
  const shownSent = useRef(false);
  const startY = useRef<number | null>(null);
  const ev = useRef(p.onEvent);
  ev.current = p.onEvent;
  const store: BubbleStore = p.store ?? "tcgplayer";
  const EBAY = store === "ebay";
  const shop = EBAY ? "eBay" : "TCGplayer";
  const tag = (extra?: string) => `${p.site}:${BUBBLE.VERSION}-${store}${extra ? `:${extra}` : ""}`;

  // Desktop or phone: the panel or the sheet (follows a resize).
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${BUBBLE.PHONE_MAX_W + 1}px)`);
    const set = () => setWide(mq.matches);
    set();
    mq.addEventListener?.("change", set);
    return () => mq.removeEventListener?.("change", set);
  }, []);

  // Load once it is due, then slide in when the visitor is not busy.
  useEffect(() => {
    if (p.view < BUBBLE.FROM_VIEW || bubbleDismissed()) return;
    let dead = false;
    let timer = 0;
    void p.load().then((got) => {
      if (dead) return;
      const list = got.filter((t) => t.href && t.name && t.image).slice(0, BUBBLE.SHEET_MAX);
      if (list.length < BUBBLE.MIN_TILES) return void ev.current("empty", tag());
      setTiles(list);
      const tryShow = () => {
        if (dead) return;
        if (document.visibilityState !== "visible" || busy() || otherDialogOpen()) {
          timer = window.setTimeout(tryShow, 1500);
          return;
        }
        setDark(pageIsDark());
        setVisible(true);
        if (!shownSent.current) {
          shownSent.current = true;
          ev.current("shown", tag(`v${Math.min(p.view, 9)}`));
        }
      };
      timer = window.setTimeout(tryShow, BUBBLE.APPEAR_MS);
    });
    return () => {
      dead = true;
      window.clearTimeout(timer);
    };
    // One run per page (the wrapper remounts it with a new view number).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.view]);

  // Stay clear of the bottom menu and any bar fixed at the foot; tuck away while typing, while another dialog or the ad dock is up.
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    if (!visible || open) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      setLift(bubbleLift(window.innerHeight, obstacleTop(pill.current), REST));
      const html = document.documentElement;
      setTucked(busy() || otherDialogOpen() || html.hasAttribute("data-ad-dock"));
    };
    const ask = () => {
      if (!raf) raf = window.requestAnimationFrame(measure);
    };
    measure();
    const iv = window.setInterval(ask, 700);
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    document.addEventListener("focusin", ask);
    document.addEventListener("focusout", ask);
    return () => {
      window.clearInterval(iv);
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", ask);
      window.removeEventListener("resize", ask);
      document.removeEventListener("focusin", ask);
      document.removeEventListener("focusout", ask);
    };
  }, [visible, open]);

  const closeSheet = useCallback((how: string) => {
    setOpen(false);
    setDrag(0);
    ev.current("close", tag(how));
    window.setTimeout(() => openBtn.current?.focus({ preventScroll: true }), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The desktop panel: nothing held. Escape or a click outside the panel and the pill closes it.
  useEffect(() => {
    if (!open || !wide) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeSheet("esc");
    };
    const away = (e: Event) => {
      const t = e.target as Node;
      if (!sheet.current?.contains(t) && !pill.current?.contains(t)) closeSheet("away");
    };
    window.addEventListener("keydown", key);
    document.addEventListener("pointerdown", away, true);
    sheet.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", away, true);
    };
  }, [open, wide, closeSheet]);

  // The phone sheet: page scroll held, Escape closes, Tab stays inside.
  useEffect(() => {
    if (!open || wide) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return closeSheet("esc");
      if (e.key !== "Tab") return;
      const f = [...(sheet.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])") ?? [])];
      const at = f.indexOf(document.activeElement as HTMLElement);
      const next = e.shiftKey ? (at <= 0 ? f.length - 1 : at - 1) : at < 0 || at === f.length - 1 ? 0 : at + 1;
      e.preventDefault();
      (f[next] ?? sheet.current)?.focus();
    };
    window.addEventListener("keydown", key);
    sheet.current?.focus({ preventScroll: true });
    return () => {
      html.style.overflow = prev;
      window.removeEventListener("keydown", key);
    };
  }, [open, wide, closeSheet]);

  // ⋮ menu: a tap anywhere else closes it.
  useEffect(() => {
    if (!menu) return;
    const away = (e: Event) => {
      if (!pill.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [menu]);

  if (!tiles || !visible) return null;

  const hide = (forGood: boolean) => {
    dismissBubble(forGood);
    setMenu(false);
    setOpen(false);
    setVisible(false);
    ev.current("dismiss", tag(forGood ? "forever" : "visit"));
  };
  const pick = (i: number) => {
    ev.current("click", tag(i < 0 ? "all" : String(i + 1)));
    try {
      p.onPick?.(i);
    } catch {
      /* a beacon never blocks the link */
    }
  };
  const rel = "sponsored nofollow noopener";
  const theme = dark ? "pbub-dark" : "pbub-light";
  const lead = tiles[0];

  const content = (
    <>
      <div
        className="pbub-head"
        onTouchStart={(e) => (startY.current = e.touches[0]?.clientY ?? null)}
        onTouchMove={(e) => {
          if (startY.current == null) return;
          setDrag(Math.max(0, (e.touches[0]?.clientY ?? 0) - startY.current));
        }}
        onTouchEnd={() => {
          const d = drag;
          startY.current = null;
          if (d > 90) closeSheet("swipe");
          else setDrag(0);
        }}
      >
        <span className="pbub-grip" aria-hidden />
        <div className="pbub-headrow">
          <div className="pbub-headtext">
            <p className="pbub-brand">
              <span className="pbub-ad">Ad</span>
              {EBAY ? (
                <span className="pbub-ebay" aria-label="eBay">
                  <i style={{ color: "#e53238" }}>e</i>
                  <i style={{ color: "#0064d2" }}>b</i>
                  <i style={{ color: "#f5af02" }}>a</i>
                  <i style={{ color: "#86b817" }}>y</i>
                </span>
              ) : (
                <span>
                  TCG<b>player</b>
                </span>
              )}
            </p>
            <h2>Deals on {shop}</h2>
            <p className="pbub-note">
              {EBAY ? `${cap(p.what)}, Buy It Now on eBay` : `${cap(p.what)} in stock today${p.converted ? " · prices ≈ converted from US$" : ""}`}
            </p>
          </div>
          <button type="button" className="pbub-x" aria-label="Close" onClick={() => closeSheet("x")}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
      </div>
      <ul className="pbub-list">
        {tiles.map((t, i) => {
          const body = (
            <>
              <span className="pbub-img">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {t.image ? <img src={t.image} alt={t.name} loading={i < 5 ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer" /> : null}
              </span>
              <span className="pbub-info">
                <span className="pbub-name">{t.name}</span>
                {t.price ? <span className="pbub-price">{t.price}</span> : null}
              </span>
              <span className="pbub-go">{EBAY ? "See deals" : "View"}</span>
            </>
          );
          return (
            <li key={t.key}>
              {p.renderLink ? (
                p.renderLink(t, i, "pbub-row", body, () => pick(i))
              ) : (
                <a href={t.href} target="_blank" rel={rel} className="pbub-row" onClick={() => pick(i)} onAuxClick={() => pick(i)}>
                  {body}
                </a>
              )}
            </li>
          );
        })}
      </ul>
      <div className="pbub-foot">
        {p.renderAll ? (
          p.renderAll("pbub-all", <>Shop all {p.what} on {shop} →</>, () => pick(-1))
        ) : (
          <a href={p.allHref} target="_blank" rel={rel} className="pbub-all" onClick={() => pick(-1)} onAuxClick={() => pick(-1)}>
            Shop all {p.what} on {shop} →
          </a>
        )}
        <p className="pbub-fine">
          Paid links: {p.siteName} may earn a commission from {shop} purchases, at no cost to you.{" "}
          <button type="button" onClick={() => hide(true)}>
            Don&rsquo;t show these deals again
          </button>
        </p>
      </div>
    </>
  );

  return (
    <>
      <style>{CSS}</style>
      <div
        ref={pill}
        className={`pbub ${theme}${tucked && !open ? " pbub-tucked" : ""}`}
        style={{ transform: `translate3d(0, ${-lift}px, 0)` }}
        data-pbub
      >
        <button
          ref={openBtn}
          type="button"
          className="pbub-open"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={`${shop} deals (ad): open`}
          onClick={() => {
            setMenu(false);
            if (open) return closeSheet("pill");
            setOpen(true);
            ev.current("open", tag(wide ? "desk" : undefined));
          }}
        >
          <span className="pbub-thumb" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {lead.image ? <img src={lead.image} alt={lead.name} decoding="async" referrerPolicy="no-referrer" /> : null}
            <span className="pbub-count">{tiles.length}</span>
          </span>
          <span className="pbub-text">
            <span className="pbub-title">{shop} deals</span>
            <span className="pbub-sub">
              <span className="pbub-ad">Ad</span> Sealed picks today
            </span>
          </span>
        </button>
        <button type="button" className="pbub-more" aria-label="More options" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <circle cx="12" cy="5" r="2" />
            <circle cx="12" cy="12" r="2" />
            <circle cx="12" cy="19" r="2" />
          </svg>
        </button>
        {menu ? (
          <div className="pbub-menu" role="menu">
            <button type="button" role="menuitem" onClick={() => hide(false)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
              Hide for this visit
            </button>
            <button type="button" role="menuitem" onClick={() => hide(true)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                <circle cx="12" cy="12" r="9" />
                <path d="M5.6 5.6l12.8 12.8" />
              </svg>
              Don&rsquo;t show again
            </button>
          </div>
        ) : null}
      </div>

      {open && wide ? (
        <div ref={sheet} tabIndex={-1} className={`pbub-pop ${theme}`} role="dialog" aria-modal="false" aria-label={`${shop} deals (ad)`} data-pbub style={{ bottom: `calc(${REST + 62 + lift}px + env(safe-area-inset-bottom))` }}>
          {content}
        </div>
      ) : null}
      {open && !wide ? (
        <div className={`pbub-layer ${theme}`} role="dialog" aria-modal="true" aria-label={`${shop} deals (ad)`} data-pbub>
          <div className="pbub-backdrop" aria-hidden onClick={() => closeSheet("backdrop")} />
          <div
            ref={sheet}
            tabIndex={-1}
            className="pbub-sheet"
            style={drag ? { transform: `translate3d(0, ${drag}px, 0)`, transition: "none" } : undefined}
          >
            {content}
          </div>
        </div>
      ) : null}
    </>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Its own styles: the same on every site, whatever its Tailwind tokens. Light page: a dark glass pill and a white sheet; dark page: a
// white pill and a deep grey sheet. Motion only on transform and opacity, and none for prefers-reduced-motion.
const CSS = `
.pbub{position:fixed;left:12px;bottom:calc(${REST}px + env(safe-area-inset-bottom));z-index:70;display:flex;align-items:center;max-width:calc(100vw - 24px);height:52px;padding:0 2px 0 4px;border-radius:999px;font:inherit;-webkit-font-smoothing:antialiased;animation:pbub-in .32s cubic-bezier(.2,.9,.3,1.2) both;transition:transform .25s ease,opacity .2s ease}
@media (min-width:768px){.pbub{left:20px;bottom:20px}.pbub-open:hover .pbub-title{text-decoration:underline;text-underline-offset:2px}.pbub-more:hover{opacity:1}}
.pbub-pop{position:fixed;left:20px;z-index:71;display:flex;flex-direction:column;width:380px;max-width:calc(100vw - 40px);max-height:min(600px,calc(100vh - 120px));border-radius:16px;outline:none;overflow:hidden;font:inherit;-webkit-font-smoothing:antialiased;animation:pbub-pop .18s ease-out both}
.pbub-pop.pbub-light{background:#fff;color:#0f172a;box-shadow:0 18px 50px rgba(0,0,0,.22),0 0 0 1px rgba(15,23,42,.08)}
.pbub-pop.pbub-dark{background:#15181e;color:#f1f5f9;box-shadow:0 18px 50px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.09)}
.pbub-pop .pbub-head{padding:14px 14px 10px;touch-action:auto}
.pbub-pop .pbub-grip{display:none}
.pbub-pop .pbub-head h2{font-size:18px}
.pbub-pop .pbub-x{width:34px;height:34px}
.pbub-pop .pbub-list{padding:4px 8px}
.pbub-pop .pbub-row:hover{background:rgba(127,127,127,.09)}
.pbub-pop .pbub-img{width:52px;height:52px}
.pbub-pop .pbub-img img{width:44px;height:44px}
.pbub-pop .pbub-name{font-size:13px}
.pbub-pop .pbub-price{font-size:15px}
.pbub-pop .pbub-go{padding:6px 12px;font-size:12.5px}
.pbub-pop .pbub-foot{padding:10px 14px 12px}
.pbub-pop .pbub-all{padding:10px 14px;font-size:14px}
.pbub-light.pbub-pop .pbub-head{border-bottom:1px solid #eef0f3}
.pbub-dark.pbub-pop .pbub-head{border-bottom:1px solid rgba(255,255,255,.07)}
.pbub-light.pbub-pop .pbub-foot{border-top:1px solid #eef0f3}
.pbub-dark.pbub-pop .pbub-foot{border-top:1px solid rgba(255,255,255,.07)}
.pbub-light.pbub-pop .pbub-list li+li .pbub-row{box-shadow:0 -1px 0 #f1f3f6}
.pbub-dark.pbub-pop .pbub-list li+li .pbub-row{box-shadow:0 -1px 0 rgba(255,255,255,.05)}
.pbub.pbub-light{background:rgba(17,20,27,.9);color:#fff;border:1px solid rgba(255,255,255,.08);box-shadow:0 10px 30px rgba(0,0,0,.28),0 2px 6px rgba(0,0,0,.16);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
.pbub.pbub-dark{background:#fff;color:#0f172a;border:1px solid rgba(15,23,42,.08);box-shadow:0 10px 30px rgba(0,0,0,.5),0 2px 6px rgba(0,0,0,.3)}
.pbub-tucked{opacity:0;pointer-events:none;transform:translate3d(-130%,0,0)!important}
.pbub button{font:inherit;color:inherit;background:none;border:0;margin:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
.pbub-open{display:flex;align-items:center;gap:10px;height:48px;padding:0 6px 0 0;border-radius:999px;text-align:left}
.pbub-thumb{position:relative;flex:none;width:44px;height:44px;border-radius:999px;background:#fff;box-shadow:inset 0 0 0 1px rgba(15,23,42,.08)}
.pbub-thumb img{position:absolute;inset:5px;width:34px;height:34px;object-fit:contain}
.pbub-count{position:absolute;right:-3px;top:-3px;min-width:18px;height:18px;padding:0 4px;border-radius:999px;background:#1f6fe5;color:#fff;font-size:10.5px;font-weight:800;line-height:18px;text-align:center;box-shadow:0 0 0 2px rgba(17,20,27,.9)}
.pbub-dark .pbub-count{box-shadow:0 0 0 2px #fff}
.pbub-text{display:flex;flex-direction:column;min-width:0;line-height:1.15}
.pbub-title{font-size:14px;font-weight:800;letter-spacing:-.01em;white-space:nowrap}
.pbub-sub{display:flex;align-items:center;gap:5px;margin-top:2px;font-size:11.5px;font-weight:500;opacity:.72;white-space:nowrap}
.pbub-ad{display:inline-block;padding:0 4px;border:1px solid currentColor;border-radius:4px;font-size:9px;font-weight:700;letter-spacing:.04em;line-height:13px;text-transform:uppercase;opacity:.9}
.pbub-more{display:grid;place-items:center;width:40px;height:44px;border-radius:999px;opacity:.75}
.pbub-more:active,.pbub-open:active{opacity:.6}
.pbub-light .pbub-more{border-left:1px solid rgba(255,255,255,.12);border-radius:0 999px 999px 0}
.pbub-dark .pbub-more{border-left:1px solid rgba(15,23,42,.1);border-radius:0 999px 999px 0}
.pbub-menu{position:absolute;left:0;bottom:calc(100% + 8px);min-width:220px;padding:6px;border-radius:14px;background:#fff;color:#0f172a;box-shadow:0 14px 40px rgba(0,0,0,.3),0 0 0 1px rgba(15,23,42,.06);animation:pbub-pop .16s ease-out both}
.pbub-dark .pbub-menu{background:#1f232b;color:#f1f5f9;box-shadow:0 14px 40px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.08)}
.pbub-menu button{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;padding:0 12px;border-radius:9px;font-size:14px;font-weight:600;text-align:left}
.pbub-menu button:active{background:rgba(127,127,127,.15)}
.pbub-menu svg{opacity:.6}
.pbub-layer{position:fixed;inset:0;z-index:95;display:flex;align-items:flex-end;justify-content:center}
.pbub-backdrop{position:absolute;inset:0;background:rgba(0,0,0,.5);animation:pbub-fade .2s ease both}
.pbub-sheet{position:relative;display:flex;flex-direction:column;width:100%;max-height:84dvh;border-radius:20px 20px 0 0;outline:none;overflow:hidden;animation:pbub-up .3s cubic-bezier(.2,.9,.3,1) both;transition:transform .2s ease;padding-bottom:env(safe-area-inset-bottom)}
.pbub-light .pbub-sheet{background:#fff;color:#0f172a}
.pbub-dark .pbub-sheet{background:#15181e;color:#f1f5f9;box-shadow:0 -1px 0 rgba(255,255,255,.08)}
.pbub-head{flex:none;padding:8px 16px 10px;touch-action:none}
.pbub-light .pbub-head{border-bottom:1px solid #eef0f3}
.pbub-dark .pbub-head{border-bottom:1px solid rgba(255,255,255,.07)}
.pbub-grip{display:block;width:40px;height:5px;margin:0 auto 10px;border-radius:999px;background:currentColor;opacity:.18}
.pbub-headrow{display:flex;align-items:flex-start;gap:12px}
.pbub-headtext{flex:1;min-width:0}
.pbub-brand{display:flex;align-items:center;gap:8px;margin:0;font-size:15px;font-weight:900;letter-spacing:-.01em}
.pbub-brand b{color:#1f6fe5;font-weight:900}
.pbub-dark .pbub-brand b{color:#6ea3ff}
.pbub-brand .pbub-ad{opacity:.55}
.pbub-ebay{font-size:17px;letter-spacing:-.04em}.pbub-ebay i{font-style:normal;font-weight:900}
.pbub-head h2{margin:4px 0 0;font-size:22px;font-weight:900;line-height:1.15;letter-spacing:-.02em}
.pbub-note{margin:2px 0 0;font-size:13px;opacity:.62}
.pbub-x{display:grid;place-items:center;flex:none;width:40px;height:40px;margin:-2px -6px 0 0;border:0;border-radius:999px;background:rgba(127,127,127,.12);color:inherit;cursor:pointer}
.pbub-list{flex:1;margin:0;padding:6px 10px;list-style:none;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
.pbub-list li{margin:0;padding:0}
.pbub-row{display:flex;align-items:center;gap:12px;padding:8px 6px;border-radius:12px;color:inherit!important;text-decoration:none!important}
.pbub-row:active{background:rgba(127,127,127,.1)}
.pbub-light .pbub-list li+li .pbub-row{box-shadow:0 -1px 0 #f1f3f6}
.pbub-dark .pbub-list li+li .pbub-row{box-shadow:0 -1px 0 rgba(255,255,255,.05)}
.pbub-img{position:relative;flex:none;width:64px;height:64px;border-radius:10px;background:#fff;box-shadow:inset 0 0 0 1px rgba(15,23,42,.07);overflow:hidden}
.pbub-img img{position:absolute;inset:4px;width:56px;height:56px;object-fit:contain}
.pbub-info{display:flex;flex:1;flex-direction:column;min-width:0}
.pbub-name{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:13.5px;font-weight:650;line-height:1.3}
.pbub-price{margin-top:3px;font-size:17px;font-weight:850;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
.pbub-go{flex:none;padding:8px 14px;border-radius:999px;background:#1f6fe5;color:#fff;font-size:13px;font-weight:800}
.pbub-foot{flex:none;padding:10px 16px 14px}
.pbub-light .pbub-foot{border-top:1px solid #eef0f3}
.pbub-dark .pbub-foot{border-top:1px solid rgba(255,255,255,.07)}
.pbub-all{display:flex;justify-content:center;box-sizing:border-box;width:100%;padding:12px 16px;border-radius:12px;background:#1f6fe5;color:#fff!important;font-size:15px;font-weight:800;text-decoration:none!important}
.pbub-fine{margin:10px 0 0;font-size:11px;line-height:1.4;opacity:.6}
.pbub-fine button{padding:0;border:0;background:none;color:inherit;font:inherit;font-weight:700;text-decoration:underline;text-underline-offset:2px;cursor:pointer}
@keyframes pbub-in{from{opacity:0;transform:translate3d(0,24px,0) scale(.92)}to{opacity:1}}
@keyframes pbub-pop{from{opacity:0;transform:translate3d(0,6px,0) scale(.97)}to{opacity:1}}
@keyframes pbub-up{from{transform:translate3d(0,100%,0)}to{transform:none}}
@keyframes pbub-fade{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){.pbub,.pbub-menu,.pbub-sheet,.pbub-backdrop,.pbub-pop{animation:none!important;transition:none!important}}
`;
