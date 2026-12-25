"use client";

import { useEffect, useState } from "react";

const KEY = "rc_wall";

/** Pictures or a price list: the same tiles, drawn by CSS from `data-wall` on <html> (globals.css, the `wall` block). Remembered. */
export function WallView() {
  const [list, setList] = useState(false);
  useEffect(() => {
    try {
      setList(localStorage.getItem(KEY) === "list");
    } catch {
      /* private browsing: pictures */
    }
  }, []);
  useEffect(() => {
    document.documentElement.dataset.wall = list ? "list" : "grid";
    return () => {
      delete document.documentElement.dataset.wall;
    };
  }, [list]);
  function choose(next: boolean) {
    setList(next);
    try {
      localStorage.setItem(KEY, next ? "list" : "grid");
    } catch {
      /* not remembered */
    }
  }
  return (
    <div role="group" aria-label="Show the cards as" className="wall-view">
      <button type="button" aria-pressed={!list} aria-label="Pictures" title="Pictures" onClick={() => choose(false)}>
        <svg aria-hidden viewBox="0 0 24 24"><path d="M5 5h5v6H5zM14 5h5v6h-5zM5 14h5v5H5zM14 14h5v5h-5z" /></svg>
      </button>
      <button type="button" aria-pressed={list} aria-label="Price list" title="Price list" onClick={() => choose(true)}>
        <svg aria-hidden viewBox="0 0 24 24"><path d="M5 7h2m3 0h9M5 12h2m3 0h9M5 17h2m3 0h9" /></svg>
      </button>
    </div>
  );
}
