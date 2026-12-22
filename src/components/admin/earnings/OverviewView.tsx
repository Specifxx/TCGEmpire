import Link from "next/link";
import { EarningsForecast } from "@/components/admin/EarningsForecast";
import { AMAZON_STORES } from "@/lib/earnings/amazon";
import { amazonStoreCoverage } from "@/lib/earnings/amazon-coverage";
import { RANGES, SOURCE_LABELS, addDays, forecastQuarters, linearTrend, rangeStart, runningTotal, seriesFor, type EarningsSourceKey } from "@/lib/earnings/core";
import { LAG_DAYS, TARGETS_KEY, checkpointView, earningsFlags, headline, pctChange, sourceLines, sumDays, type EarningsTarget } from "@/lib/earnings/overview";
import { siteLedger } from "@/lib/earnings/sites";
import { EARNINGS_SINCE, STORED_SOURCES } from "@/lib/earnings/sources";
import { readStored } from "@/lib/earnings/stored";
import { EarningsChart, type ChartPoint } from "./EarningsChart";
import { Card, Change, Fold, Line, RangeTabs, SOURCE_COLORS, Scroll, Spark, exactMoney, rangeLabel, shortDay, wholeMoney, type EarningsCtx } from "./ui";

// The dashboard's first screen (2026-12-22): what needs a look, the four numbers, the next checkpoint, then the picked
// range as a chart, by source, by cost and by site. Nothing here waits on an analytics query.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const TOP_SITES = 6;

export async function OverviewView({ ctx, lineMode }: { ctx: EarningsCtx; lineMode: "day" | "total" }) {
  const { live, costs, today, display, range } = ctx;
  const money = wholeMoney(display);
  const exact = exactMoney(display);
  const [targets, coverage] = await Promise.all([
    readStored<EarningsTarget[]>([TARGETS_KEY]).then((m) => m.get(TARGETS_KEY) ?? null),
    amazonStoreCoverage(),
  ]);

  const flags = earningsFlags({ sources: ctx.sources, costs, amazon: coverage, stored: STORED_SOURCES, today, now: Date.now(), shortDay });
  if (live.some((s) => s.key === "tcgplayer" && /Bonus invoices could not be read|refuses invoice reads/.test(s.detail ?? "")))
    flags.push({ id: "impact-bonus", level: "late", text: "TCGplayer's bonuses can't be read automatically. Add them under Setup, TCGplayer bonuses.", links: [] });
  const tiles = headline(live, today, display);
  const earned = (r: typeof range) => sumDays(live, r, today, display);
  const spent = (r: typeof range) => sumDays(costs, r, today, display);
  const yesterday = sumDays(live, "1d", addDays(today, -1), display);
  const checkpoint = checkpointView(targets, live, today, display);

  const series = seriesFor(live, range, today, display);
  const shown = lineMode === "total" ? runningTotal(series) : series;
  const settled = addDays(today, -LAG_DAYS);
  const filling = (label: string) => (range === "all" ? label === today.slice(0, 7) : label > settled);
  const trend = lineMode === "day" ? linearTrend(series.filter((b) => !filling(b.label)).map((b) => b.cents)) : null;
  const name = (label: string) => (range === "all" ? `${MONTHS[Number(label.slice(5, 7)) - 1]} ${label.slice(2, 4)}` : shortDay(label));
  const keys = (Object.keys(SOURCE_LABELS) as EarningsSourceKey[]).filter((k) => series.some((b) => b.bySource[k]));
  const points: ChartPoint[] = shown.map((b) => ({
    label: name(b.label),
    cents: b.cents,
    value: money(b.cents),
    parts: keys
      .filter((k) => b.bySource[k])
      .sort((x, y) => b.bySource[y]! - b.bySource[x]!)
      .map((k) => `${SOURCE_LABELS[k]} ${money(b.bySource[k]!)}`)
      .join(" · "),
    filling: filling(b.label),
  }));
  const peak = Math.max(1, ...shown.map((b) => b.cents));

  const lines = sourceLines(ctx.sources, range, today, display);
  const costLines = costs.map((c) => ({ c, cents: sumDays([c], range, today, display) })).sort((a, b) => b.cents - a.cents);
  const costNow = costLines.filter((x) => x.cents);
  const costNone = costLines.length - costNow.length;
  const vercel = costs.find((c) => c.key === "vercel");
  const ledger = siteLedger(ctx.sources, vercel?.projects ?? [], costs.filter((c) => c.key !== "vercel").flatMap((c) => c.days), rangeStart(range, today) ?? EARNINGS_SINCE, today, display)
    .filter((r) => r.key && r.key !== "shared" && r.earned > 0)
    .sort((a, b) => b.earned - a.earned);
  const forecast = forecastQuarters(live, today, display);

  return (
    <>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3" data-earnings-headline>
        {tiles.map((t) => (
          <Tile key={t.range} label={t.range === "1d" ? "Today so far" : `Last ${t.label}`} value={money(t.cents)}>
            {t.range === "1d" ? <>Yesterday {money(yesterday)}</> : <Change pct={t.change} suffix="on before" />}
          </Tile>
        ))}
        <Tile label="Profit, 30 days" value={money(earned("30d") - spent("30d"))} tone={earned("30d") >= spent("30d") ? "text-up" : "text-rose-400"} data-earnings-profit="">
          After {money(spent("30d"))} costs
        </Tile>
      </div>

      {flags.length > 0 && (
        <section aria-label="Needs a look" className="mt-3 rounded-2xl border border-amber-300/40 bg-ink-900 px-3 py-2 sm:px-4" data-earnings-flags>
          <h2 className="sr-only">Needs a look</h2>
          <ul className="divide-y divide-ink-800 text-sm text-slate-300">
            {flags.map((f) => (
              <li key={f.id} className="flex gap-2 py-2" data-flag={f.id}>
                <span className={`mt-0.5 shrink-0 text-xs font-extrabold uppercase ${f.level === "error" ? "text-rose-400" : "text-amber-300"}`}>{f.level === "error" ? "Error" : "Late"}</span>
                <span className="min-w-0">
                  {f.text}
                  {f.links.length > 0 && (
                    <span className="mt-1 flex flex-wrap items-center gap-x-4 text-xs text-slate-400">
                      Sign in:
                      {f.links.map((l) => (
                        <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center text-xs font-bold text-brand-400 underline">
                          {l.label}
                        </a>
                      ))}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {checkpoint ? (
        <Card
          data-earnings-checkpoint=""
          title={`Checkpoint ${shortDay(checkpoint.next.day)}: ${money(checkpoint.next.cents)} in 30 days`}
          aside={checkpoint.next.daysLeft ? `${checkpoint.next.daysLeft} days left` : "today"}
        >
          <div className="mt-3 flex items-baseline justify-between gap-3 text-sm">
            <span className="text-slate-300">
              Current pace <b className="num text-white">{money(checkpoint.pace)}</b>
            </span>
            <span className={`num shrink-0 text-xs font-bold ${checkpoint.gap >= 0 ? "text-up" : "text-rose-400"}`}>
              {money(Math.abs(checkpoint.gap))} {checkpoint.gap >= 0 ? "ahead" : "behind"}
            </span>
          </div>
          <div role="img" aria-label={`The pace is ${checkpoint.pct}% of the checkpoint`} className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-ink-700">
            <div className={`h-full rounded-full ${checkpoint.gap >= 0 ? "bg-brand-400" : "bg-amber-300"}`} style={{ width: `${Math.min(100, checkpoint.pct)}%` }} />
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Pace is the settled week to {shortDay(settled)}, scaled to 30 days. The last 30 days made {money(checkpoint.last30)}.
            {checkpoint.goal ? ` Goal: ${money(checkpoint.goal.cents)} by ${shortDay(checkpoint.goal.day)} ${checkpoint.goal.day.slice(0, 4)}.` : ""}
          </p>
        </Card>
      ) : (
        <p className="mt-3 text-sm text-slate-400" data-earnings-checkpoint="none">
          No checkpoint ahead.{" "}
          <Link href={`${ctx.href({ view: "setup" })}#targets`} prefetch={false} className="text-brand-400 underline">
            Add one
          </Link>{" "}
          to see the pace against it.
        </p>
      )}

      <div className="mt-6">
        <RangeTabs ctx={ctx} />
      </div>
      <Card
        data-earnings-line=""
        title={
          <>
            Earned, {rangeLabel(range).toLowerCase()}: <span className="num">{money(earned(range))}</span>
          </>
        }
        aside={
          series.length > 1 && (
            <Link href={ctx.href({ line: lineMode === "total" ? "day" : "total" })} scroll={false} prefetch={false} className="font-bold text-brand-400 underline">
              {lineMode === "total" ? (range === "all" ? "Per month" : "Per day") : "Running total"}
            </Link>
          )
        }
      >
        {series.length > 1 ? (
          <>
            <EarningsChart points={points} top={money(peak)} mid={money(peak / 2)} idle={`${range === "all" ? "Each month" : "Each day"}${lineMode === "total" ? ", added up" : ""}. Tap a column for its sources. Pale columns are still filling: the networks report up to two days late.`} />
            {trend && (
              <p className="mt-2 text-xs text-slate-400">
                Trend: {money(Math.round(Math.max(0, trend.start)))} to {money(Math.round(Math.max(0, trend.end)))} a {range === "all" ? "month" : "day"}, settled {range === "all" ? "months" : "days"} only.
              </p>
            )}
            <details className="group/t mt-2 text-sm">
              <summary className="inline-flex min-h-9 cursor-pointer items-center text-xs font-bold text-slate-400 hover:text-white">The numbers, by {range === "all" ? "month" : "day"} and source ›</summary>
              <Scroll>
                <table className="w-full whitespace-nowrap text-right text-xs text-slate-300" data-earnings-series>
                  <thead className="text-slate-400">
                    <tr>
                      <th className="py-1.5 text-left font-semibold">{range === "all" ? "Month" : "Day"}</th>
                      <th className="px-2 font-semibold">All</th>
                      {keys.map((k) => (
                        <th key={k} className="px-2 font-semibold">
                          {SOURCE_LABELS[k]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[...series].reverse().map((b) => (
                      <tr key={b.label} className="num border-t border-ink-800">
                        <td className="py-1.5 text-left">{name(b.label)}</td>
                        <td className="px-2 font-bold text-white">{exact(b.cents)}</td>
                        {keys.map((k) => (
                          <td key={k} className="px-2">
                            {b.bySource[k] ? exact(b.bySource[k]!) : "–"}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Scroll>
            </details>
          </>
        ) : (
          <p className="mt-2 text-sm text-slate-500">{range === "1d" ? "Pick 7 days or longer to see the chart." : "No earnings in this range yet."}</p>
        )}
      </Card>

      <Card title="By source" aside="change: settled week" data-earnings-sources="">
        <ul className="mt-1 divide-y divide-ink-800">
          {lines.map((l) => (
            <li key={l.key}>
              <details className="group/s">
                <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 py-1.5 [&::-webkit-details-marker]:hidden">
                  <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: SOURCE_COLORS[l.key] }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-200">{shortSource(l.label)}</span>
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
                    <span className="block text-xs">{l.week.previous || l.week.current ? <Change pct={pctChange(l.week.current, l.week.previous)} /> : <span className="text-slate-500">–</span>}</span>
                  </span>
                </summary>
                <div className="mb-3 rounded-xl bg-ink-850 px-3 py-1.5">
                  {l.ranges.map((r) => (
                    <Line key={r.key} name={r.label} value={exact(r.cents)} />
                  ))}
                  <p className="border-t border-ink-700 py-2 text-xs text-slate-400">
                    Week to {shortDay(settled)}: {exact(l.week.current)}, the week before {exact(l.week.previous)}.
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
            {RANGES.map((r) => {
              const p = earned(r.key) - spent(r.key);
              return (
                <tr key={r.key} className={`num border-t border-ink-800 ${r.key === range ? "text-white" : "text-slate-300"}`}>
                  <td className="py-2 text-left font-sans">{r.label}</td>
                  <td>{money(earned(r.key))}</td>
                  <td>{money(spent(r.key))}</td>
                  <td className={`font-bold ${p >= 0 ? "text-up" : "text-rose-400"}`}>{money(p)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <h3 className="mt-4 text-xs font-bold text-slate-400">Costs, {rangeLabel(range).toLowerCase()}</h3>
        <div className="divide-y divide-ink-800">
          {costNow.map(({ c, cents }) => (
            <Line key={c.key} name={c.label} value={money(cents)} />
          ))}
          <Line name="Total" value={money(spent(range))} strong />
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {costNone ? `${costNone} other cost${costNone === 1 ? "" : "s"} had nothing in this range. ` : ""}
          <Link href={`${ctx.href({ view: "setup" })}#costs`} prefetch={false} className="underline hover:text-white">
            Add or change a cost
          </Link>
        </p>
      </Card>

      <Card
        title={`Top sites, ${rangeLabel(range).toLowerCase()}`}
        aside={
          <Link href={ctx.href({ view: "sites" })} prefetch={false} className="font-bold text-brand-400 underline">
            All sites
          </Link>
        }
        data-earnings-top-sites=""
      >
        {ledger.length ? (
          <div className="mt-1 divide-y divide-ink-800">
            {ledger.slice(0, TOP_SITES).map((r) => (
              <Line key={r.key} name={r.label} value={money(r.earned)} sub={`${money(r.net)} after its own costs`} />
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-500">No site earned in this range yet.</p>
        )}
      </Card>

      <Fold title="Forecast, the next five quarters" data-earnings-forecast="">
        {forecast ? <EarningsForecast forecast={forecast} money={money} shortDay={shortDay} /> : <p className="text-sm text-slate-500">Needs at least 30 days of earnings to project.</p>}
      </Fold>
      <p className="mt-3 text-xs text-slate-500">
        {AMAZON_STORES.length} Amazon stores are read from Chrome each evening; everything else comes from each network every three hours.
      </p>
    </>
  );
}

/** "eBay Partner Network" is "eBay", "Google AdSense" is "AdSense" and "Stripe (Premium + Stores)" is "Stripe" in a phone row; Setup has the full names. */
const shortSource = (label: string) => label.replace(/ \(.*\)$/, "").replace(/ Partner Network$| Associates$|^Google /, "");

function Tile({ label, value, tone = "text-white", children, ...rest }: { label: string; value: string; tone?: string; children: React.ReactNode } & Record<`data-${string}`, string | undefined>) {
  return (
    <div {...rest} className="card-surface min-w-0 rounded-2xl border border-ink-700 p-3 sm:p-4">
      <div className="truncate text-xs font-semibold text-slate-400">{label}</div>
      <div className={`num mt-1 truncate text-2xl font-extrabold ${tone}`}>{value}</div>
      <div className="mt-1 truncate text-xs text-slate-400">{children}</div>
    </div>
  );
}
