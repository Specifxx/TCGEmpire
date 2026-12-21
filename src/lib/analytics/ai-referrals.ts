import { credentials, get, listProjects, pool } from "@/lib/analytics/vercel";
import { rethrowPaused } from "@/lib/analytics/vercel-budget";
import { REFERRER_NAMES, auditRows, topPages } from "@/lib/analytics/traffic-audit";
export { topPages };
import { aiSourceOf } from "@/lib/ai-referral";
import { SITES, siteForProject } from "@/lib/earnings/sites";
import { scrubSecrets } from "@/lib/earnings/sources";

// AI ANSWER ENGINES AS A TRAFFIC SOURCE (owner, 2026-12-13: "get our prices cited in AI answers"). Vercel Web Analytics already
// groups every site's visitors by referrer host; this reads that grouping for this week and the week before, keeps the hosts an
// assistant sends (chatgpt.com, perplexity.ai, gemini.google.com, claude.ai, Copilot, Meta AI, *.chatgpt.site…, the same
// classifier as the ai_referral event, lib/ai-referral.ts) and gives the Monday report one line per site. Aggregate counts only.
// The 13 Dec baseline (7 days): ChatGPT sent Dex 184, Scent 115, MTG 58, TCG Prices 51, Compare Empire 36, OP 29, Rift 21.

export interface AiSiteWeek {
  key: string;
  label: string;
  /** Visitors from AI assistants this week and the week before, and this week's split by assistant. */
  now: number;
  prev: number;
  by: Record<string, number>;
  /** This week's AI landing pages (the ai_referral event's `page`), path → sessions, busiest first; empty where the site
   *  sends no such event. Public URLs only. */
  pages?: Record<string, number>;
}

export interface AiReferrals {
  status: "ok" | "not-configured" | "error";
  detail?: string;
  sites: AiSiteWeek[];
}

/** Referrer host → visitors, as assistant → visitors (hosts no assistant matches are dropped). Pure. */
export function aiVisitors(rows: Record<string, [number, number]>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [host, [visitors]] of Object.entries(rows)) {
    const src = aiSourceOf(/^https?:\/\//.test(host) ? host : `https://${host}/`, null);
    if (src) out[src] = (out[src] ?? 0) + visitors;
  }
  return out;
}

const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);

/** The report's lines, busiest site first; sites with no AI visitors in either week are left out. Pure. */
export function aiReferralLines(sites: readonly AiSiteWeek[]): string[] {
  const rows = sites.filter((s) => s.now || s.prev).sort((a, b) => b.now - a.now || b.prev - a.prev);
  if (!rows.length) return [];
  const total = rows.reduce((a, s) => a + s.now, 0);
  const totalPrev = rows.reduce((a, s) => a + s.prev, 0);
  const delta = (n: number, p: number) => (p ? `${n >= p ? "+" : ""}${Math.round(((n - p) / p) * 100)}%` : n ? "new" : "0");
  return [
    `All sites: ${total} visitors from AI assistants this week (${delta(total, totalPrev)} on ${totalPrev})`,
    ...rows.map((s) => {
      const split = Object.entries(s.by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(", ");
      const pages = Object.entries(s.pages ?? {}).map(([k, v]) => `${k} ${v}`).join(", ");
      return `${s.label}: ${s.now} (${delta(s.now, s.prev)} on ${s.prev})${split ? ` · ${split}` : ""}${pages ? ` · lands on ${pages}` : ""}`;
    }),
  ];
}

const day = (offset: number, now = Date.now()) => new Date(now + offset * 86400_000).toISOString().slice(0, 10);

export async function loadAiReferrals(now = Date.now()): Promise<AiReferrals> {
  const cred = credentials();
  if (!cred) return { status: "not-configured", sites: [] };
  try {
    const projects = (await listProjects(cred.token, cred.team)).filter((p) => !/riftboundstocks/i.test(p.name));
    const windows = [
      { key: "now" as const, since: day(-7, now), until: day(-1, now) },
      { key: "prev" as const, since: day(-14, now), until: day(-8, now) },
    ];
    const per = await pool(projects, 4, async (p) => {
      const out = { site: siteForProject(p.name), now: {} as Record<string, number>, prev: {} as Record<string, number>, pages: {} as Record<string, number> };
      for (const w of windows) {
        // The referrer dimension's name is undocumented (traffic-audit.ts): try each until one answers.
        for (const name of REFERRER_NAMES) {
          const json = await get("/v1/query/web-analytics/visits/aggregate", { teamId: cred.team, projectId: p.id, since: w.since, until: w.until, by: name, limit: "100" }, cred.token).catch((e) => (rethrowPaused(e), null));
          if (!json) continue;
          out[w.key] = aiVisitors(auditRows({ data: ((json as { data?: Record<string, unknown>[] }).data ?? []).map((r) => ({ ...r, referrer: r[name] })) }, "referrer"));
          break;
        }
      }
      // Where they land: the ai_referral event's page (components/AiReferralTracker.tsx), this week only.
      const ev = await get("/v1/query/web-analytics/events/aggregate", { teamId: cred.team, projectId: p.id, since: windows[0].since, until: windows[0].until, by: "eventData/page", limit: "100", filter: "eventName eq 'ai_referral'" }, cred.token).catch((e) => (rethrowPaused(e), null));
      out.pages = topPages(ev, 20);
      return out;
    });
    const bySite = new Map<string, AiSiteWeek>();
    for (const r of per) {
      const s = bySite.get(r.site) ?? { key: r.site, label: SITES.find((x) => x.key === r.site)?.label ?? r.site, now: 0, prev: 0, by: {} };
      s.now += sum(r.now);
      s.prev += sum(r.prev);
      for (const [k, v] of Object.entries(r.now)) s.by[k] = (s.by[k] ?? 0) + v;
      const merged = { ...(s.pages ?? {}) };
      for (const [k, v] of Object.entries(r.pages)) merged[k] = (merged[k] ?? 0) + v;
      s.pages = Object.fromEntries(Object.entries(merged).sort((a, b) => b[1] - a[1]).slice(0, 5));
      bySite.set(r.site, s);
    }
    return { status: "ok", sites: [...bySite.values()] };
  } catch (e) {
    return { status: "error", detail: e instanceof Error ? scrubSecrets(e.message).slice(0, 200) : "Request failed", sites: [] };
  }
}
