// EMPIRE HQ's rows: one per site, Google clicks against the week's target, earnings
// by affiliate tag, health, and the owner's open steps. PURE (buildHqRows); the
// loader is lib/hq/load.ts. DECISIONS.md, "Empire HQ and the one Monday report".
import type { Severity } from "../ops/types";
import { addDays, toDisplay, type SourceResult } from "../earnings/core";
import type { SiteRow } from "../earnings/sites";
import { GROWTH_TARGETS } from "../admin-growth";
import { HQ_SITES, normaliseHost, siteForTag, type HqSite } from "./sites";
import type { SiteHealth } from "./status";
import type { StepView } from "./owner-steps";
import type { FetchPortalView } from "../earnings/fetchtcg-portal";

export interface Week {
  last7: number | null;
  prev7: number | null;
}

export interface HqRow {
  site: HqSite;
  clicks: Week;
  /** Week-over-week change in %, null without both weeks or from zero. */
  clicksPct: number | null;
  targetPct: number;
  /** null when a week lacks data. */
  met: boolean | null;
  /** Display cents (AUD), last 7 full days and the 7 before; null when earnings did not load. */
  earned: Week;
  /** Vercel cost, last 7 full days (null when the billing token is not set). */
  cost7: number | null;
  health: SiteHealth;
  openSteps: number;
}

export interface GscSnapshot {
  updatedAt?: string;
  sites?: Record<string, { status: string; days: { d: string; clicks: number }[] }>;
}

/**
 * Last 7 settled Search Console days against the 7 before, per host. Search
 * Console is two days behind, so the weeks end at the newest day any property
 * reported (no later than two days ago); the same days for every site.
 * Properties of one host (URL prefix and Domain) are merged by the per-day max.
 */
export function gscWeeks(j: GscSnapshot | null | undefined, today: string): { end: string | null; hosts: Map<string, Week> } {
  const perHost = new Map<string, Map<string, number>>();
  for (const [prop, s] of Object.entries(j?.sites ?? {})) {
    if (s.status !== "ok") continue;
    const host = normaliseHost(prop);
    const m = perHost.get(host) ?? new Map<string, number>();
    for (const x of s.days) m.set(x.d, Math.max(m.get(x.d) ?? 0, x.clicks));
    perHost.set(host, m);
  }
  let end: string | null = null;
  const cap = addDays(today, -2);
  for (const m of perHost.values()) for (const d of m.keys()) if (d <= cap && (!end || d > end)) end = d;
  const hosts = new Map<string, Week>();
  if (!end) return { end, hosts };
  const sum = (m: Map<string, number>, from: string, to: string) => {
    let n = 0;
    for (let d = from; d <= to; d = addDays(d, 1)) n += m.get(d) ?? 0;
    return n;
  };
  for (const [host, m] of perHost) {
    const first = [...m.keys()].sort()[0];
    const prevFrom = addDays(end, -13);
    hosts.set(host, { last7: sum(m, addDays(end, -6), end), prev7: first && first <= prevFrom ? sum(m, prevFrom, addDays(end, -7)) : null });
  }
  return { end, hosts };
}

export const pctChange = (w: Week): number | null => (w.last7 == null || w.prev7 == null || w.prev7 === 0 ? null : Math.round(((w.last7 - w.prev7) / w.prev7) * 100));

/** Earnings and cost rows (siteLedger, keyed by tag prefix) summed into HQ sites. */
export function ledgerBySite(rows: readonly SiteRow[] | null): Map<string, { earned: number; vercel: number }> {
  const out = new Map<string, { earned: number; vercel: number }>();
  for (const r of rows ?? []) {
    const site = siteForTag(r.key) ?? HQ_SITES.find((s) => s.key === r.key) ?? null;
    if (!site) continue;
    const t = out.get(site.key) ?? { earned: 0, vercel: 0 };
    t.earned += r.earned;
    t.vercel += r.vercel;
    out.set(site.key, t);
  }
  return out;
}

export function buildHqRows(input: {
  gsc: { hosts: Map<string, Week> };
  ledgerLast: readonly SiteRow[] | null;
  ledgerPrev: readonly SiteRow[] | null;
  costsConnected: boolean;
  health: readonly SiteHealth[];
  steps: readonly StepView[];
}): HqRow[] {
  const last = ledgerBySite(input.ledgerLast);
  const prev = ledgerBySite(input.ledgerPrev);
  return HQ_SITES.map((site) => {
    const clicks = input.gsc.hosts.get(site.host) ?? { last7: null, prev7: null };
    const targetPct = site.rift ? GROWTH_TARGETS.rift.pct : GROWTH_TARGETS.sisters.pct;
    const met = clicks.last7 == null || clicks.prev7 == null ? null : clicks.last7 >= clicks.prev7 * (1 + targetPct / 100);
    const health: SiteHealth = input.health.find((h) => h.key === site.key) ?? { key: site.key, severity: "unknown" as Severity, at: null, source: "probe", problems: [], summary: "Not collected yet.", link: null };
    return {
      site,
      clicks,
      clicksPct: pctChange(clicks),
      targetPct,
      met,
      earned: { last7: input.ledgerLast ? last.get(site.key)?.earned ?? 0 : null, prev7: input.ledgerPrev ? prev.get(site.key)?.earned ?? 0 : null },
      cost7: input.costsConnected && input.ledgerLast ? last.get(site.key)?.vercel ?? 0 : null,
      health,
      openSteps: input.steps.filter((s) => !s.doneAt && (s.site === site.key || (site.rift && s.site === "all"))).length,
    };
  });
}

/** The family's headline: every site's clicks against the two targets. */
export function familyTotals(rows: readonly HqRow[]): { sisters: Week; rift: Week; all: Week } {
  const add = (pick: (r: HqRow) => boolean, k: keyof Week) => {
    const xs = rows.filter(pick).map((r) => r.clicks[k]);
    return xs.some((x) => x != null) ? xs.reduce<number>((n, x) => n + (x ?? 0), 0) : null;
  };
  const w = (pick: (r: HqRow) => boolean): Week => ({ last7: add(pick, "last7"), prev7: add(pick, "prev7") });
  return { sisters: w((r) => !r.site.rift), rift: w((r) => !!r.site.rift), all: w(() => true) };
}

/** Which Amazon store each currency is (one store per currency in Associates). */
export const AMAZON_STORE: Record<string, string> = { USD: "US", AUD: "AU", CAD: "CA", GBP: "UK", EUR: "DE" };

export interface AmazonWeek {
  /** Display cents (AUD), last 7 full days and the 7 before; null when Amazon has no figures. */
  earned: Week;
  /** Last 7 days per store, in the store's own currency (minor units), biggest first. */
  stores: { store: string; currency: string; cents: number }[];
  /** The newest day any store's saved report has earnings for. */
  through: string | null;
}

/**
 * Amazon Associates for HQ (owner, 2026-12-04: "get the amazon earnings on the dashboard"). Its one shared
 * tracking ID serves every site, so it is its own row, never split into a site's Earned column: the figures
 * are only what the daily Chrome read of each store's Reports page saved on /admin/earnings, never an estimate.
 */
export function amazonWeek(sources: readonly SourceResult[] | null, last: [string, string], prev: [string, string], display = "AUD"): AmazonWeek | null {
  const amz = sources?.find((s) => s.key === "amazon");
  if (!amz || amz.status !== "ok" || amz.days.length === 0) return null;
  const sum = ([from, to]: [string, string]) => amz.days.filter((d) => d.day >= from && d.day <= to).reduce((n, d) => n + toDisplay(d.cents, d.currency, display), 0);
  const per = new Map<string, number>();
  for (const d of amz.days) if (d.day >= last[0] && d.day <= last[1]) per.set(d.currency, (per.get(d.currency) ?? 0) + d.cents);
  const stores = [...per].filter(([, c]) => c !== 0).map(([currency, cents]) => ({ store: AMAZON_STORE[currency] ?? currency, currency, cents }));
  stores.sort((a, b) => toDisplay(b.cents, b.currency, display) - toDisplay(a.cents, a.currency, display));
  const through = amz.days.filter((d) => d.cents !== 0).reduce<string | null>((m, d) => (!m || d.day > m ? d.day : m), null);
  const first = amz.days.reduce<string | null>((m, d) => (!m || d.day < m ? d.day : m), null);
  return { earned: { last7: sum(last), prev7: first && first <= prev[0] ? sum(prev) : null }, stores, through };
}

export interface FetchWeek {
  /** Display cents (AUD), last 7 full days and the 7 before (each day's growth in Fetch's portal total). */
  earned: Week;
  /** The newest portal read: referrals, earned all time and not paid yet, in Fetch's own currency. */
  portal: FetchPortalView | null;
}

/**
 * Fetch TCG referrals for HQ (owner, 2026-12-17: "I want this on our earnings dashboard"). One code (BCOMPARE)
 * serves every site, so like Amazon it is its own row, never a site's Earned. Figures are only what the daily
 * portal read saved (lib/earnings/fetchtcg-portal.ts).
 */
export function fetchtcgWeek(sources: readonly SourceResult[] | null, portal: FetchPortalView | null, last: [string, string], prev: [string, string], display = "AUD"): FetchWeek | null {
  const src = sources?.find((s) => s.key === "fetchtcg");
  const days = src?.status === "ok" ? src.days : [];
  if (!days.length && !portal) return null;
  const sum = ([from, to]: [string, string]) => days.filter((d) => d.day >= from && d.day <= to).reduce((n, d) => n + toDisplay(d.cents, d.currency, display), 0);
  return { earned: { last7: sum(last), prev7: sum(prev) }, portal };
}

/** One line for HQ and the Monday report. */
export const fetchtcgLine = (f: FetchWeek, fmt: (cents: number, currency: string) => string) =>
  f.portal
    ? `${f.portal.referrals} referrals · ${f.portal.earnedCents == null ? "–" : fmt(f.portal.earnedCents, f.portal.currency)} earned · ${fmt(f.portal.unpaidCents, f.portal.currency)} not paid yet (portal read ${f.portal.readDay})`
    : "no portal read yet";
