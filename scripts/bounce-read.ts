// READ-ONLY, run by hand (bounce-read.yml): the Product & UX phone bounce number, moved off the browser (2026-12-25).
//
// Phone visitors who did not come from Reddit, on the five money sites (Rift, Dex, MTG, OP, TCG Prices), per Sydney week:
// visitors, bounce rate where Vercel's public Web Analytics API gives one, pageviews per visitor otherwise, and the
// guardrail, phone buy clickers per 100 phone visitors. It used to run on a vercel.com tab through the dashboard's own
// endpoint (ops/product-ux/bounce-reader.js), so it waited whenever the owner's PC was off.
//
// Every query goes through get() in lib/analytics/vercel.ts: counted against the shared hourly budget, refused while a 429
// window is open, never retried. The run checks budgetLeft() first and stops if the whole read would not fit. Changes nothing;
// prints aggregate counts only.
//
// WINDOWS: comma-separated "fromISO/toISO" pairs (UTC). Default: the last two full Sydney weeks (Monday to Sunday).
import { get, credentials } from "../src/lib/analytics/vercel";
import { budgetLeft, AnalyticsPaused } from "../src/lib/analytics/vercel-budget";
import { REFERRER_NAMES } from "../src/lib/analytics/traffic-audit";
import { prisma } from "../src/lib/db";
import { appendFileSync } from "node:fs";

const SITES: Record<string, string> = {
  rift: "prj_NMS9kruWolaGmFVwhwgBhJu6cBO6",
  dex: "prj_xvK64IKlsjEZQuzGGNqgs3E3Rqad",
  mtg: "prj_fay7eVljU76NB9TAUVEKR0guKOn3",
  op: "prj_baPAg7GC8zmeNQdEMJ2QvIBd4Vd0",
  tcgp: "prj_auZ6GypWLqLj34JaTVHbSDNtgyfo",
};
const VISITS = "/v1/query/web-analytics/visits/aggregate";
const EVENTS = "/v1/query/web-analytics/events/aggregate";
const PHONE = "deviceType eq 'mobile'";
// Worst case per site and week: 1 total + every referrer name tried + 1 click query.
const PER_SITE_WEEK = 2 + REFERRER_NAMES.length;

type Row = Record<string, unknown>;
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const rowsOf = (j: unknown): Row[] => {
  const d = (j as { data?: unknown })?.data;
  return Array.isArray(d) ? (d as Row[]) : d && typeof d === "object" ? [d as Row] : [];
};
const visitors = (r: Row) => num(r.visitors ?? r.devices);
const pageviews = (r: Row) => num(r.pageViews ?? r.pageviews ?? r.total);
const bounceOf = (r: Row): number | null => {
  const v = r.bounceRate ?? r.bounce_rate ?? r.bounce;
  return v === undefined || v === null ? null : num(v);
};

/** Monday 00:00 in Sydney, as a UTC instant, for the week holding `t`. */
function sydneyMonday(t: number): number {
  const parts = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", weekday: "short" }).formatToParts(new Date(t));
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const offsetMs = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour) - Math.floor(t / 3600e3) * 3600e3;
  const back = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday);
  return Date.UTC(+p.year, +p.month - 1, +p.day - back) - offsetMs;
}

function windows(): [string, string][] {
  const env = process.env.WINDOWS?.trim();
  if (env) return env.split(",").map((w) => w.trim().split("/") as [string, string]);
  const thisMon = sydneyMonday(Date.now());
  const prevMon = sydneyMonday(thisMon - 3 * 86400e3);
  const prevPrevMon = sydneyMonday(prevMon - 3 * 86400e3);
  const iso = (n: number) => new Date(n).toISOString();
  return [[iso(prevPrevMon), iso(prevMon - 1000)], [iso(prevMon), iso(thisMon - 1000)]];
}

async function main() {
  const cred = credentials();
  if (!cred) {
    console.log("no Vercel analytics token or team id: nothing read");
    return;
  }
  const wins = windows();
  const need = wins.length * Object.keys(SITES).length * PER_SITE_WEEK;
  const left = await budgetLeft();
  if (left < need) {
    console.log(`analytics budget left this hour ${left} < ${need} this read may need: not run (dispatch again next hour)`);
    return;
  }
  const out: string[] = [];
  let printedKeys = false;
  for (const [since, until] of wins) {
    let V = 0, B = 0, Bv = 0, PV = 0, C = 0, Vall = 0;
    out.push(`\n## ${since} .. ${until} (phone, non-Reddit)`);
    out.push("site\tvisitors\tbounce%\tpages/visitor\tbuy clickers/100 phone visitors");
    for (const [site, projectId] of Object.entries(SITES)) {
      const base = { teamId: cred.team, projectId, since, until, environment: "production" };
      // The API needs a `by`: group by device and keep the phone row.
      const isPhone = (r: Row) => /^mobile$/i.test(String(r.deviceType ?? ""));
      const tot = rowsOf(await get(VISITS, { ...base, by: "deviceType", limit: "20" }, cred.token)).filter(isPhone);
      if (!printedKeys) {
        out.push(`(row fields Vercel returned: ${Object.keys(tot[0] ?? {}).join(", ") || "none"})`);
        printedKeys = true;
      }
      const t = { v: tot.reduce((a, r) => a + visitors(r), 0), pv: tot.reduce((a, r) => a + pageviews(r), 0), b: bounceOf(tot[0] ?? {}) };
      // Reddit visitors, by the referrer dimension (its name is undocumented: try each until one answers).
      let red = { v: 0, pv: 0, bv: 0, known: true };
      for (const name of REFERRER_NAMES) {
        let j: unknown;
        try {
          j = await get(VISITS, { ...base, filter: PHONE, by: name, limit: "100" }, cred.token);
        } catch (e) {
          if (e instanceof AnalyticsPaused) throw e;
          continue;
        }
        const rr = rowsOf(j).filter((r) => /reddit/i.test(String(r[name] ?? "")));
        red = { v: rr.reduce((a, r) => a + visitors(r), 0), pv: rr.reduce((a, r) => a + pageviews(r), 0), bv: rr.reduce((a, r) => a + visitors(r) * ((bounceOf(r) ?? NaN) / 100), 0), known: rr.every((r) => bounceOf(r) !== null) };
        break;
      }
      const clk = rowsOf(await get(EVENTS, { ...base, by: "deviceType", limit: "20", filter: "eventName eq 'buy_click'" }, cred.token)).filter(isPhone).reduce((a, r) => a + visitors(r), 0);
      const v = Math.max(0, t.v - red.v);
      const pv = Math.max(0, t.pv - red.pv);
      const hasBounce = t.b !== null && red.known;
      const bv = hasBounce ? t.v * ((t.b as number) / 100) - red.bv : 0;
      V += v; PV += pv; C += clk; Vall += t.v;
      if (hasBounce) { B += bv; Bv += v; }
      out.push(`${site}\t${v}\t${hasBounce ? ((100 * bv) / Math.max(v, 1)).toFixed(1) : "n/a"}\t${(pv / Math.max(v, 1)).toFixed(2)}\t${((100 * clk) / Math.max(t.v, 1)).toFixed(1)}`);
    }
    out.push(`pooled\t${V}\t${Bv ? ((100 * B) / Bv).toFixed(1) : "n/a"}\t${(PV / Math.max(V, 1)).toFixed(2)}\t${((100 * C) / Math.max(Vall, 1)).toFixed(1)}`);
  }
  const text = out.join("\n");
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, "```\n" + text + "\n```\n");
}

main()
  .catch((e) => {
    // A budget or breaker pause is not a failure: say so and stop, never retry.
    if (e instanceof AnalyticsPaused) console.log(String(e.message));
    else { console.error(String(e?.message ?? e).slice(0, 300)); process.exitCode = 1; }
  })
  .finally(() => prisma.$disconnect().catch(() => {}));
