import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { formatMoney } from "@/lib/format";
import { humanAge } from "@/lib/ops/thresholds";
import type { Severity } from "@/lib/ops/types";
import { loadHq } from "@/lib/hq/load";
import type { Week } from "@/lib/hq/view";
import { fetchtcgLine, pctChange } from "@/lib/hq/view";
import { GROWTH_TARGETS } from "@/lib/admin-growth";
import { FAMILY_TRENDS, earningsTrend, trendMet, visitorsWeek } from "@/lib/hq/trends";
import { loadBuyClickCounts } from "@/lib/analytics/vercel";
import { addDays } from "@/lib/earnings/core";
import { StepDone } from "./StepDone";
import { loadSearchTest, searchTestInput } from "@/lib/earnings/search-test";
import { abTestLines, loadAbTest } from "@/lib/earnings/ab-test";
import { experimentLines, loadExperiments } from "@/lib/earnings/experiments";
import { loadEarnings } from "@/lib/earnings/sources";
import { searchTestLines } from "@/lib/hq/weekly-email";
import { dayIn } from "@/lib/earnings/core";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Empire HQ",
  robots: { index: false, follow: false },
};

// EMPIRE HQ (owner, 2026-11-02, the control tower): every site on one page, a row
// each: Google clicks against the week's target, earnings by affiliate tag, health
// from each site's own monitor, and the owner's queued steps. The same rows are the
// Monday report (lib/hq/weekly-email.ts). DECISIONS.md, "Empire HQ and the one
// Monday report". Admin only, uncached.

const DOT: Record<Severity, string> = { ok: "bg-brand-400", warn: "bg-gold", crit: "bg-rose-500", unknown: "bg-slate-600" };
const WORD: Record<Severity, string> = { ok: "OK", warn: "Heads up", crit: "Needs action", unknown: "Not checked" };
const money = (c: number | null) => (c == null ? "–" : formatMoney(c, "AUD"));
const amazonStores = (xs: readonly { store: string; currency: string; cents: number }[]) => xs.map((x) => `${x.store} ${formatMoney(x.cents, x.currency)}`).join(" · ");
const n = (v: number | null) => (v == null ? "–" : v.toLocaleString("en-AU"));

function Change({ w }: { w: Week }) {
  const p = pctChange(w);
  if (p == null) return <span className="text-slate-500">{w.prev7 === 0 && w.last7 ? "new" : ""}</span>;
  return <span className={p >= 0 ? "text-up" : "text-rose-400"}>{p > 0 ? "+" : ""}{p}%</span>;
}

function Target({ label, w, target, fmt = n, met: metIn }: { label: string; w: Week; target: number; fmt?: (v: number | null) => string; met?: boolean | null }) {
  const met = metIn !== undefined ? metIn : w.last7 == null || w.prev7 == null ? null : w.last7 >= w.prev7 * (1 + target / 100);
  return (
    <div className="rounded-xl border border-ink-700 bg-ink-850 p-3">
      <div className="text-xs uppercase tracking-wide text-slate-500">{label} · target {target ? `+${target}%` : "hold"}</div>
      <div className="mt-1 text-xl font-extrabold text-white">
        {fmt(w.last7)} <span className="text-sm font-normal text-slate-400">vs {fmt(w.prev7)}</span> <span className="text-sm"><Change w={w} /></span>
      </div>
      <div className={`text-xs font-bold ${met == null ? "text-slate-500" : met ? "text-up" : "text-rose-400"}`}>{met == null ? "not enough data yet" : met ? "on target" : "below target"}</div>
    </div>
  );
}

export default async function HqPage({ searchParams }: { searchParams: { key?: string } }) {
  const token = process.env.ADMIN_TOKEN;
  const keyOk = !!token && searchParams.key === token;
  const me = await getCurrentUser();
  if (!(keyOk || me?.isAdmin)) notFound();

  const [hq, searchTest, sources, abTest, buy, xp] = await Promise.all([
    loadHq(),
    loadSearchTest().catch(() => null),
    loadEarnings(false).catch(() => null),
    loadAbTest().catch(() => null),
    loadBuyClickCounts(addDays(dayIn(Date.now()), -14), addDays(dayIn(Date.now()), -1)).catch(() => null),
    loadExperiments().catch(() => null),
  ]);
  const visitors = visitorsWeek(buy?.status === "ok" ? buy.sites : [], dayIn(Date.now()));
  const earnings = sources ? earningsTrend(sources, dayIn(Date.now())) : { last7: null, prev7: null };
  const abLines = abTestLines(abTest, dayIn(Date.now()));
  const xpLines = experimentLines(xp, dayIn(Date.now()));
  const searchLines = searchTestLines(searchTestInput(searchTest, sources, dayIn(Date.now())));
  const now = Date.now();
  const open = hq.steps.filter((s) => !s.doneAt);
  const done = hq.steps.filter((s) => s.doneAt);
  const label = (key: string) => (key === "all" ? "Every site" : hq.rows.find((r) => r.site.key === key)?.site.label ?? key);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Link href="/admin" className="text-sm text-brand-400 hover:underline">← Admin</Link>
      <h1 className="mt-2 text-2xl font-extrabold text-white">Empire HQ</h1>
      <p className="mt-1 max-w-3xl text-sm text-slate-400">
        Every site on one page. Red problems are emailed the moment they happen; everything else waits for the one Monday report, which is this page.
        Google clicks are the last 7 settled days{hq.gscEnd ? ` (to ${hq.gscEnd})` : ""}; earnings are the last 7 full days ({hq.earningsDays[0]} to {hq.earningsDays[1]}), AUD incl. pending.
        {hq.collectedAt ? ` Sister health read ${humanAge((now - Date.parse(hq.collectedAt)) / 3_600_000)} ago.` : ""}
      </p>
      {hq.errors.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs text-amber-300">
          {hq.errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      <div className="mt-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Target label="Sister sites" w={hq.totals.sisters} target={GROWTH_TARGETS.sisters.pct} />
        <Target label="RiftCompare" w={hq.totals.rift} target={GROWTH_TARGETS.rift.pct} />
        <Target label="Every site" w={hq.totals.all} target={GROWTH_TARGETS.family.pct} />
        <Target label={FAMILY_TRENDS.visitors.label} w={visitors} target={FAMILY_TRENDS.visitors.pct} met={trendMet(visitors, FAMILY_TRENDS.visitors.pct)} />
        <Target label={FAMILY_TRENDS.earnings.label} w={earnings} target={FAMILY_TRENDS.earnings.pct} fmt={money} met={trendMet(earnings, FAMILY_TRENDS.earnings.pct)} />
      </div>

      <section id="steps" className="mt-6 rounded-xl border border-ink-700 bg-ink-850 p-4">
        <h2 className="font-semibold text-white">Needs you {open.length ? `(${open.length})` : ""}</h2>
        <p className="mt-1 text-xs text-slate-500">
          Steps only you can do. They are joined into one Chrome batch each Monday (project files › chrome-queue); press Done when finished.
        </p>
        {open.length === 0 && <p className="mt-3 text-sm text-slate-300">Nothing waiting.</p>}
        <ul className="mt-3 space-y-2">
          {open.map((s) => (
            <li key={s.id} className="flex items-start justify-between gap-3 rounded-lg border border-ink-800 p-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-100">{s.title}</div>
                <div className="mt-0.5 text-xs text-slate-400">{label(s.site)} · waiting since {s.added || "–"}{s.why ? ` · ${s.why}` : ""}</div>
                {s.prompt && <div className="mt-0.5 break-all text-[11px] text-slate-500">Prompt: project files › {s.prompt}</div>}
              </div>
              <StepDone id={s.id} done={false} />
            </li>
          ))}
        </ul>
        {done.length > 0 && (
          <details className="mt-3 text-xs text-slate-500">
            <summary className="cursor-pointer">Recently done ({done.length})</summary>
            <ul className="mt-2 space-y-1">
              {done.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3">
                  <span>✓ {s.title} · {s.doneAt}</span>
                  <StepDone id={s.id} done />
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section className="mt-6 overflow-x-auto rounded-xl border border-ink-700 bg-ink-850 p-4">
        <h2 className="font-semibold text-white">Every site</h2>
        <table className="mt-3 w-full min-w-[760px] text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="py-1 pr-3">Site</th>
              <th className="py-1 pr-3 text-right">Google clicks</th>
              <th className="py-1 pr-3 text-right">Target</th>
              <th className="py-1 pr-3 text-right">Earned 7d</th>
              <th className="py-1 pr-3 text-right">Week before</th>
              {hq.costsConnected && <th className="py-1 pr-3 text-right">Vercel 7d</th>}
              <th className="py-1">Health</th>
            </tr>
          </thead>
          <tbody>
            {hq.rows.map((r) => (
              <tr key={r.site.key} className="border-t border-ink-800 align-top">
                <td className="py-2 pr-3">
                  <a href={r.site.url} className="font-semibold text-slate-100 hover:underline" rel="noreferrer">{r.site.label}</a>
                  {r.openSteps > 0 && <div className="text-[11px] text-gold">{r.openSteps} step{r.openSteps === 1 ? "" : "s"} for you</div>}
                </td>
                <td className="py-2 pr-3 text-right text-slate-300">
                  {n(r.clicks.last7)} <span className="text-xs text-slate-500">vs {n(r.clicks.prev7)}</span> <span className="text-xs"><Change w={r.clicks} /></span>
                </td>
                <td className={`py-2 pr-3 text-right text-xs font-bold ${r.met == null ? "text-slate-500" : r.met ? "text-up" : "text-rose-400"}`}>
                  {r.targetPct ? `+${r.targetPct}%` : "hold"} {r.met == null ? "" : r.met ? "✓" : "✗"}
                </td>
                <td className="py-2 pr-3 text-right text-slate-200">{money(r.earned.last7)}</td>
                <td className="py-2 pr-3 text-right text-slate-400">{money(r.earned.prev7)}</td>
                {hq.costsConnected && <td className="py-2 pr-3 text-right text-slate-400">{money(r.cost7)}</td>}
                <td className="py-2">
                  <div className="flex items-center gap-2">
                    <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${DOT[r.health.severity]}`} />
                    <span className="text-xs font-semibold text-slate-200">{WORD[r.health.severity]}</span>
                    {r.health.link && (
                      <a href={r.health.link} className="text-[11px] text-brand-400 hover:underline" rel="noreferrer">open</a>
                    )}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-400">{r.health.summary}</div>
                  {r.health.problems.slice(0, 4).map((p) => (
                    <div key={p.name + p.detail} className="mt-0.5 text-[11px] text-slate-500">
                      <span className={p.severity === "crit" ? "text-rose-400" : "text-gold"}>●</span> {p.name}: {p.detail}
                    </div>
                  ))}
                </td>
              </tr>
            ))}
            {hq.amazon && (
              <tr className="border-t border-ink-800 align-top">
                <td className="py-2 pr-3">
                  <a href="/admin/earnings" className="font-semibold text-slate-100 hover:underline">Amazon Associates</a>
                  <div className="text-[11px] text-slate-500">one shared tracking ID, every site</div>
                </td>
                <td className="py-2 pr-3 text-right text-slate-500">–</td>
                <td className="py-2 pr-3" />
                <td className="py-2 pr-3 text-right text-slate-200">{money(hq.amazon.earned.last7)}</td>
                <td className="py-2 pr-3 text-right text-slate-400">{money(hq.amazon.earned.prev7)}</td>
                {hq.costsConnected && <td className="py-2 pr-3 text-right text-slate-500">–</td>}
                <td className="py-2 text-xs text-slate-400">
                  {amazonStores(hq.amazon.stores) || "No sales in these 7 days."}
                  {hq.amazon.through && <div className="mt-0.5 text-[11px] text-slate-500">Reports read to {hq.amazon.through}; Amazon shows a day once its items ship.</div>}
                </td>
              </tr>
            )}
            {hq.fetchtcg && (
              <tr className="border-t border-ink-800 align-top" data-hq-fetchtcg>
                <td className="py-2 pr-3">
                  <a href="/admin/earnings" className="font-semibold text-slate-100 hover:underline">Fetch TCG referrals</a>
                  <div className="text-[11px] text-slate-500">code BCOMPARE, every site</div>
                </td>
                <td className="py-2 pr-3 text-right text-slate-500">–</td>
                <td className="py-2 pr-3" />
                <td className="py-2 pr-3 text-right text-slate-200">{money(hq.fetchtcg.earned.last7)}</td>
                <td className="py-2 pr-3 text-right text-slate-400">{money(hq.fetchtcg.earned.prev7)}</td>
                {hq.costsConnected && <td className="py-2 pr-3 text-right text-slate-500">–</td>}
                <td className="py-2 text-xs text-slate-400">{fetchtcgLine(hq.fetchtcg, formatMoney)}</td>
              </tr>
            )}
          </tbody>
        </table>
        <p className="mt-2 text-[11px] text-slate-500">
          Earnings: eBay and TCGplayer by each link&apos;s tag; Amazon on its own row (one tracking ID for every site, from each store&apos;s Reports page, read daily); Stripe and ads count to RiftCompare; untagged sales (mostly the eBay app) are on /admin/earnings.
          {hq.costsConnected ? "" : " Vercel cost per site appears once the billing token is set (a step above)."} Health: each site&apos;s own monitor, or for a site without one, its home page and import jobs.
        </p>
      </section>

      <section id="search-test" className="mt-6 rounded-xl border border-ink-700 bg-ink-850 p-4">
        <h2 className="text-sm font-semibold text-white">Compare search test (gate 8 Dec)</h2>
        <div className="mt-2 space-y-1 text-sm text-slate-300">
          {searchLines.map((l) => (
            <p key={l}>{l}</p>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          compareempire.com/search, from Web Analytics (refreshed every three hours). Paid clicks are the pinned eBay row; earned is eBay sales tagged ce-search or ce-mcp. Go on 8 Dec if search earns more than its Vercel cost and paid clicks per 100 searches are at least half DexCompare&apos;s per 100 visits.
        </p>
      </section>

      {xpLines.length > 0 && (
        <section id="experiments" className="mt-6 rounded-xl border border-ink-700 bg-ink-850 p-4">
          <h2 className="text-sm font-semibold text-white">A/B programme: revenue, growth, retention</h2>
          <div className="mt-2 space-y-1 text-sm text-slate-300">
            {xpLines.map((l) => (
              <p key={l} className={l.startsWith("  ") ? "pl-4 text-slate-400" : undefined}>
                {l.trim()}
              </p>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Every running test on DexCompare, MTG Compare and TCG Prices, 50/50, from Web Analytics (refreshed every three hours; lib/earnings/experiments.ts). Each rate is visits that reached the goal over visits that saw the test (a return: visitors back on a later day within 14 days over visitors first exposed). The first goal decides at p under 0.05 after the end date; before it only a guardrail STOP can show.
          </p>
        </section>
      )}

      {abLines.length > 0 && (
        <section id="ab-tests" className="mt-6 rounded-xl border border-ink-700 bg-ink-850 p-4">
          <h2 className="text-sm font-semibold text-white">A/B tests, quick view (20 Nov to 3 Dec)</h2>
          <div className="mt-2 space-y-1 text-sm text-slate-300">
            {abLines.map((l) => (
              <p key={l}>{l}</p>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            DexCompare and MTG Compare, inside the quick view only, 50/50, from Web Analytics (refreshed every three hours). Every figure is a share of the visits that opened a quick view; A is the site as it was. A test is won only at p under 0.05 on its first measure once the last day has passed.
          </p>
        </section>
      )}
    </div>
  );
}
