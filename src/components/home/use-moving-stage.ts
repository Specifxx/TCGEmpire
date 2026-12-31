"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { boardAt } from "@/lib/home-moving";

// The one stage of "See what's moving before you buy" and of the scroll story (owner, 2026-12-29: the old sideways shift was "way too crazy and
// shifts way too fast"; 2026-12-31: a fast scroll "should just speed it up but not skip them"). The same file on every site that has either. The
// stage stands still while the page scrolls a stretch (`.mv-run`, `.ps-run`), and each part gets an equal share of it. The parts follow the scroll
// one after another and none is left out: when the scroll is quicker than they are, all their motion runs quicker until they have caught up, and
// at its own calm pace again after that. A tap, a key or a sideways swipe goes straight there. Where the stage does not fit the window, and under
// reduced motion, nothing is pinned and the parts are plain tabs.
/** No part goes by in less than this, however fast the scroll. */
const LEAST_MS = 240;
/** The most the motion is sped up. */
const FASTEST = 6;
/** The scroll has come to rest when it has been silent this long. */
const REST_MS = 90;
/** How much of a part's motion must have played before the next: the last of an ease is no longer seen. */
const ENOUGH = 0.85;
/** How far past a part's edge the scroll must be, in parts, so that a small wobble does not swap it back and forth. */
const EDGE = 0.1;

export function useMovingStage(count: number, key: string) {
  const [at, setAt] = useState(0);
  const pin = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const now = useRef(0);
  /** While the page travels to a chosen board, the scroll does not choose. */
  const going = useRef(0);
  /** Starts the clock of the part just shown. */
  const begin = useRef<(() => void) | undefined>(undefined);
  const [seen, setSeen] = useState(false);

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
    let drawn = "";
    /** The scroll: where it was, when, and how fast it goes, in parts a millisecond. */
    let was = { at: 0, pos: 0, speed: 0 };
    /** The part in hand: how much of its motion has played, at what rate, and how much of it the next one waits for. */
    let part = { played: 0, at: performance.now(), rate: 1, enough: 900 };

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

    const motion = () => s.getAnimations({ subtree: true }).filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime));
    const pace = (rate: number) => {
      const t = performance.now();
      part.played += (t - part.at) * part.rate;
      part.at = t;
      if (Math.abs(rate - part.rate) < 0.25 && rate !== 1) return;
      if (rate === part.rate) return;
      part.rate = rate;
      for (const a of motion()) a.updatePlaybackRate(rate);
    };
    begin.current = () => {
      const all = motion();
      const long = Math.max(0, ...all.map((a) => Number(a.effect?.getComputedTiming().endTime)));
      part = { ...part, played: 0, at: performance.now(), enough: Math.max(900, Math.min(2400, long * ENOUGH)) };
      if (part.rate !== 1) for (const a of all) a.updatePlaybackRate(part.rate);
      step();
    };

    /** The next part towards where the scroll is, once the one in hand has been seen. */
    const step = () => {
      clearTimeout(timer);
      timer = 0;
      const t = travel();
      if (!t || Date.now() < going.current) return;
      const pos = (t.done / t.run) * count;
      let want = boardAt(t.done / t.run, count);
      if (Math.abs(want - now.current) === 1 && Math.abs(pos - (want > now.current ? want : want + 1)) < EDGE) want = now.current;
      const box = s.getBoundingClientRect();
      if (box.bottom <= 0 || box.top >= innerHeight) {
        // Out of sight there is nothing to miss.
        if (want !== now.current) set(want);
        return;
      }
      const behind = Math.abs(want - now.current);
      const moving = performance.now() - was.at < REST_MS;
      const rate = Math.max(1, behind && 1 + behind, moving ? part.enough * was.speed : 0);
      pace(Math.min(rate, FASTEST, Math.max(1, part.enough / LEAST_MS)));
      const wait = (part.enough - part.played) / part.rate;
      if (behind && wait <= 0) {
        part.played = 0;
        set(now.current + Math.sign(want - now.current));
        return;
      }
      if (moving || behind) timer = window.setTimeout(step, Math.max(16, Math.min(behind ? wait : REST_MS, moving ? REST_MS : wait)));
    };

    const draw = () => {
      raf = 0;
      const t = travel();
      if (!t) return;
      const pos = (t.done / t.run) * count;
      const at = performance.now();
      const speed = at - was.at < 200 ? Math.abs(pos - was.pos) / Math.max(1, at - was.at) : 0;
      // Evened out over a few frames: a wheel moves the page in jerks.
      was = { at, pos, speed: was.speed + (speed - was.speed) * 0.3 };
      // The line under the chosen tab fills as its share of the scroll goes by.
      const p1 = Math.max(0, Math.min(1, pos - now.current)).toFixed(3);
      if (p1 !== drawn) p.style.setProperty("--mv-p", (drawn = p1));
      step();
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(draw);
    };

    fit();
    draw();
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setSeen(true), io.disconnect()), { threshold: 0.45 });
    io.observe(s);
    const size = new ResizeObserver(fit);
    size.observe(s);
    addEventListener("resize", fit);
    still.addEventListener("change", fit);
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      size.disconnect();
      io.disconnect();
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

  useEffect(() => begin.current?.(), [at, seen, key]);

  // Another market's boards start from the first.
  useEffect(() => set(0), [key, set]);

  // The chosen tab stays in sight on a phone.
  useEffect(() => {
    const box = tabs.current;
    const tab = box?.children[at] as HTMLElement | undefined;
    if (box && tab) box.scrollTo({ left: tab.offsetLeft - (box.clientWidth - tab.offsetWidth) / 2, behavior: "smooth" });
  }, [at]);

  return { at, go, pin, stage, tabs, seen };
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
