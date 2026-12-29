"use client";

import { useEffect, useRef, useState } from "react";
import { storyEvent } from "./story-site";

// Tap-to-try searches under the hero's search box (owner, 2026-12-29: "some suggestions in the search bar for people to click on to just kind
// of see how the search bar works. Like it kind of auto fills it ... all the pop-ups like drop downs"). A tap types the words into the box
// above, letter by letter, exactly as a visitor's keys would, so the box's own suggestions open. The same file on every site: it stands beside
// the search form and knows nothing about it but its input.
const KEY_MS = 45;
/** Room under the box for its list to be seen, in pixels. */
const ROOM = 330;

export function SearchTries({ words }: { words: string[] }) {
  const root = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const [on, setOn] = useState(-1);
  const box = () => root.current?.parentElement?.querySelector<HTMLInputElement>("form input:not([type=hidden])") ?? null;

  // On a phone the box is never focused (its keyboard would cover the list), so a tap elsewhere has to close the list, as leaving the box does.
  useEffect(() => {
    if (on < 0) return;
    const away = (e: Event) => {
      const input = box();
      const t = e.target as Element | null;
      if (!input || document.activeElement === input || root.current?.contains(t) || input.form?.contains(t) || t?.closest('[role="listbox"], [role="option"]')) return;
      clearInterval(timer.current);
      input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
      setOn(-1);
    };
    document.addEventListener("click", away, true);
    return () => document.removeEventListener("click", away, true);
  }, [on]);
  useEffect(() => () => clearInterval(timer.current), []);

  function type(i: number) {
    const input = box();
    if (!input) return;
    storyEvent(`try:${i + 1}`);
    setOn(i);
    clearInterval(timer.current);
    const write = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    const put = (text: string) => {
      write.call(input, text);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    };
    if (matchMedia("(hover: hover) and (pointer: fine)").matches) input.focus({ preventScroll: true });
    // A box low in the window goes up under the header first, so its list has somewhere to be.
    const at = input.getBoundingClientRect();
    const head = [...document.querySelectorAll("header")].find((h) => /sticky|fixed/.test(getComputedStyle(h).position));
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (innerHeight - at.bottom < ROOM) scrollBy({ top: Math.max(0, at.top - (head?.offsetHeight ?? 0) - 20), behavior: still ? "instant" : "smooth" });
    const text = words[i];
    if (still) return put(text);
    let n = 0;
    put("");
    timer.current = window.setInterval(() => {
      put(text.slice(0, ++n));
      if (n >= text.length) clearInterval(timer.current);
    }, KEY_MS);
  }

  if (!words.length) return null;
  return (
    <div ref={root} className="tries">
      <span id="tries-l">Try</span>
      <div role="group" aria-labelledby="tries-l">
        {words.map((w, i) => (
          <button key={w} type="button" aria-pressed={i === on} onMouseDown={(e) => e.preventDefault()} onClick={() => type(i)}>
            {w}
          </button>
        ))}
      </div>
    </div>
  );
}
