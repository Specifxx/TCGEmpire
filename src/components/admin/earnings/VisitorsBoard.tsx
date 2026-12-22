"use client";

import { useState } from "react";
import { pctChange } from "@/lib/earnings/change";
import type { RangeKey } from "@/lib/earnings/core";
import type { Compared, CountBoard, VisitMetric } from "@/lib/earnings/traffic";
import { remember } from "./EarningsNav";
import { Dot, SplitCard } from "./SplitCard";
import { SITE_GROUPS, addSplits, siteColor } from "./split";
import { Card, Change, Meter, RangeButtons, count, rangeWords } from "./ui";

// The Visitors view (2026-12-22, owner: "fold the analytics into the earnings dashboard … it's graphical"): four figures
// that are also the chart's switch, the chart, and every site with its bar. The page sent every range at once.

type Metric = VisitMetric | "rate";
const METRICS: { key: Metric; label: string; title: string }[] = [
  { key: "visitors", label: "Visitors", title: "Visitors" },
  { key: "pageviews", label: "Page views", title: "Page views" },
  { key: "clicks", label: "Buy clicks", title: "Buy clicks" },
  { key: "rate", label: "Clicks per 100", title: "Buy clicks per 100 visitors" },
];
const oneDecimal = (n: number) => n.toFixed(1);
const rate = (clicks: number, visitors: number) => (visitors ? (clicks / visitors) * 100 : 0);
const sum = (s: Record<string, number>) => Object.values(s).reduce((n, v) => n + v, 0);

export function VisitorsBoard({ board, compared, siteLabels, range: startRange }: { board: CountBoard<VisitMetric>; compared: Partial<Record<RangeKey, Compared | null>>; siteLabels: Record<string, string>; range: RangeKey }) {
  const [range, setRange] = useState(startRange);
  const [metric, setMetric] = useState<Metric>("visitors");
  const m = METRICS.find((x) => x.key === metric)!;
  const show = metric === "rate" ? oneDecimal : count;

  const columns = board[range];
  const totals = { visitors: addSplits(columns.map((c) => c.n.visitors)), pageviews: addSplits(columns.map((c) => c.n.pageviews)), clicks: addSplits(columns.map((c) => c.n.clicks)) };
  const against = compared[range] ?? null;
  const value = (k: Metric) => (k === "rate" ? rate(sum(totals.clicks), sum(totals.visitors)) : sum(totals[k]));
  const change = (k: Metric) => {
    if (!against) return null;
    const of = (c: Compared["now"]) => (k === "rate" ? rate(sum(c.clicks), sum(c.visitors)) : sum(c[k]));
    return pctChange(of(against.now), of(against.before));
  };
  const sites = Object.keys(totals.visitors).filter((k) => totals.visitors[k] || totals.clicks[k]).sort((a, b) => totals.visitors[b] - totals.visitors[a]);
  const most = totals.visitors[sites[0]] ?? 0;

  return (
    <>
      <div className="mt-3">
        <RangeButtons
          range={range}
          onPick={(r) => {
            setRange(r);
            remember("range", r);
          }}
        />
      </div>

      <div role="group" aria-label="What the chart shows" className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {METRICS.map((x) => (
          <button
            key={x.key}
            type="button"
            aria-pressed={x.key === metric}
            onClick={() => setMetric(x.key)}
            className={`card-surface min-w-0 rounded-2xl border p-3 text-left ${x.key === metric ? "border-brand-400" : "border-ink-700 hover:border-ink-600"}`}
          >
            <span className="block text-xs text-slate-400">{x.label}</span>
            <span className="num mt-1 block text-xl font-extrabold text-white sm:text-2xl">{x.key === "rate" ? oneDecimal(value(x.key)) : count(value(x.key))}</span>
            <span className="mt-0.5 block text-xs">{change(x.key) != null ? <Change pct={change(x.key)} suffix="on before" /> : <span className="text-slate-500">{range === "1d" ? "So far" : rangeWords(range, true)}</span>}</span>
          </button>
        ))}
      </div>

      <SplitCard
        data-visitors-chart=""
        title={`${m.title}, ${rangeWords(range, true)}`}
        chart={`${m.title} chart`}
        range={range}
        by="site"
        columns={columns.map((c) => ({ label: c.label, filling: c.filling, split: metric === "rate" ? c.n.clicks : c.n[metric], per100: metric === "rate" ? c.n.visitors : undefined }))}
        groups={SITE_GROUPS}
        longName={(k) => siteLabels[k] ?? k}
        show={show}
        empty="Nothing counted in this range yet."
      />

      {sites.length > 0 && (
        <Card title="Site by site" aside={against ? "change: finished days" : undefined} data-visitors-sites="">
          <ul className="mt-1 divide-y divide-ink-800">
            {sites.map((k) => (
              <li key={k} className="py-2">
                <span className="flex items-center gap-2.5 text-sm">
                  <Dot color={siteColor(k)} />
                  <span className="min-w-0 flex-1 truncate font-semibold text-slate-200">{siteLabels[k] ?? k}</span>
                  {against && (
                    <span className="shrink-0 text-xs">
                      <Change pct={pctChange(against.now.visitors[k] ?? 0, against.before.visitors[k] ?? 0)} />
                    </span>
                  )}
                  <span className="num w-20 shrink-0 text-right font-bold text-white">{count(totals.visitors[k] ?? 0)}</span>
                </span>
                <Meter value={totals.visitors[k] ?? 0} max={most} color={siteColor(k)} className="mt-1.5" />
                <span className="mt-1 block text-xs text-slate-400">
                  {count(totals.pageviews[k] ?? 0)} page views, {count(totals.clicks[k] ?? 0)} buy clicks{totals.visitors[k] ? `, ${oneDecimal(rate(totals.clicks[k] ?? 0, totals.visitors[k]))} clicks per 100` : ""}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <p className="mt-3 text-xs text-slate-500">
        Visitors are counted once a day and added up, so someone back on three days counts three times.{" "}
        {range === "all" ? "Over 12 months they are counted once a week, so this can read lower than 90 days." : "Vercel's own dashboard counts them once per range and reads lower."} Days are UTC days.
      </p>
    </>
  );
}
