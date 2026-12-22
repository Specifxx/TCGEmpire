import { AmazonUploadForm } from "@/components/admin/AmazonUploadForm";
import { CostEntriesForm } from "@/components/admin/CostEntriesForm";
import { ManualEarningsForm } from "@/components/admin/ManualEarningsForm";
import { prisma } from "@/lib/db";
import { amazonChromePrompt } from "@/lib/earnings/amazon";
import { amazonStoreCoverage } from "@/lib/earnings/amazon-coverage";
import { SOURCE_LABELS, totalFor } from "@/lib/earnings/core";
import { PORTAL_TAG, portalView } from "@/lib/earnings/fetchtcg-portal";
import { TARGETS_KEY, TARGET_CURRENCY, type EarningsTarget } from "@/lib/earnings/overview";
import { readStored } from "@/lib/earnings/stored";
import { formatMoney } from "@/lib/format";
import { TargetsForm } from "./TargetsForm";
import { Fold, exactMoney, shortDay, type EarningsCtx } from "./ui";

// Connections and everything typed in (/admin/earnings?view=setup). The daily Amazon read in Chrome finds the "Amazon
// figures" box here, so that section stays open (/mnt/project-files/amazon/auto-earnings/runbook.md).

const ENTRY = { id: true, source: true, day: true, amountCents: true, currency: true, note: true } as const;

export async function SetupView({ ctx }: { ctx: EarningsCtx }) {
  const { sources, live, costs, today, display } = ctx;
  const money = exactMoney(display);
  const [manual, fetchManual, impactBonusManual, portalRows, amazonCoverage, targets] = await Promise.all([
    prisma.manualEarning.findMany({ where: { source: "mediavine" }, orderBy: { day: "desc" }, take: 50, select: ENTRY }).catch(() => []),
    prisma.manualEarning.findMany({ where: { source: "fetchtcg", OR: [{ tag: null }, { tag: { not: PORTAL_TAG } }] }, orderBy: { day: "desc" }, take: 50, select: ENTRY }).catch(() => []),
    prisma.manualEarning.findMany({ where: { source: "impactbonus" }, orderBy: { day: "desc" }, take: 50, select: ENTRY }).catch(() => []),
    // The newest read of Fetch's portal (lib/earnings/fetchtcg-portal.ts).
    prisma.manualEarning.findMany({ where: { source: "fetchtcg", tag: PORTAL_TAG }, orderBy: { day: "desc" }, take: 1, select: { day: true, amountCents: true, units: true, currency: true, note: true } }).catch(() => []),
    amazonStoreCoverage(),
    readStored<EarningsTarget[]>([TARGETS_KEY]).then((m) => m.get(TARGETS_KEY) ?? []),
  ]);
  const fetchPortal = portalView(portalRows);
  const entries = costs.flatMap((c) => (c.entry ? [c.entry] : []));
  const connectionList = [...sources.map((s) => s.status), ...costs.filter((c) => !c.entry).map((c) => c.status)];
  const connectionsOk = connectionList.filter((st) => st === "ok").length;
  const connectionsDown = connectionList.filter((st) => st === "error").length;
  // The store furthest behind, which is what an open box is for.
  const amazonTo = amazonCoverage.flatMap((a) => (a.to ? [a.to] : [])).sort()[0];

  return (
    <>
      <Fold title="Connections" aside={`${connectionsOk} of ${connectionList.length} ok${connectionsDown ? `, ${connectionsDown} failing` : ""}`} open={connectionsDown > 0}>
                <ul className="divide-y divide-ink-800">
          {sources.map((s) => (
            <li key={s.key} className="py-2 text-sm">
              <span className="font-semibold text-white">{SOURCE_LABELS[s.key]}</span>
              {" "}
              <span className={s.status === "ok" ? "text-up" : s.status === "error" ? "text-rose-400" : "text-slate-400"}>
                {s.status === "ok" ? "Connected" : s.status === "error" ? "Error" : "Not connected"}
                {s.detail ? <span className="mt-0.5 block break-words text-xs text-slate-400">{s.detail}</span> : null}
              </span>
            </li>
          ))}
          {costs
            .filter((c) => !c.entry)
            .map((c) => (
              <li key={c.key} className="py-2 text-sm">
                <span className="font-semibold text-white">{c.label} (cost)</span>
                {" "}
                <span className={c.status === "ok" ? "text-up" : c.status === "error" ? "text-rose-400" : "text-slate-400"}>
                  {c.status === "ok" ? "Connected" : c.status === "error" ? "Error" : "Not connected"}
                  {c.detail ? <span className="mt-0.5 block break-words text-xs text-slate-400">{c.detail}</span> : null}
                </span>
              </li>
            ))}
        </ul>
      </Fold>

      <Fold title="Amazon Associates figures" aside={amazonTo ? `to ${shortDay(amazonTo)}` : undefined} id="amazon" open data-amazon-upload="">
                <p className="mt-1 text-sm text-slate-400">
          Amazon gives accounts our size no reporting API, so Claude in Chrome reads each store&apos;s Reports page and types the figures in here. Whenever you like, copy the Chrome prompt below (it already carries each store&apos;s dates, from the day after the last figures to today) and run it. Each save replaces that store&apos;s days in its range, so overlap never double counts; per-tracking-ID totals are spread over the days in proportion to the days&apos; totals.
        </p>
        <AmazonUploadForm stores={amazonCoverage} prompt={amazonChromePrompt(amazonCoverage, today)} adminKey={ctx.adminKey} />
      </Fold>

      <Fold title="Checkpoints" id="targets" aside={targets.length ? `${targets.length} set` : "none set"} data-earnings-targets="">
        <p className="text-sm text-slate-400">
          One a line: the day, then what the 30 days ending on it should earn, in {TARGET_CURRENCY}. Saving replaces the list. Kept in the private database, never in the public code.
        </p>
        <TargetsForm initial={targets.map((t) => `${t.day} ${t.cents / 100}`).join("\n")} adminKey={ctx.adminKey} />
      </Fold>

      <Fold title="Costs" id="costs" aside={`${entries.length} entries`}>
        <p className="text-sm text-slate-400">
          One-off costs (ads, a domain) and repeating ones (Vercel Premium, your Claude plan). Changed plan? Stop the old entry and add the new one, so past months keep the old price.
        </p>
        <CostEntriesForm entries={entries} adminKey={ctx.adminKey} today={today} />
      </Fold>

      <Fold title="TCGplayer bonuses (Impact)" data-impact-bonuses="">
                <p className="mt-2 text-sm text-slate-200" data-impact-bonus-status>
          {(() => {
            const tcg = live.find((s) => s.key === "tcgplayer");
            const rows = (tcg?.checks ?? []).filter((c) => /bonus/i.test(c.label));
            const sum = rows.reduce((n, c) => n + totalFor(c.days, "all", today, display).cents, 0);
            return <>Counted so far, all time: <strong>{money(sum)}</strong>{rows.map((c) => ` · ${c.label}`).join("")}</>;
          })()}
        </p>
        <p className="mt-1 text-sm text-slate-400">
          Impact pays TCGplayer&apos;s tier bonus as an &quot;Other Earning&quot;, not as a sale. Each refresh reads it from Impact&apos;s Other Earnings report, dated to the last day of the month it rewards, and counts it inside TCGplayer. Nothing needs typing. Use this box only if that report stops answering: a month the report already shows is never counted twice.
        </p>
        <ManualEarningsForm source="impactbonus" label="Impact bonus" defaultCurrency="USD" entries={impactBonusManual} adminKey={ctx.adminKey} />
      </Fold>

      <Fold title="Mediavine (entered by hand)">
        <p className="text-sm text-slate-400">Mediavine has no reporting API. Copy each day&apos;s (or month&apos;s) earnings from the Mediavine dashboard here and they join the totals.</p>
        <ManualEarningsForm entries={manual} adminKey={ctx.adminKey} />
      </Fold>

      <Fold title="Fetch TCG referrals" data-fetchtcg-earnings="">
                {fetchPortal ? (
          <p className="mt-2 text-sm text-slate-200" data-fetchtcg-portal>
            <strong>{fetchPortal.referrals} referrals</strong> · {fetchPortal.earnedCents == null ? "–" : formatMoney(fetchPortal.earnedCents, fetchPortal.currency)} earned ·{" "}
            {formatMoney(fetchPortal.unpaidCents, fetchPortal.currency)} not paid yet{" "}
            <span className="text-xs text-slate-500">(portal read {fetchPortal.readDay})</span>
          </p>
        ) : null}
        <p className="mt-1 text-sm text-slate-400">
          Code BCOMPARE, on every site&apos;s Fetch row in Australia: 50% of Fetch&apos;s fees on each new customer for 6 months. Fetch has no reporting API, so a daily scheduled read of fetchtcg.com/affiliates/portal books each day&apos;s growth in its total here, and it joins the totals. Fetch pays by the 15th of the next month, on request. An entry typed below also counts, and is never counted twice. Clicks per site are the buy clicks with retailer &quot;fetchtcg&quot;.
        </p>
        <ManualEarningsForm source="fetchtcg" label="Fetch TCG" defaultCurrency="AUD" entries={fetchManual} adminKey={ctx.adminKey} />
      </Fold>
    </>
  );
}
