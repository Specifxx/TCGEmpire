"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";

// The overview's one chart (/admin/earnings, 2026-12-22): a column a day (a month in the all-time view). A finger or the
// arrow keys pick a column and the line above says what it earned and from where; a native tooltip never shows on a
// phone. The same figures are in the table under it. All text arrives formatted: this holds no money code.

export interface ChartPoint {
  /** "19 Dec". */
  label: string;
  cents: number;
  value: string;
  /** "eBay A$10 · TCGplayer A$8". */
  parts: string;
  /** The networks are still filling this day. */
  filling: boolean;
}

export function EarningsChart({ points, top, mid, idle }: { points: ChartPoint[]; top: string; mid: string; idle: string }) {
  const [at, setAt] = useState<number | null>(null);
  const peak = Math.max(1, ...points.map((p) => p.cents));
  const n = points.length;
  const picked = at == null ? null : points[at];
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setAt(Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * n))));
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "Escape") setAt(null);
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    setAt((i) => (i == null ? n - 1 : Math.min(n - 1, Math.max(0, i + (e.key === "ArrowLeft" ? -1 : 1)))));
  };
  return (
    <div>
      <p aria-live="polite" className="mt-2 min-h-10 text-xs leading-5 text-slate-400">
        {picked ? (
          <>
            <b className="text-white">
              {picked.label} · <span className="num">{picked.value}</span>
            </b>
            {picked.filling ? " · still filling" : ""}
            <span className="block truncate">{picked.parts || "Nothing that day"}</span>
          </>
        ) : (
          idle
        )}
      </p>
      <div className="mt-1 flex gap-2">
        <div
          role="group"
          tabIndex={0}
          aria-label="Earnings chart. Left and right arrows read each column."
          onPointerDown={pick}
          onPointerMove={pick}
          onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)}
          onKeyDown={key}
          className="relative h-36 min-w-0 flex-1 cursor-crosshair touch-pan-y select-none border-b border-ink-600 sm:h-48"
        >
          <span aria-hidden className="absolute inset-x-0 top-0 border-t border-dashed border-ink-700" />
          <span aria-hidden className="absolute inset-x-0 top-1/2 border-t border-dashed border-ink-700" />
          <div aria-hidden className={`absolute inset-0 flex items-end ${n > 45 ? "gap-px" : "gap-0.5"}`}>
            {points.map((p, i) => (
              <div key={`${p.label}|${i}`} className={`flex h-full min-w-0 flex-1 items-end ${i === at ? "bg-ink-700/60" : ""}`}>
                <div className={`w-full rounded-t-sm bg-brand-400 ${p.filling ? "opacity-40" : ""}`} style={{ height: `${(Math.max(0, p.cents) / peak) * 100}%` }} />
              </div>
            ))}
          </div>
        </div>
        <div aria-hidden className="num relative w-14 shrink-0 text-[11px] text-slate-400">
          <span className="absolute left-0 top-0 -translate-y-1/2">{top}</span>
          <span className="absolute left-0 top-1/2 -translate-y-1/2">{mid}</span>
          <span className="absolute bottom-0 left-0 translate-y-1/2">0</span>
        </div>
      </div>
      <div aria-hidden className="mr-16 mt-1.5 flex justify-between text-[11px] text-slate-400">
        <span>{points[0]?.label}</span>
        {n > 4 && <span>{points[Math.floor((n - 1) / 2)].label}</span>}
        {n > 1 && <span>{points[n - 1].label}</span>}
      </div>
    </div>
  );
}
