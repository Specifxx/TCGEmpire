"use client";
import { useEffect, useState } from "react";

/** What a rail never covers: a home page's full-width hero and its two wide shop ads (HomeAds). The rails start under them. */
export const RAIL_BELOW = ".ha-hero, .ha-browse, .had-hero, .had-browse, [data-rail-below]";
export const RAIL_GAP = 24;

/** How far down its container a side rail starts: 0 = the stylesheet's own spot, null = not measured yet. Home pages (owner, 2026-12-30:
 *  "for pages like the homepage … put it on the sides") have a hero as wide as the window, so there the rails start right below it. */
export function useRailTop(on: boolean, path: string | null): number | null {
  const [top, setTop] = useState<number | null>(null);
  useEffect(() => {
    if (!on) return;
    const measure = () => {
      const all = [...document.querySelectorAll<HTMLElement>(RAIL_BELOW)].filter((e) => e.offsetHeight > 0);
      if (all.length === 0) return setTop(0);
      const end = Math.max(...all.map((e) => e.getBoundingClientRect().bottom));
      const box = (document.getElementById("main-content") ?? document.getElementById("main") ?? document.querySelector("main"))!;
      const host = box.closest<HTMLElement>(".relative") ?? document.body;
      setTop(Math.max(0, Math.round(end - host.getBoundingClientRect().top) + RAIL_GAP));
    };
    measure();
    const ro = new ResizeObserver(measure);
    document.querySelectorAll(RAIL_BELOW).forEach((e) => ro.observe(e));
    const late = window.setTimeout(measure, 1500);
    return () => {
      ro.disconnect();
      window.clearTimeout(late);
    };
  }, [on, path]);
  return top;
}
