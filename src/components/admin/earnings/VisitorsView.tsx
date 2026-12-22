import { loadAnalytics } from "@/lib/analytics/vercel";
import type { RangeKey } from "@/lib/earnings/core";
import { VISIT_METRICS, compareVisits, visitsBoard } from "@/lib/earnings/traffic";
import { VisitorsBoard } from "./VisitorsBoard";
import { Card, Fold } from "./ui";

// Every site's visitors, page views and buy clicks (/admin/earnings?view=visitors), on /admin/analytics until 2026-12-22.
// Drawn from the stored copy with its time; only Refresh asks Vercel, inside the shared hourly budget (analytics/vercel.ts).

export async function VisitorsView({ range, fresh }: { range: RangeKey; fresh: boolean }) {
  const data = await loadAnalytics(fresh);
  const readDay = data.fetchedAt.slice(0, 10);
  const quiet = data.projects.filter((p) => p.status !== "ok");
  const held = data.detail && /wait|budget|30 minutes|429/i.test(data.detail) ? data.detail.replace(/^Vercel Web Analytics API, read with \S+\. ?/, "") : null;
  if (data.status !== "ok" || !data.sites.length)
    return (
      <Card title={data.status === "error" ? "Vercel did not answer" : data.status === "ok" ? "No visits read yet" : "Not connected yet"}>
        <p className="mt-1 break-words text-sm text-slate-400">{data.status === "ok" ? "The next refresh reads them." : data.detail}</p>
      </Card>
    );
  return (
    <>
      <VisitorsBoard
        board={visitsBoard(data.sites, VISIT_METRICS, data.today, readDay)}
        compared={{ "7d": compareVisits(data.sites, "7d", readDay), "30d": compareVisits(data.sites, "30d", readDay) }}
        siteLabels={Object.fromEntries(data.sites.map((s) => [s.key, s.label]))}
        range={range}
      />
      {quiet.length > 0 && (
        <Fold title={`Projects with no visits (${quiet.length} of ${data.projects.length})`}>
          <ul className="space-y-1 break-words text-xs text-slate-400">
            {quiet.map((p) => (
              <li key={p.project} className={p.status === "error" ? "text-rose-400" : undefined}>
                {p.project}: {p.detail}
              </li>
            ))}
          </ul>
        </Fold>
      )}
      <p className="mt-3 text-xs text-slate-500">
        Vercel Web Analytics, read {new Date(data.fetchedAt).toLocaleString("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} Sydney. {held}
      </p>
    </>
  );
}
