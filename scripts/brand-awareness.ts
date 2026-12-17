/**
 * BRAND AWARENESS SCOREBOARD — read-only (owner, 2026-12-17: "the best form of marketing is word of mouth and brand
 * awareness ... there needs to be a calculation on that").
 *
 * The one number that says more people know a site by name: searches that NAME it. For every Search Console property
 * GSC_SA_KEY reads, 26 settled weeks (Monday to Sunday, UTC) of
 *   - brand clicks and impressions (queries matching the site's own name, `brandPattern`),
 *   - all clicks, and the brand share of clicks,
 * then a 4-week vs prior-4-week change and a family total. Awareness spend (ads, creators, sponsorships) is judged on
 * brand searches in the weeks after it, not only on its own clicks. Counts only: no search term is printed.
 *
 * Usage: GSC_SA_KEY=... [DIAG=sc-domain:example.com,...] npx tsx scripts/brand-awareness.ts   (maintenance.yml task "brand-awareness")
 */
import { appendFileSync } from "node:fs";
import { createSign } from "node:crypto";

const DAY = 86_400_000;
const WEEKS = 26;
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Words a site's own name is searched with. Pure, tested (tests/brand-awareness.test.ts). */
export function brandPattern(property: string): string {
  const host = property.replace(/^sc-domain:/, "").replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
  const base = host.split(".")[0].toLowerCase();
  const words = new Set<string>([base]);
  const m = base.match(/^(.+?)(compare|prices|releasedates|empire)$/);
  if (m) words.add(`${m[1]} ?${m[2] === "releasedates" ? "release ?dates" : m[2]}`);
  if (base === "ripthebox") words.add("rip ?the ?box");
  if (base === "kaeyoung") words.add("kae ?young");
  if (base === "tcgprices") words.delete("tcg ?prices"); // "tcg prices" alone is a generic search, not our name
  if (base === "tcgprices") words.add("tcg ?prices ?(\\.|dot )?app");
  return `\\b(${[...words].join("|")})`;
}

/** Monday (UTC) of the week holding `t`. */
export function mondayOf(t: number): string {
  const d = new Date(t);
  const back = (d.getUTCDay() + 6) % 7;
  return ymd(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back));
}

export interface WeekRow {
  week: string;
  brandClicks: number;
  brandImpr: number;
  clicks: number;
}

/** Sum day rows into whole weeks. */
export function toWeeks(days: { date: string; clicks: number; impressions: number }[], brand: { date: string; clicks: number; impressions: number }[], weeks: string[]): WeekRow[] {
  const at = new Map(weeks.map((w) => [w, { week: w, brandClicks: 0, brandImpr: 0, clicks: 0 }]));
  for (const d of days) {
    const w = at.get(mondayOf(Date.parse(d.date)));
    if (w) w.clicks += d.clicks;
  }
  for (const d of brand) {
    const w = at.get(mondayOf(Date.parse(d.date)));
    if (!w) continue;
    w.brandClicks += d.clicks;
    w.brandImpr += d.impressions;
  }
  return weeks.map((w) => at.get(w)!);
}

/** Last 4 weeks vs the 4 before, as "+12%" (or "new" / "-"). */
export function change(rows: readonly WeekRow[], key: keyof Omit<WeekRow, "week">): string {
  const sum = (a: readonly WeekRow[]) => a.reduce((s, r) => s + r[key], 0);
  const now = sum(rows.slice(-4));
  const before = sum(rows.slice(-8, -4));
  if (!before) return now ? "new" : "-";
  const p = Math.round(((now - before) / before) * 100);
  return `${p >= 0 ? "+" : ""}${p}%`;
}

let tok = "";
async function token(): Promise<string> {
  const sa = JSON.parse(process.env.GSC_SA_KEY ?? "") as { client_email: string; private_key: string };
  const b64 = (b: string | Buffer) => Buffer.from(b).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const h = b64(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const c = b64(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const s = createSign("RSA-SHA256");
  s.update(`${h}.${c}`);
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${h}.${c}.${b64(s.sign(sa.private_key))}` }),
  });
  const t = ((await r.json()) as { access_token?: string }).access_token;
  if (!t) throw new Error(`token request failed (${r.status})`);
  return t;
}

type Row = { keys: string[]; clicks: number; impressions: number };
async function byDate(property: string, start: string, end: string, regex?: string) {
  const body: Record<string, unknown> = { startDate: start, endDate: end, dimensions: ["date"], rowLimit: 1000 };
  if (regex) body.dimensionFilterGroups = [{ filters: [{ dimension: "query", operator: "includingRegex", expression: regex }] }];
  const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}/searchAnalytics/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`searchAnalytics ${r.status}`);
  return (((await r.json()) as { rows?: Row[] }).rows ?? []).map((x) => ({ date: x.keys[0], clicks: x.clicks, impressions: x.impressions }));
}

async function main() {
  if (!process.env.GSC_SA_KEY) return console.log("GSC_SA_KEY is not set.");
  tok = await token();
  const listed = ((await (await fetch("https://www.googleapis.com/webmasters/v3/sites", { headers: { Authorization: `Bearer ${tok}` } })).json()) as {
    siteEntry?: { siteUrl: string }[];
  }).siteEntry ?? [];
  const only = (process.env.DIAG ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  // Domain properties only (a URL-prefix twin would count the same searches twice), unless named.
  const props = (only.length ? only : listed.map((s) => s.siteUrl).filter((u) => u.startsWith("sc-domain:"))).sort();
  // Whole weeks: the last one ends on the Sunday before the last settled day (today - 3 days).
  const lastMonday = Date.parse(mondayOf(Date.now() - 3 * DAY)) - 7 * DAY;
  const weeks = Array.from({ length: WEEKS }, (_, k) => ymd(lastMonday - (WEEKS - 1 - k) * 7 * DAY));
  const start = weeks[0];
  const end = ymd(lastMonday + 6 * DAY);
  const lines: string[] = [`BRAND AWARENESS (searches naming the site; Google Search Console, weeks Mon-Sun UTC ${start}..${end})`, ""];
  const family = new Map(weeks.map((w) => [w, { week: w, brandClicks: 0, brandImpr: 0, clicks: 0 }]));
  const summary: string[] = [];
  for (const p of props) {
    try {
      const pattern = brandPattern(p);
      const rows = toWeeks(await byDate(p, start, end), await byDate(p, start, end, pattern), weeks);
      for (const r of rows) {
        const f = family.get(r.week)!;
        f.brandClicks += r.brandClicks;
        f.brandImpr += r.brandImpr;
        f.clicks += r.clicks;
      }
      const last4 = rows.slice(-4).reduce((s, r) => s + r.brandClicks, 0);
      summary.push(`${p.padEnd(32)} brand clicks last 4 wk ${String(last4).padStart(5)} (${change(rows, "brandClicks")})  brand impr ${change(rows, "brandImpr")}`);
      lines.push(`== ${p}  (name words: ${pattern})`);
      lines.push("  week        brandClk brandImpr  allClk  brand%");
      for (const r of rows) {
        lines.push(`  ${r.week} ${String(r.brandClicks).padStart(8)} ${String(r.brandImpr).padStart(9)} ${String(r.clicks).padStart(7)} ${r.clicks ? String(Math.round((100 * r.brandClicks) / r.clicks)).padStart(5) + "%" : "     -"}`);
      }
      lines.push("");
    } catch (e) {
      summary.push(`${p.padEnd(32)} unreadable (${e instanceof Error ? e.message.slice(0, 80) : "error"})`);
    }
  }
  const fam = weeks.map((w) => family.get(w)!);
  lines.push("== FAMILY TOTAL (every property above)");
  lines.push("  week        brandClk brandImpr  allClk");
  for (const r of fam) lines.push(`  ${r.week} ${String(r.brandClicks).padStart(8)} ${String(r.brandImpr).padStart(9)} ${String(r.clicks).padStart(7)}`);
  lines.push("", `Family brand clicks, last 4 weeks vs the 4 before: ${change(fam, "brandClicks")}; brand impressions ${change(fam, "brandImpr")}.`, "", "SUMMARY", ...summary);
  const text = lines.join("\n");
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, "```\n" + text + "\n```\n");
}

if (process.argv[1]?.endsWith("brand-awareness.ts")) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
