/**
 * CORE UPDATE WATCH: the judgment, pure (scripts/core-update-watch.ts fetches, this decides).
 *
 * A Google core update shows first as a step in a site's daily impressions. The watch holds a
 * FROZEN baseline (the settled days before the update) and compares the newest settled days
 * with it, so a slow slide cannot move its own yardstick. docs/core-update-playbook.md says
 * what to do, and what not to do, when a site turns red.
 */
export type Day = { date: string; clicks: number; impressions: number; position: number };
export type State = "red" | "watch" | "ok" | "up" | "quiet" | "no-data";
export type Verdict = {
  state: State;
  baseImpr: number; // median impressions a day in the baseline
  baseClicks: number; // median clicks a day in the baseline
  basePos: number; // impression-weighted position in the baseline
  nowImpr: number; // mean impressions a day over the newest settled days
  nowClicks: number;
  nowPos: number;
  ratio: number; // nowImpr / baseImpr
  why: string;
};

/** Baseline: the two settled weeks after the November 2026 update finished its damage and before December's began. */
export const BASELINE = { start: "2026-11-21", end: "2026-12-04" };
/** A site under this many impressions a day has nothing left to lose: it is reported, never alerted. */
export const QUIET_BELOW = 30;
/** Red: EVERY one of the newest settled days is under this share of the baseline median. */
export const RED_SHARE = 0.6;
/** Watch (amber, never fails the run): the mean of those days is under this share. */
export const WATCH_SHARE = 0.8;
export const UP_SHARE = 1.3;
/** Search Console's last two days are provisional, so the newest SETTLED day is three days back. */
export const SETTLE_DAYS = 3;
export const RECENT_DAYS = 3;

export const median = (xs: number[]): number => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const weightedPos = (days: Day[]): number => {
  const impr = days.reduce((a, d) => a + d.impressions, 0);
  return impr ? days.reduce((a, d) => a + d.position * d.impressions, 0) / impr : 0;
};
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Every calendar day from start to end, with zeros for days Search Console left out (a day with no impression has no row). */
export function fill(days: Day[], start: string, end: string): Day[] {
  const by = new Map(days.map((d) => [d.date, d]));
  const out: Day[] = [];
  for (let t = Date.parse(`${start}T00:00:00Z`); t <= Date.parse(`${end}T00:00:00Z`); t += 86_400_000) {
    const date = ymd(t);
    out.push(by.get(date) ?? { date, clicks: 0, impressions: 0, position: 0 });
  }
  return out;
}

/** The newest settled window: RECENT_DAYS days ending SETTLE_DAYS before `now`. */
export function recentWindow(now: number): { start: string; end: string } {
  const end = now - SETTLE_DAYS * 86_400_000;
  return { start: ymd(end - (RECENT_DAYS - 1) * 86_400_000), end: ymd(end) };
}

export function judge(days: Day[], now: number, baseline = BASELINE): Verdict {
  const base = fill(days.filter((d) => d.date >= baseline.start && d.date <= baseline.end), baseline.start, baseline.end);
  const win = recentWindow(now);
  const recent = fill(days.filter((d) => d.date >= win.start && d.date <= win.end), win.start, win.end);
  const baseImpr = median(base.map((d) => d.impressions));
  const baseClicks = median(base.map((d) => d.clicks));
  const nowImpr = recent.reduce((a, d) => a + d.impressions, 0) / recent.length;
  const nowClicks = recent.reduce((a, d) => a + d.clicks, 0) / recent.length;
  const v = { baseImpr, baseClicks, basePos: weightedPos(base), nowImpr, nowClicks, nowPos: weightedPos(recent), ratio: baseImpr ? nowImpr / baseImpr : 0 };
  if (!days.length) return { ...v, state: "no-data", why: "Search Console returned no days" };
  // The baseline must not overlap the days it is judged against (the first days after it is set).
  if (win.start <= baseline.end) return { ...v, state: "ok", why: "the newest settled days are still inside the baseline" };
  if (baseImpr < QUIET_BELOW) {
    const back = nowImpr >= QUIET_BELOW && nowImpr >= baseImpr * 3;
    return { ...v, state: back ? "up" : "quiet", why: back ? "impressions are back above the quiet line: a recovery, read it" : `under ${QUIET_BELOW} impressions a day before the update: nothing to lose, watch for a recovery` };
  }
  if (recent.every((d) => d.impressions < baseImpr * RED_SHARE)) {
    return { ...v, state: "red", why: `each of the last ${RECENT_DAYS} settled days is under ${RED_SHARE * 100}% of the baseline` };
  }
  if (baseClicks >= 10 && recent.every((d) => d.clicks < baseClicks * 0.5)) {
    return { ...v, state: "red", why: `clicks are under half of the baseline on each of the last ${RECENT_DAYS} settled days` };
  }
  if (v.ratio < WATCH_SHARE) return { ...v, state: "watch", why: `mean of the last ${RECENT_DAYS} settled days is under ${WATCH_SHARE * 100}% of the baseline` };
  if (v.ratio > UP_SHARE) return { ...v, state: "up", why: "above the baseline" };
  return { ...v, state: "ok", why: "inside the normal range" };
}

/** One property per site: the domain property wins over a URL-prefix twin of the same host. */
export function dedupeProperties(urls: string[]): string[] {
  const host = (u: string) => u.replace(/^sc-domain:/, "").replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
  const out = new Map<string, string>();
  for (const u of [...urls].sort()) {
    const h = host(u);
    const have = out.get(h);
    if (!have || (u.startsWith("sc-domain:") && !have.startsWith("sc-domain:"))) out.set(h, u);
  }
  return [...out.values()].sort();
}

/** `YYYY-MM-DD..YYYY-MM-DD`, or the built-in baseline when the variable is empty or malformed. */
export function parseBaseline(v: string | undefined): { start: string; end: string } {
  const m = /^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/.exec((v ?? "").trim());
  return m && m[1] < m[2] ? { start: m[1], end: m[2] } : BASELINE;
}

/** Reds keep the run green until this day (set once a drop is confirmed and being handled). */
export function muted(v: string | undefined, now: number): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test((v ?? "").trim()) && ymd(now) <= (v as string).trim();
}
