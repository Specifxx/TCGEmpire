import { loadSignals, signalLines } from "@/lib/analytics/signals";
import {
  AD_STATS_KEY,
  ATTRIBUTION_DAYS,
  adTestRows,
  type AdStats,
} from "@/lib/earnings/ad-tests";
import { loadAmazonClicks } from "@/lib/earnings/amazon-clicks";
import { addDays, tagBreakdown, toDisplay } from "@/lib/earnings/core";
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
import { CLICK_NETWORKS, NETWORK_LABEL, lastWeeks, loadReportedClicks, networkWeekLines, siteClickRows, trackedFor, trackedSites } from "@/lib/earnings/network-clicks";
import { SEEN_WEIGHT, WINDOW_DAYS, loadPlacements, placementRows, type PlacementRow } from "@/lib/earnings/placements";
import { readStored } from "@/lib/earnings/stored";
import { Card, Fold, Line, Scroll, exactMoney, shortDay, type EarningsCtx } from "./ui";

// Clicks: per placement, per network, and what paid visitors brought (/admin/earnings?view=clicks). Fixed windows, so no
// range picker: each table says its own days.

/** Placements listed before the fold; removal candidates are always listed. */
const PLACEMENTS_SHOWN = 10;

export async function ClicksView({ ctx }: { ctx: EarningsCtx }) {
  const { sources, costs, today, display } = ctx;
  const money = exactMoney(display);
  const [placements, amazonClicks, reported, stats, signals] = await Promise.all([
    loadPlacements().catch(() => null),
    loadAmazonClicks().catch(() => null),
    // Clicks the networks themselves counted (2026-12-02, owner): lib/earnings/network-clicks.ts.
    loadReportedClicks().catch(() => null),
    readStored<Record<string, unknown>>([AD_STATS_KEY, CREATOR_STATS_KEY]),
    loadSignals().catch(() => null),
  ]);
  const findings = signalLines(signals);
  const placed = placementRows(placements, today);
  const placedFirst = placed.filter((r, i) => r.red || i < PLACEMENTS_SHOWN);
  const placedRest = placed.filter((r) => !placedFirst.includes(r));
  const tiers = Object.entries(placements?.tiers ?? {}).filter(([, t]) => Object.values(t).some(Boolean));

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
  const amazonShared30 = amazonSource ? tagBreakdown(amazonSource.tags!, "30d", today, display).find((g) => g.key === "amazon")?.cents ?? 0 : 0;
  const amazonClicks30 = amazonClicks ? amazonClicks.sites.reduce((n, s) => n + s.d30, 0) : 0;
  const amazonEstimate = (d30: number) => (amazonClicks30 ? Math.round((amazonShared30 * d30) / amazonClicks30) : 0);
  const tags = sources.filter((s) => s.tags).map((s) => s.tags!);
  // Ad tests (2026-11-14, owner): spend from the ad network, earned from the sales whose tag carries the ad's marker.
  const adRows = adTestRows((stats.get(AD_STATS_KEY) as Record<string, AdStats> | undefined) ?? null, tags, display);
  // Paid creator deals (2026-11-20, owner): paid = "Creators" cost entries, earned = sales whose tag carries the creator's marker.
  const costEntries = costs.flatMap((c) => (c.entry ? [c.entry] : []));
  const creatorRows = creatorDealRows((stats.get(CREATOR_STATS_KEY) as Record<string, CreatorStats> | undefined) ?? null, tags, costEntries, today, display);
  const creatorMonthSpent = programmeSpentThisMonth(costEntries, today, display);
  const creatorHeadroom = programmeHeadroom(creatorRows, costEntries, today, display);

  return (
    <>
      {/* What the data says, what we change (lib/analytics/signals.ts, 2026-12-22): leaks, slow pages, searches that find nothing. */}
      {findings.length > 0 && (
        <Card title="What the data says, what we change" data-signals="">
          <div className="mt-2 space-y-1 break-words text-sm text-slate-300">
            {findings.map((l, i) => (
              <p key={i} className={l.startsWith("  ") ? "pl-4 text-slate-400" : undefined}>
                {l.trim()}
              </p>
            ))}
          </div>
        </Card>
      )}

      {/* The placement table (lib/earnings/placements.ts, boxes and cases plan W1, 2026-12-18): views, buy clicks, click rate. */}
      <Card title="Ad placements" aside={`last ${WINDOW_DAYS} days`} data-placements="">
        {placed.length ? (
          <>
            <div className="mt-1 divide-y divide-ink-800">
              {placedFirst.map((r) => (
                <Placement key={`${r.site}|${r.placement}`} r={r} />
              ))}
            </div>
            {placedRest.length > 0 && (
              <details className="border-t border-ink-800">
                <summary className="flex min-h-11 cursor-pointer items-center text-xs font-bold text-slate-400 hover:text-white">{placedRest.length} more placements</summary>
                <div className="divide-y divide-ink-800">
                  {placedRest.map((r) => (
                    <Placement key={`${r.site}|${r.placement}`} r={r} />
                  ))}
                </div>
              </details>
            )}
            <p className="mt-2 text-xs text-slate-500">
              The figure is buy clicks per view. Views are sampled 1 in {SEEN_WEIGHT} and multiplied back. Marked Remove: a full window under 20 clicks a week on a flagship, 5 elsewhere.
            </p>
            {tiers.length > 0 && (
              <div className="mt-3">
                <h3 className="text-xs font-bold text-slate-400">Buy clicks by what was clicked</h3>
                {tiers.map(([site, t]) => (
                  <Line
                    key={site}
                    name={site}
                    sub={["case", "box", "bundle", "other", "single"].filter((k) => t[k]).map((k) => `${k} ${Math.round(t[k]).toLocaleString("en-US")}`).join(", ")}
                    value={Object.values(t).reduce((a, b) => a + b, 0).toLocaleString("en-US")}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          <p className="mt-2 text-sm text-slate-500">No placement counts read yet.</p>
        )}
      </Card>

      <Fold title="Clicks the networks counted" data-network-clicks="" open>
        <p className="text-xs text-slate-400">Each network&apos;s own count, beside what it earned. W4 is the latest week and its last two days are still filling.</p>
        {clickLines.length ? (
          <>
            <Scroll className="mt-3"><table className="w-full whitespace-nowrap max-w-4xl text-sm text-slate-200">
              <thead>
                <tr className="text-left text-slate-400">
                  <th className="py-1 pr-4 font-semibold">Network</th>
                  {clickWeeks.map((w, i) => (
                    <th key={w.start} className="py-1 pr-3 text-right font-semibold" title={`${w.start} to ${w.end}`}>W{i + 1} clicks</th>
                  ))}
                  <th className="py-1 pr-3 text-right font-semibold">vs last week</th>
                  <th className="py-1 pr-3 text-right font-semibold">Conversion</th>
                  <th className="py-1 pr-3 text-right font-semibold">Per click</th>
                  <th className="py-1 text-right font-semibold">Network / tracked, 30 days</th>
                </tr>
              </thead>
              <tbody>
                {clickLines.map((l) => {
                  const n = l.clicks.length - 1;
                  const t30 = trackedFor(tracked, l.network, 30);
                  const net28 = l.clicks.reduce((a, b) => a + b, 0);
                  return (
                    <tr key={l.network} className="border-t border-ink-800">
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
            </table></Scroll>
            <p className="mt-2 text-xs text-slate-500">
              Weeks are whole 7-day weeks ending yesterday, oldest first (W4 is the latest). The reconciliation scales our 30 days to the same 28.
              {" "}W4 holds the two newest days, which eBay and Impact are still filling (they report up to 48 hours late), so W4 and
              &ldquo;vs last week&rdquo; read low until they settle.
              {reported?.reads.filter((r) => r.status !== "ok").map((r) => ` ${NETWORK_LABEL[r.network]}: ${r.status === "error" ? "could not be read" : "not connected"}${r.detail ? ` (${r.detail})` : ""}.`)}
              {reported && !reported.reads.some((r) => r.network === "amazon") ? " Amazon: no clicks typed in yet; the daily Chrome read adds them." : ""}
            </p>
            <Scroll className="mt-4"><table className="w-full whitespace-nowrap max-w-4xl text-xs text-slate-300">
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
                  <tr key={d} className={`border-t border-ink-800 ${clickFilling(d) ? "text-slate-500" : ""}`}>
                    <td className="py-0.5 pr-3">{shortDay(d)}{clickFilling(d) ? " · filling" : ""}</td>
                    {CLICK_NETWORKS.map((n) => {
                      const row = reported?.days.find((x) => x.day === d && x.network === n);
                      return <td key={n} className="py-0.5 pr-3 text-right tabular-nums">{row ? row.clicks : "–"}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table></Scroll>
            {clickSites.length > 0 && (
              <>
                <h3 className="mt-4 text-sm font-bold text-white">By site, 30 days</h3>
                <Scroll className="mt-2"><table className="w-full whitespace-nowrap max-w-3xl text-sm text-slate-200">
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
                      <tr key={`${r.site}|${r.network}`} className="border-t border-ink-800">
                        <td className="py-1 pr-4">{r.label} · {NETWORK_LABEL[r.network]}</td>
                        <td className="py-1 pr-3 text-right tabular-nums">{r.clicks30}</td>
                        <td className="py-1 pr-3 text-right tabular-nums">{r.tracked30 ?? "–"}</td>
                        <td className="py-1 pr-3 text-right tabular-nums">{r.tracked30 ? (r.clicks30 / r.tracked30).toFixed(2) : "–"}</td>
                        <td className="py-1 text-right tabular-nums">{r.orders30}</td>
                      </tr>
                    ))}
                  </tbody>
                </table></Scroll>
                <p className="mt-2 text-xs text-slate-500">Per site comes from the tag on each click (eBay customid, Impact sharedid or sub id). Amazon has one shared tracking ID, so it has no per-site clicks.</p>
              </>
            )}
          </>
        ) : (
          <p className="mt-3 text-sm text-slate-500">
            {reported ? `Nothing counted in the last four weeks. ${reported.detail ?? ""}` : "No counts yet. eBay and TCGplayer appear after the next three-hourly refresh; Amazon after the next daily Chrome read."}
          </p>
        )}
        <details className="mt-3 text-xs text-slate-400">
          <summary className="cursor-pointer py-1 font-bold hover:text-white">How this is counted</summary>
          <p className="mt-1">
            Each affiliate network&apos;s own click count (eBay Partner Network and TCGplayer on Impact are read from their reporting APIs every three hours; Amazon comes from the daily Chrome read of the Reports page), beside the earnings they led to. Conversion is the network&apos;s orders divided by its clicks (Amazon: ordered items); earnings per click is earnings including pending. Reconciliation compares the network&apos;s clicks with our own tracked buy clicks (Vercel Web Analytics, a floor because visitors can decline analytics): a ratio far under 1 means clicks are being lost before they reach the network.
          </p>
        </details>
      </Fold>

      <Fold title="Amazon clicks per site" aside={amazonClicks ? `${amazonClicks30} in 30 days` : undefined} data-amazon-clicks="">
                <p className="mt-1 text-sm text-slate-400">
          Counted from each site&apos;s Amazon link clicks in Vercel Web Analytics and refreshed every three hours, with nothing for you to do. Visitors who decline analytics are not counted, so treat it as a floor. Amazon earnings themselves are not available automatically; the optional figures box below is for actuals. The last column splits the shared tracking IDs&apos; 30-day earnings by each site&apos;s share of these clicks: an estimate from clicks, never counted in a site&apos;s own earnings or any total.
        </p>
        {amazonClicks && amazonClicks.sites.length > 0 ? (
          <Scroll className="mt-3"><table className="w-full whitespace-nowrap max-w-2xl text-sm text-slate-200">
            <thead>
              <tr className="text-left text-slate-400">
                <th className="py-1 pr-4 font-semibold">Site</th>
                <th className="py-1 pr-4 text-right font-semibold">7 days</th>
                <th className="py-1 text-right font-semibold">30 days</th>
                <th className="py-1 pl-4 text-right font-semibold">Shared-ID earnings (estimate)</th>
              </tr>
            </thead>
            <tbody>
              {amazonClicks.sites.map((s) => (
                <tr key={s.site} className="border-t border-ink-800">
                  <td className="py-1 pr-4">{s.projects[0]}</td>
                  <td className="py-1 pr-4 text-right tabular-nums">{s.d7}</td>
                  <td className="py-1 text-right tabular-nums">{s.d30}</td>
                  <td className="py-1 pl-4 text-right tabular-nums text-slate-400">≈ {money(amazonEstimate(s.d30))}</td>
                </tr>
              ))}
              <tr className="border-t border-ink-700 font-bold">
                <td className="py-1 pr-4">All sites</td>
                <td className="py-1 pr-4 text-right tabular-nums">{amazonClicks.sites.reduce((n, s) => n + s.d7, 0)}</td>
                <td className="py-1 text-right tabular-nums">{amazonClicks.sites.reduce((n, s) => n + s.d30, 0)}</td>
                <td className="py-1 pl-4 text-right tabular-nums">{money(amazonShared30)}</td>
              </tr>
            </tbody>
          </table></Scroll>
        ) : (
          <p className="mt-3 text-sm text-slate-500">No counts yet. They appear after the next three-hourly refresh.</p>
        )}
      </Fold>

      <Fold title="Ad tests: spend and what it earned" data-ad-tests="">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-xs text-slate-400">
            Earned = real TCGplayer, eBay and Amazon sales from ad visitors (their links carry the tag &ldquo;fbad&rdquo;), up to {ATTRIBUTION_DAYS} days after the ad ends. Spend, clicks and visits are read from Meta and Vercel each day.
          </span>
        </div>
        <Scroll className="mt-3">
          <table className="w-full whitespace-nowrap text-sm">
            <thead className="text-left text-xs text-slate-400">
              <tr>
                <th className="px-2 py-2 font-semibold">Ad</th>
                <th className="px-2 py-2 text-right font-semibold">Spent</th>
                <th className="px-2 py-2 text-right font-semibold">Link clicks</th>
                <th className="px-2 py-2 text-right font-semibold">Visitors</th>
                <th className="px-2 py-2 text-right font-semibold">Sales</th>
                <th className="px-2 py-2 text-right font-semibold">Earned</th>
                <th className="px-2 py-2 text-right font-semibold">Per click: cost / earned</th>
                <th className="px-2 py-2 text-right font-semibold">Back per $1</th>
                <th className="px-2 py-2 font-semibold">Verdict</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800">
              {adRows.map((r) => (
                <tr key={r.test.id} data-ad-test={r.test.id} data-ad-verdict={r.verdict.key}>
                  <td className="px-2 py-2 text-white">
                    {r.test.siteLabel}
                    <span className="block text-xs text-slate-500">
                      {r.test.network} · {r.test.countries} · {r.test.start} to {r.test.end}
                      {r.stats ? ` · ${r.stats.delivery ?? "?"} · read ${r.stats.asOf.slice(0, 16).replace("T", " ")} UTC` : ""}
                    </span>
                  </td>
                  <td className="num px-2 py-2 text-right text-slate-200">{r.spend == null ? "—" : money(r.spend)}</td>
                  <td className="num px-2 py-2 text-right text-slate-200">{r.stats?.linkClicks ?? "—"}</td>
                  <td className="num px-2 py-2 text-right text-slate-200">{r.stats?.visitors ?? "—"}</td>
                  <td className="num px-2 py-2 text-right text-slate-200">{r.earned.sales}</td>
                  <td className="num px-2 py-2 text-right text-white">
                    {money(r.earned.cents)}
                    {r.earned.pendingCents ? <span className="block text-xs text-slate-500">{money(r.earned.pendingCents)} pending</span> : null}
                  </td>
                  <td className="num px-2 py-2 text-right text-slate-300">
                    {r.costPerClick == null ? "—" : `${money(Math.round(r.costPerClick))} / ${money(Math.round(r.earnedPerClick ?? 0))}`}
                  </td>
                  <td className={`num px-2 py-2 text-right font-bold ${r.verdict.roi != null && r.verdict.roi < 1 ? "text-rose-400" : "text-white"}`}>
                    {r.verdict.roi == null ? "—" : money(Math.round(r.verdict.roi * 100))}
                  </td>
                  <td className={`px-2 py-2 text-xs font-bold ${r.verdict.key === "pause" || r.verdict.key === "losing" ? "text-rose-400" : r.verdict.key === "profit" ? "text-emerald-400" : "text-slate-300"}`}>
                    {r.verdict.label}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
      </Fold>

      <Fold title="Paid creators this month" aside={`${money(creatorMonthSpent)} of ${money(toDisplay(PROGRAMME_MONTHLY_CAP_CENTS, "AUD", display))}`} data-creator-deals="">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-xs text-slate-400" data-clipper-intake={creatorHeadroom.newClippersOpen ? "open" : "paused"}>
            {money(creatorHeadroom.committed)} paid or owed, {money(creatorHeadroom.remaining)} left.{" "}
            {creatorHeadroom.newClippersOpen ? "New clippers: open." : "New clippers: PAUSED until next month (90% of the cap is committed)."}{" "}
            Paid per tracked buy click. Paid = Costs entries in &ldquo;Creators&rdquo; with the deal&apos;s [id] in the label. Earned = real sales whose tag carries the creator&apos;s marker. Under {KEEP_ROI}x on day {TRIAL_DAYS}: cut.
          </span>
        </div>
        {creatorRows.length ? (
          <Scroll className="mt-3">
            <table className="w-full whitespace-nowrap text-sm">
              <thead className="text-left text-xs text-slate-400">
                <tr>
                  <th className="px-2 py-2 font-semibold">Creator</th>
                  <th className="px-2 py-2 text-right font-semibold">Visitors</th>
                  <th className="px-2 py-2 text-right font-semibold">Buy clicks</th>
                  <th className="px-2 py-2 text-right font-semibold">Paid / owed</th>
                  <th className="px-2 py-2 text-right font-semibold">Sales</th>
                  <th className="px-2 py-2 text-right font-semibold">Earned</th>
                  <th className="px-2 py-2 text-right font-semibold">Back per $1</th>
                  <th className="px-2 py-2 font-semibold">Verdict</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800">
                {creatorRows.map((r) => (
                  <tr key={r.deal.id} data-creator-deal={r.deal.id} data-creator-verdict={r.verdict.key}>
                    <td className="px-2 py-2 text-white">
                      {r.deal.handle}{r.deal.kind === "clipper" ? " (clipper)" : ""}
                      <span className="block text-xs text-slate-500">
                        [{r.deal.id}] · {r.deal.platform} · {r.deal.sites.join(", ")} · tag {r.mark} · from {r.deal.start}
                        {r.stats ? ` · read ${r.stats.asOf.slice(0, 16).replace("T", " ")} UTC` : ""}
                      </span>
                    </td>
                    <td className="num px-2 py-2 text-right text-slate-200">{r.stats?.visitors ?? "—"}</td>
                    <td className="num px-2 py-2 text-right text-slate-200">{r.stats?.buyClicks ?? "—"}</td>
                    <td className="num px-2 py-2 text-right text-slate-200">
                      {money(r.paid)}
                      {r.owed ? <span className="block text-xs text-slate-500">{money(r.owed)} owed</span> : null}
                      {r.heldByCap ? <span className="block text-xs text-amber-400">{money(r.heldByCap)} over the month&apos;s cap</span> : null}
                    </td>
                    <td className="num px-2 py-2 text-right text-slate-200">{r.earned.sales}</td>
                    <td className="num px-2 py-2 text-right text-white">
                      {money(r.earned.cents)}
                      {r.earned.pendingCents ? <span className="block text-xs text-slate-500">{money(r.earned.pendingCents)} pending</span> : null}
                    </td>
                    <td className={`num px-2 py-2 text-right font-bold ${r.verdict.roi != null && r.verdict.roi < KEEP_ROI ? "text-rose-400" : "text-white"}`}>
                      {r.verdict.roi == null ? "—" : money(Math.round(r.verdict.roi * 100))}
                    </td>
                    <td className={`px-2 py-2 text-xs font-bold ${r.verdict.key === "cut" || r.verdict.key === "behind" ? "text-rose-400" : r.verdict.key === "keep" || r.verdict.key === "on-track" ? "text-emerald-400" : "text-slate-300"}`}>
                      {r.verdict.label}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
        ) : (
          <p className="mt-2 text-sm text-slate-500">No paid creator has signed yet.</p>
        )}
      </Fold>
    </>
  );
}

function Placement({ r }: { r: PlacementRow }) {
  return (
    <Line
      name={
        <>
          {r.site} · {r.placement}
          {r.red ? <b className="ml-2 text-xs text-rose-400">Remove</b> : null}
        </>
      }
      sub={`${Math.round(r.views).toLocaleString("en-US")} views, ${Math.round(r.clicks).toLocaleString("en-US")} buy clicks (${r.perWeek.toFixed(1)} a week)`}
      value={r.rate == null ? "–" : `${(r.rate * 100).toFixed(2)}%`}
    />
  );
}
