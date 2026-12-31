"use client";

// The collection as a binder (owner, 2026-12-31; lib/binder.ts). One button on the collection page; pressed, a full-screen binder opens:
// the cover swings back, cards sit in nine-pocket pages (boxes and packs in four larger ones), and pages turn by swipe, arrow keys, the
// buttons or the set tabs. A pocket pressed lifts its card out for a closer look and the way to its prices. It never opens by itself.
// The same file in every Compare Empire site with a collection; port fixes by hand. Each site passes its own list and links.
//
// Motion is transforms and opacity only, and off for visitors who ask for less. Only the sheets near the open page are in the document.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from "react";
import {
  atForPage,
  binderGroups,
  binderPages,
  BINDER_SORTS,
  lastAt,
  largePhoto,
  pagesAt,
  POCKETS,
  sheets,
  sortBinder,
  stepToward,
  type BinderItem,
  type BinderPage,
  type BinderSort,
} from "@/lib/binder";
import "./binder.css";

const COVERS = [
  { key: "site", label: "Site colour", css: "var(--bk-site)" },
  { key: "black", label: "Black", css: "#23252b" },
  { key: "navy", label: "Navy", css: "#1f3a68" },
  { key: "wine", label: "Wine red", css: "#7c2338" },
  { key: "forest", label: "Forest green", css: "#1f5b45" },
] as const;
type CoverKey = (typeof COVERS)[number]["key"];

const PREFS = "ce_binder_v1";
interface Prefs {
  cover: CoverKey;
  sort: BinderSort;
  prices: boolean;
}
const DEFAULTS: Prefs = { cover: "site", sort: "set", prices: true };

function readPrefs(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS) ?? "{}") as Partial<Prefs>;
    return {
      cover: COVERS.some((c) => c.key === p.cover) ? p.cover! : DEFAULTS.cover,
      sort: BINDER_SORTS.some((s) => s.key === p.sort) ? p.sort! : DEFAULTS.sort,
      prices: p.prices !== false,
    };
  } catch {
    return DEFAULTS;
  }
}

/** The page behind may be light or dark by a class, an attribute or the system: read the colour it really has. */
function pageTone(): "light" | "dark" {
  for (const el of [document.body, document.documentElement]) {
    const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g)?.map(Number);
    if (m && m.length >= 3 && (m[3] ?? 1) > 0.5) return 0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2] < 128 ? "dark" : "light";
  }
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const hidden = (yes: boolean) => (yes ? ({ inert: "" } as object) : {});

export interface BinderProps {
  items: BinderItem[];
  /** Today's total, one per market, already formatted. */
  totals: string[];
  /** On the cover, e.g. the site's name. */
  site: string;
  onOpen?: (items: number) => void;
  /** False where the list carries no dates: "Newest first" is then not offered. */
  dated?: boolean;
  className?: string;
}

/** The button: a small closed binder with the top cards looking out of it. */
export function BinderButton({ items, totals, site, onOpen, dated = true, className = "" }: BinderProps) {
  const [open, setOpen] = useState(false);
  const pushed = useRef(false);
  const top = useMemo(() => sortBinder(items.filter((i) => i.image), "value").slice(0, 3), [items]);
  const pages = useMemo(() => binderPages(sortBinder(items, "added")).length, [items]);
  const units = items.reduce((n, i) => n + i.qty, 0);

  // The phone's Back button closes the binder instead of leaving the page.
  useEffect(() => {
    if (!open) return;
    const back = () => {
      pushed.current = false;
      setOpen(false);
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [open]);

  if (!items.length) return null;
  const show = () => {
    try {
      history.pushState({ ...history.state, binder: 1 }, "", location.href);
      pushed.current = true;
    } catch {
      pushed.current = false;
    }
    setOpen(true);
    onOpen?.(items.length);
  };
  const close = () => {
    if (pushed.current) history.back();
    else setOpen(false);
  };
  return (
    <>
      <button type="button" className={`bk-open ${className}`} onClick={show} aria-haspopup="dialog" data-binder-open>
        <span className="bk-mini" aria-hidden="true">
          {top.map((i, n) => (
            <img key={i.id} src={i.image!} alt={i.name} loading="lazy" decoding="async" className={`bk-mini-card is-${n}`} />
          ))}
          <span className="bk-mini-cover">
            <span />
          </span>
        </span>
        <span className="bk-open-text">
          <strong>Open my binder</strong>
          <span>
            {units === 1 ? "1 item" : `${units.toLocaleString("en-US")} items`} on {pages === 1 ? "1 page" : `${pages} pages`}. Turn them like the real thing.
          </span>
        </span>
        <svg className="bk-open-arrow" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m9 5 7 7-7 7" />
        </svg>
      </button>
      {open && <Binder items={items} totals={totals} site={site} dated={dated} onClose={close} />}
    </>
  );
}

interface Size {
  two: boolean;
  w: number;
  h: number;
}

/** The largest page that fits: three real card pockets wide and three high, with their price lines. */
function fit(width: number, height: number, prices: boolean): Size {
  const two = width >= 860 && width > height * 0.95;
  const side = two ? 76 : 14; // room for the set tabs and the sheets' edges
  const [hole, pad, gap, line] = two ? [30, 14, 9, prices ? 19 : 0] : [20, 9, 6, prices ? 18 : 0];
  const across = hole + 2 * pad + 2 * gap;
  const down = 2 * pad + 2 * gap + 3 * line;
  const room = two ? (width - 2 * side) / 2 : width - 2 * side;
  const card = Math.max(56, Math.min((room - across) / 3, ((height - 12 - down) / 3) * (63 / 88), 190));
  return { two, w: Math.floor(card * 3 + across), h: Math.floor(card * (88 / 63) * 3 + down) };
}

function Binder({ items, totals, site, dated = true, onClose }: Omit<BinderProps, "onOpen" | "className"> & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const book = useRef<HTMLDivElement>(null);
  const [prefs, setPrefs] = useState<Prefs>(readPrefs);
  const [tone, setTone] = useState<"light" | "dark">("dark");
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const [at, setAt] = useState(0);
  const [lifted, setLifted] = useState<{ item: BinderItem; from: DOMRect | null } | null>(null);
  const goal = useRef(0);
  const now = useRef(0);
  const riffle = useRef<ReturnType<typeof setTimeout>>();

  const sorted = useMemo(() => sortBinder(items, prefs.sort), [items, prefs.sort]);
  const pages = useMemo(() => binderPages(sorted), [sorted]);
  const groups = useMemo(() => binderGroups(pages), [pages]);
  const size = box ? fit(box.w, box.h, prefs.prices) : null;
  const two = size?.two ?? false;
  const last = lastAt(pages.length, two);
  const inView = pagesAt(at, pages.length, two);

  const save = (p: Partial<Prefs>) =>
    setPrefs((old) => {
      const next = { ...old, ...p };
      try {
        localStorage.setItem(PREFS, JSON.stringify(next));
      } catch {
        /* private mode: kept for this look only */
      }
      return next;
    });

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    setTone(pageTone());
    d.showModal();
    d.focus(); // the binder itself, not its first button, so the arrow keys work and no ring shows
    const before = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    if (stage.current) ro.observe(stage.current);
    return () => {
      ro.disconnect();
      clearTimeout(riffle.current);
      document.documentElement.style.overflow = before;
      if (d.open) d.close();
    };
  }, []);

  /** Go to a place, turning every sheet on the way: a far one is riffled to, never cut to. */
  const go = useCallback(
    (to: number) => {
      goal.current = Math.max(0, Math.min(last, to));
      clearTimeout(riffle.current);
      const step = () => {
        now.current = stepToward(now.current, goal.current);
        setAt(now.current);
        if (now.current !== goal.current) riffle.current = setTimeout(step, 130);
      };
      step();
    },
    [last],
  );

  // The cover opens on its own once the binder has landed.
  const ready = !!size;
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => go(1), calm() ? 0 : 520);
    return () => clearTimeout(t);
    // once, when the binder is first drawn
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Turning the phone, or removing items, keeps the page in view.
  const seen = useRef(1);
  if (inView.length) seen.current = inView[0];
  const wasTwo = useRef(two);
  useEffect(() => {
    if (wasTwo.current !== two && at > 0) {
      const to = Math.min(last, atForPage(seen.current, two));
      goal.current = now.current = to;
      setAt(to);
    } else if (at > last) {
      goal.current = now.current = last;
      setAt(last);
    }
    wasTwo.current = two;
  }, [two, last, at]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (lifted || (e.target as HTMLElement).tagName === "SELECT") return;
      const to = { ArrowRight: goal.current + 1, PageDown: goal.current + 1, ArrowLeft: goal.current - 1, PageUp: goal.current - 1, Home: 1, End: last }[e.key];
      if (to == null) return;
      e.preventDefault();
      go(to);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [go, last, lifted]);

  // A sheet follows the finger, and falls to the side it was let go on.
  const drag = useRef<{ x: number; y: number; t: number; el: HTMLElement | null; dir: 0 | 1 | -1; p: number } | null>(null);
  const swallow = useRef(false);
  const down = (e: RPointerEvent) => {
    swallow.current = false;
    if (e.button === 0 && at > 0) drag.current = { x: e.clientX, y: e.clientY, t: performance.now(), el: null, dir: 0, p: 0 };
  };
  const move = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d || !size) return;
    const dx = e.clientX - d.x;
    if (!d.dir) {
      if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(e.clientY - d.y)) return;
      const dir = dx < 0 ? 1 : -1;
      // Forward turns the sheet on top at the right; back, the one last turned. The cover is closed with the buttons only.
      if (dir === 1 ? at >= last : at <= 1) {
        drag.current = null;
        return;
      }
      d.dir = dir;
      d.el = book.current?.querySelector<HTMLElement>(`[data-leaf="${dir === 1 ? at : at - 1}"]`) ?? null;
      swallow.current = true;
      book.current?.setPointerCapture(e.pointerId);
    }
    d.p = Math.max(0, Math.min(1, (-dx * d.dir) / (size.w * (two ? 1.6 : 0.95))));
    if (!d.el) return;
    const turned = d.dir === 1 ? d.p : 1 - d.p;
    d.el.style.transition = "none";
    d.el.style.transform = `rotateY(${-180 * turned}deg)`;
    d.el.style.zIndex = turned > 0.5 ? d.el.dataset.zOn! : d.el.dataset.zOff!;
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.dir) return;
    setTimeout(() => (swallow.current = false)); // past the click this release makes
    if (d.el) {
      d.el.style.transition = d.el.style.transform = "";
      // React wrote this one and will not write it again for a sheet that falls back, so put its own value back, never "".
      d.el.style.zIndex = (d.dir === 1 ? d.el.dataset.zOff : d.el.dataset.zOn)!;
    }
    if (d.p > 0.34 || (d.p > 0.06 && performance.now() - d.t < 280)) go(at + d.dir);
  };

  const lift = (item: BinderItem, el: HTMLElement) => {
    if (swallow.current) return;
    setLifted({ item, from: el.querySelector("img")?.getBoundingClientRect() ?? null });
  };

  const count = sheets(pages.length, two);
  const near: number[] = [];
  for (let n = Math.max(1, at - 4); n <= Math.min(count, at + 3); n++) near.push(n);
  const cover = COVERS.find((c) => c.key === prefs.cover)!;
  const zOf = (n: number) => ({ on: n + 1, off: 2 * count + 4 - n });
  const units = items.reduce((n, i) => n + i.qty, 0);
  const best = useMemo(() => sortBinder(items, "value").filter((i) => i.cents != null).sort((a, b) => (a.market === b.market ? (b.cents ?? 0) - (a.cents ?? 0) : 0)).slice(0, 3), [items]);
  const place = at === 0 ? "Cover" : inView.length === 2 ? `Pages ${inView[0]} and ${inView[1]} of ${pages.length}` : inView.length ? `Page ${inView[0]} of ${pages.length}` : "The end";
  const here = [...groups].reverse().find((g) => g.page <= (inView[0] ?? 1))?.name ?? "";
  const withTabs = prefs.sort === "set" && groups.length > 1;

  const page = (n: number, show: boolean) => (n <= pages.length ? <Page page={pages[n - 1]} n={n} show={show} prices={prefs.prices} onLift={lift} /> : <div className="bk-page is-blank" />);

  return (
    <dialog
      ref={dialog}
      className="bk"
      tabIndex={-1}
      data-tone={tone}
      aria-label="My binder"
      style={{ "--bk-cover": cover.css } as CSSProperties}
      onCancel={(e) => {
        e.preventDefault();
        if (lifted) setLifted(null);
        else onClose();
      }}
    >
      <header className="bk-top">
        <div className="bk-title">
          <h2>My binder</h2>
          {totals.length > 0 && <p className="tabular">{totals.join(" + ")}</p>}
        </div>
        <div className="bk-covers" role="group" aria-label="Cover colour">
          {COVERS.map((c) => (
            <button key={c.key} type="button" aria-label={c.label} aria-pressed={c.key === prefs.cover} style={{ "--c": c.css } as CSSProperties} onClick={() => save({ cover: c.key })} />
          ))}
        </div>
        <button type="button" className="bk-icon" onClick={onClose} aria-label="Close the binder">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </header>

      <div ref={stage} className="bk-stage">
        {size && (
          <div
            ref={book}
            className={`bk-book${two ? " is-two" : ""}${at === 0 ? " is-shut" : ""}`}
            style={
              {
                "--w": `${size.w}px`,
                "--h": `${size.h}px`,
                "--left": Math.min(6, Math.max(0, at - 1)),
                "--right": Math.min(6, Math.max(0, count - at + 1)),
              } as CSSProperties
            }
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          >
            <div className="bk-board" aria-hidden="true" />
            {near.map((n) => {
              const z = zOf(n);
              const turned = n < at;
              const front = two ? 2 * n - 1 : n;
              return (
                <div key={`${two}-${n}`} className="bk-leaf" data-leaf={n} data-turned={turned} data-z-on={z.on} data-z-off={z.off} style={{ zIndex: turned ? z.on : z.off }}>
                  <div className="bk-face" {...hidden(n !== at)}>
                    {page(front, n === at)}
                  </div>
                  <div className="bk-face is-back" {...hidden(!two || n !== at - 1)}>
                    {two ? page(front + 1, n === at - 1) : <div className="bk-page is-blank" />}
                  </div>
                </div>
              );
            })}
            <div className="bk-leaf is-cover" data-turned={at > 0} style={{ zIndex: at > 0 ? 1 : 2 * count + 6 }}>
              <button type="button" className="bk-face bk-cover" onClick={() => go(1)} aria-label="Open the cover" {...hidden(at > 0)}>
                <span className="bk-cover-frame">
                  {best[0]?.image && <img src={best[0].photo || largePhoto(best[0].image)} alt={best[0].name} draggable={false} />}
                  <strong>My binder</strong>
                  <span>{site}</span>
                </span>
              </button>
              <div className="bk-face is-back bk-inside" {...hidden(at !== 1 || !two)}>
                <div className="bk-sheet">
                  <p className="bk-kicker">Worth today</p>
                  {totals.length ? totals.map((t) => <p key={t} className="bk-worth tabular">{t}</p>) : <p className="bk-worth">…</p>}
                  <p className="bk-soft">
                    {units === 1 ? "1 item" : `${units.toLocaleString("en-US")} items`} on {pages.length === 1 ? "1 page" : `${pages.length} pages`}
                  </p>
                  {best.length > 0 && (
                    <>
                      <p className="bk-kicker is-next">Most valuable</p>
                      <ol>
                        {best.map((i) => (
                          <li key={i.id}>
                            {i.image && <img src={i.image} alt={i.name} draggable={false} decoding="async" />}
                            <span>{i.name}</span>
                            <b className="tabular">{i.value}</b>
                          </li>
                        ))}
                      </ol>
                    </>
                  )}
                  <p className="bk-soft is-foot">Swipe, press an arrow key or drag a page to turn it. Press a card to take it out.</p>
                </div>
              </div>
            </div>
            <div className="bk-rings" aria-hidden="true">
              <i />
              <i />
              <i />
            </div>
            {two && withTabs && groups.length <= 8 && at > 0 && (
              <nav className="bk-tabs" aria-label="Sets">
                {groups.map((g) => (
                  <button key={g.name} type="button" aria-current={g.name === here || undefined} onClick={() => go(atForPage(g.page, two))} title={`${g.name}, page ${g.page}`}>
                    <span>{g.name}</span>
                  </button>
                ))}
              </nav>
            )}
          </div>
        )}
      </div>

      <footer className="bk-bar">
        <div className="bk-turn">
          <button type="button" className="bk-icon" onClick={() => go(goal.current - 1)} disabled={at === 0} aria-label={at === 1 ? "Close the cover" : "Previous page"}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m15 5-7 7 7 7" />
            </svg>
          </button>
          <span className="tabular" aria-live="polite">
            {place}
          </span>
          <button type="button" className="bk-icon" onClick={() => go(goal.current + 1)} disabled={at >= last} aria-label={at === 0 ? "Open the cover" : "Next page"}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m9 5 7 7-7 7" />
            </svg>
          </button>
        </div>
        <div className="bk-tools">
          <label className="bk-select">
            <span className="bk-sr">Order</span>
            <select
              value={prefs.sort}
              onChange={(e) => {
                save({ sort: e.target.value as BinderSort });
                go(Math.min(1, last));
              }}
            >
              {BINDER_SORTS.filter((s) => dated || s.key !== "added").map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          {withTabs && (
            <label className="bk-select is-jump">
              <span className="bk-sr">Go to</span>
              <select value={here} onChange={(e) => go(atForPage(groups.find((g) => g.name === e.target.value)?.page ?? 1, two))}>
                {groups.map((g) => (
                  <option key={g.name} value={g.name}>
                    {g.name} ({g.count})
                  </option>
                ))}
              </select>
            </label>
          )}
          <button type="button" className="bk-chip" aria-pressed={prefs.prices} onClick={() => save({ prices: !prefs.prices })}>
            Prices
          </button>
        </div>
      </footer>

      {lifted && <Lifted key={lifted.item.id} {...lifted} onBack={() => setLifted(null)} />}
    </dialog>
  );
}

function Page({ page, n, show, prices, onLift }: { page: BinderPage; n: number; show: boolean; prices: boolean; onLift: (i: BinderItem, el: HTMLElement) => void }) {
  const empty = POCKETS[page.kind] - page.items.length;
  return (
    <div className={`bk-page is-${page.kind}${prices ? " has-prices" : ""}`} role="group" aria-label={`Page ${n}`} data-show={show}>
      {page.items.map((i) => (
        <button key={i.id} type="button" className={`bk-pocket${i.foil ? " is-foil" : ""}`} onClick={(e) => onLift(i, e.currentTarget)} aria-label={`${i.name}${i.qty > 1 ? `, ${i.qty} copies` : ""}${i.value ? `, ${i.value} each` : ""}`}>
          <span className="bk-sleeve">
            {i.image ? <img src={i.image} alt={i.name} draggable={false} decoding="async" /> : <span className="bk-noimg">{i.name}</span>}
            <span className="bk-gloss" />
            {i.qty > 1 && <span className="bk-qty tabular">×{i.qty}</span>}
          </span>
          {prices && <span className="bk-price tabular">{i.value ?? "No price"}</span>}
        </button>
      ))}
      {Array.from({ length: empty }, (_, k) => (
        <span key={`e${k}`} className="bk-pocket is-empty" aria-hidden="true">
          <span className="bk-sleeve">
            <span className="bk-gloss" />
          </span>
          {prices && <span className="bk-price" />}
        </span>
      ))}
    </div>
  );
}

/** A card taken out of its pocket: it flies up from where it sat, leans toward the pointer, and shows where to see its prices. */
function Lifted({ item, from, onBack }: { item: BinderItem; from: DOMRect | null; onBack: () => void }) {
  const card = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const [big, setBig] = useState(false);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    back.current?.focus({ preventScroll: true });
    const el = card.current;
    if (el && from && !calm()) {
      const to = el.getBoundingClientRect();
      const dx = from.left + from.width / 2 - (to.left + to.width / 2);
      const dy = from.top + from.height / 2 - (to.top + to.height / 2);
      el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${from.height / to.height})` }, { transform: "none" }], { duration: 460, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
    return () => before?.focus?.({ preventScroll: true });
  }, [from]);
  const lean = (e: RPointerEvent) => {
    const el = card.current;
    if (!el || e.pointerType !== "mouse" || calm()) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--rx", `${((e.clientY - r.top) / r.height - 0.5) * -10}deg`);
    el.style.setProperty("--ry", `${((e.clientX - r.left) / r.width - 0.5) * 12}deg`);
  };
  const rest = () => {
    card.current?.style.setProperty("--rx", "0deg");
    card.current?.style.setProperty("--ry", "0deg");
  };
  return (
    <div className="bk-lift" onClick={(e) => e.target === e.currentTarget && onBack()}>
      <div ref={card} className={`bk-lift-card is-${item.kind}${item.foil ? " is-foil" : ""}`} onPointerMove={lean} onPointerLeave={rest}>
        <div className="bk-lift-tilt">
          {item.image ? (
            <>
              <img src={item.image} alt={item.name} />
              <img src={item.photo || largePhoto(item.image)} alt={item.name} aria-hidden="true" className="is-big" data-on={big} onLoad={() => setBig(true)} />
            </>
          ) : (
            <span className="bk-noimg">{item.name}</span>
          )}
          <span className="bk-gloss" />
        </div>
      </div>
      <div className="bk-lift-info">
        <h3>{item.name}</h3>
        {item.sub && <p className="bk-soft">{item.sub}</p>}
        <p className="bk-lift-price">
          <b className="tabular">{item.value ?? "No price today"}</b>
          {item.qty > 1 && <span className="bk-soft">{item.value ? " each, " : ", "}you own {item.qty}</span>}
        </p>
        <div className="bk-lift-links">
          {item.links.map((l) => (
            <a key={l.label} href={l.href} {...(l.paid ? { rel: "sponsored noopener", target: "_blank" } : {})}>
              {l.label}
              {l.paid && <small>Ad</small>}
            </a>
          ))}
          <button ref={back} type="button" onClick={onBack}>
            Put it back
          </button>
        </div>
      </div>
    </div>
  );
}
