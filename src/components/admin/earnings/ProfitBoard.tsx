"use client";

import { useState } from "react";
import type { ProfitDay } from "@/lib/earnings/daily-profit";
import { pickHandlers } from "./EarningsChart";
import { LINK } from "./SplitCard";
import { Card, Reveal, Scroll, exactMoney, shortDay, wholeMoney } from "./ui";

// The daily profit graph: a day that made money rises from the zero line, a day that lost money hangs under it, so the
// side says it as well as the colour. A finger, the mouse or the arrow keys pick a day and the line under the graph
// shows its sum.

const UP = "var(--e3)";
const DOWN = "var(--e8)";

export function ProfitBoard({ days, display }: { days: ProfitDay[]; display: string }) {
  const [at, setAt] = useState<number | null>(null);
  const money = wholeMoney(display);
  const exact = exactMoney(display);
  const top = Math.max(0, ...days.map((d) => d.profit));
  const low = Math.min(0, ...days.map((d) => d.profit));
  const span = top - low || 1;
  const zero = (top / span) * 100;
  const picked = at == null ? null : days[at];
  // The zero label gives way when an end of the scale is too close to it to read.
  const ends = [
    { value: top, y: 0, show: top > 0 && (zero > 12 || low === 0) },
    { value: low, y: 100, show: low < 0 && (zero < 88 || top === 0) },
  ];

  return (
    <Card title="Profit or loss, each day" aside="last 30 days" data-profit-chart="">
      <div className="mt-4 flex gap-2">
        <div
          role="group"
          tabIndex={0}
          aria-label="Daily profit chart. Left and right arrows read each day."
          {...pickHandlers(days.length, at, setAt)}
          className="relative h-52 min-w-0 flex-1 cursor-crosshair touch-pan-y select-none sm:h-64"
        >
          <div aria-hidden className="absolute inset-0 flex gap-0.5">
            {days.map((d, i) => (
              <div key={d.day} className={`relative h-full min-w-0 flex-1 ${i === at ? "bg-ink-700/60" : ""}`}>
                <div
                  className={`absolute inset-x-0 ${d.profit >= 0 ? "rounded-t-sm" : "rounded-b-sm"} ${d.filling ? "opacity-45" : ""}`}
                  style={{ top: `${((top - Math.max(0, d.profit)) / span) * 100}%`, height: `${(Math.abs(d.profit) / span) * 100}%`, background: d.profit >= 0 ? UP : DOWN }}
                />
              </div>
            ))}
          </div>
          <span aria-hidden className="absolute inset-x-0 border-t border-slate-400" style={{ top: `${zero}%` }} />
        </div>
        <div aria-hidden className="num relative w-14 shrink-0 text-[11px] text-slate-400">
          {ends.map((e) => e.show && (
            <span key={e.y} className="absolute left-0 -translate-y-1/2 whitespace-nowrap" style={{ top: `${e.y}%` }}>
              {money(e.value)}
            </span>
          ))}
          <span className="absolute left-0 -translate-y-1/2" style={{ top: `${zero}%` }}>
            0
          </span>
        </div>
      </div>
      <div aria-hidden className="mr-16 mt-2 flex justify-between text-[11px] text-slate-400">
        <span>{shortDay(days[0].day)}</span>
        <span>{shortDay(days[Math.floor((days.length - 1) / 2)].day)}</span>
        <span>{shortDay(days[days.length - 1].day)}</span>
      </div>

      <div aria-live="polite" className="mt-3 flex min-h-14 items-center justify-between gap-3 border-t border-ink-800 pt-2 text-xs text-slate-400">
        {picked ? (
          <>
            <span>
              <b className="block text-sm text-white">
                {shortDay(picked.day)}: <span className="num">{exact(Math.abs(picked.profit))}</span> {picked.profit >= 0 ? "profit" : "loss"}
              </b>
              Earned {exact(picked.earned)}, less {exact(picked.cost)} average cost{picked.filling ? ". Still filling" : ""}
            </span>
            <button type="button" onClick={() => setAt(null)} className={`min-h-8 shrink-0 ${LINK}`}>
              Clear
            </button>
          </>
        ) : (
          <span>Tap a day for its sum. The pale days at the end are still filling: the networks add sales up to two days late.</span>
        )}
      </div>

      <Reveal label="The numbers, by day">
        <Scroll>
          <table className="w-full whitespace-nowrap text-right text-xs text-slate-300" data-profit-days="">
            <thead className="text-slate-400">
              <tr>
                <th className="py-1.5 text-left font-semibold">Day</th>
                <th className="px-2 font-semibold">Earned</th>
                <th className="px-2 font-semibold">Average cost</th>
                <th className="pl-2 font-semibold">Profit</th>
              </tr>
            </thead>
            <tbody>
              {[...days].reverse().map((d) => (
                <tr key={d.day} className="num border-t border-ink-800">
                  <td className="py-1.5 text-left font-sans">
                    {shortDay(d.day)}
                    {d.filling && <span className="text-slate-500"> (filling)</span>}
                  </td>
                  <td className="px-2">{exact(d.earned)}</td>
                  <td className="px-2">{exact(d.cost)}</td>
                  <td className={`pl-2 font-bold ${d.profit >= 0 ? "text-up" : "text-rose-400"}`}>{exact(d.profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
      </Reveal>
    </Card>
  );
}
