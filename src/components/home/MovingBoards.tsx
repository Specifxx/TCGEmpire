"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useCountry } from "@/components/CountryProvider";
import { useQuickView } from "@/components/QuickView";
import { planClick } from "@/components/plans/plan-adapter";
import { trackEvent } from "@/lib/analytics";
import { cardThumbProps, productThumb } from "@/lib/card-image-url";
import { COUNTRIES, DEFAULT_COUNTRY } from "@/lib/country";
import { boardAt, type MovingBoard, type MovingRow } from "@/lib/home-moving";
import { cardImageAlt } from "@/lib/image-alt";
import { PLAN_SITE } from "@/lib/plan-config";
import { has } from "@/lib/plans";
import { useMe } from "@/lib/use-me";

// Six boards side by side in one sideways scroller: the one in the middle is sharp, its neighbours wait at the edges out of focus
// (globals.css, `moving:start`). As the page scrolls past, the next board moves into the middle. Nothing is pinned, nothing runs on a timer,
// and the page's own scroll is never touched. The visitor's first tap, swipe or key stops the shifting for good. Under reduced motion the
// boards are plain tabs. Every row is a real link in the server's HTML.
const STEP_MS = 480;

function Row({ row, faded, board }: { row: MovingRow; faded: boolean; board: string }) {
  const { open } = useQuickView();
  const down = useRef<{ x: number; y: number; t: number } | null>(null);
  const sealed = row.href.startsWith("/sealed/");
  // A plain click on a card opens its quick view; a modified click, a drag or a box goes to the page.
  function onClick(e: React.MouseEvent) {
    trackEvent("home_moving", { k: `open:${board}` });
    if (!row.card) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    const d = down.current;
    if (d && (Math.abs(e.clientX - d.x) > 8 || Math.abs(e.clientY - d.y) > 8 || Date.now() - d.t > 600)) return;
    e.preventDefault();
    open(row.card);
  }
  const img = row.img && (sealed ? { src: productThumb(row.img) } : cardThumbProps({ imageThumbUrl: row.img }, "(max-width: 767px) 40vw, 200px"));
  return (
    <li className={faded ? "mv-item is-faded" : "mv-item"} aria-hidden={faded || undefined}>
      <Link href={row.href} prefetch={false} tabIndex={faded ? -1 : undefined} onPointerDown={(e) => (down.current = { x: e.clientX, y: e.clientY, t: Date.now() })} onClick={onClick}>
        <span className={sealed ? "mv-pic mv-box" : "mv-pic"}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {img && <img {...img} alt={cardImageAlt({ name: row.title })} width={200} height={279} loading="lazy" decoding="async" />}
          <span className="mv-badge num" data-tone={row.tone}>
            {row.badge}
          </span>
        </span>
        <span className="mv-price num">{row.price}</span>
        <span className="mv-name">{row.title}</span>
        {row.sub && <span className="mv-sub">{row.sub}</span>}
      </Link>
    </li>
  );
}

export function MovingBoards({ byMarket }: { byMarket: Record<string, MovingBoard[]> }) {
  const { country } = useCountry();
  const { premium, level } = useMe();
  const boards = byMarket[country]?.length ? byMarket[country] : (byMarket[DEFAULT_COUNTRY] ?? []);
  const place = COUNTRIES[byMarket[country]?.length ? country : DEFAULT_COUNTRY].place;
  const count = boards.length;
  const [at, setAt] = useState(0);
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  /** The visitor has taken over: the page's scroll no longer moves the boards. */
  const taken = useRef(false);

  const show = useCallback((i: number, smooth: boolean) => {
    const t = track.current;
    const b = t?.children[i] as HTMLElement | undefined;
    if (t && b) t.scrollTo({ left: b.offsetLeft - (t.clientWidth - b.offsetWidth) / 2, behavior: smooth ? "smooth" : "auto" });
  }, []);

  // The board nearest the middle is the one its tab names, however it got there.
  useEffect(() => {
    const t = track.current;
    if (!t) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const mid = t.scrollLeft + t.clientWidth / 2;
        const gaps = [...t.children].map((c) => Math.abs((c as HTMLElement).offsetLeft + (c as HTMLElement).offsetWidth / 2 - mid));
        setAt(gaps.indexOf(Math.min(...gaps)));
      });
    };
    t.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      t.removeEventListener("scroll", onScroll);
    };
  }, [count]);

  // The page's scroll shifts the boards, one at a time.
  useEffect(() => {
    const s = section.current;
    if (!s || count < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let shown = 0;
    let last = 0;
    let timer = 0;
    const step = () => {
      timer = 0;
      if (taken.current) return;
      const box = s.getBoundingClientRect();
      const vh = innerHeight;
      // From the first board standing whole in the window to the section on its way out at the top.
      const want = boardAt((vh * 0.42 - box.top) / (box.height * 0.95), count);
      if (want === shown) return;
      const wait = STEP_MS - (Date.now() - last);
      if (wait > 0) {
        timer = window.setTimeout(step, wait);
        return;
      }
      last = Date.now();
      shown += Math.sign(want - shown);
      show(shown, true);
      if (shown !== want) timer = window.setTimeout(step, STEP_MS);
    };
    const onScroll = () => {
      if (!timer) step();
    };
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      removeEventListener("scroll", onScroll);
      clearTimeout(timer);
    };
  }, [count, show]);

  // A sideways swipe or wheel over the boards is the visitor's own choice.
  useEffect(() => {
    const t = track.current;
    if (!t) return;
    let from: Touch | null = null;
    const start = (e: TouchEvent) => (from = e.touches[0]);
    const move = (e: TouchEvent) => {
      if (!from) return;
      const dx = Math.abs(e.touches[0].clientX - from.clientX);
      if (dx > 12 && dx > Math.abs(e.touches[0].clientY - from.clientY)) taken.current = true;
    };
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) taken.current = true;
    };
    t.addEventListener("touchstart", start, { passive: true });
    t.addEventListener("touchmove", move, { passive: true });
    t.addEventListener("wheel", wheel, { passive: true });
    return () => {
      t.removeEventListener("touchstart", start);
      t.removeEventListener("touchmove", move);
      t.removeEventListener("wheel", wheel);
    };
  }, [count]);

  // Another market's boards start from the first; the chosen tab stays in sight on a phone.
  useEffect(() => show(0, false), [country, show]);
  useEffect(() => {
    const box = tabs.current;
    const tab = box?.children[at] as HTMLElement | undefined;
    if (box && tab) box.scrollTo({ left: tab.offsetLeft - (box.clientWidth - tab.offsetWidth) / 2, behavior: "smooth" });
  }, [at]);

  if (!count) return null;
  function choose(i: number, focus = false) {
    taken.current = true;
    trackEvent("home_moving", { k: `tab:${boards[i].id}` });
    show(i, !matchMedia("(prefers-reduced-motion: reduce)").matches);
    setAt(i);
    if (focus) (tabs.current?.children[i] as HTMLElement | undefined)?.focus({ preventScroll: true });
  }
  function onKey(e: React.KeyboardEvent) {
    const to = e.key === "ArrowRight" ? (at + 1) % count : e.key === "ArrowLeft" ? (at + count - 1) % count : e.key === "Home" ? 0 : e.key === "End" ? count - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    choose(to, true);
  }
  const locked = boards.some((b) => b.plan && !(b.plan === "gold" ? has(level, "gold") : premium));

  return (
    <section ref={section} className="mv" aria-labelledby="mv-h" data-home-moving="">
      <div className="mv-head">
        <h2 id="mv-h">See what&apos;s moving before you buy</h2>
        <p>From today&apos;s store prices in {place}</p>
      </div>
      <div ref={tabs} className="mv-tabs" role="tablist" aria-label="What's moving" onKeyDown={onKey}>
        {boards.map((b, i) => (
          <button key={b.id} type="button" role="tab" id={`mv-t-${b.id}`} aria-controls={`mv-p-${b.id}`} aria-selected={i === at} tabIndex={i === at ? 0 : -1} onClick={() => choose(i)}>
            {b.label}
          </button>
        ))}
      </div>
      <div ref={track} className="mv-track">
        {boards.map((b, i) => {
          const open = !b.plan || (b.plan === "gold" ? has(level, "gold") : premium);
          return (
            <div
              key={b.id}
              role="tabpanel"
              id={`mv-p-${b.id}`}
              aria-labelledby={`mv-t-${b.id}`}
              className="mv-board"
              data-on={i === at || undefined}
              // A link reached with the keyboard brings its board to the middle; a click on a waiting board does the same first.
              onFocus={() => i !== at && choose(i)}
              onClickCapture={(e) => {
                if (i === at) return;
                e.preventDefault();
                e.stopPropagation();
                choose(i);
              }}
            >
              <div className="mv-top">
                <h3>{b.label}</h3>
                <p>{b.line}</p>
              </div>
              <ul role="list" className="mv-row">
                {b.rows.map((r, n) => (
                  <Row key={r.key} row={r} board={b.id} faded={!open && n >= b.free} />
                ))}
              </ul>
              <Link href={b.all.href} prefetch={false} className="mv-all">
                {b.all.text} <span aria-hidden="true">→</span>
              </Link>
            </div>
          );
        })}
      </div>
      <p className="mv-foot">
        {locked && (
          <a
            href={PLAN_SITE.plansHref}
            onClick={() => {
              planClick("nav:home");
              trackEvent("premium_locked_click", { feature: `home-${boards[at]?.id}` });
            }}
          >
            Full lists with Premium
          </a>
        )}
        <Link href="/sealed" prefetch={false}>
          Booster boxes and cases
        </Link>
        <Link href="/browse" prefetch={false}>
          Every card
        </Link>
      </p>
    </section>
  );
}
