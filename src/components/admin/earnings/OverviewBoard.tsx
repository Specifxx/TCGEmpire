"use client";

import { useState } from "react";
import type { Board } from "@/lib/earnings/board";
import { RANGES, SOURCE_LABELS, type EarningsSourceKey, type RangeKey } from "@/lib/earnings/core";
import { NavLink, remember } from "./EarningsNav";
import { Dot, LINK, SplitCard, SplitPicker } from "./SplitCard";
import { SITE_GROUPS, SOURCE_COLOR, SOURCE_GROUPS, isOther, type SplitKey } from "./split";
import { Card, Change, Line, RangeButtons, Spark, exactMoney, rangeLabel, shortDay, wholeMoney } from "./ui";

// The part of the overview that a range or a split changes (2026-12-22). Every range's figures came with the page
// (lib/earnings/board.ts), so a tap here redraws at once and asks the server nothing.

export function OverviewBoard({ board, display, range: startRange, split: startSplit, sitesHref, costsHref }: { board: Board; display: string; range: RangeKey; split: SplitKey; sitesHref: string; costsHref: string }) {
  const [range, setRange] = useState(startRange);
  const [split, setSplit] = useState(startSplit);
  const money = wholeMoney(display);
  const exact = exactMoney(display);
  const r = board.ranges[range];
  const longName = (k: string) => (split === "site" ? SITE_GROUPS.find((g) => g.key === k && !isOther(k))?.label ?? board.siteLabels[k] ?? k : SOURCE_LABELS[k as EarningsSourceKey]);

  const pickRange = (k: RangeKey) => {
    setRange(k);
    remember("range", k);
  };
  const pickSplit = (k: SplitKey) => {
    setSplit(k);
    remember("split", k);
  };

  return (
    <>
      <div className="mt-6">
        <RangeButtons range={range} onPick={pickRange} />
      </div>

      <SplitCard
        data-earnings-line=""
        title={`Earned, ${rangeLabel(range).toLowerCase()}`}
        chart="Earnings chart"
        range={range}
        by={split}
        columns={r.buckets.map((b) => ({ label: b.label, filling: b.filling, split: b[split] }))}
        groups={split === "site" ? SITE_GROUPS : SOURCE_GROUPS}
        longName={longName}
        show={money}
        exact={exact}
        empty="No earnings in this range yet."
        controls={
          <SplitPicker
            options={[
              { key: "site", label: "By site" },
              { key: "source", label: "By source" },
            ]}
            value={split}
            onPick={pickSplit}
          />
        }
        footer={(plain) => (
          <>
            {split === "site" && (
              <p className="mt-2 text-xs text-slate-500">
                Amazon reports one ID for every site, and eBay app sales and Cardboard Hero carry no site tag, so neither can be split.{" "}
                <NavLink kind="view" href={sitesHref} on={LINK}>
                  Every site with its costs
                </NavLink>
              </p>
            )}
            {r.trend && plain && (
              <p className="mt-2 text-xs text-slate-400">
                Trend: {money(r.trend.start)} to {money(r.trend.end)} a {range === "all" ? "month" : range === "90d" ? "week" : "day"}. Pale columns are still filling and left out: the networks report up to two days late.
              </p>
            )}
          </>
        )}
      />

      <Card title="By source" aside="change: settled week" data-earnings-sources="">
        <ul className="mt-1 divide-y divide-ink-800">
          {r.sources.map((l) => (
            <li key={l.key}>
              <details>
                <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 py-1.5 [&::-webkit-details-marker]:hidden">
                  <Dot color={SOURCE_COLOR[l.key]} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-200">{SOURCE_GROUPS.find((g) => g.key === l.key)?.label ?? l.label}</span>
                    {l.failed ? (
                      <span className="block text-xs text-rose-400">Read failed</span>
                    ) : l.off ? (
                      <span className="block text-xs text-slate-500">Not connected</span>
                    ) : l.latest ? (
                      <span className="block truncate text-xs text-slate-500" data-latest-day={l.latest.day}>
                        {shortDay(l.latest.day)}: {money(l.latest.cents)}
                      </span>
                    ) : null}
                  </span>
                  <Spark values={l.spark} className="h-5 w-12 sm:w-24" />
                  <span className="w-[5.25rem] shrink-0 text-right">
                    <span className="num block text-sm font-bold text-white">{l.off ? "–" : money(l.cents)}</span>
                    <span className="block text-xs">{l.week.previous || l.week.current ? <Change pct={l.week.change} /> : <span className="text-slate-500">–</span>}</span>
                  </span>
                </summary>
                <div className="mb-3 rounded-xl bg-ink-850 px-3 py-1.5">
                  {l.ranges.map((x) => (
                    <Line key={x.key} name={x.label} value={exact(x.cents)} />
                  ))}
                  <p className="border-t border-ink-700 py-2 text-xs text-slate-400">
                    Week to {shortDay(board.settled)}: {exact(l.week.current)}, the week before {exact(l.week.previous)}.
                    {l.pendingCents > 0 ? ` ${exact(l.pendingCents)} of ${rangeLabel(range).toLowerCase()} is pending approval.` : ""}
                    {l.native.length ? ` Paid as ${l.native.map(([c, v]) => exactMoney(c)(v)).join(" + ")}.` : ""}
                  </p>
                </div>
              </details>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Earned, costs and profit" data-earnings-costs="">
        <table className="mt-2 w-full text-right text-sm">
          <thead className="text-xs text-slate-400">
            <tr>
              <th className="py-1 text-left font-semibold">Range</th>
              <th className="font-semibold">Earned</th>
              <th className="font-semibold">Costs</th>
              <th className="font-semibold">Profit</th>
            </tr>
          </thead>
          <tbody>
            {RANGES.map((x) => {
              const { earned, spent } = board.ranges[x.key];
              return (
                <tr key={x.key} className={`num border-t border-ink-800 ${x.key === range ? "text-white" : "text-slate-300"}`}>
                  <td className="py-2 text-left font-sans">{x.label}</td>
                  <td>{money(earned)}</td>
                  <td>{money(spent)}</td>
                  <td className={`font-bold ${earned >= spent ? "text-up" : "text-rose-400"}`}>{money(earned - spent)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <h3 className="mt-4 text-xs font-bold text-slate-400">Costs, {rangeLabel(range).toLowerCase()}</h3>
        <div className="divide-y divide-ink-800">
          {r.costs.map((c) => (
            <Line key={c.key} name={c.label} value={money(c.cents)} />
          ))}
          <Line name="Total" value={money(r.spent)} strong />
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {r.costsQuiet ? `${r.costsQuiet} other cost${r.costsQuiet === 1 ? "" : "s"} had nothing in this range. ` : ""}
          <a href={costsHref} className="underline hover:text-white">
            Add or change a cost
          </a>
        </p>
      </Card>
    </>
  );
}
