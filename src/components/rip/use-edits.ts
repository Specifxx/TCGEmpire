"use client";
import { useCallback, useEffect, useState } from "react";
import { cleanEdits, edited, type Edits, type RipSource } from "./kit";

const EVENT = "rip-edits";
const keyOf = (id: string) => `rip:mine:${id}`;

/** This visitor's own numbers for one set, kept in their browser only and shared by every opener and calculator on the
 *  page. Null until read (and on the server), so the first draw is always ours. */
export function useEdits(src: RipSource): [Edits | null, (e: Edits | null) => void] {
  const [e, set] = useState<Edits | null>(null);
  useEffect(() => {
    const read = () => {
      try { set(cleanEdits(src, JSON.parse(localStorage.getItem(keyOf(src.id)) ?? "null"))); } catch { set(null); }
    };
    read();
    const on = (ev: Event) => { if ((ev as CustomEvent<string>).detail === src.id) read(); };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, [src]);
  const save = useCallback((n: Edits | null) => {
    set(n);
    try {
      if (edited(n)) localStorage.setItem(keyOf(src.id), JSON.stringify(n));
      else localStorage.removeItem(keyOf(src.id));
      window.dispatchEvent(new CustomEvent(EVENT, { detail: src.id }));
    } catch { /* private window: kept for this view */ }
  }, [src]);
  return [e, save];
}
