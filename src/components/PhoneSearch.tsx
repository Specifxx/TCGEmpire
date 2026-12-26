"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

// THE PHONE HEADER IS ONE ROW (owner, 2026-12-26: "I don't want two rows for the header"). The search stands in it as a button; a
// press lays the site's own search box over that same row, with the cursor in it. The box is in the page's HTML all along, only
// hidden, so nothing is loaded or moved. The caller's row must be `relative`.
export function PhoneSearch({ children, button, bar }: { children: ReactNode; /** The button's classes: the header's own icon button. */ button: string; /** The open bar's ground: opaque, the header's own. */ bar: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      opener.current?.focus();
    };
    const out = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", out);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", out);
    };
  }, [open]);
  return (
    <>
      <button
        ref={opener}
        type="button"
        aria-label="Search"
        aria-expanded={open}
        data-phone-search
        className={button}
        onClick={() => {
          // In the same tick as the tap: a phone opens its keyboard only for a focus that a tap made.
          flushSync(() => setOpen(true));
          box.current?.querySelector("input")?.focus();
        }}
      >
        <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m21 21-4.3-4.3" />
        </svg>
      </button>
      <div ref={box} hidden={!open} className={`absolute inset-0 z-10 ${open ? "flex" : "hidden"} items-center gap-1 ${bar}`}>
        <div className="min-w-0 flex-1">{children}</div>
        <button type="button" aria-label="Close search" className="grid h-11 w-11 shrink-0 place-items-center" onClick={() => setOpen(false)}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
    </>
  );
}
