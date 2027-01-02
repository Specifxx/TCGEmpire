import Link from "next/link";
import { EarningsForecast } from "@/components/admin/EarningsForecast";
import { AMAZON_READ_STORES } from "@/lib/earnings/amazon";
import { amazonStoreCoverage } from "@/lib/earnings/amazon-coverage";
import { earningsBoard } from "@/lib/earnings/board";
import { addDays, bonusLines, bonusNeedsTyping, forecastQuarters, type RangeKey } from "@/lib/earnings/core";
import { loadDomains } from "@/lib/earnings/domains";
import { LAG_DAYS, TARGETS_KEY, checkpointView, earningsFlags, ebayWaiting, headline, sumDays, type EarningsTarget } from "@/lib/earnings/overview";
import { STORED_SOURCES } from "@/lib/earnings/sources";
import { readStored } from "@/lib/earnings/stored";
import { OverviewBoard } from "./OverviewBoard";
import type { SplitKey } from "./split";
import { SubscriptionsCard } from "./SubscriptionsCard";
import { Card, Change, Fold, Tile, shortDay, wholeMoney, type EarningsCtx } from "./ui";

// The dashboard's first screen (2026-12-22): what needs a look, the four numbers, the next checkpoint, then the board
// (OverviewBoard) whose range and split switch in the browser. Nothing here waits on an analytics query.

const nativeMoney = (cents: number, currency: string) => new Intl.NumberFormat("en-AU", { style: "currency", currency, currencyDisplay: "code" }).format(cents / 100);
const monthName = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-AU", { month: "long", year: "numeric", timeZone: "UTC" });

/** What only the overview reads: the private checkpoint targets, how far each Amazon store's figures reach, and the domains. */
export const loadOverview = (fresh = false) =>
  Promise.all([readStored<EarningsTarget[]>([TARGETS_KEY]).then((m) => m.get(TARGETS_KEY) ?? null), amazonStoreCoverage(), loadDomains(fresh)]);

export async function OverviewView({ ctx, split, own }: { ctx: EarningsCtx; split: SplitKey; own: ReturnType<typeof loadOverview> }) {
  const { live, costs, today, display } = ctx;
  const money = wholeMoney(display);
  const [targets, coverage, domains] = await own;

  const flags = earningsFlags({ sources: ctx.sources, costs, amazon: coverage, stored: STORED_SOURCES, today, now: Date.now(), shortDay });
  const tcgplayer = live.find((s) => s.key === "tcgplayer");
  const bonuses = bonusLines(tcgplayer, display);
  if (bonusNeedsTyping(tcgplayer, today))
    flags.push({ id: "impact-bonus", level: "late", text: "TCGplayer's bonus for last month could not be read. Add it under Setup, TCGplayer bonuses.", links: [] });
  const tiles = headline(live, today, display);
  const earned = (r: RangeKey) => sumDays(live, r, today, display);
  const spent = (r: RangeKey) => sumDays(costs, r, today, display);
  const yesterday = sumDays(live, "1d", addDays(today, -1), display);
  const waiting = ebayWaiting(live, today, display);
  const checkpoint = checkpointView(targets, live, today, display);

  const settled = addDays(today, -LAG_DAYS);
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

      {waiting && (
        <p className="mt-2 text-xs text-slate-300" data-earnings-waiting>
          eBay has not reported {waiting.days.map(shortDay).join(" or ")} yet, so {waiting.days.length > 1 ? "those days are" : "that day is"} not finished. Its sales arrive up to two days late. Its newest day is{" "}
          {shortDay(waiting.newest.day)}, with {money(waiting.newest.cents)}.
        </p>
      )}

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

      <OverviewBoard board={earningsBoard({ sources: ctx.sources, live, costs, today, display })} display={display} range={ctx.range} split={split} sitesHref={ctx.href({ view: "sites" })} costsHref={`${ctx.href({ view: "setup" })}#costs`} />

      {bonuses.length > 0 && (
        <Card data-earnings-bonuses="" title="TCGplayer bonuses" aside={`${money(bonuses.reduce((n, b) => n + b.cents, 0))} so far`}>
          <ul className="mt-2 divide-y divide-ink-800 text-sm text-slate-300">
            {bonuses.slice(0, 6).map((b) => (
              <li key={b.month} className="flex items-baseline justify-between gap-3 py-2" data-bonus-month={b.month}>
                <span>
                  {monthName(b.month)}
                  <span className="ml-2 text-xs text-slate-400">{b.pending ? "not paid yet" : "paid"}</span>
                </span>
                <span className="num shrink-0">
                  <b className="text-white">{money(b.cents)}</b> <span className="text-xs text-slate-400">{Object.entries(b.native).map(([c, v]) => nativeMoney(v, c)).join(" + ")}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-slate-400">Already counted in TCGplayer&apos;s earnings above, on the last day of the month each one rewards.</p>
        </Card>
      )}

      <SubscriptionsCard ctx={ctx} stored={domains} />

      <Fold title="Forecast: all earned so far, and four quarters ahead" data-earnings-forecast="">
        {forecast ? <EarningsForecast forecast={forecast} money={money} shortDay={shortDay} /> : <p className="text-sm text-slate-500">Needs at least 30 days of earnings to project.</p>}
      </Fold>
      <p className="mt-3 text-xs text-slate-500">
        {AMAZON_READ_STORES.length} Amazon stores are read from Chrome each evening; everything else comes from each network every three hours.
      </p>
    </>
  );
}
