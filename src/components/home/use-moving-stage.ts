"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { boardAt } from "@/lib/home-moving";

// The one stage of "See what's moving before you buy" (owner, 2026-12-29: the old sideways shift was "way too crazy and shifts way too fast").
// The same file on every site that has the section. The stage stands still while the page scrolls a stretch (`.mv-run`), each board gets an
// equal share of it, and a new board fades in where the last one was. A fast flick never plays the boards in between: a board changes at a
// reading pace or once the scroll rests, and never sooner than the last change has finished. A tap, a key or a sideways swipe goes straight there.
// Where the stage does not fit the window, and under reduced motion, nothing is pinned and the boards are plain tabs.
const REST_MS = 90;
const GAP_MS = 900;
/** Boards a second above which the page is only passing through: nothing changes until it rests. */
const PASSING = 1.1;
/** How far past a board's edge the scroll must be, in boards, so that a small wobble does not swap it back and forth. */
const EDGE = 0.1;

export function useMovingStage(count: number, key: string) {
  const [at, setAt] = useState(0);
  const pin = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const now = useRef(0);
  /** While the page travels to a chosen board, the scroll does not choose. */
  const going = useRef(0);

  const set = useCallback((i: number) => {
    now.current = i;
    setAt(i);
  }, []);

  const travel = () => {
    const p = pin.current;
    const s = stage.current;
    if (!p || !s || p.dataset.pin !== "on") return null;
    const top = parseFloat(getComputedStyle(s).top) || 0;
    const run = p.offsetHeight - s.offsetHeight;
    return run > 0 ? { run, done: top - p.getBoundingClientRect().top } : null;
  };

  useEffect(() => {
    const p = pin.current;
    const s = stage.current;
    if (!p || !s || count < 2) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let timer = 0;
    let last = 0;
    let drawn = "";
    let seen = { at: 0, pos: 0 };

    // Pinned only where the whole stage fits between the site's header and the foot of the window, in the middle of that space.
    const fit = () => {
      const head = [...document.querySelectorAll("header")].find((h) => /sticky|fixed/.test(getComputedStyle(h).position));
      const under = head ? head.offsetHeight : 0;
      const phone = matchMedia("(max-width: 767px)").matches;
      const foot = phone ? 40 : 0;
      const room = innerHeight - under - foot - s.offsetHeight;
      // A phone's address bar comes and goes: once pinned it stays pinned through that.
      const on = !still.matches && room >= (p.dataset.pin === "on" ? -80 : 0);
      p.dataset.pin = on ? "on" : "off";
      p.style.setProperty("--mv-top", `${Math.round(under + Math.max(0, phone ? Math.min(room / 2, 24) : room / 2))}px`);
      if (!on) p.style.removeProperty("--mv-p");
    };

    const pick = () => {
      timer = 0;
      const t = travel();
      if (!t || Date.now() < going.current) return;
      const pos = (t.done / t.run) * count;
      const want = boardAt(t.done / t.run, count);
      if (want === now.current) return;
      if (Math.abs(pos - (want > now.current ? want : want + 1)) < EDGE && Math.abs(want - now.current) === 1) return;
      const wait = GAP_MS - (Date.now() - last);
      if (wait > 0) {
        timer = window.setTimeout(pick, wait);
        return;
      }
      last = Date.now();
      set(want);
    };

    const draw = () => {
      raf = 0;
      const t = travel();
      if (!t) return;
      const pos = (t.done / t.run) * count;
      const speed = Math.abs(pos - seen.pos) / Math.max(1, performance.now() - seen.at);
      seen = { at: performance.now(), pos };
      // The line under the chosen tab fills as its share of the scroll goes by.
      const p1 = Math.max(0, Math.min(1, pos - now.current)).toFixed(3);
      if (p1 !== drawn) p.style.setProperty("--mv-p", (drawn = p1));
      clearTimeout(timer);
      timer = 0;
      if (speed * 1000 < PASSING && Date.now() - last > GAP_MS) pick();
      if (!timer) timer = window.setTimeout(pick, REST_MS);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(draw);
    };

    fit();
    draw();
    const size = new ResizeObserver(fit);
    size.observe(s);
    addEventListener("resize", fit);
    still.addEventListener("change", fit);
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      size.disconnect();
      removeEventListener("resize", fit);
      still.removeEventListener("change", fit);
      removeEventListener("scroll", onScroll);
    };
  }, [count, set, key]);

  /** The visitor's own choice: shown at once, and the page put where that board's share of the scroll begins (unseen while pinned). */
  const go = useCallback(
    (i: number) => {
      set(i);
      const t = travel();
      if (!t) return;
      const by = ((i + 0.3) / count) * t.run - t.done;
      const pinned = t.done >= 0 && t.done <= t.run;
      going.current = Date.now() + (pinned ? 250 : 1000);
      scrollBy({ top: by, behavior: pinned ? "instant" : "smooth" });
    },
    [count, set],
  );

  // Another market's boards start from the first.
  useEffect(() => set(0), [key, set]);

  // The chosen tab stays in sight on a phone.
  useEffect(() => {
    const box = tabs.current;
    const tab = box?.children[at] as HTMLElement | undefined;
    if (box && tab) box.scrollTo({ left: tab.offsetLeft - (box.clientWidth - tab.offsetWidth) / 2, behavior: "smooth" });
  }, [at]);

  return { at, go, pin, stage, tabs };
}

/** A sideways swipe of a finger: 1 to the next board, -1 to the one before. */
export function useSwipe(on: (by: 1 | -1) => void) {
  const from = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: React.TouchEvent) => {
      from.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const f = from.current;
      from.current = null;
      if (!f) return;
      const dx = e.changedTouches[0].clientX - f.x;
      if (Math.abs(dx) > 48 && Math.abs(dx) > 1.5 * Math.abs(e.changedTouches[0].clientY - f.y)) on(dx < 0 ? 1 : -1);
    },
  };
}
