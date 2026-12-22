"use client";

import { useState, type ReactNode } from "react";
import type { Split } from "@/lib/earnings/board";
import { EarningsChart, type ChartColumn } from "./EarningsChart";
import { ALL_COLOR, addSplits, groupSites, isOther, runningSplits, type Group } from "./split";
import { Card, Line, Reveal, Scroll, shortDay } from "./ui";

// The graph every view shares (2026-12-22): a title with the range's figure, the stacked chart, and under it each site,
// source or network, whose row is also the chart's legend. Tap a column for that day, or a name to see it alone. The
// earnings, the clicks and the visitors are the same card with other figures.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const LINK = "font-bold text-brand-400 underline";

export interface SplitColumn {
  label: string;
  filling: boolean;
  split: Split;
  /** For a rate: what `split` is counted per 100 of. A rate has no parts to stack, so its column is one colour. */
  per100?: Split;
}

const sum = (s: Split) => Object.values(s).reduce((n, v) => n + v, 0);
const rate = (n: number, of: number) => (of > 0 ? (n / of) * 100 : 0);

export function SplitCard({ title, note, chart, range, by, columns, groups, longName, show, exact = show, controls, empty, footer, ...rest }: {
  title: string;
  /** Said under the chart's title when a figure needs it. */
  note?: ReactNode;
  /** The chart's name, for a screen reader. */
  chart: string;
  range: string;
  by: "site" | "source" | "network";
  columns: readonly SplitColumn[];
  groups: readonly Group[];
  longName: (key: string) => string;
  show: (value: number) => string;
  exact?: (value: number) => string;
  controls?: ReactNode;
  empty: string;
  footer?: (plain: boolean) => ReactNode;
} & Record<`data-${string}`, string | undefined>) {
  const isRate = columns.some((c) => c.per100);
  const [running, setRunning] = useState(false);
  const adding = running && !isRate;
  // A picked column belongs to its range, and a picked name to its split: another range or split starts whole again.
  const [column, setColumn] = useState<{ range: string; at: number } | null>(null);
  const [name, setName] = useState<{ by: string; key: string } | null>(null);
  const at = column?.range === range && columns[column.at] ? column.at : null;
  const only = name?.by === by ? name.key : null;

  const monthly = range === "all";
  const weekly = range === "90d";
  const per = monthly ? "month" : weekly ? "week" : "day";
  const nameOf = (label: string) => (monthly ? `${MONTHS[Number(label.slice(5, 7)) - 1]} ${label.slice(2, 4)}` : shortDay(label));

  const fold = (s: Split) => (by === "site" ? groupSites(s) : s);
  const run = (s: Split[]) => (adding ? runningSplits(s) : s);
  const counts = columns.map((c) => c.split);
  const bases = columns.map((c) => c.per100 ?? {});
  const shown = run(counts);
  const shownBase = run(bases);
  /** One key's figure, or everything's: a plain count, or a rate worked out from its two counts (never an average of rates). */
  const figure = (split: Split, base: Split, key: string | null) => {
    const n = key == null ? sum(split) : split[key] ?? 0;
    return isRate ? rate(n, key == null ? sum(base) : base[key] ?? 0) : n;
  };

  const bars: ChartColumn[] = columns.map((c, i) => {
    const split = fold(shown[i]);
    const label = nameOf(c.label);
    if (isRate) {
      const value = figure(split, fold(shownBase[i]), only);
      return { label, value, filling: c.filling, parts: [{ key: only ?? "all", color: groups.find((g) => g.key === only)?.color ?? ALL_COLOR, value }] };
    }
    const parts = groups.filter((g) => (only == null || g.key === only) && split[g.key]).map((g) => ({ key: g.key, color: g.color, value: split[g.key] }));
    return { label, value: parts.reduce((n, p) => n + p.value, 0), filling: c.filling, parts };
  });

  // The list under the chart: the picked column's figures, or the whole range's.
  const whole = addSplits(counts);
  const wholeBase = addSplits(bases);
  const size = isRate ? wholeBase : whole;
  const listed = at == null ? whole : shown[at];
  const listedBase = at == null ? wholeBase : shownBase[at];
  const total = sum(listed);
  const bySize = (a: string, b: string) => Number(!a) - Number(!b) || (size[b] ?? 0) - (size[a] ?? 0);
  const sizes = fold(size);
  const rows = groups.filter((g) => sizes[g.key]).sort((a, b) => Number(!a.key) - Number(!b.key) || sizes[b.key] - sizes[a.key]);
  const keys = Object.keys(size).filter((k) => size[k]).sort(bySize);
  const others = by === "site" ? keys.filter(isOther) : [];
  const isolated = only == null ? undefined : groups.find((g) => g.key === only);
  const many = columns.length > 1;

  return (
    <Card
      {...rest}
      title={
        <>
          {title}: <span className="num">{show(figure(whole, wholeBase, null))}</span>
        </>
      }
      aside={
        many &&
        !isRate && (
          <button type="button" onClick={() => setRunning(!running)} className={`min-h-8 ${LINK}`}>
            {adding ? `Per ${per}` : "Running total"}
          </button>
        )
      }
    >
      {note && <p className="mt-1 text-xs text-slate-400">{note}</p>}
      {controls}
      {many && (
        <>
          <EarningsChart name={chart} columns={bars} at={at} onPick={(i) => setColumn(i == null ? null : { range, at: i })} axis={show} />
          <p aria-live="polite" className="mt-3 flex min-h-8 items-center justify-between gap-3 border-t border-ink-800 pt-2 text-xs text-slate-400">
            {at != null ? (
              <span>
                <b className="text-sm text-white">
                  {adding ? "Added up, " : ""}
                  {weekly ? "Week from " : ""}
                  {bars[at].label}: <span className="num">{show(bars[at].value)}</span>
                </b>
                {isolated ? ` from ${isolated.label}` : ""}
                {bars[at].filling ? ", still filling" : ""}
              </span>
            ) : (
              <span>{isolated ? `Only ${isolated.label}. Tap it again for all.` : `Tap a column for that ${per}, or a name to see it alone.`}</span>
            )}
            {at != null && (
              <button type="button" onClick={() => setColumn(null)} className={`min-h-8 shrink-0 ${LINK}`}>
                Whole range
              </button>
            )}
          </p>
        </>
      )}

      {rows.length ? (
        <ul className="mt-1 divide-y divide-ink-800" data-earnings-split={by}>
          {rows.map((g) => (
            <li key={g.key || "none"}>
              <button
                type="button"
                aria-pressed={only === g.key}
                onClick={() => setName(only === g.key ? null : { by, key: g.key })}
                className={`flex min-h-10 w-full items-center gap-2.5 py-1 text-left text-sm ${only != null && only !== g.key ? "opacity-45" : ""}`}
              >
                <Dot color={g.color} />
                <span className="min-w-0 flex-1 truncate font-semibold text-slate-200">{g.label}</span>
                {!isRate && <span className="num w-10 shrink-0 text-right text-xs text-slate-400">{total > 0 ? `${Math.round(((fold(listed)[g.key] ?? 0) / total) * 100)}%` : "–"}</span>}
                <span className="num w-20 shrink-0 text-right font-bold text-white">{show(figure(fold(listed), fold(listedBase), g.key))}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-slate-500">{empty}</p>
      )}
      {others.length > 0 && (
        <Reveal label={`The ${others.length} other site${others.length === 1 ? "" : "s"}`}>
          <div className="divide-y divide-ink-800">
            {others.map((k) => (
              <Line key={k} name={longName(k)} value={exact(figure(listed, listedBase, k))} />
            ))}
          </div>
        </Reveal>
      )}
      {footer?.(many && !adding && only == null)}
      {many && rows.length > 0 && (
        <Reveal label={`The numbers, by ${per} and ${by}`}>
          <Scroll>
            <table className="w-full whitespace-nowrap text-right text-xs text-slate-300" data-earnings-series={by}>
              <thead className="text-slate-400">
                <tr>
                  <th className="py-1.5 text-left font-semibold">{monthly ? "Month" : weekly ? "Week from" : "Day"}</th>
                  <th className="px-2 font-semibold">All</th>
                  {keys.map((k) => (
                    <th key={k || "none"} className="px-2 font-semibold">
                      {longName(k)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {columns
                  .map((c, i) => (
                    <tr key={c.label} className="num border-t border-ink-800">
                      <td className="py-1.5 text-left">{nameOf(c.label)}</td>
                      <td className="px-2 font-bold text-white">{exact(figure(counts[i], bases[i], null))}</td>
                      {keys.map((k) => (
                        <td key={k || "none"} className="px-2">
                          {counts[i][k] ? exact(figure(counts[i], bases[i], k)) : "–"}
                        </td>
                      ))}
                    </tr>
                  ))
                  .reverse()}
              </tbody>
            </table>
          </Scroll>
        </Reveal>
      )}
    </Card>
  );
}

/** "By site" beside its other split. */
export function SplitPicker<K extends string>({ options, value, onPick }: { options: readonly { key: K; label: string }[]; value: K; onPick: (key: K) => void }) {
  return (
    <div role="group" aria-label="Split the chart" className="mt-2 inline-flex rounded-lg border border-ink-700 p-0.5 text-xs font-bold">
      {options.map((o) => (
        <button key={o.key} type="button" aria-pressed={o.key === value} onClick={() => onPick(o.key)} className={`min-h-9 rounded-md px-3 ${o.key === value ? "bg-ink-800 text-white" : "text-slate-400 hover:text-white"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const Dot = ({ color }: { color: string }) => <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: color }} />;
