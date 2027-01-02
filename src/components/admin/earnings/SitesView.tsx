import { Suspense } from "react";
import { loadBuyClickCounts, loadWrapCounts } from "@/lib/analytics/vercel";
import { clickerRatios, fmtPer100 } from "@/lib/earnings/clickers";
import { SOURCE_LABELS, rangeStart, tagBreakdown, totalFor, type EarningsSourceKey } from "@/lib/earnings/core";
import { wrapBreakdown } from "@/lib/earnings/shared-links";
import { siteLedger } from "@/lib/earnings/sites";
import { EARNINGS_SINCE } from "@/lib/earnings/sources";
import { buyClicksBySite } from "@/lib/hq/weekly-email";
import { formatMoney } from "@/lib/format";
import { siteColor } from "./split";
import { Card, Fold, Line, Meter, RangeTabs, exactMoney, rangeLabel, wholeMoney, type EarningsCtx } from "./ui";

// Every site: what it earned, what it cost, and which tag brought it (/admin/earnings?view=sites).

const TAGGED: readonly EarningsSourceKey[] = ["ebay", "tcgplayer", "amazon"];
const TAG_NOTE: Partial<Record<EarningsSourceKey, string>> = {
  ebay: "From eBay's transaction report, one row per sale.",
  tcgplayer: "From Impact's actions, by the click's sharedid; reversed actions left out.",
  amazon: "From the saved Earnings reports, by tracking ID (items shipped less returns). Shared IDs serve several sites.",
};
/** Tags listed under a site before the rest are added up: a site can have hundreds of one-sale tags. */
const TAGS_SHOWN = 30;

type Counts = [Awaited<ReturnType<typeof loadWrapCounts>> | null, Awaited<ReturnType<typeof loadBuyClickCounts>> | null];

/** The money shows at once; the visitor counts can wait on Vercel's analytics (2026-12-22). */
export function SitesView({ ctx }: { ctx: EarningsCtx }) {
  return (
    <Suspense fallback={<SitesBody ctx={ctx} counts={null} />}>
      <SitesCounted ctx={ctx} />
    </Suspense>
  );
}

async function SitesCounted({ ctx }: { ctx: EarningsCtx }) {
  const from = rangeStart(ctx.range, ctx.today) ?? EARNINGS_SINCE;
  const counts: Counts = await Promise.all([loadWrapCounts(from, ctx.today).catch(() => null), loadBuyClickCounts(from, ctx.today).catch(() => null)]);
  return <SitesBody ctx={ctx} counts={counts} />;
}

function SitesBody({ ctx, counts }: { ctx: EarningsCtx; counts: Counts | null }) {
  const { sources, costs, today, display, range } = ctx;
  const money = wholeMoney(display);
  const exact = exactMoney(display);
  const spanFrom = rangeStart(range, today) ?? EARNINGS_SINCE;
  const [wrapCounts, buyCounts] = counts ?? [null, null];

  // Cost and earnings per site (2026-10-30): tags split the earnings, Vercel's billing API the hosting.
  const vercelCost = costs.find((c) => c.key === "vercel");
  const otherCostDays = costs.filter((c) => c.key !== "vercel").flatMap((c) => c.days);
  const ledger = siteLedger(sources, vercelCost?.projects ?? [], otherCostDays, spanFrom, today, display);
  // Buy clicks per 100 visitors and earned per 100 buy clicks (Action A12, 14 Dec): the same window as the ledger.
  const buyBySite = buyCounts?.status === "ok" ? buyClicksBySite(buyCounts.sites, spanFrom, today) : null;
  const visitorsAll = buyBySite ? [...buyBySite.values()].reduce((n, v) => n + v.visitors, 0) : 0;
  const clicksAll = buyBySite ? [...buyBySite.values()].reduce((n, v) => n + v.clicks, 0) : 0;
  const earnedAll = ledger.reduce((n, r) => n + r.earned, 0);
  // All-time profit or loss per site (2026-11-03, owner: "total profit or loss for each site … not just 30 days"): the
  // same ledger since EARNINGS_SINCE. Vercel's API covers the last 120 days; hand-entered invoices cover the days before.
  const ledgerAll = siteLedger(sources, vercelCost?.projects ?? [], otherCostDays, EARNINGS_SINCE, today, display);
  const all = new Map(ledgerAll.map((r) => [r.key, r]));
  const allTotal = ledgerAll.reduce((n, r) => n + r.net, 0);
  const rangeTotal = ledger.reduce((n, r) => n + r.net, 0);
  const ratios = (key: string, earned: number) => {
    const b = buyBySite?.get(key);
    return clickerRatios(earned, b?.visitors ?? 0, b?.clicks ?? 0);
  };
  const kAll = clickerRatios(earnedAll, visitorsAll, clicksAll);
  const per100 = (c: number | null) => (c == null ? "–" : exact(Math.round(c)));
  const last = (k: string) => (k === "shared" ? 2 : k === "" ? 1 : 0);
  const rows = ledger
    .filter((r) => r.key !== "" || r.earned || all.get("")?.earned)
    .sort((a, b) => last(a.key) - last(b.key) || b.earned - a.earned || a.net - b.net);
  // A site with nothing earned and nothing spent in the range is a name with zeros: counted, not listed, on a phone.
  const mostEarned = Math.max(0, ...rows.map((r) => r.earned));
  const quiet = rows.filter((r) => !r.earned && !r.vercel && !r.other);

  const tagged = sources
    .filter((s) => s.tags && TAGGED.includes(s.key))
    .map((s) => {
      const groups = tagBreakdown(s.tags!, range, today, display);
      return { s, groups, total: groups.reduce((n, g) => n + g.cents, 0) };
    });
  // Shared links (2026-12-18, lib/earnings/shared-links.ts): orders whose sub id ends w<surface>, and the visits/copies Vercel counted.
  const wrapRows = wrapBreakdown(sources.filter((s) => TAGGED.includes(s.key)), range, today, display);
  // Checking a total against the network's own dashboard (2026-10-25): the exact days, in the network's currency.
  const nativeText = (native: Record<string, number>) =>
    Object.entries(native)
      .filter(([, c]) => c)
      .map(([cur, c]) => formatMoney(c, cur))
      .join(" + ") || formatMoney(0, display);
  const checked = sources.filter((s) => s.checks?.length);
  const th = "px-3 py-2 text-right font-semibold";

  return (
    <>
      <div className="mt-3">
        <RangeTabs ctx={ctx} />
      </div>
      <Card
        title={`By site, ${rangeLabel(range).toLowerCase()}`}
        aside={
          <span className="num" title="Every site together, after costs">
            {money(rangeTotal)} net
          </span>
        }
        data-site-ledger=""
      >
        <ul className="mt-1 divide-y divide-ink-800 sm:hidden">
          {rows
            .filter((r) => !quiet.includes(r))
            .map((r) => {
              const k = ratios(r.key, r.earned);
              const a = all.get(r.key);
              return (
                <li key={r.key || "none"}>
                  <details>
                    <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center gap-x-3 py-1.5 [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-200">{r.label}</span>
                        <span className="block text-xs text-slate-500">
                          {money(r.vercel)} hosting{r.other ? `, ${money(r.other)} other` : ""}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="num block text-sm font-bold text-white">{money(r.earned)}</span>
                        <span className={`num block text-xs ${r.net < 0 ? "text-rose-400" : "text-up"}`}>{money(r.net)} net</span>
                      </span>
                      <Meter value={r.earned} max={mostEarned} color={siteColor(r.key)} />
                    </summary>
                    <div className="mb-3 rounded-xl bg-ink-850 px-3 py-1">
                      <Line name="Buy clicks per 100 visitors" value={fmtPer100(k.clicksPer100Visitors)} />
                      <Line name="Earned per 100 buy clicks" value={per100(k.earnedPer100Clicks)} />
                      <Line name="All-time earned" value={money(a?.earned ?? 0)} />
                      <Line name="All-time net" value={money(a?.net ?? 0)} tone={(a?.net ?? 0) < 0 ? "text-rose-400" : ""} />
                    </div>
                  </details>
                </li>
              );
            })}
        </ul>
        {quiet.length > 0 && <p className="mt-1 text-xs text-slate-500 sm:hidden">Nothing earned or spent: {quiet.map((r) => r.label).join(", ")}.</p>}
        <div className="mt-2 border-t border-ink-700 pt-1 sm:hidden">
          <Line name="Every site, net" value={money(rangeTotal)} strong />
          <Line name="All time, net" value={money(allTotal)} />
          <Line name="Buy clicks per 100 visitors" value={fmtPer100(kAll.clicksPer100Visitors)} />
          <Line name="Earned per 100 buy clicks" value={per100(kAll.earnedPer100Clicks)} />
        </div>

        <div className="mt-3 hidden overflow-x-auto sm:block">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-400">
              <tr>
                <th className="py-2 pr-3 font-semibold">Site</th>
                <th className={th}>Earned</th>
                <th className={th}>Vercel</th>
                <th className={th}>Net</th>
                <th className={th} title="Vercel buy_click events per 100 visitors in this range">Buy clicks per 100 visitors</th>
                <th className={th} title="Earned in this range per 100 buy clicks, in the display currency">Earned per 100 buy clicks</th>
                <th className={`border-l border-ink-700 ${th}`}>All-time earned</th>
                <th className="px-3 py-2 text-right font-semibold">All-time net</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800">
              {rows.map((r) => {
                const k = ratios(r.key, r.earned);
                const a = all.get(r.key);
                return (
                  <tr key={r.key || "none"} data-site-row={r.key || "none"}>
                    <td className="py-2 pr-3 text-white">
                      {r.label}
                      <Meter value={r.earned} max={mostEarned} color={siteColor(r.key)} />
                    </td>
                    <td className="num px-3 py-2 text-right text-slate-200">{exact(r.earned)}</td>
                    <td className="num px-3 py-2 text-right text-slate-400">
                      {exact(r.vercel)}
                      {r.other ? <span className="block text-xs text-slate-500">+ {exact(r.other)} other</span> : null}
                    </td>
                    <td className={`num px-3 py-2 text-right font-bold ${r.net < 0 ? "text-rose-400" : "text-white"}`}>{exact(r.net)}</td>
                    <td className="num px-3 py-2 text-right text-slate-200" data-per-100-visitors>{fmtPer100(k.clicksPer100Visitors)}</td>
                    <td className="num px-3 py-2 text-right text-slate-200" data-earned-per-100>{per100(k.earnedPer100Clicks)}</td>
                    <td className="num border-l border-ink-700 px-3 py-2 text-right text-slate-200">{exact(a?.earned ?? 0)}</td>
                    <td className={`num px-3 py-2 text-right font-bold ${(a?.net ?? 0) < 0 ? "text-rose-400" : "text-white"}`} data-all-time-net>
                      {exact(a?.net ?? 0)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t border-ink-700 text-xs text-slate-300">
              <tr>
                <td className="py-2 pr-3 font-semibold">Every site together</td>
                <td className="num px-3 py-2 text-right">{exact(earnedAll)}</td>
                <td className="px-3 py-2" />
                <td className={`num px-3 py-2 text-right font-bold ${rangeTotal < 0 ? "text-rose-400" : "text-white"}`}>{exact(rangeTotal)}</td>
                <td className="num px-3 py-2 text-right font-bold text-white" data-all-per-100-visitors>{fmtPer100(kAll.clicksPer100Visitors)}</td>
                <td className="num px-3 py-2 text-right font-bold text-white" data-all-earned-per-100>{per100(kAll.earnedPer100Clicks)}</td>
                <td className="border-l border-ink-700 px-3 py-2" />
                <td className={`num px-3 py-2 text-right font-bold ${allTotal < 0 ? "text-rose-400" : "text-white"}`} data-all-time-total>
                  {exact(allTotal)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          {vercelCost?.status === "ok"
            ? `Hosting is Vercel's billing API per project, 10% tax included, as invoiced (last 120 days; earlier invoices count on the shared row). All time is since ${EARNINGS_SINCE}.`
            : `Vercel per project is not connected yet (see Setup), so hosting shows only on the shared row. All time is since ${EARNINGS_SINCE}.`}
        </p>
      </Card>

      {/* eBay, TCGplayer and Amazon by tracking tag: site prefix, then each full tag */}
      {tagged.map(({ s, groups, total }) => (
        <Fold key={s.key} title={`${SOURCE_LABELS[s.key]} by site and tag`} aside={money(total)} data-ebay-tags={s.key === "ebay" ? "" : undefined} data-source-tags={s.key}>
          <p className="text-xs text-slate-400">{TAG_NOTE[s.key]} Open a site to see each tag.</p>
          {groups.length ? (
            <div className="mt-2 divide-y divide-ink-800 text-sm">
              {groups.map((g) => {
                const rest = g.tags.slice(TAGS_SHOWN);
                return (
                  <details key={g.key || "none"}>
                    <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-3 py-1.5 [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0 flex-1 break-words">
                        <span className="font-semibold text-slate-200">{g.label}</span>
                        <span className="block text-xs text-slate-500">
                          {g.sales} {g.sales === 1 ? "sale" : "sales"}, {total ? Math.round((g.cents / total) * 100) : 0}%
                        </span>
                      </span>
                      <span className="num shrink-0 text-right font-bold text-white">{money(g.cents)}</span>
                      <Meter value={g.cents} max={Math.max(...groups.map((x) => x.cents))} color={siteColor(g.key)} />
                    </summary>
                    <ul className="mb-2 rounded-xl bg-ink-850 px-3 py-1">
                      {g.tags.slice(0, TAGS_SHOWN).map((t) => (
                        <li key={t.tag || "none"} className="flex items-baseline gap-3 py-1 text-xs">
                          <span className="min-w-0 flex-1 break-all font-mono text-slate-300">{t.tag || "(no tag)"}</span>
                          <span className="shrink-0 text-slate-500">×{t.sales}</span>
                          <span className="num shrink-0 text-right text-slate-200">
                            {exact(t.cents)}
                            {t.pendingCents > 0 ? <span className="block text-slate-500">{exact(t.pendingCents)} pending</span> : null}
                          </span>
                        </li>
                      ))}
                      {rest.length > 0 && (
                        <li className="flex items-baseline justify-between gap-3 py-1 text-xs text-slate-400">
                          <span>{rest.length} smaller tags together</span>
                          <span className="num">{exact(rest.reduce((n, t) => n + t.cents, 0))}</span>
                        </li>
                      )}
                    </ul>
                  </details>
                );
              })}
            </div>
          ) : (
            <p className="mt-2 text-sm text-slate-500">No {SOURCE_LABELS[s.key]} sales in this range.</p>
          )}
        </Fold>
      ))}

      <Fold title="Shared links" aside={money(wrapRows.reduce((n, r) => n + r.cents, 0))} data-shared-links="">
        <p className="text-xs text-slate-400">
          Links people shared through TCG Prices&apos; share tool, the hub bot&apos;s /wrap or a copy button. They open our page; orders are buy clicks that visit made.
        </p>
        <p className="mt-2 text-sm text-slate-300">
          {wrapCounts?.status === "ok" ? `${wrapCounts.visits} visits from shared links, ${wrapCounts.copies} links copied in the tool.` : counts ? "Visits and copies: Vercel Analytics did not answer." : "Visits and copies: loading."}
        </p>
        {wrapRows.length ? (
          <div className="mt-1 divide-y divide-ink-800">
            {wrapRows.map((r) => (
              <Line key={r.surface} name={r.label} sub={`${r.sales} orders: ${Object.entries(r.byNetwork).map(([k, n]) => `${k} ${n}`).join(", ")}`} value={exact(r.cents)} />
            ))}
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-500">No orders from shared links in this range yet.</p>
        )}
      </Fold>

      {/* Each network's pieces, to match against its own dashboard */}
      {checked.length > 0 && (
        <Fold title="Check against each network's own dashboard" data-earnings-checks="">
          <p className="text-xs text-slate-400">
            {spanFrom} to {today}, Sydney days (eBay and AdSense dates are in their own time zone). Set the same dates on the network&apos;s dashboard. Amounts are in the network&apos;s own currency, unconverted.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
            {checked.map((s) => (
              <div key={s.key} className="rounded-xl bg-ink-850 px-3 py-2 text-sm">
                <Line name={SOURCE_LABELS[s.key]} value={nativeText(totalFor(s.days, range, today, display).native)} strong />
                <ul className="space-y-1 text-xs">
                  {s.checks!.map((c) => (
                    <li key={c.label} className="flex justify-between gap-3">
                      <span className={c.counted ? "text-slate-300" : "text-slate-500"}>{c.label}</span>
                      <span className={`num shrink-0 ${c.counted ? "text-slate-200" : "text-slate-500"}`}>{nativeText(totalFor(c.days, range, today, display).native)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Fold>
      )}
    </>
  );
}
