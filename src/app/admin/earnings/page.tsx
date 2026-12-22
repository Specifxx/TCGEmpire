import type { Metadata } from "next";
import { loadPlacements, placementLines } from "@/lib/earnings/placements";
import { loadSignals, signalLines } from "@/lib/analytics/signals";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/format";
import {
  weeklyComparison,
  RANGES,
  SOURCE_LABELS,
  addDays,
  dayIn,
  forecastQuarters,
  isRangeKey,
  latestDayFigure,
  linearTrend,
  rangeStart,
  runningTotal,
  seriesFor,
  tagBreakdown,
  toDisplay,
  totalFor,
  type EarningsSourceKey,
  type RangeKey,
  type SourceResult,
} from "@/lib/earnings/core";
import { EARNINGS_SINCE, loadEarnings } from "@/lib/earnings/sources";
import { loadCosts } from "@/lib/earnings/costs";
import { siteLedger } from "@/lib/earnings/sites";
import { clickerRatios, fmtPer100 } from "@/lib/earnings/clickers";
import { loadBuyClickCounts, loadWrapCounts } from "@/lib/analytics/vercel";
import { wrapBreakdown } from "@/lib/earnings/shared-links";
import { buyClicksBySite } from "@/lib/hq/weekly-email";
import { AD_STATS_KEY, ATTRIBUTION_DAYS, adTestRows, type AdStats } from "@/lib/earnings/ad-tests";
import {
  CREATOR_STATS_KEY,
  KEEP_ROI,
  PROGRAMME_MONTHLY_CAP_CENTS,
  TRIAL_DAYS,
  creatorDealRows,
  programmeHeadroom,
  programmeSpentThisMonth,
  type CreatorStats,
} from "@/lib/earnings/creator-deals";
import { readStored } from "@/lib/earnings/stored";
import { ManualEarningsForm } from "@/components/admin/ManualEarningsForm";
import { AdSalesPanel } from "@/components/admin/AdSalesPanel";
import { loadAmazonClicks } from "@/lib/earnings/amazon-clicks";
import { CLICK_NETWORKS, NETWORK_LABEL, lastWeeks, loadReportedClicks, networkWeekLines, siteClickRows, trackedFor, trackedSites } from "@/lib/earnings/network-clicks";
import { AmazonUploadForm } from "@/components/admin/AmazonUploadForm";
import { AMAZON_STORES, amazonChromePrompt } from "@/lib/earnings/amazon";
import { CostEntriesForm } from "@/components/admin/CostEntriesForm";
import { EarningsLineChart } from "@/components/admin/EarningsLineChart";
import { EarningsForecast } from "@/components/admin/EarningsForecast";
import { WhatsSelling } from "@/components/admin/WhatsSelling";
import { AMAZON_PRODUCT_KEYS, allItems, itemCoverage, topClickedOverall, topProducts, topSets } from "@/lib/earnings/top-items";
import { loadTopClicks } from "@/lib/earnings/top-clicks";
import type { AmazonStoredProducts } from "@/lib/earnings/amazon";
import { PORTAL_TAG, portalView } from "@/lib/earnings/fetchtcg-portal";

export const dynamic = "force-dynamic";
// Visits read the stored copy (lib/earnings/stored.ts) in one query; only Refresh
// (or a source with no stored copy yet) waits on the reporting APIs.
export const maxDuration = 300;

export const metadata: Metadata = {
  title: "Earnings",
  robots: { index: false, follow: false },
};

// ONE EARNINGS DASHBOARD (2026-10-24, owner). DECISIONS.md "One earnings
// dashboard". Every source's earnings — Stripe, TCGplayer (Impact), eBay Partner
// Network, AdSense, Mediavine — for today, 7, 30 and 90 days and all time, each
// on its own and combined. Every figure is read from the source's own reporting
// API (lib/earnings/sources.ts) or, for Mediavine, typed in below; combined
// totals convert at the site's reference rates (lib/fx.ts), so they are a guide,
// not an accounting figure.

const COLORS: Record<EarningsSourceKey, string> = {
  stripe: "#635bff",
  tcgplayer: "#2f80ed",
  ebay: "#e53238",
  amazon: "#ff9900",
  adsense: "#fbbc04",
  mediavine: "#34d17e",
  goaffpro: "#c2410c",
  fetchtcg: "#7c3aed",
};
const DISPLAY = ["AUD", "USD"] as const;
const TAG_TITLE: Partial<Record<EarningsSourceKey, string>> = { ebay: "eBay", tcgplayer: "TCGplayer", amazon: "Amazon" };
const TAG_NOTE: Partial<Record<EarningsSourceKey, string>> = {
  ebay: "From eBay's transaction report, one row per sale.",
  tcgplayer: "From Impact's actions, by the click's sharedid; reversed actions left out.",
  amazon: "From the uploaded Earnings reports, by tracking ID (items shipped less returns). Shared IDs serve several sites.",
};
const TAGGED: readonly EarningsSourceKey[] = ["ebay", "tcgplayer", "amazon"];

export default async function EarningsPage({ searchParams }: { searchParams: { key?: string; range?: string; cur?: string; fresh?: string; line?: string } }) {
  const token = process.env.ADMIN_TOKEN;
  const keyOk = !!token && searchParams.key === token;
  const me = await getCurrentUser();
  if (!(keyOk || me?.isAdmin)) notFound();
  const keyQ = keyOk && !me?.isAdmin ? `key=${encodeURIComponent(token!)}&` : "";

  const range: RangeKey = isRangeKey(searchParams.range) ? searchParams.range : "30d";
  const display = (DISPLAY as readonly string[]).includes(String(searchParams.cur)) ? String(searchParams.cur) : "AUD"; // the owner's currency (2026-10-25)
  const [sources, costs, placements, signals] = await Promise.all([loadEarnings(searchParams.fresh === "1"), loadCosts(searchParams.fresh === "1"), loadPlacements().catch(() => null), loadSignals().catch(() => null)]);
  const today = dayIn(Date.now());
  const money = (c: number) => formatMoney(c, display);
  // The growth line (2026-10-28): per day, or as a running total.
  const lineMode: "day" | "total" = searchParams.line === "total" ? "total" : "day";
  const href = (p: { range?: RangeKey; cur?: string; fresh?: boolean; line?: "day" | "total" }) =>
    `/admin/earnings?${keyQ}range=${p.range ?? range}&cur=${p.cur ?? display}${(p.line ?? lineMode) === "total" ? "&line=total" : ""}${p.fresh ? "&fresh=1" : ""}`;

  const live = sources.filter((s) => s.status !== "not-configured" || s.days.length);
  const combined = (r: RangeKey) =>
    live.reduce(
      (acc, s) => {
        const t = totalFor(s.days, r, today, display);
        return { cents: acc.cents + t.cents, pendingCents: acc.pendingCents + t.pendingCents };
      },
      { cents: 0, pendingCents: 0 },
    );
  const series = seriesFor(live, range, today, display);
  const peak = Math.max(1, ...series.map((b) => Math.max(0, b.cents)));
  const lineSeries = lineMode === "total" ? runningTotal(series) : series;
  const week = weeklyComparison(live, today, display);
  const failed = sources.filter(s => s.status === "error");
  const trendSeries = range === "all" ? lineSeries.slice(0, -1) : lineSeries.filter(b => b.label <= week.end);
  const trend = linearTrend(trendSeries.map((b) => b.cents));
  // Forecast (2026-10-28): every range sees the same projection, fitted on all days.
  const forecast = forecastQuarters(live, today, display);
  const lagged = sources.map((s) => ({ s, latest: latestDayFigure(s, today, display) })).filter((x) => x.latest);
  const sel = combined(range);
  // Costs and profit (2026-10-25): every cost line converted like the earnings.
  const costTotal = (r: RangeKey) => costs.reduce((n, c) => n + totalFor(c.days, r, today, display).cents, 0);
  const profit = (r: RangeKey) => combined(r).cents - costTotal(r);
  const manual = await prisma.manualEarning
    .findMany({ where: { source: "mediavine" }, orderBy: { day: "desc" }, take: 50, select: { id: true, source: true, day: true, amountCents: true, currency: true, note: true } })
    .catch(() => []);
  const fetchManual = await prisma.manualEarning
    .findMany({ where: { source: "fetchtcg", OR: [{ tag: null }, { tag: { not: PORTAL_TAG } }] }, orderBy: { day: "desc" }, take: 50, select: { id: true, source: true, day: true, amountCents: true, currency: true, note: true } })
    .catch(() => []);
  const impactBonusManual = await prisma.manualEarning
    .findMany({ where: { source: "impactbonus" }, orderBy: { day: "desc" }, take: 50, select: { id: true, source: true, day: true, amountCents: true, currency: true, note: true } })
    .catch(() => []);
  // The newest read of Fetch's portal (lib/earnings/fetchtcg-portal.ts).
  const fetchPortal = portalView(
    await prisma.manualEarning
      .findMany({ where: { source: "fetchtcg", tag: PORTAL_TAG }, orderBy: { day: "desc" }, take: 1, select: { day: true, amountCents: true, units: true, currency: true, note: true } })
      .catch(() => []),
  );
  // How far each Amazon store's uploads reach (the coverage marker is its newest row).
  const amazonRows = await prisma.manualEarning
    .groupBy({ by: ["currency"], where: { source: "amazon" }, _max: { day: true }, _min: { day: true } })
    .catch(() => []);
  const amazonCoverage = AMAZON_STORES.map((st) => {
    const r = amazonRows.find((x) => x.currency === st.currency);
    return { key: st.key, label: st.label, from: r?._min.day ?? null, to: r?._max.day ?? null };
  });
  const amazonClicks = await loadAmazonClicks().catch(() => null);
  // Clicks the networks themselves counted (2026-12-02, owner): lib/earnings/network-clicks.ts.
  const reported = await loadReportedClicks().catch(() => null);
  const tracked = trackedSites(amazonClicks?.sites);
  const clickWeeks = lastWeeks(today);
  const clickLines = networkWeekLines(reported, sources, clickWeeks, display);
  const clickSites = siteClickRows(reported, tracked, today).filter((r) => r.clicks30 > 0).slice(0, 20);
  const clickDays = Array.from({ length: 14 }, (_, i) => addDays(today, -13 + i));
  // eBay Partner Network and Impact count a day in US Pacific time and their reports run up to 48 hours behind, so the newest two
  // days are still filling: 11 Dec 2026, yesterday's "175 eBay clicks" read as one of the worst days and became ~220+ once filled.
  const clickFilling = (d: string) => d >= addDays(today, -2);
  const wow = (a: number[]) => (a.length > 1 && a[a.length - 2] > 0 ? `${a[a.length - 1] >= a[a.length - 2] ? "+" : ""}${Math.round(((a[a.length - 1] - a[a.length - 2]) / a[a.length - 2]) * 100)}%` : "–");
  // Amazon's shared tracking IDs, split by each site's 30-day Amazon clicks (COO, 2026-11-25). An ESTIMATE from clicks,
  // shown only here: never added to a site's own earnings, the by-site table or any total. Amazon reports subtags
  // only to accounts it grants subtag reporting, and per-site tracking IDs are off by the owner's rule.
  const amazonSource = sources.find((s) => s.key === "amazon" && s.tags);
  const amazonShared30 = amazonSource
    ? tagBreakdown(amazonSource.tags!, "30d", today, display).find((g) => g.key === "amazon")?.cents ?? 0
    : 0;
  const amazonClicks30 = amazonClicks ? amazonClicks.sites.reduce((n, s) => n + s.d30, 0) : 0;
  const amazonEstimate = (d30: number) => (amazonClicks30 ? Math.round((amazonShared30 * d30) / amazonClicks30) : 0);
  // Ad tests (2026-11-14, owner): spend from the ad network, earned from the sales whose tag carries the ad's marker.
  const adStats = (await readStored<Record<string, AdStats>>([AD_STATS_KEY])).get(AD_STATS_KEY) ?? null;
  const adRows = adTestRows(
    adStats,
    sources.filter((s) => s.tags).map((s) => s.tags!),
    display,
  );
  // Paid creator deals (2026-11-20, owner): paid = "Creators" cost entries, earned = sales whose tag carries the creator's marker.
  const costEntries = costs.flatMap((c) => (c.entry ? [c.entry] : []));
  const creatorStats = (await readStored<Record<string, CreatorStats>>([CREATOR_STATS_KEY])).get(CREATOR_STATS_KEY) ?? null;
  const creatorRows = creatorDealRows(
    creatorStats,
    sources.filter((s) => s.tags).map((s) => s.tags!),
    costEntries,
    today,
    display,
  );
  const creatorMonthSpent = programmeSpentThisMonth(costEntries, today, display);
  const creatorHeadroom = programmeHeadroom(creatorRows, costEntries, today, display);
  // What's selling (2026-11-25, owner): the networks' item rows, and every site's buy clicks. lib/earnings/top-items.ts.
  const amazonProducts = [...(await readStored<AmazonStoredProducts>(AMAZON_PRODUCT_KEYS)).values()];
  const items = allItems(sources, amazonProducts);
  const topClicks = await loadTopClicks().catch(() => null);
  const oldest = Math.min(...sources.map((s) => s.fetchedAt));
  // eBay by tracking tag (2026-10-25, owner): one EPN account, every site's links.
  // TCGplayer by tag (2026-10-26): Impact's sharedid, broken down the same way.
  const tagged = sources
    .filter((s) => s.tags && TAGGED.includes(s.key))
    .map((s) => {
      const groups = tagBreakdown(s.tags!, range, today, display);
      return { s, groups, total: groups.reduce((n, g) => n + g.cents, 0) };
    });
  // Shared links (2026-12-18, lib/earnings/shared-links.ts): orders whose sub id ends w<surface>, and the visits/copies Vercel counted.
  const wrapRows = wrapBreakdown(sources.filter((s) => TAGGED.includes(s.key)), range, today, display);
  const wrapCounts = await loadWrapCounts(rangeStart(range, today) ?? EARNINGS_SINCE, today).catch(() => null);
  // Checking a total against the network's own dashboard (2026-10-25): the exact
  // days this range covers, and each source's pieces in the network's currency.
  const spanFrom = rangeStart(range, today) ?? EARNINGS_SINCE;
  const nativeText = (native: Record<string, number>) =>
    Object.entries(native)
      .filter(([, c]) => c)
      .map(([cur, c]) => formatMoney(c, cur))
      .join(" + ") || formatMoney(0, display);
  const checked = sources.filter((s) => s.checks?.length);
  // Cost and earnings per site (2026-10-30): tags split the earnings, Vercel's billing API the hosting.
  const vercelCost = costs.find((c) => c.key === "vercel");
  const otherCostDays = costs.filter((c) => c.key !== "vercel").flatMap((c) => c.days);
  const ledger = siteLedger(sources, vercelCost?.projects ?? [], otherCostDays, spanFrom, today, display);
  // Buy clicks per 100 visitors and earned per 100 buy clicks (Action A12, 14 Dec): the same window as the ledger.
  const buyCounts = await loadBuyClickCounts(spanFrom, today).catch(() => null);
  const buyBySite = buyCounts?.status === "ok" ? buyClicksBySite(buyCounts.sites, spanFrom, today) : null;
  const visitorsAll = buyBySite ? [...buyBySite.values()].reduce((n, v) => n + v.visitors, 0) : 0;
  const clicksAll = buyBySite ? [...buyBySite.values()].reduce((n, v) => n + v.clicks, 0) : 0;
  const earnedAll = ledger.reduce((n, r) => n + r.earned, 0);
  // All-time profit or loss per site (2026-11-03, owner: "total profit or loss for
  // each site … not just 30 days"): the same ledger since EARNINGS_SINCE, shown
  // beside the range's columns whatever range is picked. Vercel's API covers the
  // last 120 days; the hand-entered invoices cover the days before, on the shared row.
  const ledgerAll = siteLedger(sources, vercelCost?.projects ?? [], otherCostDays, EARNINGS_SINCE, today, display);
  const allNetOf = (key: string) => ledgerAll.find((r) => r.key === key)?.net ?? 0;
  const allEarnedOf = (key: string) => ledgerAll.find((r) => r.key === key)?.earned ?? 0;
  const allTotal = ledgerAll.reduce((n, r) => n + r.net, 0);
  const rangeTotal = ledger.reduce((n, r) => n + r.net, 0);
  // Connection status in one line (2026-12-17): the section opens itself only when a source is in error.
  const connectionList = [...sources.map((s) => s.status), ...costs.filter((c) => !c.entry).map((c) => c.status)];
  const connectionsOk = connectionList.filter((st) => st === "ok").length;
  const connectionsDown = connectionList.filter((st) => st === "error").length;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <nav className="mb-2 flex items-center gap-1.5 text-xs text-slate-500">
        <Link href={`/admin${keyOk && !me?.isAdmin ? `?key=${encodeURIComponent(token!)}` : ""}`} className="hover:text-slate-300">
          Admin
        </Link>
        <span>/</span>
        <span className="text-slate-300">Earnings</span>
      </nav>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-white">Earnings</h1>
          <p className="mt-1 text-sm text-slate-400">
            Every source, on its own and combined, then costs and profit. Days are Sydney days; combined totals convert at the site&apos;s reference rates.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          {DISPLAY.map((c) => (
            <Link key={c} href={href({ cur: c })} className={`rounded-lg px-2.5 py-1.5 font-bold ${c === display ? "bg-ink-800 text-white" : "text-slate-400 hover:text-white"}`}>
              {c}
            </Link>
          ))}
          <Link href={`/admin/earnings/products${keyQ ? `?${keyQ.slice(0, -1)}` : ""}`} className="btn-ghost px-3 py-1.5 text-xs" prefetch={false}>
            By product
          </Link>
          <Link href={href({ fresh: true })} className="btn-ghost px-3 py-1.5 text-xs" prefetch={false}>
            Refresh
          </Link>
        </div>
      </div>

      {/* Key numbers first (2026-12-17): today, 7 and 30 days, all from the same combined totals as the tabs below. */}
      <div className="mt-5 grid grid-cols-3 gap-2" data-earnings-headline>
        {(["1d", "7d", "30d"] as const).map((k) => (
          <Link key={k} href={href({ range: k })} className={`card-surface rounded-xl border p-3 ${k === range ? "border-ink-500" : "border-ink-700"}`}>
            <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{RANGES.find((r) => r.key === k)!.label}</div>
            <div className="num mt-0.5 text-lg font-extrabold text-white sm:text-2xl">{money(combined(k).cents)}</div>
          </Link>
        ))}
      </div>

      {/* Range tabs */}
      <div role="tablist" aria-label="Range" className="mt-5 flex flex-wrap gap-1 rounded-xl border border-ink-700 bg-ink-900/70 p-1">
        {RANGES.map((r) => (
          <Link
            key={r.key}
            role="tab"
            aria-selected={r.key === range}
            href={href({ range: r.key })}
            className={`flex-1 rounded-lg px-3 py-2 text-center text-sm font-bold ${r.key === range ? "bg-ink-800 text-white" : "text-slate-400 hover:bg-ink-800/60"}`}
          >
            {r.label}
          </Link>
        ))}
      </div>

      {/* Combined headline for the picked range */}
      <div className="mt-4 grid items-start gap-3 sm:grid-cols-3 [&>*]:min-w-0">
        <div className="card-surface space-y-3 rounded-2xl border border-ink-700 p-4 sm:col-span-1">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Earnings · {RANGES.find((r) => r.key === range)!.label}</div>
            <div className="num mt-1 text-3xl font-extrabold text-white">{money(sel.cents)}</div>
            {sel.pendingCents > 0 && <div className="mt-0.5 text-xs text-slate-400">incl. {money(sel.pendingCents)} pending approval</div>}
          </div>
          <div className="flex justify-between gap-2 border-t border-ink-700 pt-2 text-sm">
            <span className="text-slate-400">Costs</span>
            <span className="num font-bold text-slate-200">−{money(costTotal(range))}</span>
          </div>
          <div className="flex justify-between gap-2 text-sm" data-earnings-profit>
            <span className="font-bold text-white">Profit</span>
            <span className={`num text-lg font-extrabold ${profit(range) >= 0 ? "text-up" : "text-rose-400"}`}>{money(profit(range))}</span>
          </div>
        </div>
        <details className="card-surface rounded-2xl border border-ink-700 p-4 sm:col-span-2 group">
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 [&::-webkit-details-marker]:hidden font-bold">Weekly earnings change · {money(week.change)}<span className="ml-auto shrink-0 text-xs font-bold text-slate-400 group-open:hidden">Show ▾</span><span className="ml-auto hidden shrink-0 text-xs font-bold text-slate-400 group-open:inline">Hide ▴</span></summary>
          <p className="my-2 text-xs text-slate-400">Seven days ending on each date, including pending amounts. Excludes today and the two previous days for reporting delays. Manual uploads may lag further.</p>
          {failed.map(s => <p key={s.key} className="text-sm text-amber-300">{SOURCE_LABELS[s.key]} failed to refresh. {s.days.length ? "Showing saved figures." : "Figures unavailable."}</p>)}
          {live.some(s => s.key === "tcgplayer" && /Bonus invoices could not be read|refuses invoice reads/.test(s.detail ?? "")) && <p className="text-sm text-amber-300">Impact bonus invoices can&apos;t be read automatically. See &quot;TCGplayer bonuses (Impact)&quot; below.</p>}
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-right text-sm num">
              <thead><tr><th className="text-left">Source</th><th>{week.previousEnd}</th><th>{week.end}</th><th>Change</th></tr></thead>
              <tbody>{week.rows.map(row => <tr key={row.key}>
                <th className="py-1 pr-4 text-left font-normal">{SOURCE_LABELS[row.key]}</th>
                <td>{money(row.previous)}</td><td>{money(row.current)}</td>
                <td className={row.change < 0 ? "text-rose-400" : row.change > 0 ? "text-up" : ""}>{money(row.change)}</td>
              </tr>)}</tbody>
              <tfoot><tr className="border-t border-ink-700 font-bold"><th className="text-left">Combined</th><td>{money(week.previous)}</td><td>{money(week.current)}</td><td>{money(week.change)}</td></tr></tfoot>
            </table>
          </div>
        </details>
        <div className="card-surface rounded-2xl border border-ink-700 p-4 sm:col-span-3">
          <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">{range === "all" ? "By month" : "By day"}</div>
          {series.length ? (
            <div className="mt-2 flex h-28 items-end gap-px" aria-label="Combined earnings chart">
              {series.map((b) => (
                <div key={b.label} className="flex h-full flex-1 flex-col justify-end" title={`${b.label}: ${money(b.cents)}`}>
                  {(Object.keys(COLORS) as EarningsSourceKey[]).map((k) => {
                    const v = Math.max(0, b.bySource[k] ?? 0);
                    return v ? <div key={k} style={{ height: `${(v / peak) * 100}%`, background: COLORS[k] }} /> : null;
                  })}
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-sm text-slate-500">No earnings in this range yet.</p>
          )}
          <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-400">
            {(Object.keys(COLORS) as EarningsSourceKey[]).map((k) => (
              <span key={k} className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm" style={{ background: COLORS[k] }} />
                {SOURCE_LABELS[k]}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* What the data says, what we change (lib/analytics/signals.ts, 2026-12-22): leaks, slow pages, searches that find nothing. */}
      {signalLines(signals).length > 0 && (
        <section className="card-surface mt-4 rounded-2xl border border-ink-700 p-4" data-signals>
          <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">What the data says, what we change</div>
          <div className="mt-2 space-y-1 text-sm text-slate-300">
            {signalLines(signals).map((l, i) => (
              <p key={i} className={l.startsWith("  ") ? "pl-4 text-slate-400" : undefined}>
                {l.trim()}
              </p>
            ))}
          </div>
        </section>
      )}

      {/* The placement table (lib/earnings/placements.ts, boxes and cases plan W1, 2026-12-18): views, buy clicks, click rate. */}
      {placementLines(placements, today).length > 0 && (
        <section className="card-surface mt-4 rounded-2xl border border-ink-700 p-4" data-placements>
          <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Placements: views, buy clicks, click rate</div>
          <div className="mt-2 space-y-1 text-sm text-slate-300">
            {placementLines(placements, today).map((l) => (
              <p key={l} className={l.startsWith("  ") ? "pl-4 text-slate-400" : l.startsWith("RED ") ? "text-red-400" : undefined}>
                {l.trim()}
              </p>
            ))}
          </div>
        </section>
      )}

      {/* The growth line: the same buckets as the columns */}
      <section className="card-surface mt-4 rounded-2xl border border-ink-700 p-4" data-earnings-line>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
            Growth · {lineMode === "total" ? "running total" : range === "all" ? "per month" : "per day"}
          </div>
          <div className="flex gap-1 text-xs">
            {(["day", "total"] as const).map((m) => (
              <Link key={m} href={href({ line: m })} className={`rounded-lg px-2.5 py-1 font-bold ${m === lineMode ? "bg-ink-800 text-white" : "text-slate-400 hover:text-white"}`}>
                {m === "day" ? (range === "all" ? "Per month" : "Per day") : "Running total"}
              </Link>
            ))}
          </div>
        </div>
        {series.length > 1 ? (
          <>
            <div className="mt-2">
              <EarningsLineChart series={lineSeries} trendFrom={lineMode === "day" ? trendSeries : []} colors={COLORS} money={money} />
            </div>
            {trend && lineMode === "day" && (
              <p className="mt-1 text-xs text-slate-400">
                Trend: {money(Math.round(Math.max(0, trend.start)))} → {money(Math.round(Math.max(0, trend.end)))} a {range === "all" ? "month" : "day"} across this range
                {range === "all" ? " (current month excluded)" : " (today and the two prior days excluded for reporting delays)"}.
              </p>
            )}
          </>
        ) : (
          <p className="mt-2 text-sm text-slate-500">Pick 7 days or longer to see the line.</p>
        )}
      </section>

      {/* Where we're heading: this quarter and the next four, projected */}
      <details className="card-surface mt-4 rounded-2xl border border-ink-700 p-4 group" data-earnings-forecast>
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 [&::-webkit-details-marker]:hidden text-[11px] font-bold uppercase tracking-widest text-slate-400">Forecast · projected earnings by quarter<span className="ml-auto shrink-0 text-xs font-bold text-slate-400 group-open:hidden">Show ▾</span><span className="ml-auto hidden shrink-0 text-xs font-bold text-slate-400 group-open:inline">Hide ▴</span></summary>
        {forecast ? (
          <div className="mt-2">
            <EarningsForecast forecast={forecast} money={money} shortDay={shortDay} />
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-500">Needs at least 30 days of earnings to project.</p>
        )}
      </details>

      {/* Every source × every range, and the combined row */}
      <div className="card-surface mt-4 overflow-x-auto rounded-2xl border border-ink-700">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-ink-700 text-left text-[11px] uppercase tracking-wider text-slate-400">
              <th className="px-3 py-2.5">Source</th>
              {RANGES.map((r) => (
                <th key={r.key} className={`px-3 py-2.5 text-right ${r.key === range ? "text-white" : ""}`}>
                  {r.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sources.map((s) => (
              <SourceRow key={s.key} s={s} today={today} display={display} range={range} money={money} />
            ))}
            <tr className="bg-ink-800/50 font-extrabold text-white">
              <td className="px-3 py-2.5">Combined</td>
              {RANGES.map((r) => (
                <td key={r.key} className="num px-3 py-2.5 text-right">
                  {money(combined(r.key).cents)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      {lagged.length > 0 && (
        <p className="mt-2 text-xs text-slate-500" data-earnings-lag>
          {lagged.map(({ s }) => SOURCE_LABELS[s.key]).join(", ")}: no same-day figures. eBay reports whole days in US time and adds sales up to 48 hours late, and Amazon counts only the reports uploaded below, so each shows its latest day with earnings, dated. Combined Today counts only what is dated today.
        </p>
      )}
      {/* What's selling: products and sets by orders (sales), then the most-clicked items (clicks) */}
      <WhatsSelling
        rangeLabel={RANGES.find((r) => r.key === range)!.label}
        products={topProducts(items, range, today, display)}
        sets={topSets(items, range, today, display)}
        coverage={itemCoverage(sources, amazonProducts)}
        amazonNote={
          amazonProducts.length
            ? `Amazon's products are 30-day totals from the daily Chrome read (${amazonProducts.map((a) => `${a.store.toUpperCase()} ${a.from} to ${a.to}`).join(", ")}), so they show only in the 30-day and longer views.`
            : "Amazon's products arrive once the daily Chrome read adds its product lines."
        }
        clicked={topClickedOverall(topClicks)}
        clicks={topClicks}
        money={money}
      />

      {/* eBay and TCGplayer by tracking tag: site prefix, then each full tag */}
      {tagged.map(({ s, groups, total }) => (
        <section key={s.key} className="card-surface mt-4 rounded-2xl border border-ink-700 p-4" data-ebay-tags={s.key === "ebay" ? "" : undefined} data-source-tags={s.key}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-extrabold text-white">
              {TAG_TITLE[s.key]} by tag · {RANGES.find((r) => r.key === range)!.label}
            </h2>
            <span className="text-xs text-slate-400">{TAG_NOTE[s.key]} Open a site to see each tag.</span>
          </div>
          {groups.length ? (
            <div className="mt-3 divide-y divide-ink-800 rounded-xl border border-ink-700 text-sm">
              {groups.map((g) => (
                <details key={g.key || "none"} className="group">
                  <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-2.5 hover:bg-ink-800/40 [&::-webkit-details-marker]:hidden">
                    <span aria-hidden className="text-slate-500 transition-transform group-open:rotate-90">›</span>
                    <span className="min-w-0 flex-1 break-words">
                      <span className="font-semibold text-white">{g.label}</span>
                      <span className="ml-2 break-all font-mono text-[11px] text-slate-500">{g.key ? `${g.key}…` : "(none)"}</span>
                    </span>
                    <span className="shrink-0 text-xs text-slate-400">
                      {g.sales} {g.sales === 1 ? "sale" : "sales"}
                    </span>
                    <span className="w-10 shrink-0 text-right text-xs text-slate-400">{total ? Math.round((g.cents / total) * 100) : 0}%</span>
                    <span className="num shrink-0 text-right font-bold text-white sm:w-28">{money(g.cents)}</span>
                  </summary>
                  <ul className="border-t border-ink-800 bg-ink-900/60 px-3 py-2">
                    {g.tags.map((t) => (
                      <li key={t.tag || "none"} className="flex items-center gap-3 py-1 pl-6 text-xs">
                        <span className="min-w-0 flex-1 break-all font-mono text-slate-300">{t.tag || "(no tag)"}</span>
                        <span className="shrink-0 text-slate-500">{t.sales}</span>
                        <span className="num shrink-0 text-right text-slate-200 sm:w-28">
                          {money(t.cents)}
                          {t.pendingCents > 0 ? <span className="block text-slate-500 sm:ml-1 sm:inline">({money(t.pendingCents)} pending)</span> : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-sm text-slate-500">No {TAG_TITLE[s.key]} sales in this range.</p>
          )}
        </section>
      ))}
      <section className="card-surface mt-4 rounded-2xl border border-ink-700 p-4" data-shared-links>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-extrabold text-white">Shared links · {RANGES.find((r) => r.key === range)!.label}</h2>
          <span className="text-xs text-slate-400">
            Links people shared through TCG Prices&apos; share tool, the hub bot&apos;s /wrap or a copy button. They open our page; orders are buy clicks that visit made.
          </span>
        </div>
        <p className="mt-2 text-sm text-slate-300">
          {wrapCounts?.status === "ok" ? `${wrapCounts.visits} visits from shared links · ${wrapCounts.copies} links copied in the tool` : "Visits and copies: Vercel Analytics not connected."}
        </p>
        {wrapRows.length ? (
          <table className="mt-3 w-full text-sm">
            <thead className="text-left text-xs text-slate-400">
              <tr><th className="py-1">Where it was shared</th><th className="py-1 text-right">Orders</th><th className="py-1 text-right">Earned</th><th className="py-1 text-right">By network</th></tr>
            </thead>
            <tbody className="divide-y divide-ink-800">
              {wrapRows.map((r) => (
                <tr key={r.surface}>
                  <td className="py-1.5">{r.label}</td>
                  <td className="py-1.5 text-right tabular-nums">{r.sales}</td>
                  <td className="py-1.5 text-right tabular-nums">{formatMoney(r.cents, display)}</td>
                  <td className="py-1.5 text-right text-xs text-slate-400">{Object.entries(r.byNetwork).map(([k, n]) => `${k} ${n}`).join(" · ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mt-2 text-xs text-slate-500">No orders from shared links in this range yet.</p>
        )}
      </section>
      {/* Every site: what it earned, what its Vercel project cost, and the difference */}
      {/* Ad tests (2026-11-14): did each paid ad earn back what it cost? lib/earnings/ad-tests.ts */}
      <details className="card-surface mt-4 rounded-2xl border border-ink-700 p-4 group" data-ad-tests>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 [&::-webkit-details-marker]:hidden text-sm font-extrabold text-white">Ad tests: spend vs what their visitors earned<span className="ml-auto shrink-0 text-xs font-bold text-slate-400 group-open:hidden">Show ▾</span><span className="ml-auto hidden shrink-0 text-xs font-bold text-slate-400 group-open:inline">Hide ▴</span></summary>
          <span className="text-xs text-slate-400">
            Earned = real TCGplayer, eBay and Amazon sales from ad visitors (their links carry the tag &ldquo;fbad&rdquo;), up to {ATTRIBUTION_DAYS} days after the ad ends. Spend, clicks and visits are read from Meta and Vercel each day.
          </span>
        </div>
        <div className="mt-3 overflow-x-auto rounded-xl border border-ink-700">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-400">
              <tr>
                <th className="px-3 py-2 font-semibold">Ad</th>
                <th className="px-3 py-2 text-right font-semibold">Spent</th>
                <th className="px-3 py-2 text-right font-semibold">Link clicks</th>
                <th className="px-3 py-2 text-right font-semibold">Visitors</th>
                <th className="px-3 py-2 text-right font-semibold">Sales</th>
                <th className="px-3 py-2 text-right font-semibold">Earned</th>
                <th className="px-3 py-2 text-right font-semibold">Per click: cost / earned</th>
                <th className="px-3 py-2 text-right font-semibold">Back per $1</th>
                <th className="px-3 py-2 font-semibold">Verdict</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800">
              {adRows.map((r) => (
                <tr key={r.test.id} data-ad-test={r.test.id} data-ad-verdict={r.verdict.key}>
                  <td className="px-3 py-2 text-white">
                    {r.test.siteLabel}
                    <span className="block text-xs text-slate-500">
                      {r.test.network} · {r.test.countries} · {r.test.start} to {r.test.end}
                      {r.stats ? ` · ${r.stats.delivery ?? "?"} · read ${r.stats.asOf.slice(0, 16).replace("T", " ")} UTC` : ""}
                    </span>
                  </td>
                  <td className="num px-3 py-2 text-right text-slate-200">{r.spend == null ? "—" : money(r.spend)}</td>
                  <td className="num px-3 py-2 text-right text-slate-200">{r.stats?.linkClicks ?? "—"}</td>
                  <td className="num px-3 py-2 text-right text-slate-200">{r.stats?.visitors ?? "—"}</td>
                  <td className="num px-3 py-2 text-right text-slate-200">{r.earned.sales}</td>
                  <td className="num px-3 py-2 text-right text-white">
                    {money(r.earned.cents)}
                    {r.earned.pendingCents ? <span className="block text-xs text-slate-500">{money(r.earned.pendingCents)} pending</span> : null}
                  </td>
                  <td className="num px-3 py-2 text-right text-slate-300">
                    {r.costPerClick == null ? "—" : `${money(Math.round(r.costPerClick))} / ${money(Math.round(r.earnedPerClick ?? 0))}`}
                  </td>
                  <td className={`num px-3 py-2 text-right font-bold ${r.verdict.roi != null && r.verdict.roi < 1 ? "text-rose-400" : "text-white"}`}>
                    {r.verdict.roi == null ? "—" : money(Math.round(r.verdict.roi * 100))}
                  </td>
                  <td className={`px-3 py-2 text-xs font-bold ${r.verdict.key === "pause" || r.verdict.key === "losing" ? "text-rose-400" : r.verdict.key === "profit" ? "text-emerald-400" : "text-slate-300"}`}>
                    {r.verdict.label}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      {/* Paid creator deals (2026-11-20): did each creator earn back 1.5x what they were paid? lib/earnings/creator-deals.ts */}
      <details className="card-surface mt-4 rounded-2xl border border-ink-700 p-4 group" data-creator-deals>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 [&::-webkit-details-marker]:hidden text-sm font-extrabold text-white">
            Paid creators: {money(creatorMonthSpent)} of {money(toDisplay(PROGRAMME_MONTHLY_CAP_CENTS, "AUD", display))} this month
          <span className="ml-auto shrink-0 text-xs font-bold text-slate-400 group-open:hidden">Show ▾</span><span className="ml-auto hidden shrink-0 text-xs font-bold text-slate-400 group-open:inline">Hide ▴</span></summary>
          <span className="text-xs text-slate-400" data-clipper-intake={creatorHeadroom.newClippersOpen ? "open" : "paused"}>
            {money(creatorHeadroom.committed)} paid or owed, {money(creatorHeadroom.remaining)} left.{" "}
            {creatorHeadroom.newClippersOpen ? "New clippers: open." : "New clippers: PAUSED until next month (90% of the cap is committed)."}{" "}
            Paid per tracked buy click. Paid = Costs entries in &ldquo;Creators&rdquo; with the deal&apos;s [id] in the label. Earned = real sales whose tag carries the creator&apos;s marker. Under {KEEP_ROI}x on day {TRIAL_DAYS}: cut.
          </span>
        </div>
        {creatorRows.length ? (
          <div className="mt-3 overflow-x-auto rounded-xl border border-ink-700">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-400">
                <tr>
                  <th className="px-3 py-2 font-semibold">Creator</th>
                  <th className="px-3 py-2 text-right font-semibold">Visitors</th>
                  <th className="px-3 py-2 text-right font-semibold">Buy clicks</th>
                  <th className="px-3 py-2 text-right font-semibold">Paid / owed</th>
                  <th className="px-3 py-2 text-right font-semibold">Sales</th>
                  <th className="px-3 py-2 text-right font-semibold">Earned</th>
                  <th className="px-3 py-2 text-right font-semibold">Back per $1</th>
                  <th className="px-3 py-2 font-semibold">Verdict</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800">
                {creatorRows.map((r) => (
                  <tr key={r.deal.id} data-creator-deal={r.deal.id} data-creator-verdict={r.verdict.key}>
                    <td className="px-3 py-2 text-white">
                      {r.deal.handle}{r.deal.kind === "clipper" ? " (clipper)" : ""}
                      <span className="block text-xs text-slate-500">
                        [{r.deal.id}] · {r.deal.platform} · {r.deal.sites.join(", ")} · tag {r.mark} · from {r.deal.start}
                        {r.stats ? ` · read ${r.stats.asOf.slice(0, 16).replace("T", " ")} UTC` : ""}
                      </span>
                    </td>
                    <td className="num px-3 py-2 text-right text-slate-200">{r.stats?.visitors ?? "—"}</td>
                    <td className="num px-3 py-2 text-right text-slate-200">{r.stats?.buyClicks ?? "—"}</td>
                    <td className="num px-3 py-2 text-right text-slate-200">
                      {money(r.paid)}
                      {r.owed ? <span className="block text-xs text-slate-500">{money(r.owed)} owed</span> : null}
                      {r.heldByCap ? <span className="block text-xs text-amber-400">{money(r.heldByCap)} over the month&apos;s cap</span> : null}
                    </td>
                    <td className="num px-3 py-2 text-right text-slate-200">{r.earned.sales}</td>
                    <td className="num px-3 py-2 text-right text-white">
                      {money(r.earned.cents)}
                      {r.earned.pendingCents ? <span className="block text-xs text-slate-500">{money(r.earned.pendingCents)} pending</span> : null}
                    </td>
                    <td className={`num px-3 py-2 text-right font-bold ${r.verdict.roi != null && r.verdict.roi < KEEP_ROI ? "text-rose-400" : "text-white"}`}>
                      {r.verdict.roi == null ? "—" : money(Math.round(r.verdict.roi * 100))}
                    </td>
                    <td className={`px-3 py-2 text-xs font-bold ${r.verdict.key === "cut" || r.verdict.key === "behind" ? "text-rose-400" : r.verdict.key === "keep" || r.verdict.key === "on-track" ? "text-emerald-400" : "text-slate-300"}`}>
                      {r.verdict.label}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-500">No paid creator has signed yet.</p>
        )}
      </details>
      <details className="card-surface mt-4 rounded-2xl border border-ink-700 p-4 group" data-site-ledger>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 [&::-webkit-details-marker]:hidden text-sm font-extrabold text-white">By site: earned vs Vercel cost · {RANGES.find((r) => r.key === range)!.label}, and all time<span className="ml-auto shrink-0 text-xs font-bold text-slate-400 group-open:hidden">Show ▾</span><span className="ml-auto hidden shrink-0 text-xs font-bold text-slate-400 group-open:inline">Hide ▴</span></summary>
          <span className="text-xs text-slate-400">
            {vercelCost?.status === "ok"
              ? `Vercel per project from its billing API (last 120 days; earlier invoices count on the shared row). All time = since ${EARNINGS_SINCE}.`
              : `Vercel per project is not connected yet (see Connections), so costs show only on the shared row. All time = since ${EARNINGS_SINCE}.`}
          </span>
        </div>
        <div className="mt-3 overflow-x-auto rounded-xl border border-ink-700">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-400">
              <tr>
                <th className="px-3 py-2 font-semibold">Site</th>
                <th className="px-3 py-2 text-right font-semibold">Earned</th>
                <th className="px-3 py-2 text-right font-semibold">Vercel</th>
                <th className="px-3 py-2 text-right font-semibold">Net</th>
                <th className="px-3 py-2 text-right font-semibold" title="Vercel buy_click events per 100 visitors in this range">Buy clicks per 100 visitors</th>
                <th className="px-3 py-2 text-right font-semibold" title="Earned in this range per 100 buy clicks, in the display currency">Earned per 100 buy clicks</th>
                <th className="border-l border-ink-700 px-3 py-2 text-right font-semibold">All-time earned</th>
                <th className="px-3 py-2 text-right font-semibold">All-time net</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800">
              {ledger
                .filter((r) => r.key !== "" || r.earned || allEarnedOf(r.key))
                .map((r) => (
                  <tr key={r.key || "none"} data-site-row={r.key || "none"}>
                    <td className="px-3 py-2 text-white">{r.label}</td>
                    <td className="num px-3 py-2 text-right text-slate-200">{money(r.earned)}</td>
                    <td className="num px-3 py-2 text-right text-slate-400">
                      {money(r.vercel)}
                      {r.other ? <span className="ml-1 text-xs text-slate-500">+ {money(r.other)} other</span> : null}
                    </td>
                    <td className={`num px-3 py-2 text-right font-bold ${r.net < 0 ? "text-rose-400" : "text-white"}`}>{money(r.net)}</td>
                    {(() => {
                      const b = buyBySite?.get(r.key);
                      const k = clickerRatios(r.earned, b?.visitors ?? 0, b?.clicks ?? 0);
                      return (
                        <>
                          <td className="num px-3 py-2 text-right text-slate-200" data-per-100-visitors>{fmtPer100(k.clicksPer100Visitors)}</td>
                          <td className="num px-3 py-2 text-right text-slate-200" data-earned-per-100>{k.earnedPer100Clicks == null ? "–" : money(Math.round(k.earnedPer100Clicks))}</td>
                        </>
                      );
                    })()}
                    <td className="num border-l border-ink-700 px-3 py-2 text-right text-slate-200">{money(allEarnedOf(r.key))}</td>
                    <td className={`num px-3 py-2 text-right font-bold ${allNetOf(r.key) < 0 ? "text-rose-400" : "text-white"}`} data-all-time-net>
                      {money(allNetOf(r.key))}
                    </td>
                  </tr>
                ))}
            </tbody>
            <tfoot className="border-t border-ink-700 text-xs text-slate-300">
              <tr>
                <td className="px-3 py-2 font-semibold">Every site together</td>
                <td className="px-3 py-2" />
                <td className="px-3 py-2" />
                <td className={`num px-3 py-2 text-right font-bold ${rangeTotal < 0 ? "text-rose-400" : "text-white"}`}>{money(rangeTotal)}</td>
                {(() => {
                  const k = clickerRatios(earnedAll, visitorsAll, clicksAll);
                  return (
                    <>
                      <td className="num px-3 py-2 text-right font-bold text-white" data-all-per-100-visitors>{fmtPer100(k.clicksPer100Visitors)}</td>
                      <td className="num px-3 py-2 text-right font-bold text-white" data-all-earned-per-100>{k.earnedPer100Clicks == null ? "–" : money(Math.round(k.earnedPer100Clicks))}</td>
                    </>
                  );
                })()}
                <td className="border-l border-ink-700 px-3 py-2" />
                <td className={`num px-3 py-2 text-right font-bold ${allTotal < 0 ? "text-rose-400" : "text-white"}`} data-all-time-total>
                  {money(allTotal)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </details>
      {/* Each network's pieces, to match against its own dashboard */}
      {checked.length > 0 && (
        <details className="card-surface mt-4 rounded-2xl border border-ink-700 p-4 group" data-earnings-checks>
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 [&::-webkit-details-marker]:hidden text-sm font-extrabold text-white">Check against each network&apos;s dashboard<span className="ml-auto shrink-0 text-xs font-bold text-slate-400 group-open:hidden">Show ▾</span><span className="ml-auto hidden shrink-0 text-xs font-bold text-slate-400 group-open:inline">Hide ▴</span></summary>
          <p className="mt-1 text-xs text-slate-400">
            {RANGES.find((r) => r.key === range)!.label} = {spanFrom} to {today} (Sydney days; eBay and AdSense dates are in their own time zone). Set the same dates on the network&apos;s dashboard. Amounts are in the network&apos;s own currency, unconverted.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
            {checked.map((s) => (
              <div key={s.key} className="rounded-xl border border-ink-700 p-3 text-sm">
                <div className="flex justify-between gap-2 font-semibold text-white">
                  <span>{SOURCE_LABELS[s.key]}</span>
                  <span className="num">{nativeText(totalFor(s.days, range, today, display).native)}</span>
                </div>
                <ul className="mt-2 space-y-1 text-xs">
                  {s.checks!.map((c) => (
                    <li key={c.label} className="flex justify-between gap-2">
                      <span className={c.counted ? "text-slate-300" : "text-slate-500"}>{c.label}</span>
                      <span className={`num ${c.counted ? "text-slate-200" : "text-slate-500"}`}>{nativeText(totalFor(c.days, range, today, display).native)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </details>
      )}
      {/* Ad sales to stores and companies (lib/sister-ads), broken out of the Stripe line */}
      <AdSalesPanel />
      {/* Costs × every range, then profit */}
      <div className="card-surface mt-4 overflow-x-auto rounded-2xl border border-ink-700">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-ink-700 text-left text-[11px] uppercase tracking-wider text-slate-400">
              <th className="px-3 py-2.5">Cost</th>
              {RANGES.map((r) => (
                <th key={r.key} className={`px-3 py-2.5 text-right ${r.key === range ? "text-white" : ""}`}>
                  {r.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {costs.map((c) => {
              const off = c.status !== "ok" && !c.days.length;
              return (
                <tr key={c.key} className="border-b border-ink-800">
                  <td className="px-3 py-2.5">
                    <span className="font-semibold text-slate-200">{c.label}</span>
                    <span className="ml-2 text-[11px] text-slate-500">
                      {c.category}
                      {c.entry ? ` · ${c.entry.recurrence === "once" ? "one-off" : c.entry.recurrence}${c.entry.endDay ? `, ended ${c.entry.endDay}` : ""}` : c.status === "ok" ? " · automatic" : ""}
                    </span>
                  </td>
                  {RANGES.map((r) => (
                    <td key={r.key} className={`num px-3 py-2.5 text-right ${off ? "text-slate-600" : r.key === range ? "text-white" : "text-slate-300"}`}>
                      {off ? "—" : money(totalFor(c.days, r.key, today, display).cents)}
                    </td>
                  ))}
                </tr>
              );
            })}
            <tr className="bg-ink-800/50 font-bold text-slate-200">
              <td className="px-3 py-2.5">Total costs</td>
              {RANGES.map((r) => (
                <td key={r.key} className="num px-3 py-2.5 text-right">
                  {money(costTotal(r.key))}
                </td>
              ))}
            </tr>
            <tr className="font-extrabold text-white">
              <td className="px-3 py-2.5">Profit (earnings − costs)</td>
              {RANGES.map((r) => (
                <td key={r.key} className={`num px-3 py-2.5 text-right ${profit(r.key) >= 0 ? "text-up" : "text-rose-400"}`}>
                  {money(profit(r.key))}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        All time = since {EARNINGS_SINCE}. Figures are fetched from each network every three hours, or when you press Refresh (oldest read {new Date(oldest).toLocaleString("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} Sydney). Stripe is net of fees and refunds; TCGplayer and eBay include pending commissions until approved (reversed ones excluded); AdSense is its estimate.
      </p>

      {/* Setup and status, per source */}
      <details open={sources.some((s) => s.status === "error") || costs.some((c) => !c.entry && c.status === "error")} className="mt-8 group">
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 [&::-webkit-details-marker]:hidden text-lg font-extrabold text-white">Connections <span className="text-xs font-normal text-slate-400">· {connectionsOk} of {connectionList.length} connected{connectionsDown ? ` · ${connectionsDown} with errors` : ""}</span><span className="ml-auto shrink-0 text-xs font-bold text-slate-400 group-open:hidden">Show ▾</span><span className="ml-auto hidden shrink-0 text-xs font-bold text-slate-400 group-open:inline">Hide ▴</span></summary>
        <ul className="mt-2 space-y-2">
          {sources.map((s) => (
            <li key={s.key} className="card-surface flex flex-wrap items-start justify-between gap-2 rounded-xl border border-ink-700 px-4 py-3 text-sm">
              <span className="font-semibold text-white">{SOURCE_LABELS[s.key]}</span>
              <span className={s.status === "ok" ? "text-up" : s.status === "error" ? "text-rose-400" : "text-slate-400"}>
                {s.status === "ok" ? "Connected" : s.status === "error" ? "Error" : "Not connected"}
                {s.detail ? <span className="ml-2 text-xs text-slate-400">{s.detail}</span> : null}
              </span>
            </li>
          ))}
          {costs
            .filter((c) => !c.entry)
            .map((c) => (
              <li key={c.key} className="card-surface flex flex-wrap items-start justify-between gap-2 rounded-xl border border-ink-700 px-4 py-3 text-sm">
                <span className="font-semibold text-white">{c.label} (cost)</span>
                <span className={c.status === "ok" ? "text-up" : c.status === "error" ? "text-rose-400" : "text-slate-400"}>
                  {c.status === "ok" ? "Connected" : c.status === "error" ? "Error" : "Not connected"}
                  {c.detail ? <span className="ml-2 text-xs text-slate-400">{c.detail}</span> : null}
                </span>
              </li>
            ))}
        </ul>
      </details>

      <details className="mt-8 group">
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 [&::-webkit-details-marker]:hidden text-lg font-extrabold text-white">Costs<span className="ml-auto shrink-0 text-xs font-bold text-slate-400 group-open:hidden">Show ▾</span><span className="ml-auto hidden shrink-0 text-xs font-bold text-slate-400 group-open:inline">Hide ▴</span></summary>
        <p className="mt-1 text-sm text-slate-400">
          One-off costs (ads, a domain) and repeating ones (Vercel Premium, your Claude plan). Changed plan? Stop the old entry and add the new one, so past months keep the old price.
        </p>
        <CostEntriesForm
          entries={costs.flatMap((c) => (c.entry ? [c.entry] : []))}
          adminKey={keyOk && !me?.isAdmin ? token! : null}
          today={today}
        />
      </details>

      <details className="mt-8 group" data-amazon-clicks>
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 [&::-webkit-details-marker]:hidden text-lg font-extrabold text-white">Amazon clicks per site (automatic)<span className="ml-auto shrink-0 text-xs font-bold text-slate-400 group-open:hidden">Show ▾</span><span className="ml-auto hidden shrink-0 text-xs font-bold text-slate-400 group-open:inline">Hide ▴</span></summary>
        <p className="mt-1 text-sm text-slate-400">
          Counted from each site&apos;s Amazon link clicks in Vercel Web Analytics and refreshed every three hours, with nothing for you to do. Visitors who decline analytics are not counted, so treat it as a floor. Amazon earnings themselves are not available automatically; the optional figures box below is for actuals. The last column splits the shared tracking IDs&apos; 30-day earnings by each site&apos;s share of these clicks: an estimate from clicks, never counted in a site&apos;s own earnings or any total.
        </p>
        {amazonClicks && amazonClicks.sites.length > 0 ? (
          <div className="mt-3 overflow-x-auto"><table className="w-full max-w-2xl text-sm text-slate-200">
            <thead>
              <tr className="text-left text-slate-400">
                <th className="py-1 pr-4 font-semibold">Site</th>
                <th className="py-1 pr-4 text-right font-semibold">7 days</th>
                <th className="py-1 text-right font-semibold">30 days</th>
                <th className="py-1 pl-4 text-right font-semibold">Shared-ID earnings, 30 days (estimate from clicks)</th>
              </tr>
            </thead>
            <tbody>
              {amazonClicks.sites.map((s) => (
                <tr key={s.site} className="border-t border-slate-800">
                  <td className="py-1 pr-4">{s.projects[0]}</td>
                  <td className="py-1 pr-4 text-right tabular-nums">{s.d7}</td>
                  <td className="py-1 text-right tabular-nums">{s.d30}</td>
                  <td className="py-1 pl-4 text-right tabular-nums text-slate-400">≈ {money(amazonEstimate(s.d30))}</td>
                </tr>
              ))}
              <tr className="border-t border-slate-700 font-bold">
                <td className="py-1 pr-4">All sites</td>
                <td className="py-1 pr-4 text-right tabular-nums">{amazonClicks.sites.reduce((n, s) => n + s.d7, 0)}</td>
                <td className="py-1 text-right tabular-nums">{amazonClicks.sites.reduce((n, s) => n + s.d30, 0)}</td>
                <td className="py-1 pl-4 text-right tabular-nums">{money(amazonShared30)}</td>
              </tr>
            </tbody>
          </table></div>
        ) : (
          <p className="mt-3 text-sm text-slate-500">No counts yet. They appear after the next three-hourly refresh.</p>
        )}
      </details>

      <details className="mt-8 group" data-network-clicks>
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 [&::-webkit-details-marker]:hidden text-lg font-extrabold text-white">Clicks the networks counted<span className="ml-auto shrink-0 text-xs font-bold text-slate-400 group-open:hidden">Show ▾</span><span className="ml-auto hidden shrink-0 text-xs font-bold text-slate-400 group-open:inline">Hide ▴</span></summary>
        <p className="mt-1 text-sm text-slate-400">
          Each affiliate network&apos;s own click count (eBay Partner Network and TCGplayer on Impact are read from their reporting APIs every three hours; Amazon comes from the daily Chrome read of the Reports page), beside the earnings they led to. Conversion is the network&apos;s orders divided by its clicks (Amazon: ordered items); earnings per click is earnings including pending. Reconciliation compares the network&apos;s clicks with our own tracked buy clicks (Vercel Web Analytics, a floor because visitors can decline analytics): a ratio far under 1 means clicks are being lost before they reach the network.
        </p>
        {clickLines.length ? (
          <>
            <div className="mt-3 overflow-x-auto"><table className="w-full max-w-4xl text-sm text-slate-200">
              <thead>
                <tr className="text-left text-slate-400">
                  <th className="py-1 pr-4 font-semibold">Network</th>
                  {clickWeeks.map((w, i) => (
                    <th key={w.start} className="py-1 pr-3 text-right font-semibold" title={`${w.start} to ${w.end}`}>W{i + 1} clicks</th>
                  ))}
                  <th className="py-1 pr-3 text-right font-semibold">Clicks vs last week</th>
                  <th className="py-1 pr-3 text-right font-semibold">Conversion (last week)</th>
                  <th className="py-1 pr-3 text-right font-semibold">Earnings per click</th>
                  <th className="py-1 text-right font-semibold">Network / tracked clicks, 30 days</th>
                </tr>
              </thead>
              <tbody>
                {clickLines.map((l) => {
                  const n = l.clicks.length - 1;
                  const t30 = trackedFor(tracked, l.network, 30);
                  const net28 = l.clicks.reduce((a, b) => a + b, 0);
                  return (
                    <tr key={l.network} className="border-t border-slate-800">
                      <td className="py-1 pr-4">{l.label}</td>
                      {l.clicks.map((c, i) => (
                        <td key={i} className="py-1 pr-3 text-right tabular-nums">{c}</td>
                      ))}
                      <td className="py-1 pr-3 text-right tabular-nums">{wow(l.clicks)}</td>
                      <td className="py-1 pr-3 text-right tabular-nums">{l.clicks[n] > 0 ? `${((l.orders[n] / l.clicks[n]) * 100).toFixed(1)}%` : "–"}</td>
                      <td className="py-1 pr-3 text-right tabular-nums">{l.clicks[n] > 0 ? money(Math.round(l.cents[n] / l.clicks[n])) : "–"}</td>
                      <td className="py-1 text-right tabular-nums">{t30 ? `${net28} / ${t30} = ${(net28 / ((t30 * 28) / 30)).toFixed(2)}` : "–"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
            <p className="mt-2 text-xs text-slate-500">
              Weeks are whole 7-day weeks ending yesterday, oldest first (W4 is the latest). The reconciliation scales our 30 days to the same 28.
              {" "}W4 holds the two newest days, which eBay and Impact are still filling (they report up to 48 hours late), so W4 and
              &ldquo;vs last week&rdquo; read low until they settle.
              {reported?.reads.filter((r) => r.status !== "ok").map((r) => ` ${NETWORK_LABEL[r.network]}: ${r.status === "error" ? "could not be read" : "not connected"}${r.detail ? ` (${r.detail})` : ""}.`)}
              {reported && !reported.reads.some((r) => r.network === "amazon") ? " Amazon: no clicks typed in yet; the daily Chrome read adds them." : ""}
            </p>
            <div className="mt-4 overflow-x-auto"><table className="w-full max-w-4xl text-xs text-slate-300">
              <thead>
                <tr className="text-left text-slate-400">
                  <th className="py-1 pr-3 font-semibold">Day</th>
                  {CLICK_NETWORKS.map((n) => (
                    <th key={n} className="py-1 pr-3 text-right font-semibold">{NETWORK_LABEL[n]} clicks</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...clickDays].reverse().map((d) => (
                  <tr key={d} className={`border-t border-slate-800 ${clickFilling(d) ? "text-slate-500" : ""}`}>
                    <td className="py-0.5 pr-3">{d}{clickFilling(d) ? " · still filling" : ""}</td>
                    {CLICK_NETWORKS.map((n) => {
                      const row = reported?.days.find((x) => x.day === d && x.network === n);
                      return <td key={n} className="py-0.5 pr-3 text-right tabular-nums">{row ? row.clicks : "–"}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table></div>
            {clickSites.length > 0 && (
              <>
                <h3 className="mt-4 text-sm font-bold text-white">By site, 30 days</h3>
                <div className="mt-2 overflow-x-auto"><table className="w-full max-w-3xl text-sm text-slate-200">
                  <thead>
                    <tr className="text-left text-slate-400">
                      <th className="py-1 pr-4 font-semibold">Site · network</th>
                      <th className="py-1 pr-3 text-right font-semibold">Network clicks</th>
                      <th className="py-1 pr-3 text-right font-semibold">Our tracked clicks</th>
                      <th className="py-1 pr-3 text-right font-semibold">Ratio</th>
                      <th className="py-1 text-right font-semibold">Orders</th>
                    </tr>
                  </thead>
                  <tbody>
                    {clickSites.map((r) => (
                      <tr key={`${r.site}|${r.network}`} className="border-t border-slate-800">
                        <td className="py-1 pr-4">{r.label} · {NETWORK_LABEL[r.network]}</td>
                        <td className="py-1 pr-3 text-right tabular-nums">{r.clicks30}</td>
                        <td className="py-1 pr-3 text-right tabular-nums">{r.tracked30 ?? "–"}</td>
                        <td className="py-1 pr-3 text-right tabular-nums">{r.tracked30 ? (r.clicks30 / r.tracked30).toFixed(2) : "–"}</td>
                        <td className="py-1 text-right tabular-nums">{r.orders30}</td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
                <p className="mt-2 text-xs text-slate-500">Per site comes from the tag on each click (eBay customid, Impact sharedid or sub id). Amazon has one shared tracking ID, so it has no per-site clicks.</p>
              </>
            )}
          </>
        ) : (
          <p className="mt-3 text-sm text-slate-500">
            {reported ? `Nothing counted in the last four weeks. ${reported.detail ?? ""}` : "No counts yet. eBay and TCGplayer appear after the next three-hourly refresh; Amazon after the next daily Chrome read."}
          </p>
        )}
      </details>

      <details className="mt-8 group" data-amazon-upload>
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 [&::-webkit-details-marker]:hidden text-lg font-extrabold text-white">Amazon Associates figures (optional, entered by hand)<span className="ml-auto shrink-0 text-xs font-bold text-slate-400 group-open:hidden">Show ▾</span><span className="ml-auto hidden shrink-0 text-xs font-bold text-slate-400 group-open:inline">Hide ▴</span></summary>
        <p className="mt-1 text-sm text-slate-400">
          Amazon gives accounts our size no reporting API, so Claude in Chrome reads each store&apos;s Reports page and types the figures in here. Whenever you like, copy the Chrome prompt below (it already carries each store&apos;s dates, from the day after the last figures to today) and run it. Each save replaces that store&apos;s days in its range, so overlap never double counts; per-tracking-ID totals are spread over the days in proportion to the days&apos; totals.
        </p>
        <AmazonUploadForm stores={amazonCoverage} prompt={amazonChromePrompt(amazonCoverage, today)} adminKey={keyOk && !me?.isAdmin ? token! : null} />
      </details>

      <details className="mt-8 group" data-impact-bonuses>
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 [&::-webkit-details-marker]:hidden text-lg font-extrabold text-white">TCGplayer bonuses (Impact)<span className="ml-auto shrink-0 text-xs font-bold text-slate-400 group-open:hidden">Show ▾</span><span className="ml-auto hidden shrink-0 text-xs font-bold text-slate-400 group-open:inline">Hide ▴</span></summary>
        <p className="mt-2 text-sm text-slate-200" data-impact-bonus-status>
          {(() => {
            const tcg = live.find((s) => s.key === "tcgplayer");
            const rows = (tcg?.checks ?? []).filter((c) => /bonus/i.test(c.label));
            const sum = rows.reduce((n, c) => n + totalFor(c.days, "all", today, display).cents, 0);
            return <>Counted so far, all time: <strong>{money(sum)}</strong>{rows.map((c) => ` · ${c.label}`).join("")}</>;
          })()}
        </p>
        <p className="mt-1 text-sm text-slate-400">
          Impact pays TCGplayer&apos;s tier bonus as an &quot;Other Earning&quot;, not as a sale. Each refresh reads it from Impact&apos;s Other Earnings report, dated to the last day of the month it rewards, and counts it inside TCGplayer above. Nothing needs typing. Use this box only if that report stops answering: a month the report already shows is never counted twice.
        </p>
        <ManualEarningsForm source="impactbonus" label="Impact bonus" defaultCurrency="USD" entries={impactBonusManual} adminKey={keyOk && !me?.isAdmin ? token! : null} />
      </details>

      <details className="mt-8 group">
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 [&::-webkit-details-marker]:hidden text-lg font-extrabold text-white">Mediavine (entered by hand)<span className="ml-auto shrink-0 text-xs font-bold text-slate-400 group-open:hidden">Show ▾</span><span className="ml-auto hidden shrink-0 text-xs font-bold text-slate-400 group-open:inline">Hide ▴</span></summary>
        <p className="mt-1 text-sm text-slate-400">
          Mediavine has no reporting API. Copy each day&apos;s (or month&apos;s) earnings from the Mediavine dashboard here and they join the totals above.
        </p>
        <ManualEarningsForm entries={manual} adminKey={keyOk && !me?.isAdmin ? token! : null} />
      </details>

      <details className="mt-8 group" data-fetchtcg-earnings>
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 [&::-webkit-details-marker]:hidden text-lg font-extrabold text-white">Fetch TCG referrals<span className="ml-auto shrink-0 text-xs font-bold text-slate-400 group-open:hidden">Show ▾</span><span className="ml-auto hidden shrink-0 text-xs font-bold text-slate-400 group-open:inline">Hide ▴</span></summary>
        {fetchPortal ? (
          <p className="mt-2 text-sm text-slate-200" data-fetchtcg-portal>
            <strong>{fetchPortal.referrals} referrals</strong> · {fetchPortal.earnedCents == null ? "–" : formatMoney(fetchPortal.earnedCents, fetchPortal.currency)} earned ·{" "}
            {formatMoney(fetchPortal.unpaidCents, fetchPortal.currency)} not paid yet{" "}
            <span className="text-xs text-slate-500">(portal read {fetchPortal.readDay})</span>
          </p>
        ) : null}
        <p className="mt-1 text-sm text-slate-400">
          Code BCOMPARE, on every site&apos;s Fetch row in Australia: 50% of Fetch&apos;s fees on each new customer for 6 months. Fetch has no reporting API, so a daily scheduled read of fetchtcg.com/affiliates/portal books each day&apos;s growth in its total here, and it joins the totals above. Fetch pays by the 15th of the next month, on request. An entry typed below also counts, and is never counted twice. Clicks per site are the buy clicks with retailer &quot;fetchtcg&quot;.
        </p>
        <ManualEarningsForm source="fetchtcg" label="Fetch TCG" defaultCurrency="AUD" entries={fetchManual} adminKey={keyOk && !me?.isAdmin ? token! : null} />
      </details>
    </div>
  );
}

function SourceRow({
  s,
  today,
  display,
  range,
  money,
}: {
  s: SourceResult;
  today: string;
  display: string;
  range: RangeKey;
  money: (c: number) => string;
}) {
  // Not set up, or failing with nothing cached: a dash, never a misleading $0.00.
  const off = s.status !== "ok" && !s.days.length;
  return (
    <tr className="border-b border-ink-800">
      <td className="px-3 py-2.5">
        <span className="flex items-center gap-2 font-semibold text-slate-200">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLORS[s.key] }} />
          {SOURCE_LABELS[s.key]}
        </span>
      </td>
      {RANGES.map((r) => {
        if (off) return <td key={r.key} className="px-3 py-2.5 text-right text-slate-600">—</td>;
        const t = totalFor(s.days, r.key, today, display);
        // A lagging source (eBay) has no same-day data: show its latest reported day, dated, never a false 0.
        const latest = r.key === "1d" ? latestDayFigure(s, today, display) : null;
        if (latest)
          return (
            <td key={r.key} className="num px-3 py-2.5 text-right text-slate-400" data-latest-day={latest.day} title="Latest day with earnings for this source.">
              {money(latest.total.cents)}
              <div className="text-[10px] text-slate-500">{shortDay(latest.day)} · latest</div>
            </td>
          );
        const natives = Object.entries(t.native).filter(([c]) => c !== display);
        return (
          <td key={r.key} className={`num px-3 py-2.5 text-right ${r.key === range ? "text-white" : "text-slate-300"}`}>
            {money(t.cents)}
            {t.pendingCents > 0 && <div className="text-[10px] text-slate-500">{money(t.pendingCents)} pending</div>}
            {natives.length > 0 && <div className="text-[10px] text-slate-500">{natives.map(([c, v]) => formatMoney(v, c)).join(" + ")}</div>}
          </td>
        );
      })}
    </tr>
  );
}

/** "2026-10-27" → "27 Oct". */
function shortDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
}
