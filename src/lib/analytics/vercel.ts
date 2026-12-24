import { SITES, siteForProject } from "@/lib/earnings/sites";
import { scrubSecrets } from "@/lib/earnings/sources";
import { extraVercelTeams } from "@/lib/earnings/vercel-teams";
import { analyticsGate, budgetLeft, isAnalyticsPath, noteAnswer } from "./vercel-budget";
import { readStored, writeStored } from "@/lib/earnings/stored";
import { addDays, dedupeRows, joinPoints, parseTimeRows, queryWindows, type Point, type SiteSeries } from "./series";

// The admin analytics page's data (2026-11-01): every Vercel project's visits and
// buy_click events from Vercel's PUBLIC Web Analytics API
// (GET /v1/query/web-analytics/{visits,events}/aggregate, bearer token +
// teamId + projectId), never the dashboard's internal endpoint, which needs a
// browser login. DECISIONS.md, "Admin analytics page from Vercel's Web Analytics API".
//
// • Token: VERCEL_ANALYTICS_TOKEN, else the billing token the earnings dashboard
//   already uses (VERCEL_BILLING_TOKEN); both are team-scoped Vercel tokens.
//   VERCEL_TEAM_ID names the team. Server-only, Production env of `riftcompare`.
// • Projects are listed from the team (GET /v10/projects) and mapped to sites with
//   the earnings dashboard's own mapping (siteForProject), so a new site appears by
//   itself; a project with Web Analytics off is listed as such and drawn as nothing.
// • Visits and buy_click per project, by day for 90 days (two 60-day windows) and
//   by week for 12 months (three 24-week windows): the API caps a query at 62 days
//   by day and 26 weeks by week. Since 2026-12-20 kept in a stored copy
//   and refreshed a piece at a time within an hourly budget (storeAnalytics, below).

export const DAILY_DAYS = 90;
// The API's caps are 62 days by day and 26 weeks by week; these leave room for its widening to whole buckets.
const DAY_WINDOW = 60;
const WEEK_WINDOW = 168;

// RiftboundStocks is its own site with its own visitors; the earnings mapping files
// its (shared) costs under RiftCompare, but its traffic gets its own line here.
const analyticsSite = (project: string) => (/riftboundstocks/i.test(project) ? `project:${project.toLowerCase()}` : siteForProject(project));
const API = "https://api.vercel.com";

export type AnalyticsStatus = "ok" | "not-configured" | "error";

export interface ProjectNote {
  project: string;
  site: string;
  status: "ok" | "no-analytics" | "error";
  detail?: string;
}

export interface AnalyticsData {
  status: AnalyticsStatus;
  detail?: string;
  today: string;
  fetchedAt: string;
  sites: SiteSeries[];
  projects: ProjectNote[];
}

export function credentials(): { token: string; team: string; tokenVar: string } | null {
  const team = process.env.VERCEL_TEAM_ID?.trim();
  const own = process.env.VERCEL_ANALYTICS_TOKEN?.trim();
  const billing = process.env.VERCEL_BILLING_TOKEN?.trim();
  const token = own || billing;
  if (!token || !team) return null;
  return { token, team, tokenVar: own ? "VERCEL_ANALYTICS_TOKEN" : "VERCEL_BILLING_TOKEN" };
}

class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// Projects that live on an extra team (VERCEL_EXTRA_TEAMS: On Devil holds CamCompare): their id → that team and
// the token that reads it. listProjects fills it; get() swaps the team and token for a query naming such a project,
// so every reader (they all pass `teamId: cred.team`) reads Cam without a change of its own (owner, 2026-12-13:
// Cam's clicks were in no report, only its bill).
const extraProjectTeam = new Map<string, { team: string; token: string }>();

/** The token for an extra team: VERCEL_EXTRA_ANALYTICS_TOKEN, else VERCEL_EXTRA_BILLING_TOKEN, else the main one. */
export function extraToken(main: string): string {
  return process.env.VERCEL_EXTRA_ANALYTICS_TOKEN?.trim() || process.env.VERCEL_EXTRA_BILLING_TOKEN?.trim() || main;
}

/** The team and token a query should use: an extra team's when it names one of its projects. Pure, for the tests. */
export function routeQuery(q: Record<string, string>, token: string, map: ReadonlyMap<string, { team: string; token: string }> = extraProjectTeam): { q: Record<string, string>; token: string } {
  const hit = q.projectId ? map.get(q.projectId) : undefined;
  return hit ? { q: { ...q, teamId: hit.team }, token: hit.token } : { q, token };
}

/** A date-only `until` is midnight at the START of that day to Vercel, unless the rows are per day or longer: measured 24 Dec 2026,
 *  buy clicks "21 to 21 December" answered 0 and "21 to 21 December 23:59" answered 118. Every reader here means the whole last
 *  day, so a query grouped by anything else asks to the end of it, or to now when the day is not over. Pure, for the tests. */
export function wholeLastDay(path: string, q: Record<string, string>, now = Date.now()): Record<string, string> {
  if (!isAnalyticsPath(path) || !/^\d{4}-\d{2}-\d{2}$/.test(q.until ?? "") || (q.by ?? "").split(",").some((b) => /^(hour|day|week|month|year)$/.test(b))) return q;
  const end = Math.min(Date.parse(`${q.until}T23:59:59Z`), now);
  // A day still to come is left as it is asked.
  return end < Date.parse(`${q.until}T00:00:00Z`) ? q : { ...q, until: new Date(end).toISOString() };
}

export async function get(path: string, query: Record<string, string>, mainToken: string): Promise<unknown> {
  const { q, token } = routeQuery(wholeLastDay(path, query), mainToken);
  // Every Web Analytics query is counted against the shared hourly budget and refused while a 429 window is open
  // (lib/analytics/vercel-budget.ts). An extra team (On Devil) has its own token and its own limit: not counted.
  const counted = isAnalyticsPath(path) && token === mainToken;
  if (counted) await analyticsGate();
  const r = await fetch(`${API}${path}?${new URLSearchParams(q)}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const text = await r.text();
  if (counted) await noteAnswer(r.status, r.headers, text);
  if (!r.ok) throw new ApiError(r.status, `${r.status} ${scrubSecrets(text).slice(0, 160).replace(/\s+/g, " ")}`);
  return JSON.parse(text) as unknown;
}

// The project list changes when a site is added, not by the hour: held six hours per server instance (2026-12-20). The
// readers ask only for projects that map to one of our sites (riftboundstocks too); the analytics page asks for `all`,
// so a project of Bill's that is not a site (applynofurther, emailscanner…) still gets its own line there.
const PROJECTS_TTL_MS = 6 * 3600_000;
let projectsMemo: { at: number; key: string; list: { id: string; name: string }[] } | null = null;
const isOurs = (name: string) => /riftboundstocks/i.test(name) || !siteForProject(name).startsWith("project:");

export async function listProjects(token: string, team: string, opts: { all?: boolean } = {}): Promise<{ id: string; name: string }[]> {
  const key = `${team}|${token.slice(-6)}`;
  if (!projectsMemo || projectsMemo.key !== key || Date.now() - projectsMemo.at > PROJECTS_TTL_MS) {
    projectsMemo = { at: Date.now(), key, list: await listAllProjects(token, team) };
  }
  return opts.all ? projectsMemo.list : projectsMemo.list.filter((p) => isOurs(p.name));
}

async function listAllProjects(token: string, team: string): Promise<{ id: string; name: string }[]> {
  const out = await listTeamProjects(token, team);
  const seen = new Set(out.map((p) => p.id));
  for (const extra of extraVercelTeams(process.env.VERCEL_EXTRA_TEAMS)) {
    if (extra.id === team) continue;
    const t = extraToken(token);
    try {
      for (const p of await listTeamProjects(t, extra.id)) {
        // Only our sites (On Devil also holds unrelated projects): CamCompare today.
        if (seen.has(p.id) || siteForProject(p.name).startsWith("project:")) continue;
        seen.add(p.id);
        extraProjectTeam.set(p.id, { team: extra.id, token: t });
        out.push(p);
      }
    } catch (e) {
      // A token scoped to the main team gets a 403 here: the main team's projects still count.
      console.error(`[analytics] vercel team ${extra.slug} not read:`, e instanceof Error ? scrubSecrets(e.message).slice(0, 120) : e);
    }
  }
  return out;
}

async function listTeamProjects(token: string, team: string): Promise<{ id: string; name: string }[]> {
  const out: { id: string; name: string }[] = [];
  let until: string | null = null;
  for (let i = 0; i < 5; i++) {
    const q: Record<string, string> = { teamId: team, limit: "100" };
    if (until) q.until = until;
    const json = (await get("/v10/projects", q, token)) as { projects?: { id?: string; name?: string }[]; pagination?: { next?: number | null } };
    for (const p of json.projects ?? []) if (p.id && p.name) out.push({ id: p.id, name: p.name });
    const next = json.pagination?.next;
    if (!next) break;
    until = String(next);
  }
  return out;
}

/** Run `fn` over `items`, at most `n` at a time. */
export async function pool<T, R>(items: readonly T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

const label = (key: string, project: string) => SITES.find((s) => s.key === key)?.label ?? project;

// STORED AND READ A PIECE AT A TIME (2026-12-20, owner: "I can't even see any of our analytics"). The page used to read
// every project live, ten queries each (two 60-day windows and three 24-week windows, visits and buy clicks), about 340
// queries a visit with a 30-minute memo that a cold server instance never had: one visit nearly spent Vercel's hourly
// limit. Now each project's series is kept in the OpsSnapshot row `earnings:web-analytics` and the page draws that row
// with its "as of" time. A refresh (the 3-hourly earnings cron, or the page's Refresh link) re-reads only what can have
// changed: the last 60 days by day and the last 24 weeks by week (4 queries a project), the whole range once a week per
// project (10), stalest projects first, and never more than the shared budget leaves (lib/analytics/vercel-budget.ts).
// A project that has not been read yet waits for the next refresh; the page says how many.
const ANALYTICS_KEY = "web-analytics";
const STALE_MS = 6 * 3600_000; // the cron re-reads a copy older than this
const PAGE_REFRESH_MS = 30 * 60_000; // the Refresh link re-reads a copy older than this
const FULL_EVERY_MS = 7 * 86400_000;
const RESERVE = 40; // queries a refresh always leaves in the hour for everyone else

interface StoredProject {
  id: string;
  project: string;
  site: string;
  status: ProjectNote["status"];
  detail?: string;
  daily: Point[];
  weekly: Point[];
  fullAt?: number;
  readAt?: number;
}
interface StoredAnalytics {
  fetchedAt: number;
  projects: StoredProject[];
  /** Projects of the team not read yet (the budget ran out), so a page view can say so without listing the team. */
  waiting?: { id: string; name: string }[];
}

/** Keep the old points before the new rows' first bucket, then the new rows. Pure, for the tests. */
export function mergeSeries(old: readonly Point[], fresh: readonly Point[], windowStart: string): Point[] {
  if (!fresh.length) return [...old];
  const cut = fresh.reduce((m, p) => (p.t < m ? p.t : m), windowStart);
  return [...old.filter((p) => p.t < cut), ...fresh].sort((a, b) => a.t.localeCompare(b.t));
}

async function readProject(p: { id: string; name: string }, prev: StoredProject | undefined, cred: { token: string; team: string }, today: string): Promise<{ row: StoredProject; calls: number }> {
  const site = analyticsSite(p.name);
  const now = Date.now();
  const full = !prev?.fullAt || now - prev.fullAt > FULL_EVERY_MS || prev.status !== "ok";
  const dayWins = full ? queryWindows(addDays(today, -(DAILY_DAYS - 1)), today, DAY_WINDOW) : [[addDays(today, -(DAY_WINDOW - 1)), today] as [string, string]];
  const weekWins = full ? queryWindows(addDays(today, -364), today, WEEK_WINDOW) : [[addDays(today, -(WEEK_WINDOW - 1)), today] as [string, string]];
  const VISITS = "/v1/query/web-analytics/visits/aggregate";
  const EVENTS = "/v1/query/web-analytics/events/aggregate";
  const click = { filter: "eventName eq 'buy_click'" };
  let calls = 0;
  const q = (since: string, until: string, by: "day" | "week", extra: Record<string, string> = {}) => ({ teamId: cred.team, projectId: p.id, since, until, by, limit: "100", ...extra });
  const one = async (path: string, w: [string, string], by: "day" | "week", extra?: Record<string, string>) => {
    calls++;
    return parseTimeRows(await get(path, q(w[0], w[1], by, extra), cred.token));
  };
  const base = { id: p.id, project: p.name, site, readAt: now };
  try {
    // The newest daily window first and alone: a project with Web Analytics off (or a refusal) costs one query, not ten.
    const first = await one(VISITS, dayWins[dayWins.length - 1], "day");
    const settle = (ws: [string, string][], path: string, by: "day" | "week", extra?: Record<string, string>) =>
      Promise.all(ws.map((w) => one(path, w, by, extra).catch(() => null)));
    const [vdRest, vw] = await Promise.all([settle(dayWins.slice(0, -1), VISITS, "day"), settle(weekWins, VISITS, "week")]);
    const [cd, cw] = await Promise.all([settle(dayWins, EVENTS, "day", click), settle(weekWins, EVENTS, "week", click)]);
    // A window that failed this time keeps its old points (mergeSeries keeps everything when a window brings nothing).
    const daily = joinPoints(dedupeRows([first, ...vdRest.map((r) => r ?? [])].flat()), dedupeRows(cd.flatMap((r) => r ?? [])));
    const weekly = joinPoints(dedupeRows(vw.flatMap((r) => r ?? [])), dedupeRows(cw.flatMap((r) => r ?? [])));
    const merged = {
      daily: full ? daily : mergeSeries(prev!.daily, daily, dayWins[0][0]),
      weekly: full ? weekly : mergeSeries(prev!.weekly, weekly, weekWins[0][0]),
    };
    const any = [...merged.daily, ...merged.weekly].some((w) => w.visitors || w.pageviews);
    return {
      calls,
      row: { ...base, ...merged, status: any ? "ok" : "no-analytics", detail: any ? undefined : "No visits in the last 12 months (Web Analytics may be off).", fullAt: full ? now : prev!.fullAt },
    };
  } catch (e) {
    const status = e instanceof ApiError ? e.status : (e as { status?: number })?.status ?? 0;
    const off = status === 400 || status === 402 || status === 403 || status === 404;
    const detail = e instanceof Error ? scrubSecrets(e.message).slice(0, 200) : "Request failed";
    // A refusal (429, budget, network) keeps the last good series and says why it is not newer.
    if (prev && prev.status === "ok" && !off) return { calls, row: { ...prev, detail: `Last read ${new Date(prev.readAt ?? 0).toISOString().slice(0, 16)} UTC; ${detail}` } };
    return { calls, row: { ...base, daily: prev?.daily ?? [], weekly: prev?.weekly ?? [], status: off ? "no-analytics" : "error", detail, readAt: off ? now : prev?.readAt } };
  }
}

function assemble(stored: StoredAnalytics, projects: { id: string; name: string }[], today: string, tokenVar: string, note?: string): AnalyticsData {
  const byId = new Map(stored.projects.map((p) => [p.id, p]));
  const fromDay = addDays(today, -(DAILY_DAYS - 1));
  const fromWeek = addDays(today, -370);
  const notes: ProjectNote[] = [];
  const bySite = new Map<string, { projects: string[]; daily: Point[]; weekly: Point[] }>();
  for (const p of projects) {
    const r = byId.get(p.id);
    if (!r) {
      notes.push({ project: p.name, site: analyticsSite(p.name), status: "error", detail: "Not read yet: the next refresh reads it." });
      continue;
    }
    notes.push({ project: r.project, site: r.site, status: r.status, detail: r.detail });
    if (r.status !== "ok" && !r.daily.length && !r.weekly.length) continue;
    const s = bySite.get(r.site) ?? { projects: [], daily: [], weekly: [] };
    s.projects.push(r.project);
    s.daily.push(...r.daily.filter((x) => x.t >= fromDay));
    s.weekly.push(...r.weekly.filter((x) => x.t >= fromWeek));
    bySite.set(r.site, s);
  }
  const sites: SiteSeries[] = [...bySite.entries()].map(([key, s]) => ({
    key,
    label: label(key, s.projects[0]),
    projects: s.projects.sort(),
    daily: joinPoints(s.daily, s.daily.map((p) => ({ t: p.t, count: p.clicks }))),
    weekly: joinPoints(s.weekly, s.weekly.map((p) => ({ t: p.t, count: p.clicks }))),
  }));
  const waiting = notes.filter((n) => n.detail?.startsWith("Not read yet")).length;
  return {
    today,
    fetchedAt: new Date(stored.fetchedAt || Date.now()).toISOString(),
    status: "ok",
    detail: [`Vercel Web Analytics API, read with ${tokenVar}.`, waiting ? `${waiting} project${waiting === 1 ? "" : "s"} wait for the next read (hourly API budget).` : "", note ?? ""].filter(Boolean).join(" "),
    sites,
    projects: notes.sort((a, b) => a.project.localeCompare(b.project)),
  };
}

/**
 * Re-read what is due, within the budget, and keep it. `maxAgeMs`: skip when the copy is younger. Returns the stored copy.
 * Called by the earnings cron (6 hours) and the page's Refresh link (30 minutes), never by a plain page view.
 */
export async function storeAnalytics(maxAgeMs = STALE_MS): Promise<{ status: "ok" | "idle" | "not-configured" | "error"; calls?: number; detail?: string }> {
  const cred = credentials();
  if (!cred) return { status: "not-configured" };
  const stored = (await readStored<StoredAnalytics>([ANALYTICS_KEY])).get(ANALYTICS_KEY) ?? { fetchedAt: 0, projects: [] };
  const projects = await listProjects(cred.token, cred.team, { all: true });
  const byId = new Map(stored.projects.map((p) => [p.id, p]));
  const missing = projects.some((p) => !byId.has(p.id));
  if (!missing && Date.now() - stored.fetchedAt < maxAgeMs) return { status: "idle" };
  const left = (await budgetLeft()) - RESERVE;
  if (left < 4) return { status: "idle", detail: "No analytics budget left this hour." };
  const today = new Date().toISOString().slice(0, 10);
  // Never read yet first, then the stalest; flagship sites first among equals.
  const order = SITES.map((s) => s.key);
  const rank = (p: { name: string }) => {
    const i = order.indexOf(analyticsSite(p.name));
    return i < 0 ? order.length : i;
  };
  const queue = [...projects].sort((a, b) => (byId.get(a.id)?.readAt ?? 0) - (byId.get(b.id)?.readAt ?? 0) || rank(a) - rank(b));
  let spent = 0;
  let stopped = false;
  let done = 0;
  const started = Date.now();
  const keep = new Set(projects.map((p) => p.id));
  const save = () => writeStored(ANALYTICS_KEY, { fetchedAt: Date.now(), projects: [...byId.values()].filter((p) => keep.has(p.id)), waiting: projects.filter((p) => !byId.has(p.id)).map(({ id, name }) => ({ id, name })) } satisfies StoredAnalytics);
  await pool(queue, 3, async (p) => {
    // A page request has 60 s: start no project after 40 s, and save every five, so a cut-off read still keeps its work.
    if (stopped || Date.now() - started > 40_000) return;
    const prev = byId.get(p.id);
    const cost = !prev?.fullAt || Date.now() - prev.fullAt > FULL_EVERY_MS || prev.status !== "ok" ? 10 : 4;
    if (spent + cost > left) return;
    spent += cost;
    const { row, calls } = await readProject(p, prev, cred, today);
    spent += calls - cost;
    byId.set(p.id, row);
    if (++done % 5 === 0) await save();
    // A 429 or a used-up budget stops the round: the rest wait for the next refresh.
    if (/429|budget/i.test(row.detail ?? "")) stopped = true;
  });
  await save();
  return { status: "ok", calls: spent };
}

/** The page's data: the stored copy, drawn as it is ("as of" its time). `fresh`: the Refresh link re-reads what is due first. */
export async function loadAnalytics(fresh = false): Promise<AnalyticsData> {
  const today = new Date().toISOString().slice(0, 10);
  const base = { today, fetchedAt: new Date().toISOString(), sites: [], projects: [] };
  const cred = credentials();
  if (!cred) {
    return {
      ...base,
      status: "not-configured",
      detail: "Add VERCEL_ANALYTICS_TOKEN (a Vercel token scoped to the team) and VERCEL_TEAM_ID to the riftcompare project's Production environment.",
    };
  }
  try {
    let note: string | undefined;
    let stored = (await readStored<StoredAnalytics>([ANALYTICS_KEY])).get(ANALYTICS_KEY);
    // No copy at all yet (first visit after this change): read what the budget allows now rather than show nothing.
    if (fresh || !stored) {
      const r = await storeAnalytics(fresh ? PAGE_REFRESH_MS : 0);
      if (r.detail) note = r.detail;
      if (r.status === "idle" && fresh && !r.detail) note = "Read less than 30 minutes ago; shown as stored.";
      stored = (await readStored<StoredAnalytics>([ANALYTICS_KEY])).get(ANALYTICS_KEY) ?? stored;
    }
    // The copy names its own projects: a page view makes no call to Vercel at all (2026-12-22).
    const projects = [...(stored?.projects ?? []).map((p) => ({ id: p.id, name: p.project })), ...(stored?.waiting ?? [])];
    return assemble(stored ?? { fetchedAt: 0, projects: [] }, projects, today, cred.tokenVar, note);
  } catch (e) {
    console.error("[analytics] vercel failed:", e);
    return { ...base, status: "error", detail: e instanceof Error ? scrubSecrets(e.message).slice(0, 200) : "Request failed" };
  }
}

// The pages' counts (earnings, HQ, the reports) through a stored copy (2026-12-20): each used to read every project live on
// every visit (two queries a project, about 70 a call, two calls on /admin/earnings alone). Now an answer is kept six hours
// in `earnings:wa-<name>-<days>` and served with its time; a read that would not fit the hourly budget, or fails, serves the
// last copy instead of a page of zeros.
const COUNTS_TTL_MS = 6 * 3600_000;
interface CountsCopy<T> {
  at: number;
  since: string;
  until: string;
  data: T;
}
const dayGap = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400_000);

async function cachedCounts<T extends { status: AnalyticsStatus; detail?: string }>(name: string, since: string, until: string, estimate: number, read: () => Promise<T>): Promise<T> {
  const key = `wa-${name}-${dayGap(since, until)}`;
  const copy = (await readStored<CountsCopy<T>>([key])).get(key);
  const asOf = (c: CountsCopy<T>, why: string) => ({ ...c.data, detail: `As of ${new Date(c.at).toISOString().slice(0, 16).replace("T", " ")} UTC (${why}).` });
  if (copy && copy.since === since && copy.until === until && Date.now() - copy.at < COUNTS_TTL_MS) return copy.data;
  if ((await budgetLeft()) - RESERVE < estimate) return copy ? asOf(copy, "hourly analytics budget used; refreshes next hour") : ({ status: "error", detail: "Hourly analytics budget used; this reads next hour." } as T);
  const fresh = await read();
  if (fresh.status === "ok") {
    await writeStored(key, { at: Date.now(), since, until, data: fresh } satisfies CountsCopy<T>);
    return fresh;
  }
  return copy ? asOf(copy, fresh.detail ?? "Vercel did not answer") : fresh;
}

// WORD OF MOUTH (2026-11-02, DECISIONS.md "Share buttons and shared lists"):
// every site's share button sends a `share` event and a visit a shared link
// (utm_source=share) brings sends one `share_visit`. The weekly growth report
// counts both per site, by day, from the same public API and credentials. Two
// requests a project; a project with no events (or custom events off) is zero.
export interface ShareDay {
  day: string;
  shares: number;
  visits: number;
}

export interface ShareCounts {
  status: AnalyticsStatus;
  detail?: string;
  sites: { key: string; label: string; days: ShareDay[] }[];
}

export async function loadShareCounts(since: string, until: string): Promise<ShareCounts> {
  const cred = credentials();
  if (!cred) return { status: "not-configured", sites: [] };
  return cachedCounts("shares", since, until, 2 * (await listProjects(cred.token, cred.team)).length, () => readShareCounts(since, until, cred));
}

async function readShareCounts(since: string, until: string, cred: { token: string; team: string }): Promise<ShareCounts> {
  let answered = 0;
  const ok = <J>(j: J) => (answered++, j);
  try {
    const projects = await listProjects(cred.token, cred.team);
    const per = await pool(projects, 4, async (p) => {
      const q = (name: string) => ({ teamId: cred.team, projectId: p.id, since, until, by: "day", limit: "100", filter: `eventName eq '${name}'` });
      const [s, v] = await Promise.all([
        get("/v1/query/web-analytics/events/aggregate", q("share"), cred.token).then(ok, () => null),
        get("/v1/query/web-analytics/events/aggregate", q("share_visit"), cred.token).then(ok, () => null),
      ]);
      return { site: siteForProject(p.name), project: p.name, shares: parseTimeRows(s), visits: parseTimeRows(v) };
    });
    const bySite = new Map<string, Map<string, ShareDay>>();
    for (const r of per) {
      const days = bySite.get(r.site) ?? new Map<string, ShareDay>();
      const at = (t: string) => days.get(t) ?? days.set(t, { day: t, shares: 0, visits: 0 }).get(t)!;
      for (const x of r.shares) at(x.t).shares += x.count;
      for (const x of r.visits) at(x.t).visits += x.count;
      bySite.set(r.site, days);
    }
    if (!answered) return { status: "error", detail: "Vercel answered no analytics request.", sites: [] };
    return {
      status: "ok",
      sites: [...bySite.entries()].map(([key, days]) => ({ key, label: label(key, key), days: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)) })),
    };
  } catch (e) {
    return { status: "error", detail: e instanceof Error ? scrubSecrets(e.message).slice(0, 200) : "Request failed", sites: [] };
  }
}

// SHARED LINKS (2026-12-18, earnings/shared-links.ts): TCG Prices' /l short links send `wrap_visit` for each human visit a shared
// link brings, and its share-link tool `wrap_copy` for each link copied. Totals over the range, every project (only TCG Prices
// sends them today). Two requests a project; a project without them is zero.
export interface WrapCounts {
  status: AnalyticsStatus;
  detail?: string;
  visits: number;
  copies: number;
}

export async function loadWrapCounts(since: string, until: string): Promise<WrapCounts> {
  const cred = credentials();
  if (!cred) return { status: "not-configured", visits: 0, copies: 0 };
  return cachedCounts("wraps", since, until, 2 * (await listProjects(cred.token, cred.team)).length, () => readWrapCounts(since, until, cred));
}

async function readWrapCounts(since: string, until: string, cred: { token: string; team: string }): Promise<WrapCounts> {
  let answered = 0;
  const ok = <J>(j: J) => (answered++, j);
  try {
    const projects = await listProjects(cred.token, cred.team);
    const per = await pool(projects, 4, async (p) => {
      const q = (name: string) => ({ teamId: cred.team, projectId: p.id, since, until, by: "day", limit: "100", filter: `eventName eq '${name}'` });
      const [v, c] = await Promise.all([
        get("/v1/query/web-analytics/events/aggregate", q("wrap_visit"), cred.token).then(ok, () => null),
        get("/v1/query/web-analytics/events/aggregate", q("wrap_copy"), cred.token).then(ok, () => null),
      ]);
      const sum = (rows: { count: number }[]) => rows.reduce((n, x) => n + x.count, 0);
      return { visits: sum(parseTimeRows(v)), copies: sum(parseTimeRows(c)) };
    });
    if (!answered) return { status: "error", detail: "Vercel answered no analytics request.", visits: 0, copies: 0 };
    return { status: "ok", visits: per.reduce((n, x) => n + x.visits, 0), copies: per.reduce((n, x) => n + x.copies, 0) };
  } catch (e) {
    return { status: "error", detail: e instanceof Error ? scrubSecrets(e.message).slice(0, 200) : "Request failed", visits: 0, copies: 0 };
  }
}

// BUY CLICKS PER VISITOR (2026-11-10, site review X6): every site sends a `buy_click`
// event when a visitor leaves for a store, eBay, TCGplayer or Amazon. The Monday
// report shows, per site and week, daily visitors summed and buy clicks, so a layout
// change can be judged the week it ships instead of when sales arrive weeks later.
// Counts only, from the same public API and credentials. Two requests a project.
export interface BuyClickDay {
  day: string;
  visitors: number;
  clicks: number;
}

export interface BuyClickCounts {
  status: AnalyticsStatus;
  detail?: string;
  sites: { key: string; label: string; days: BuyClickDay[] }[];
}

export async function loadBuyClickCounts(since: string, until: string): Promise<BuyClickCounts> {
  const cred = credentials();
  if (!cred) return { status: "not-configured", sites: [] };
  return cachedCounts("buyclicks", since, until, 2 * (await listProjects(cred.token, cred.team)).length, () => readBuyClickCounts(since, until, cred));
}

async function readBuyClickCounts(since: string, until: string, cred: { token: string; team: string }): Promise<BuyClickCounts> {
  let answered = 0;
  const ok = <J>(j: J) => (answered++, j);
  try {
    const projects = await listProjects(cred.token, cred.team);
    const per = await pool(projects, 4, async (p) => {
      const q = (extra: Record<string, string> = {}) => ({ teamId: cred.team, projectId: p.id, since, until, by: "day", limit: "100", ...extra });
      const [v, c] = await Promise.all([
        get("/v1/query/web-analytics/visits/aggregate", q(), cred.token).then(ok, () => null),
        get("/v1/query/web-analytics/events/aggregate", q({ filter: "eventName eq 'buy_click'" }), cred.token).then(ok, () => null),
      ]);
      return { site: analyticsSite(p.name), visits: parseTimeRows(v), clicks: parseTimeRows(c) };
    });
    const bySite = new Map<string, Map<string, BuyClickDay>>();
    for (const r of per) {
      const days = bySite.get(r.site) ?? new Map<string, BuyClickDay>();
      const at = (t: string) => days.get(t) ?? days.set(t, { day: t, visitors: 0, clicks: 0 }).get(t)!;
      for (const x of r.visits) at(x.t).visitors += x.visitors;
      for (const x of r.clicks) at(x.t).clicks += x.count;
      bySite.set(r.site, days);
    }
    if (!answered) return { status: "error", detail: "Vercel answered no analytics request.", sites: [] };
    return {
      status: "ok",
      sites: [...bySite.entries()].map(([key, days]) => ({ key, label: label(key, key), days: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)) })),
    };
  } catch (e) {
    return { status: "error", detail: e instanceof Error ? scrubSecrets(e.message).slice(0, 200) : "Request failed", sites: [] };
  }
}
