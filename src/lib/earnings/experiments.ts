import { credentials, get, listProjects } from "@/lib/analytics/vercel";
import { compare } from "./ab-test";
import { scrubSecrets } from "./sources";
import { siteForProject } from "./sites";
import { readStored, writeStored } from "./stored";
import { valueCounts } from "./search-test";

// THE A/B PROGRAMME'S READER (owner, 2026-12-03: "we need to do some more A/B testing on these major areas: revenue (ads / Premium),
// growth (buy clicks, analytics, visitors), retention"; DECISIONS.md "The A/B programme's reader"; plan
// strategy/ab-programme-2026-12-03.html). Every test the sites send as ONE event with ONE property k = "<arm>:<stage>" (the older
// hand-built tests: mkt_order, bar_test, popup_ab) or as the test kit's `xp` event, k = "<test>:<arm>:<stage>" (lib/xp.ts on
// DexCompare, MTG Compare and TCG Prices, from 5 Dec), is a line in EXPERIMENTS. The earnings refresh (every three hours) asks Vercel's
// PUBLIC Web Analytics API once per site and event (by eventData/k, limit 100: the API otherwise keeps 10 rows and folds the rest into
// "Others", the 26 Nov reader bug), keeps one copy, and Empire HQ and the Monday report print it. No browser, no owner's Chrome.
//
// THE RULE, fixed before any number (ops/ab-daily/RULES.md): no verdict before the end date. From the day after it, the FIRST goal
// decides: two-sided two-proportion test, p < 0.05 → the better arm ships to everyone; otherwise the control (arms[0]) stays. A goal
// read on `first` (a return, `back`) is read XP_BACK_DAYS after the end. Guardrail only, while running: an arm with 300+ hits in the
// deciding goal (both arms), 30%+ under the other at p < 0.01 → "STOP: switch it off" (protects money; it is not a win).
//
// SEQUENTIAL TESTS (owner, 2026-12-14: "we can perhaps reduce our conversion time for these tests"): a test marked `sequential`, fixed
// before it starts, is looked at every day from its 3rd full day: 100+ hits in the deciding goal and p < SEQ_EARLY_P (0.005) calls it
// early; otherwise at the end p < SEQ_FINAL_P (0.04) decides. Simulated (13 daily looks, 300 exposures an arm a day, 10% rate): 5.3%
// false calls under no difference, the same as one look at 0.05; a 30% lift is called in about 6 days, a 50% lift in about 4.
// Never switch a running test to sequential: the rule is the test's from its first day.

export const EXPERIMENTS_KEY = "experiments";
export type Area = "revenue" | "growth" | "retention";

export interface Experiment {
  /** The test's id: for the kit, its XP_TESTS id; else a name. */
  id: string;
  area: Area;
  what: string;
  /** Earnings site keys (lib/earnings/sites.ts) the test runs on; their numbers are also pooled when there are several. */
  sites: string[];
  /** The Vercel event, and for the kit the id prefix inside k. */
  event: string;
  kit: boolean;
  /** arms[0] is the control. */
  arms: [string, string];
  /** The exposure stage, and its sampling weight (bar_test's `seen` is sent by 1 in 10 visitors with w: 10). */
  seen: string;
  seenWeight?: number;
  /** Goal stages, the FIRST decides. `back` is divided by `first`, every other goal by the exposure. */
  goals: string[];
  /** First and last whole day (UTC) the test runs. */
  from: string;
  to: string;
  /** Read every day from the 3rd full day with the early-call bound (SEQUENTIAL TESTS above); set before the test starts, never after. */
  sequential?: boolean;
}

export const SEQ_EARLY_P = 0.005;
export const SEQ_FINAL_P = 0.04;
export const SEQ_FIRST_LOOK_DAYS = 3;
export const SEQ_MIN_HITS = 100;

export const BACK_DAYS = 14;

export const EXPERIMENTS: readonly Experiment[] = [
  // The test kit's first wave (lib/xp.ts, DECISIONS.md "The test kit", 2026-12-03).
  { id: "r1", area: "revenue", what: '"Also on TCGplayer" (Ad) under the best-price card when the best store pays nothing', sites: ["dex", "mtg"], event: "xp", kit: true, arms: ["off", "on"], seen: "seen", goals: ["paid", "tcg", "buy"], from: "2026-12-08", to: "2026-12-21" },
  // g1, h1, c1, a1, mkt-order ended 10 Dec 2026 (owner, focus plan 11 Dec): g1 and h1 past their guardrails, the rest unreadable.
  { id: "g1", area: "growth", what: 'best-price card button "View deal at <store>" (b) vs today\'s words (a)', sites: ["dex", "mtg"], event: "xp", kit: true, arms: ["a", "b"], seen: "seen", goals: ["buy", "paid"], from: "2026-12-08", to: "2026-12-10" },
  { id: "t1", area: "retention", what: "weekly price-drops email box on product pages", sites: ["dex", "mtg", "tcgprices"], event: "xp", kit: true, arms: ["off", "on"], seen: "seen", goals: ["signup", "back", "buy"], from: "2026-12-08", to: "2026-12-21" },
  // Wave 1 restarted on 8 Dec: from 5 to 7 Dec the exposure (`seen`, sent on load) was dropped before Vercel's queue existed, so only
  // a few visits were counted against all their clicks (9 seen, 83 buy clicks). Fixed in each site's boot script (DECISIONS.md, 2026-12-07).
  // Wave 2 (owner, 2026-12-07: "a series of more A/B testings").
  { id: "h1", area: "growth", what: 'a "View deals" button on every in-stock product tile (b) vs today\'s tile (a)', sites: ["dex", "mtg"], event: "xp", kit: true, arms: ["a", "b"], seen: "seen", goals: ["buy", "paid"], from: "2026-12-08", to: "2026-12-10" },
  { id: "s1", area: "revenue", what: '"See recent eBay sales" under the price history (on) vs none (off)', sites: ["dex", "mtg"], event: "xp", kit: true, arms: ["on", "off"], seen: "seen", goals: ["paid", "ebay", "buy"], from: "2026-12-08", to: "2026-12-21" },
  { id: "c1", area: "growth", what: 'Compare Empire\'s "Buy at <store>" button on every card (on, shipped 7 Dec) vs the card without it (off)', sites: ["ce"], event: "xp", kit: true, arms: ["on", "off"], seen: "seen", goals: ["buy", "paid"], from: "2026-12-08", to: "2026-12-10" },
  // a1 (Owned Audience, mtgcompare #402): the price alert's words vs "Email me if it drops below <price -5%>"; buy is the guard.
  { id: "a1", area: "retention", what: 'price-alert button: today\'s words (a) vs "Email me if it drops below <price −5%>" (b)', sites: ["mtg"], event: "xp", kit: true, arms: ["a", "b"], seen: "seen", goals: ["signup", "buy"], from: "2026-12-08", to: "2026-12-10" },
  // The hand-built tests already running, read here too so nothing needs the owner's Chrome.
  { id: "mkt-order", area: "revenue", what: "non-US product pages: the region's Amazon pinned above TCGplayer (restarted on the pinned rows)", sites: ["dex"], event: "mkt_order", kit: false, arms: ["now", "local"], seen: "seen", goals: ["ebay", "amz", "tcg"], from: "2026-12-08", to: "2026-12-10" },
  { id: "bar-test", area: "revenue", what: "phone buy bar carries the paid link instead of an unpaid store", sites: ["mtg"], event: "bar_test", kit: false, arms: ["store", "paid"], seen: "seen", seenWeight: 10, goals: ["paid", "store"], from: "2026-12-08", to: "2026-12-15" },
  // OP Compare's smart ad test (owner, 2026-12-11; OpCompare lib/smart-ads.ts): four sticky arms, one event `op_ads` k = "<arm>:<stage>",
  // read as three lines, each format against the same holdout. Four weeks because OP has ~2,300 visits a week.
  { id: "op-fit", area: "revenue", what: 'OP "Goes with this" row under the prices (set box, chase cards, eBay) vs nothing new', sites: ["oc"], event: "op_ads", kit: false, arms: ["hold", "fit"], seen: "seen", goals: ["paid", "buy", "ad"], from: "2026-12-14", to: "2027-01-10" },
  { id: "op-picks", area: "revenue", what: 'OP "Picked for you" row from the sets the visitor looked at vs nothing new', sites: ["oc"], event: "op_ads", kit: false, arms: ["hold", "picks"], seen: "seen", goals: ["paid", "buy", "ad"], from: "2026-12-14", to: "2027-01-10" },
  { id: "op-bar", area: "revenue", what: "OP one-a-visit deal bar after the prices were read and passed vs nothing new", sites: ["oc"], event: "op_ads", kit: false, arms: ["hold", "bar"], seen: "seen", goals: ["paid", "buy", "ad"], from: "2026-12-14", to: "2027-01-10" },
  // OP Compare's sealed buy test (OpCompare #377, 2026-12-08): a large buy button vs Watch as the main action on sealed pages.
  // Read from 15 Dec, not 8 Dec: until OP's 14 Dec release its "seen" was sent before Vercel Analytics existed and mostly dropped,
  // while the clicks were counted, so the first week's rates are not rates (OpCompare DECISIONS.md, 2026-12-11).
  { id: "op-sealed-buy", area: "growth", what: "OP sealed page: a large buy button (buy) vs Watch as the main action (watch)", sites: ["oc"], event: "sealed_buy", kit: false, arms: ["watch", "buy"], seen: "seen", goals: ["paid", "store"], from: "2026-12-15", to: "2026-12-27" },
  // q1 (owner, 2026-12-14: "paid links in the most subtle of areas"; mtgcompare lib/xp.ts, components/QuietLinks.tsx): quiet paid text
  // links on MTG product pages (jump-link chip, Quick facts line, About sentence) vs the holdout. The first sequential test.
  { id: "q1", area: "revenue", what: "quiet paid text links on product pages (jump links, Quick facts, About) vs none", sites: ["mtg"], event: "xp", kit: true, arms: ["off", "on"], seen: "seen", goals: ["paid", "buy", "tcg", "ebay"], from: "2026-12-15", to: "2026-12-28", sequential: true },
  // Bold new formats (owner, 2026-12-14: "be bold and try new things, new formats, new concepts, new ideas"), both sequential:
  // p1 (mtgcompare lib/xp.ts, components/box-worth/PackOpener.tsx): "Open a virtual pack" on Play/Collector booster product pages of the
  // sets with Wizards' published odds (TRK, ECL, EOE) vs the holdout. Does playing with the product make more people buy it?
  { id: "p1", area: "growth", what: '"Open a virtual pack" (real odds, TCGplayer prices) on booster product pages vs none', sites: ["mtg"], event: "xp", kit: true, arms: ["off", "on"], seen: "seen", goals: ["buy", "paid"], from: "2026-12-15", to: "2026-12-28", sequential: true },
  // d1 (CompareEmpire apps/dexcompare-sealed lib/xp.ts, components/DuelTeaser.tsx): the daily Price Duel's card (today's first pair,
  // "Which one costs more?") on the home and product pages vs the holdout. A hook: does a daily game bring people back?
  { id: "d1", area: "retention", what: "daily Price Duel card (today's pair) on home + product pages vs none", sites: ["dex"], event: "xp", kit: true, arms: ["off", "on"], seen: "seen", goals: ["back", "buy"], from: "2026-12-15", to: "2026-12-28", sequential: true },
  // w1 (owner, 2026-12-14: untapped-demand research item 6; CompareEmpire dexcompare-sealed lib/xp.ts, /us/missed-the-drawing): the
  // drawing products' rows open the quick view (compare) vs a large "Buy at <store> · $X" button straight to the cheapest offer (direct).
  { id: "w1", area: "growth", what: '/us/missed-the-drawing rows: quick view (compare) vs a direct "Buy at <store>" button (direct)', sites: ["dex"], event: "xp", kit: true, arms: ["compare", "direct"], seen: "seen", goals: ["buy", "paid"], from: "2026-12-15", to: "2026-12-28", sequential: true },
  // x1 (owner, 2026-12-16: "recommend our compare sites to a friend"; CompareEmpire 602, mtgcompare 492): "Split this with friends"
  // (group size, each share of the cheapest store price, packs each, send the plan) under the price table of 6+ pack products vs none.
  // Buy is the guard; the word-of-mouth result is the `split` {k: share|arrive} and share_visit {medium: split} events.
  { id: "x1", area: "growth", what: '"Split this with friends" card (send the plan to a group chat) on 6+ pack product pages vs none', sites: ["dex", "mtg"], event: "xp", kit: true, arms: ["off", "on"], seen: "seen", goals: ["buy", "paid"], from: "2026-12-17", to: "2026-12-30", sequential: true },
  { id: "popup-adv", area: "revenue", what: "corner pop-up: TCGplayer card vs live eBay listings", sites: ["dex", "mtg"], event: "popup_ab", kit: false, arms: ["tcg", "ebay"], seen: "shown", goals: ["click"], from: "2026-12-03", to: "2026-12-09" },
];

export interface ExperimentsData {
  status: "ok" | "not-configured" | "error";
  detail?: string;
  fetchedAt: number;
  /** "<site>|<event>" → k → count. */
  counts: Record<string, Record<string, number>>;
}

/** Sum one test's counts for a site (or several, pooled) into arm → stage → count. Pure. */
export function armCounts(x: Experiment, data: ExperimentsData, sites: string[]): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = Object.fromEntries(x.arms.map((a) => [a, {}]));
  for (const site of sites) {
    for (const [k, n] of Object.entries(data.counts[`${site}|${x.event}`] ?? {})) {
      const parts = k.split(":");
      const [arm, stage] = x.kit ? (parts[0] === x.id && parts.length === 3 ? [parts[1], parts[2]] : [null, null]) : parts.length === 2 ? [parts[0], parts[1]] : [null, null];
      if (!arm || !stage || !(arm in out)) continue;
      const w = stage === x.seen ? (x.seenWeight ?? 1) : 1;
      out[arm][stage] = (out[arm][stage] ?? 0) + n * w;
    }
  }
  return out;
}

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** The last day a test's numbers can still change (its end, or BACK_DAYS later for a return goal). Pure. */
export const readUntil = (x: Experiment) => (x.goals.includes("back") ? addDays(x.to, BACK_DAYS) : x.to);
const pc = (v: number) => `${(v * 100).toFixed(1)}%`;
const num = (v: number) => Math.round(v).toLocaleString("en-US");
const SITE_LABEL: Record<string, string> = { dex: "Dex", mtg: "MTG", tcgprices: "TCG Prices", ce: "Compare Empire", oc: "OP" };
const AREA_LABEL: Record<Area, string> = { revenue: "Revenue", growth: "Growth", retention: "Retention" };

export type Verdict = { kind: "waiting" | "running" | "stop" | "call" | "no-call"; arm?: string; line: string };

/**
 * One test's read: its numbers per goal (pooled over its sites) and what the rule says on `today`. Pure.
 * The first goal decides; for `back`, the verdict waits BACK_DAYS past the end.
 */
export function readExperiment(x: Experiment, data: ExperimentsData | null, today: string, sites: string[] = x.sites): { parts: string[]; verdict: Verdict } {
  if (today < x.from) return { parts: [], verdict: { kind: "waiting", line: `starts ${x.from}` } };
  if (!data || data.status !== "ok") return { parts: [], verdict: { kind: "waiting", line: data ? `not read: ${data.detail ?? data.status}` : "not collected yet" } };
  const c = armCounts(x, data, sites);
  const [a, b] = x.arms;
  const parts: string[] = [];
  let decide: ReturnType<typeof compare> = null;
  let decideHits = 0;
  x.goals.forEach((g, i) => {
    const base = g === "back" ? "first" : x.seen;
    const r = compare({ hits: c[a][g] ?? 0, n: c[a][base] ?? 0 }, { hits: c[b][g] ?? 0, n: c[b][base] ?? 0 });
    if (!r) return;
    parts.push(`${g} ${a} ${pc(r.rateA)} (${num(c[a][g] ?? 0)}/${num(c[a][base] ?? 0)}) vs ${b} ${pc(r.rateB)} (${num(c[b][g] ?? 0)}/${num(c[b][base] ?? 0)})${r.lift == null ? "" : `, ${r.lift >= 0 ? "+" : ""}${Math.round(r.lift * 100)}%`}, p ${r.p.toFixed(3)}`);
    if (i === 0) {
      decide = r;
      decideHits = (c[a][g] ?? 0) + (c[b][g] ?? 0);
    }
  });
  const d = decide as ReturnType<typeof compare>;
  const ended = today > (x.goals[0] === "back" ? readUntil(x) : x.to);
  if (!d) return { parts, verdict: { kind: ended ? "no-call" : "running", line: ended ? `ended with no exposure in both arms: ${a} (control) stays` : "no exposure in both arms yet" } };
  const win = d.rateB > d.rateA ? b : a;
  if (!ended && x.sequential && today >= addDays(x.from, SEQ_FIRST_LOOK_DAYS) && decideHits >= SEQ_MIN_HITS && d.p < SEQ_EARLY_P)
    return { parts, verdict: { kind: "call", arm: win, line: `EARLY CALL: ${win} wins on ${x.goals[0]} (p ${d.p.toFixed(4)} under the sequential bound ${SEQ_EARLY_P}); ${win === a ? "the control stays" : "ship it to everyone"}` } };
  if (!ended) {
    const low = d.rateA < d.rateB ? a : b;
    const ratio = Math.min(d.rateA, d.rateB) / Math.max(d.rateA, d.rateB || 1e-9);
    if (decideHits >= 300 && d.p < 0.01 && ratio <= 0.7) return { parts, verdict: { kind: "stop", arm: low, line: `STOP: arm ${low} is ${Math.round((1 - ratio) * 100)}% under at p ${d.p.toFixed(3)}; switch it off (guardrail, not a win)` } };
    return { parts, verdict: { kind: "running", line: x.sequential ? `running to ${x.to}; read daily from day ${SEQ_FIRST_LOOK_DAYS}, early call at p < ${SEQ_EARLY_P}` : `running to ${x.to}; no verdict before the end` } };
  }
  if (d.p < (x.sequential ? SEQ_FINAL_P : 0.05)) {
    return { parts, verdict: { kind: "call", arm: win, line: `CALL: ${win} wins on ${x.goals[0]} (p ${d.p.toFixed(3)}); ship it to everyone` } };
  }
  return { parts, verdict: { kind: "no-call", line: `no difference on ${x.goals[0]} (p ${d.p.toFixed(3)}): ${a} (the control) stays` } };
}

/** Empire HQ's and the Monday report's lines: every test from its start until a week after its last read. Pure. */
export function experimentLines(data: ExperimentsData | null, today: string): string[] {
  const shown = EXPERIMENTS.filter((x) => today >= x.from && today <= addDays(readUntil(x), 7));
  if (!shown.length) return [];
  const out: string[] = [];
  for (const x of shown) {
    const pooled = readExperiment(x, data, today);
    const where = x.sites.map((s) => SITE_LABEL[s] ?? s).join(" + ");
    out.push(`${AREA_LABEL[x.area]} · ${x.id} (${where}, ${x.from} to ${x.to}): ${x.what}. ${pooled.verdict.line}.${pooled.parts.length ? ` ${pooled.parts.join("; ")}.` : ""}`);
    if (x.sites.length > 1 && pooled.parts.length) {
      for (const s of x.sites) {
        const one = readExperiment(x, data, today, [s]);
        if (one.parts.length) out.push(`  ${SITE_LABEL[s] ?? s}: ${one.parts[0]}.`);
      }
    }
  }
  return out;
}

/** Ask Vercel once per (site, event) any shown test needs. */
export async function refreshExperiments(today: string): Promise<ExperimentsData> {
  const base: ExperimentsData = { status: "ok", fetchedAt: Date.now(), counts: {} };
  const cred = credentials();
  if (!cred) return { ...base, status: "not-configured", detail: "VERCEL_ANALYTICS_TOKEN or VERCEL_BILLING_TOKEN and VERCEL_TEAM_ID are not set." };
  const live = EXPERIMENTS.filter((x) => today >= x.from && today <= addDays(readUntil(x), 7));
  if (!live.length) return base;
  // One window per (site, event): the earliest start to the latest read of the tests that share it.
  const want = new Map<string, { site: string; event: string; since: string; until: string }>();
  for (const x of live)
    for (const site of x.sites) {
      const key = `${site}|${x.event}`;
      const w = want.get(key);
      const until = readUntil(x) < today ? readUntil(x) : today;
      want.set(key, w ? { ...w, since: x.from < w.since ? x.from : w.since, until: until > w.until ? until : w.until } : { site, event: x.event, since: x.from, until });
    }
  try {
    const projects = (await listProjects(cred.token, cred.team)).map((p) => ({ ...p, site: siteForProject(p.name) }));
    await Promise.all(
      [...want.entries()].map(async ([key, w]) => {
        const into: Record<string, number> = (base.counts[key] = {});
        for (const p of projects.filter((q) => q.site === w.site)) {
          const m = valueCounts(
            await get("/v1/query/web-analytics/events/aggregate", { teamId: cred.team, projectId: p.id, since: w.since, until: w.until, by: "eventData/k", limit: "100", filter: `eventName eq '${w.event}'` }, cred.token),
          );
          for (const [k, v] of m) if (k) into[k] = (into[k] ?? 0) + v;
        }
      }),
    );
    return base;
  } catch (e) {
    return { ...base, status: "error", detail: e instanceof Error ? scrubSecrets(e.message).slice(0, 200) : "Request failed" };
  }
}

const todayUtc = () => new Date().toISOString().slice(0, 10);

/** Refresh and keep, only while a test is shown. A failed refresh never replaces a good copy. */
export async function storeExperiments(): Promise<{ status: ExperimentsData["status"] | "idle" }> {
  const d = todayUtc();
  if (!EXPERIMENTS.some((x) => d >= x.from && d <= addDays(readUntil(x), 7))) return { status: "idle" };
  const fresh = await refreshExperiments(d);
  if (fresh.status === "ok") await writeStored(EXPERIMENTS_KEY, fresh);
  return { status: fresh.status };
}

export async function loadExperiments(): Promise<ExperimentsData | null> {
  return (await readStored<ExperimentsData>([EXPERIMENTS_KEY])).get(EXPERIMENTS_KEY) ?? null;
}
