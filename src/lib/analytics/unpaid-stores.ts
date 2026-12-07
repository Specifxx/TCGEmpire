import { credentials, get, listProjects, pool } from "./vercel";
import { AWIN_FALLBACK, NETWORK_KEYS, classifyClickValue, loadAwinTerms } from "./click-networks";
import { siteForProject } from "@/lib/earnings/sites";
import { scrubSecrets } from "@/lib/earnings/sources";
import { addDays, dayIn } from "@/lib/earnings/core";

// UNPAID STORE BOARD (2026-12-07, Fable growth review: ~4,700 buy clicks a week on
// six sites went to stores that pay us nothing). For each site, the ten stores its
// buy clicks went to most, over the last 7 and 30 days, from Vercel Web Analytics
// `buy_click` events grouped by each property a site family names its store under
// (the same keys lib/analytics/click-networks.ts reads). A value that names a paying
// network (TCGplayer, eBay, Amazon, a joined Awin store) is left out: those are on
// the "to who pays" column already. Per store the LARGEST count across keys is kept,
// never a sum, because one click can carry a store name under several keys. Counts
// only; no price, no store is ranked by commission.
//
// Vercel's aggregate API is capped at 400 calls an hour for the team. The 7-day
// window's answers are the network loader's own (click-networks.ts, `unpaidByProject`),
// so this loader makes only the 30-day window's calls: 7 a project, once a week.

export const UNPAID_TOP = 10;

export interface StoreCount {
  store: string;
  clicks: number;
}

export interface UnpaidSite {
  site: string;
  /** Buy clicks to unpaid stores in the window, the named ones and every other. */
  total7: number;
  total30: number;
  top7: StoreCount[];
  top30: StoreCount[];
}

export interface UnpaidStores {
  status: "ok" | "not-configured" | "error";
  detail?: string;
  sites: Map<string, UnpaidSite>;
}

/** The unpaid store values of one `by=eventData/<key>` answer, as name → count. Pure. */
export function unpaidCountsOf(json: unknown, awin: readonly string[]): Map<string, number> {
  const out = new Map<string, number>();
  const rows = (json as { data?: Record<string, unknown>[] } | null)?.data;
  if (!Array.isArray(rows)) return out;
  for (const r of rows) {
    const value = Object.entries(r).find(([k]) => k.toLowerCase().startsWith("eventdata"))?.[1];
    if (typeof value !== "string") continue;
    const name = value.trim();
    if (!name || name.length > 80) continue;
    if (classifyClickValue(name, awin)) continue; // a paying network or Awin store: not unpaid
    const n = Number(r.count) || 0;
    if (n > 0) out.set(name, (out.get(name) ?? 0) + n);
  }
  return out;
}

/** Per store, the largest count any one key gave (never a sum across keys). Pure. */
export function bestPerStore(perKey: readonly Map<string, number>[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of perKey) for (const [name, n] of m) out.set(name, Math.max(out.get(name) ?? 0, n));
  return out;
}

/** The top stores by clicks, biggest first, and the window's total buy clicks to unpaid stores. Pure. */
export function topStores(counts: Map<string, number>, n = UNPAID_TOP): { top: StoreCount[]; total: number } {
  const all = [...counts].map(([store, clicks]) => ({ store, clicks })).sort((a, b) => b.clicks - a.clicks || a.store.localeCompare(b.store));
  return { top: all.slice(0, n), total: all.reduce((s, r) => s + r.clicks, 0) };
}

/** Fold per-project store counts into per-site boards (a store's counts sum across a site's projects). Pure. */
export function foldUnpaid(
  rows: readonly { project: string; d7: Map<string, number>; d30: Map<string, number> }[],
  siteOf: (p: string) => string = siteForProject,
): Map<string, UnpaidSite> {
  const sum = (into: Map<string, number>, from: Map<string, number>) => {
    for (const [k, v] of from) into.set(k, (into.get(k) ?? 0) + v);
  };
  const acc = new Map<string, { d7: Map<string, number>; d30: Map<string, number> }>();
  for (const r of rows) {
    const key = siteOf(r.project);
    const a = acc.get(key) ?? { d7: new Map(), d30: new Map() };
    sum(a.d7, r.d7);
    sum(a.d30, r.d30);
    acc.set(key, a);
  }
  const out = new Map<string, UnpaidSite>();
  for (const [site, a] of acc) {
    const t7 = topStores(a.d7);
    const t30 = topStores(a.d30);
    out.set(site, { site, total7: t7.total, total30: t30.total, top7: t7.top, top30: t30.top });
  }
  return out;
}

/**
 * Every site's top unpaid stores. `sevenDay` is the network loader's per-project
 * 7-day answers (click-networks.ts `unpaidByProject`); only the 30-day window is read here.
 */
export async function loadUnpaidStores(sevenDay: { project: string; counts: Map<string, number> }[]): Promise<UnpaidStores> {
  const cred = credentials();
  if (!cred) return { status: "not-configured", sites: new Map() };
  try {
    const [projects, awin] = await Promise.all([listProjects(cred.token, cred.team), loadAwinTerms().catch(() => AWIN_FALLBACK)]);
    const today = dayIn(Date.now());
    const until = addDays(today, -1);
    const since30 = addDays(today, -30);
    const d7ByProject = new Map(sevenDay.map((r) => [r.project, r.counts]));
    let answered = 0;
    const rows = await pool(projects, 4, async (p) => {
      const perKey = await Promise.all(
        NETWORK_KEYS.map((key) =>
          get("/v1/query/web-analytics/events/aggregate", { teamId: cred.team, projectId: p.id, since: since30, until, by: `eventData/${key}`, limit: "100", filter: "eventName eq 'buy_click'" }, cred.token).then(
            (j) => {
              answered++;
              return unpaidCountsOf(j, awin);
            },
            () => new Map<string, number>(), // Web Analytics off, or the key never sent
          ),
        ),
      );
      return { project: p.name, d7: d7ByProject.get(p.name) ?? new Map<string, number>(), d30: bestPerStore(perKey) };
    });
    if (!answered) return { status: "error", detail: "Vercel answered no analytics request.", sites: new Map() };
    return { status: "ok", sites: foldUnpaid(rows) };
  } catch (e) {
    return { status: "error", detail: e instanceof Error ? scrubSecrets(e.message).slice(0, 200) : "Request failed", sites: new Map() };
  }
}
