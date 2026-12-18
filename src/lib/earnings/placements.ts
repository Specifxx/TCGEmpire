import { credentials, get, listProjects } from "@/lib/analytics/vercel";
import { scrubSecrets } from "./sources";
import { siteForProject } from "./sites";
import { readStored, writeStored } from "./stored";
import { valueCounts } from "./search-test";

// THE PLACEMENT TABLE (owner, 2026-12-18, boxes and cases plan W1 and section 10; owner 3 Dec: "remove ads with no clicks"). Every
// ad placement on every card site now sends a sampled impression (`ad_seen` {k: placement, w: 5}, lib/ad-seen.ts: 1 page view in 5
// sends, so views are counted ×5) and every buy click carries its placement (`buy_click` {placement}) and sealed tier
// (`buy_click` {sealed_tier}). The earnings refresh asks Vercel's public Web Analytics API for the last 14 days of both per site,
// keeps one copy, and /admin/earnings and the Monday email print views, clicks and click rate per placement, with the case/box/
// bundle split of buy clicks. A placement with 14 full days of views and fewer clicks a week than ZERO_RULE is flagged red: the
// boxes and cases thread's scheduled reads remove it by its own switch (the owner is not asked).
export const PLACEMENTS_KEY = "placements";
export const WINDOW_DAYS = 14;
export const SEEN_WEIGHT = 5;
/** Sites the table asks about (earnings site keys). A site that sends nothing shows nothing. */
export const PLACEMENT_SITES = ["rc", "dex", "mtg", "tcgprices", "oc", "cyberpunk", "lorcana", "gundam", "ygo", "ce", "ky", "sc", "cc", "brick", "trd", "rtb", "wgc"] as const;
const FLAGSHIPS = new Set(["rc", "dex", "mtg", "tcgprices"]);
/** Clicks a week under which a placement with a full window is flagged: flagships 20, the rest 5 (plan section 10). */
export const zeroRule = (site: string) => (FLAGSHIPS.has(site) ? 20 : 5);

export interface PlacementsData {
  status: "ok" | "not-configured" | "error";
  detail?: string;
  fetchedAt: number;
  since: string;
  until: string;
  /** site → placement → sampled views (already ×SEEN_WEIGHT). */
  views: Record<string, Record<string, number>>;
  /** site → placement → buy clicks. */
  clicks: Record<string, Record<string, number>>;
  /** site → sealed tier → buy clicks. */
  tiers: Record<string, Record<string, number>>;
}

export interface PlacementRow {
  site: string;
  placement: string;
  views: number;
  clicks: number;
  /** clicks / views, null without views. */
  rate: number | null;
  perWeek: number;
  red: boolean;
}

/** Views first seen on this day or earlier make a full window (the impressions started 18 Dec 2026). */
export const IMPRESSIONS_FROM = "2026-12-18";
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** One row per (site, placement) with views or clicks, most viewed first. Pure. */
export function placementRows(d: PlacementsData | null, today: string): PlacementRow[] {
  if (!d || d.status !== "ok") return [];
  const full = addDays(IMPRESSIONS_FROM, WINDOW_DAYS) <= today;
  const rows: PlacementRow[] = [];
  for (const site of new Set([...Object.keys(d.views), ...Object.keys(d.clicks)])) {
    const v = d.views[site] ?? {};
    const c = d.clicks[site] ?? {};
    for (const placement of new Set([...Object.keys(v), ...Object.keys(c)])) {
      if (!placement) continue;
      const views = v[placement] ?? 0;
      const clicks = c[placement] ?? 0;
      const perWeek = (clicks * 7) / WINDOW_DAYS;
      rows.push({ site, placement, views, clicks, rate: views > 0 ? clicks / views : null, perWeek, red: full && views > 0 && perWeek < zeroRule(site) });
    }
  }
  return rows.sort((a, b) => b.views - a.views || b.clicks - a.clicks || a.site.localeCompare(b.site) || a.placement.localeCompare(b.placement));
}

const pc = (r: number | null) => (r == null ? "n/a" : `${(r * 100).toFixed(2)}%`);
const n = (v: number) => Math.round(v).toLocaleString("en-US");

/** The Monday email's and Empire HQ's lines. Pure. */
export function placementLines(d: PlacementsData | null, today: string, max = 30): string[] {
  const rows = placementRows(d, today);
  if (!rows.length) return [];
  const out = [`Last ${WINDOW_DAYS} days (${d!.since} to ${d!.until}). Views are sampled 1 in ${SEEN_WEIGHT} and multiplied back.`];
  for (const r of rows.slice(0, max)) out.push(`${r.red ? "RED " : ""}${r.site} · ${r.placement}: ${n(r.views)} views, ${n(r.clicks)} buy clicks (${pc(r.rate)}), ${r.perWeek.toFixed(1)}/wk`);
  const reds = rows.filter((r) => r.red);
  if (reds.length) out.push(`  ${reds.length} placement(s) under the remove rule (flagships 20 clicks/wk, others 5): the boxes and cases thread removes them at its next read.`);
  for (const [site, t] of Object.entries(d!.tiers)) {
    const sum = Object.values(t).reduce((a, b) => a + b, 0);
    if (!sum) continue;
    out.push(`  ${site} buy clicks by tier: ${["case", "box", "bundle", "other", "single"].filter((k) => t[k]).map((k) => `${k} ${n(t[k])}`).join(", ")}`);
  }
  return out;
}

const todayUtc = () => new Date().toISOString().slice(0, 10);

/** Ask Vercel for each site's impressions, buy clicks by placement and by tier over the window. */
export async function refreshPlacements(today: string = todayUtc()): Promise<PlacementsData> {
  const since = addDays(today, -WINDOW_DAYS);
  const base: PlacementsData = { status: "ok", fetchedAt: Date.now(), since, until: today, views: {}, clicks: {}, tiers: {} };
  const cred = credentials();
  if (!cred) return { ...base, status: "not-configured", detail: "VERCEL_ANALYTICS_TOKEN or VERCEL_BILLING_TOKEN and VERCEL_TEAM_ID are not set." };
  try {
    const want = new Set<string>(PLACEMENT_SITES);
    const projects = (await listProjects(cred.token, cred.team)).map((p) => ({ ...p, site: siteForProject(p.name) })).filter((p) => want.has(p.site));
    const ask = (projectId: string, event: string, by: string) =>
      get("/v1/query/web-analytics/events/aggregate", { teamId: cred.team, projectId, since, until: today, by, limit: "100", filter: `eventName eq '${event}'` }, cred.token).then(valueCounts);
    await Promise.all(
      projects.map(async (p) => {
        const [seen, byPlace, byTier] = await Promise.all([ask(p.id, "ad_seen", "eventData/k"), ask(p.id, "buy_click", "eventData/placement"), ask(p.id, "buy_click", "eventData/sealed_tier")]);
        const add = (into: Record<string, Record<string, number>>, m: Map<string, number>, w: number) => {
          const row = (into[p.site] ??= {});
          for (const [k, v] of m) if (k) row[k] = (row[k] ?? 0) + v * w;
        };
        add(base.views, seen, SEEN_WEIGHT);
        add(base.clicks, byPlace, 1);
        add(base.tiers, byTier, 1);
      }),
    );
    return base;
  } catch (e) {
    return { ...base, status: "error", detail: e instanceof Error ? scrubSecrets(e.message).slice(0, 200) : "Request failed" };
  }
}

/** Refresh at most once in 20 hours; a failed refresh never replaces a good copy. */
export async function storePlacements(): Promise<{ status: PlacementsData["status"] | "idle" }> {
  const old = await loadPlacements();
  if (old && old.status === "ok" && Date.now() - old.fetchedAt < 20 * 3600_000) return { status: "idle" };
  const fresh = await refreshPlacements();
  if (fresh.status === "ok") await writeStored(PLACEMENTS_KEY, fresh);
  return { status: fresh.status };
}

export async function loadPlacements(): Promise<PlacementsData | null> {
  return (await readStored<PlacementsData>([PLACEMENTS_KEY])).get(PLACEMENTS_KEY) ?? null;
}
