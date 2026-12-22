"use client";

import { useState, type ReactNode } from "react";
import type { Board, Split } from "@/lib/earnings/board";
import { RANGES, SOURCE_LABELS, type EarningsSourceKey, type RangeKey } from "@/lib/earnings/core";
import { EarningsChart, type ChartColumn } from "./EarningsChart";
import { NavLink } from "./EarningsNav";
import { SITE_GROUPS, SOURCE_COLOR, SOURCE_GROUPS, addSplits, groupSites, isOther, runningSplits, type SplitKey } from "./split";
import { Card, Change, Line, RangeBar, Scroll, Spark, exactMoney, rangeLabel, rangeTabClass, shortDay, wholeMoney } from "./ui";

// The part of the overview that a range or a split changes (2026-12-22). Every range's figures came with the page
// (lib/earnings/board.ts), so a tap here redraws at once and asks the server nothing.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LINK = "font-bold text-brand-400 underline";

/** Keep the pick in the address, so a reload, a shared link and the other tabs open on it. */
function remember(name: string, value: string) {
  const url = new URL(window.location.href);
  url.searchParams.set(name, value);
  url.searchParams.delete("fresh");
  window.history.replaceState(null, "", url);
}

export function OverviewBoard({ board, display, range: startRange, split: startSplit, sitesHref, costsHref }: { board: Board; display: string; range: RangeKey; split: SplitKey; sitesHref: string; costsHref: string }) {
  const [range, setRange] = useState(startRange);
  const [split, setSplit] = useState(startSplit);
  const [adding, setAdding] = useState(false);
  const [at, setAt] = useState<number | null>(null);
  const [only, setOnly] = useState<string | null>(null);
  const money = wholeMoney(display);
  const exact = exactMoney(display);

  const r = board.ranges[range];
  const monthly = range === "all";
  const weekly = range === "90d";
  const per = monthly ? "month" : weekly ? "week" : "day";
  const name = (label: string) => (monthly ? `${MONTHS[Number(label.slice(5, 7)) - 1]} ${label.slice(2, 4)}` : shortDay(label));
  const groups = split === "site" ? SITE_GROUPS : SOURCE_GROUPS;

  const raw = r.buckets.map((b) => b[split]);
  const shown = adding ? runningSplits(raw) : raw;
  const grouped = split === "site" ? shown.map(groupSites) : shown;
  const columns: ChartColumn[] = r.buckets.map((b, i) => {
    const parts = groups.filter((g) => (only == null || g.key === only) && grouped[i][g.key]).map((g) => ({ key: g.key, color: g.color, cents: grouped[i][g.key] }));
    return { label: name(b.label), cents: parts.reduce((n, p) => n + p.cents, 0), parts, filling: b.filling };
  });

  // The list under the chart: the picked column's figures, or the whole range's.
  const picked = at == null || !columns[at] ? null : at;
  const whole: Split = addSplits(raw);
  const wholeGroups = split === "site" ? groupSites(whole) : whole;
  const listed = picked == null ? whole : shown[picked];
  const listedGroups = picked == null ? wholeGroups : grouped[picked];
  const total = Object.values(listedGroups).reduce((n, c) => n + c, 0);
  const rows = groups.filter((g) => wholeGroups[g.key]).sort((a, b) => Number(!a.key) - Number(!b.key) || wholeGroups[b.key] - wholeGroups[a.key]);
  const others = split === "site" ? Object.keys(whole).filter((k) => isOther(k) && whole[k]).sort((a, b) => whole[b] - whole[a]) : [];
  const share = (c: number) => (total > 0 ? `${Math.round((c / total) * 100)}%` : "–");
  const tableKeys = split === "site" ? Object.keys(whole).filter((k) => whole[k]).sort((a, b) => whole[b] - whole[a]) : SOURCE_GROUPS.map((g) => g.key).filter((k) => whole[k]);
  const longName = (k: string) => (split === "site" ? SITE_GROUPS.find((g) => g.key === k && !isOther(k))?.label ?? board.siteLabels[k] ?? k : SOURCE_LABELS[k as EarningsSourceKey]);
  const isolated = only == null ? null : groups.find((g) => g.key === only);

  const pickRange = (k: RangeKey) => {
    setRange(k);
    setAt(null);
    remember("range", k);
  };
  const pickSplit = (k: SplitKey) => {
    setSplit(k);
    setOnly(null);
    remember("split", k);
  };

  return (
    <>
      <div className="mt-6">
        <RangeBar
          tab={(key, label, text) => (
            <button key={key} type="button" aria-label={label} aria-pressed={key === range} onClick={() => pickRange(key)} className={rangeTabClass(key === range)}>
              {text}
            </button>
          )}
        />
      </div>

      <Card
        data-earnings-line=""
        title={
          <>
            Earned, {rangeLabel(range).toLowerCase()}: <span className="num">{money(r.earned)}</span>
          </>
        }
        aside={
          columns.length > 1 && (
            <button type="button" onClick={() => setAdding(!adding)} className={`min-h-8 ${LINK}`}>
              {adding ? `Per ${per}` : "Running total"}
            </button>
          )
        }
      >
        <div role="group" aria-label="Split the chart" className="mt-2 inline-flex rounded-lg border border-ink-700 p-0.5 text-xs font-bold">
          {(["site", "source"] as const).map((k) => (
            <button key={k} type="button" aria-pressed={k === split} onClick={() => pickSplit(k)} className={`min-h-9 rounded-md px-3 ${k === split ? "bg-ink-800 text-white" : "text-slate-400 hover:text-white"}`}>
              By {k}
            </button>
          ))}
        </div>

        {columns.length > 1 && (
          <>
            <EarningsChart columns={columns} at={picked} onPick={setAt} axis={money} />
            <p aria-live="polite" className="mt-3 flex min-h-8 items-center justify-between gap-3 border-t border-ink-800 pt-2 text-xs text-slate-400">
              {picked != null ? (
                <span>
                  <b className="text-sm text-white">
                    {adding ? "Added up, " : ""}
                    {weekly ? "Week from " : ""}
                    {columns[picked].label}: <span className="num">{money(isolated ? columns[picked].cents : total)}</span>
                  </b>
                  {isolated ? ` from ${isolated.label}` : ""}
                  {columns[picked].filling ? ", still filling" : ""}
                </span>
              ) : (
                <span>{isolated ? `Only ${isolated.label}. Tap it again for all.` : `Tap a column for that ${per}, or a name to see it alone.`}</span>
              )}
              {picked != null && (
                <button type="button" onClick={() => setAt(null)} className={`min-h-8 shrink-0 ${LINK}`}>
                  Whole range
                </button>
              )}
            </p>
          </>
        )}

        {rows.length ? (
          <ul className="mt-1 divide-y divide-ink-800" data-earnings-split={split}>
            {rows.map((g) => (
              <li key={g.key || "none"}>
                <SplitRow color={g.color} label={g.label} faded={only != null && only !== g.key} pressed={only === g.key} onClick={() => setOnly(only === g.key ? null : g.key)} value={money(listedGroups[g.key] ?? 0)} share={share(listedGroups[g.key] ?? 0)} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-500">No earnings in this range yet.</p>
        )}
        {others.length > 0 && (
          <Reveal label={`The ${others.length} other sites`}>
            <div className="divide-y divide-ink-800">
              {others.map((k) => (
                <Line key={k} name={longName(k)} value={exact(listed[k] ?? 0)} />
              ))}
            </div>
          </Reveal>
        )}
        {split === "site" && (
          <p className="mt-2 text-xs text-slate-500">
            Amazon reports one ID for every site, and eBay app sales and Cardboard Hero carry no site tag, so neither can be split.{" "}
            <NavLink kind="view" href={sitesHref} on={LINK}>
              Every site with its costs
            </NavLink>
          </p>
        )}
        {columns.length > 1 && (
          <>
            {r.trend && !adding && only == null && (
              <p className="mt-2 text-xs text-slate-400">
                Trend: {money(r.trend.start)} to {money(r.trend.end)} a {per}. Pale columns are still filling and left out: the networks report up to two days late.
              </p>
            )}
            <Reveal label={`The numbers, by ${per} and ${split}`}>
              <Scroll>
                <table className="w-full whitespace-nowrap text-right text-xs text-slate-300" data-earnings-series={split}>
                  <thead className="text-slate-400">
                    <tr>
                      <th className="py-1.5 text-left font-semibold">{monthly ? "Month" : weekly ? "Week from" : "Day"}</th>
                      <th className="px-2 font-semibold">All</th>
                      {tableKeys.map((k) => (
                        <th key={k || "none"} className="px-2 font-semibold">
                          {longName(k)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {r.buckets
                      .map((b) => (
                        <tr key={b.label} className="num border-t border-ink-800">
                          <td className="py-1.5 text-left">{name(b.label)}</td>
                          <td className="px-2 font-bold text-white">{exact(b.cents)}</td>
                          {tableKeys.map((k) => (
                            <td key={k || "none"} className="px-2">
                              {b[split][k] ? exact(b[split][k]) : "–"}
                            </td>
                          ))}
                        </tr>
                      ))
                      .reverse()}
                  </tbody>
                </table>
              </Scroll>
            </Reveal>
          </>
        )}
      </Card>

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

const Dot = ({ color }: { color: string }) => <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: color }} />;

function SplitRow({ color, label, value, share, faded, pressed, onClick }: { color: string; label: string; value: string; share: string; faded: boolean; pressed: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={pressed} onClick={onClick} className={`flex min-h-10 w-full items-center gap-2.5 py-1 text-left text-sm ${faded ? "opacity-45" : ""}`}>
      <Dot color={color} />
      <span className="min-w-0 flex-1 truncate font-semibold text-slate-200">{label}</span>
      <span className="num w-10 shrink-0 text-right text-xs text-slate-400">{share}</span>
      <span className="num w-20 shrink-0 text-right font-bold text-white">{value}</span>
    </button>
  );
}

function Reveal({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="mt-1 text-sm">
      <summary className="inline-flex min-h-9 cursor-pointer items-center text-xs font-bold text-slate-400 hover:text-white">{label} ›</summary>
      {children}
    </details>
  );
}
