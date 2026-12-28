import { credentials, get, listProjects } from "./vercel";
import { rethrowPaused } from "./vercel-budget";
import { siteForProject } from "@/lib/earnings/sites";
import { scrubSecrets } from "@/lib/earnings/sources";
import { valueCounts } from "@/lib/earnings/search-test";
import { readStored, writeStored } from "@/lib/earnings/stored";
import { STEPS } from "@/lib/visit-signals";

// WHAT THE DATA SAYS, WHAT WE CHANGE (owner, 2026-12-22: "collect more data and keep improving"). The five main sites send three
// signals (lib/visit-signals.ts, components/VisitSignals.tsx): the steps a visit takes on the way to a buy click, the real speed of
// the page it landed on, and the words of searches that found nothing. Once a day the earnings refresh asks Vercel for the last
// seven full days (five queries a site, inside the shared hourly budget), keeps one copy plus a weekly snapshot, and the Monday
// email and /admin/earnings print them with a short ranked list: what is worst, and what to change about it. The weekly loop takes
// its next change or A/B test from that list. Counts only, no visitor.

export const SIGNALS_KEY = "signals";
/** The sites that send the signals: when each first could (its first release after 22 Dec 2026), and its zero-result search event. */
export const SIGNAL_SITES: Record<string, { label: string; from: string; miss: [event: string, prop: string] }> = {
  dex: { label: "DexCompare", from: "2026-12-23", miss: ["search_zero", "q"] },
  mtg: { label: "MTG Compare", from: "2026-12-23", miss: ["search_zero", "q"] },
  rc: { label: "RiftCompare", from: "2026-12-23", miss: ["search_no_results", "query"] },
  tcgprices: { label: "TCG Prices", from: "2026-12-23", miss: ["search_none", "q"] },
  oc: { label: "OP Compare", from: "2026-12-28", miss: ["search_zero", "q"] }, // weekly release, Mondays
};
/** A sampled visit stands for this many (VS_WEIGHT in lib/visit-signals.ts). */
export const SAMPLE = 3;
/** Fewer sampled people than this in a cell, and it says nothing. */
export const MIN_PEOPLE = 60;
const MIN_LOADS = 50;
const SNAPSHOTS = 12;

type Counts = Record<string, number>;
export interface SiteSignals {
  /** "<phone|desk>:<landing page>:<step>" → sampled visits. */
  steps: Counts;
  /** "<phone|desk>:<landing page>:<bucket>" → sampled page loads. */
  lcp: Counts;
  inp: Counts;
  cls: Counts;
  /** Words of searches that found nothing → times. */
  misses: Counts;
}
export interface SignalsData {
  status: "ok" | "not-configured" | "error";
  detail?: string;
  fetchedAt: number;
  since: string;
  until: string;
  sites: Record<string, SiteSignals>;
  /** The same week's buy rate per site and device, one row a week, oldest first. */
  weeks: { until: string; rates: Record<string, { people: number; buy: number }> }[];
}

const DEVICES = ["phone", "desk"] as const;
const PAGES = ["home", "product", "list", "guide", "other"] as const;
const PAGE_WORDS: Record<string, string> = { home: "the home page", product: "a product page", list: "a list or set page", guide: "a guide", other: "another page" };
const deviceWord = (d: string) => (d === "phone" ? "phones" : "computers");
const step = (s: SiteSignals, d: string, page: string, name: (typeof STEPS)[number]) => s.steps[`${d}:${page}:${name}`] ?? 0;
const num = (v: number) => Math.round(v).toLocaleString("en-US");
const pc = (r: number) => `${(r * 100).toFixed(r < 0.1 ? 1 : 0)}%`;

/** The 75th percentile from bucket counts, interpolated inside its bucket; past the last edge, that edge. Null under MIN_LOADS. Pure. */
export function p75(buckets: ReadonlyMap<string, number>): { value: number; over: boolean; loads: number } | null {
  const rows = [...buckets].map(([k, v]) => ({ edge: parseFloat(k), over: k.endsWith("+"), n: v })).filter((r) => Number.isFinite(r.edge) && r.n > 0);
  rows.sort((a, b) => a.edge - b.edge || Number(a.over) - Number(b.over));
  const loads = rows.reduce((a, r) => a + r.n, 0);
  if (loads < MIN_LOADS) return null;
  let left = loads * 0.75;
  let below = 0;
  for (const r of rows) {
    if (left <= r.n) return r.over ? { value: r.edge, over: true, loads } : { value: below + ((r.edge - below) * left) / r.n, over: false, loads };
    left -= r.n;
    below = r.edge;
  }
  return null;
}

function speedOf(c: Counts, d: string, page: string) {
  const m = new Map<string, number>();
  for (const [k, v] of Object.entries(c)) if (k.startsWith(`${d}:${page}:`)) m.set(k.slice(d.length + page.length + 2), v);
  return p75(m);
}

export interface Finding {
  site: string;
  kind: "leak" | "speed" | "search";
  /** Bigger is worse, within its kind. */
  size: number;
  says: string;
  change: string;
}

/** Visits that reach a buy click less often than visits landing on the same kind of page on our other sites. Pure. */
export function leaks(sites: Record<string, SiteSignals>): Finding[] {
  const out: Finding[] = [];
  for (const d of DEVICES)
    for (const page of PAGES) {
      const cells = Object.entries(sites)
        .map(([site, s]) => ({ site, s, people: step(s, d, page, "act"), buy: step(s, d, page, "buy") }))
        .filter((c) => c.people >= MIN_PEOPLE);
      if (cells.length < 3) continue;
      for (const c of cells) {
        const others = cells.filter((o) => o !== c);
        const people = others.reduce((a, o) => a + o.people, 0);
        const rate = others.reduce((a, o) => a + o.buy, 0) / people;
        const own = c.buy / c.people;
        const pooled = (c.buy + rate * people) / (c.people + people);
        const z = (rate - own) / Math.sqrt(pooled * (1 - pooled) * (1 / c.people + 1 / people) || 1);
        if (own > rate * 0.7 || z < 2.6) continue; // 30% behind, at p < 0.01
        const look = (o: { s: SiteSignals; people: number }) => (page === "product" ? 1 : Math.min(1, (step(o.s, d, page, "product") + step(o.s, d, page, "qv")) / o.people));
        const othersLook = others.reduce((a, o) => a + look(o) * o.people, 0) / people;
        const early = page !== "product" && look(c) < othersLook * 0.8;
        const lost = (rate - own) * c.people * SAMPLE;
        out.push({
          site: c.site,
          kind: "leak",
          size: lost,
          says: `People on ${deviceWord(d)} who land on ${PAGE_WORDS[page]} reach a buy click ${pc(own)} of the time; on our other sites it is ${pc(rate)}. About ${num(lost)} buy visits a week.`,
          change: early
            ? `They leave before opening a product (${pc(look(c))} do, against ${pc(othersLook)}): put products with prices higher on that page.`
            : `They do open products but don't buy: test the price rows and buy buttons they see next on ${deviceWord(d)}.`,
        });
      }
    }
  return out.sort((a, b) => b.size - a.size);
}

const SPEED = [
  { key: "lcp", good: 2500, name: "the main content takes", unit: (v: number) => `${(v / 1000).toFixed(1)} s`, limit: "2.5 s", fix: "find what paints last there (hero picture, late script) and load it first" },
  { key: "inp", good: 200, name: "a tap takes", unit: (v: number) => `${Math.round(v)} ms`, limit: "0.2 s", fix: "split or delay the script that runs on the tap" },
  { key: "cls", good: 0.1, name: "the page's shift score is", unit: (v: number) => v.toFixed(2), limit: "0.1", fix: "reserve the height of what loads late" },
] as const;

/** Kinds of page slower than Google's "good" line for the slowest quarter of real visits. Pure. */
export function slowPages(sites: Record<string, SiteSignals>): Finding[] {
  const out: Finding[] = [];
  for (const [site, s] of Object.entries(sites))
    for (const d of DEVICES)
      for (const page of PAGES)
        for (const m of SPEED) {
          const p = speedOf(s[m.key], d, page);
          if (!p || p.value <= m.good) continue;
          out.push({
            site,
            kind: "speed",
            size: (p.value / m.good - 1) * p.loads,
            says: `On ${deviceWord(d)}, when a visit starts on ${PAGE_WORDS[page]}, ${m.name} ${m.unit(p.value)} or more for one visit in four (good is ${m.limit} or less).`,
            change: `Make it faster: ${m.fix}.`,
          });
        }
  return out.sort((a, b) => b.size - a.size);
}

/** Searches that found nothing, folded so half-typed words count toward the longer word they became. Pure. */
export function missedSearches(misses: Counts, min = 3): { q: string; count: number }[] {
  // "Others" is Vercel's own row for every value past the first hundred, not a search.
  const rows = Object.entries(misses).filter(([q]) => q !== "Others" && q.trim().length >= 3).sort((a, b) => b[0].length - a[0].length);
  const kept: { q: string; count: number }[] = [];
  for (const [q, count] of rows) {
    const longer = kept.find((k) => k.q.startsWith(q));
    // The half-typed form is the same search seen earlier, not one more: keep the larger count.
    if (longer) longer.count = Math.max(longer.count, count);
    else kept.push({ q, count });
  }
  return kept.filter((k) => k.count >= min).sort((a, b) => b.count - a.count || a.q.localeCompare(b.q));
}

export function searchGaps(sites: Record<string, SiteSignals>): Finding[] {
  return Object.entries(sites)
    .map(([site, s]) => ({ site, top: missedSearches(s.misses).slice(0, 6) }))
    .filter((r) => r.top.length)
    .map(({ site, top }) => ({
      site,
      kind: "search" as const,
      size: top.reduce((a, t) => a + t.count, 0),
      says: `Searches that found nothing: ${top.map((t) => `"${t.q}" ${t.count}`).join(", ")}.`,
      change: "Add the product if stores sell it, or teach the search that spelling.",
    }))
    .sort((a, b) => b.size - a.size);
}

/** The week's ranked list: leaks first (they cost buy clicks), then speed, then searches. Pure. */
export function findings(sites: Record<string, SiteSignals>): Finding[] {
  return [...leaks(sites).slice(0, 4), ...slowPages(sites).slice(0, 4), ...searchGaps(sites).slice(0, 5)];
}

/** People and buy visits per "<site>:<device>", all landing pages together. Pure. */
export function buyRates(sites: Record<string, SiteSignals>): Record<string, { people: number; buy: number }> {
  const out: Record<string, { people: number; buy: number }> = {};
  for (const [site, s] of Object.entries(sites))
    for (const d of DEVICES) {
      const people = PAGES.reduce((a, p) => a + step(s, d, p, "act"), 0);
      if (people) out[`${site}:${d}`] = { people, buy: PAGES.reduce((a, p) => a + step(s, d, p, "buy"), 0) };
    }
  return out;
}

const label = (site: string) => SIGNAL_SITES[site]?.label ?? site;
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** The Monday email's and the dashboard's lines; a line starting with two spaces is a detail of the one above. Pure. */
export function signalLines(d: SignalsData | null): string[] {
  if (!d || d.status !== "ok") return [];
  const rates = buyRates(d.sites);
  if (!Object.keys(rates).length) return [];
  const out = [`${d.since} to ${d.until}. One visit in ${SAMPLE} is counted and multiplied back; robots that only load a page are left out of the rates.`];
  const list = findings(d.sites);
  list.forEach((f, i) => out.push(`${i + 1}. ${label(f.site)}: ${f.says}`, `  Change: ${f.change}`));
  if (!list.length) out.push("Nothing stands out: no leak, slow page or repeated failed search is big enough to call.");
  const before = [...d.weeks].reverse().find((w) => w.until <= addDays(d.until, -6));
  out.push("Visits that reach a buy click:");
  for (const site of Object.keys(SIGNAL_SITES)) {
    const bits = DEVICES.flatMap((dev) => {
      const r = rates[`${site}:${dev}`];
      if (!r || r.people < MIN_PEOPLE) return [];
      const b = before?.rates[`${site}:${dev}`];
      return [`${deviceWord(dev)} ${pc(r.buy / r.people)} of ${num(r.people * SAMPLE)} people${b && b.people >= MIN_PEOPLE ? ` (a week before ${pc(b.buy / b.people)})` : ""}`];
    });
    if (bits.length) out.push(`  ${label(site)}: ${bits.join(", ")}`);
  }
  return out;
}

/** What the ops monitor warns about: a site that should be sending and is not, or a copy that stopped refreshing. Pure. */
export function signalProblems(d: SignalsData | null, now: number): string[] {
  const today = new Date(now).toISOString().slice(0, 10);
  const due = Object.entries(SIGNAL_SITES).filter(([, s]) => today >= addDays(s.from, 3));
  if (!due.length) return [];
  if (!d || d.status !== "ok") return ["no stored copy yet"];
  const out: string[] = [];
  if (now - d.fetchedAt > 48 * 3600_000) out.push(`the stored copy is ${Math.round((now - d.fetchedAt) / 3600_000)} hours old`);
  for (const [site, s] of due) if (!PAGES.some((p) => DEVICES.some((dev) => step(d.sites[site] ?? EMPTY, dev, p, "land")))) out.push(`${s.label} sent no visit steps in 7 days`);
  return out;
}
const EMPTY: SiteSignals = { steps: {}, lcp: {}, inp: {}, cls: {}, misses: {} };

/** The weekly snapshots with this read's added once the newest is a week old. Pure. */
export function addWeek(weeks: SignalsData["weeks"], until: string, sites: Record<string, SiteSignals>): SignalsData["weeks"] {
  const newest = weeks[weeks.length - 1];
  const rates = buyRates(sites);
  if (!Object.keys(rates).length || (newest && until < addDays(newest.until, 7))) return weeks;
  return [...weeks, { until, rates }].slice(-SNAPSHOTS);
}

export async function refreshSignals(old: SignalsData | null, now = Date.now()): Promise<SignalsData> {
  const today = new Date(now).toISOString().slice(0, 10);
  const since = addDays(today, -7);
  const until = addDays(today, -1);
  const base: SignalsData = { status: "ok", fetchedAt: now, since, until, sites: {}, weeks: old?.weeks ?? [] };
  const cred = credentials();
  if (!cred) return { ...base, status: "not-configured", detail: "VERCEL_ANALYTICS_TOKEN or VERCEL_BILLING_TOKEN and VERCEL_TEAM_ID are not set." };
  try {
    const projects = (await listProjects(cred.token, cred.team)).filter((p) => !/riftboundstocks/i.test(p.name)).map((p) => ({ id: p.id, site: siteForProject(p.name) }));
    for (const { id, site } of projects) {
      const spec = SIGNAL_SITES[site];
      if (!spec) continue;
      const ask = (event: string, prop: string) =>
        get("/v1/query/web-analytics/events/aggregate", { teamId: cred.team, projectId: id, since, until, by: `eventData/${prop}`, limit: "100", filter: `eventName eq '${event}'` }, cred.token).then(valueCounts);
      const [steps, lcp, inp, cls, misses] = await Promise.all([ask("visit_step", "k"), ask("page_speed", "lcp"), ask("page_speed", "inp"), ask("page_speed", "cls"), ask(...spec.miss)]);
      const s = (base.sites[site] ??= { steps: {}, lcp: {}, inp: {}, cls: {}, misses: {} });
      for (const [into, from] of [[s.steps, steps], [s.lcp, lcp], [s.inp, inp], [s.cls, cls], [s.misses, misses]] as const)
        for (const [k, v] of from) if (k) into[k] = (into[k] ?? 0) + v;
    }
    base.weeks = addWeek(base.weeks, until, base.sites);
    return base;
  } catch (e) {
    try {
      rethrowPaused(e);
    } catch {
      return { ...base, status: "error", detail: "Vercel's analytics limit: paused until the next refresh." };
    }
    return { ...base, status: "error", detail: e instanceof Error ? scrubSecrets(e.message).slice(0, 200) : "Request failed" };
  }
}

/** Refresh at most once in 20 hours; a failed refresh never replaces a good copy. */
export async function storeSignals(): Promise<{ status: SignalsData["status"] | "idle" }> {
  const old = await loadSignals();
  if (old && old.status === "ok" && Date.now() - old.fetchedAt < 20 * 3600_000) return { status: "idle" };
  const fresh = await refreshSignals(old);
  if (fresh.status === "ok") await writeStored(SIGNALS_KEY, fresh);
  return { status: fresh.status };
}

export async function loadSignals(): Promise<SignalsData | null> {
  return (await readStored<SignalsData>([SIGNALS_KEY])).get(SIGNALS_KEY) ?? null;
}
