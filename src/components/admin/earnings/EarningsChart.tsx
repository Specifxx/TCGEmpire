"use client";

import type { KeyboardEvent, PointerEvent } from "react";

// The dashboard's one chart (/admin/earnings, 2026-12-22): a column a day (a week over 90 days, a month over all time), stacked by site,
// source or network. A finger or the arrow keys pick a column and the list under it becomes that day's; a native tooltip never
// shows on a phone. The same figures are in the table below. This only draws: SplitCard holds the figures.

export interface ChartColumn {
  /** "19 Dec". */
  label: string;
  value: number;
  /** Bottom to top. */
  parts: { key: string; color: string; value: number }[];
  /** The networks are still filling this day. */
  filling: boolean;
}

/** Picking one of `n` equal columns by finger, mouse or arrow keys. */
export function pickHandlers(n: number, at: number | null, onPick: (at: number | null) => void) {
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    onPick(Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * n))));
  };
  return {
    onPointerDown: pick,
    onPointerMove: pick,
    onPointerLeave: (e: PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "mouse") onPick(null);
    },
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === "Escape") onPick(null);
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      onPick(at == null ? n - 1 : Math.min(n - 1, Math.max(0, at + (e.key === "ArrowLeft" ? -1 : 1))));
    },
  };
}

export function EarningsChart({ columns, at, onPick, axis, name }: { name: string; columns: ChartColumn[]; at: number | null; onPick: (at: number | null) => void; axis: (value: number) => string }) {
  const peak = Math.max(1, ...columns.map((c) => c.value));
  const n = columns.length;
  return (
    <div>
      <div className="mt-3 flex gap-2">
        <div
          role="group"
          tabIndex={0}
          aria-label={`${name}. Left and right arrows read each column.`}
          {...pickHandlers(n, at, onPick)}
          className="relative h-44 min-w-0 flex-1 cursor-crosshair touch-pan-y select-none border-b border-ink-600 sm:h-56"
        >
          <span aria-hidden className="absolute inset-x-0 top-0 border-t border-dashed border-ink-700" />
          <span aria-hidden className="absolute inset-x-0 top-1/2 border-t border-dashed border-ink-700" />
          <div aria-hidden className="absolute inset-0 flex items-end gap-0.5">
            {columns.map((c, i) => {
              // A refund can put a part below zero; the rest are drawn to the column's own total.
              const up = c.parts.filter((p) => p.value > 0);
              const sum = up.reduce((t, p) => t + p.value, 0);
              return (
                <div key={i} className={`flex h-full min-w-0 flex-1 items-end ${i === at ? "bg-ink-700/60" : ""}`}>
                  <div className={`flex w-full flex-col-reverse gap-px overflow-hidden rounded-t-sm ${c.filling ? "opacity-45" : ""}`} style={{ height: `${(Math.max(0, c.value) / peak) * 100}%` }}>
                    {up.map((p) => (
                      <div key={p.key} className="min-h-0 w-full" style={{ background: p.color, flex: `${p.value / sum} 1 0%` }} />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div aria-hidden className="num relative w-14 shrink-0 text-[11px] text-slate-400">
          <span className="absolute left-0 top-0 -translate-y-1/2">{axis(peak)}</span>
          <span className="absolute left-0 top-1/2 -translate-y-1/2">{axis(peak / 2)}</span>
          <span className="absolute bottom-0 left-0 translate-y-1/2">0</span>
        </div>
      </div>
      <div aria-hidden className="mr-16 mt-1.5 flex justify-between text-[11px] text-slate-400">
        <span>{columns[0]?.label}</span>
        {n > 4 && <span>{columns[Math.floor((n - 1) / 2)].label}</span>}
        {n > 1 && <span>{columns[n - 1].label}</span>}
      </div>
    </div>
  );
}
