/**
 * WHAT GOOGLE'S OWN AI SHOWS AND SENDS US (read-only): AI Overviews and AI Mode, per site and page.
 *
 * Search Console's API has answered this since 9 December 2026 (`scope: "generativeAi"`; clicks, showings and pages back to 18 May, no
 * searches and no position). Run weekly by aeo-audit.yml, which appends the table to the AEO summary: the one report with a real count of
 * people Google's AI sent us, where every other engine only gives us its crawler. Aggregate numbers and page paths only.
 *
 * Usage: GSC_SA_KEY=... npx tsx scripts/gsc-ai-answers.ts [out.md]
 */
import { createSign } from "node:crypto";
import { appendFileSync } from "node:fs";

export const PROPERTIES = [
  "riftcompare.com", "mtgcompare.app", "dexcompare.io", "opcompare.app", "tcgprices.app", "lorcanacompare.com", "gundamcompare.com",
  "cyberpunkcompare.com", "ygocompare.com", "swucompare.com", "www.fabcompare.app", "wargamecompare.com", "brickcompare.app",
  "ripthebox.com", "tcgreleasedates.com", "compareempire.com", "scentcompare.app", "www.camcompare.app", "figurecompare.com",
];
const DAYS = 28;
const DAY = 86_400_000;
export type Row = { keys?: string[]; clicks: number; impressions: number };
export type SiteRead = { host: string; now: Row; before: Row; pages: Row[]; error?: string };

const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const ZERO: Row = { clicks: 0, impressions: 0 };
const pct = (r: Row) => (r.impressions ? `${((100 * r.clicks) / r.impressions).toFixed(1)}%` : "-");

/** The body of one read. `scope` is what makes it the AI data; without it the same call answers for ordinary search. */
export const body = (start: string, end: string, dimensions: string[] = []) => ({ startDate: start, endDate: end, scope: "generativeAi", dimensions, rowLimit: 250 });

/** One line a page: Google counts the www, http and ?query copies of an address apart. */
export function byPath(rows: Row[]): { path: string; clicks: number; impressions: number }[] {
  const m = new Map<string, { path: string; clicks: number; impressions: number }>();
  for (const r of rows) {
    const path = new URL(r.keys![0]).pathname;
    const e = m.get(path) ?? { path, clicks: 0, impressions: 0 };
    e.clicks += r.clicks;
    e.impressions += r.impressions;
    m.set(path, e);
  }
  return [...m.values()].sort((a, b) => b.impressions - a.impressions);
}

/** Sites with the most showings first; a site we could not read says why, so a missing permission never looks like zero. */
export function markdown(reads: SiteRead[], start: string, end: string): string {
  const ok = reads.filter((r) => !r.error).sort((a, b) => b.now.impressions - a.now.impressions);
  const out = [
    `## Google's AI answers (AI Overviews and AI Mode), ${start} to ${end}`,
    "",
    "| Site | Shown | Clicks | Click rate | 28 days before: shown | clicks |",
    "|---|---|---|---|---|---|",
    ...ok.map((r) => `| ${r.host} | ${r.now.impressions} | ${r.now.clicks} | ${pct(r.now)} | ${r.before.impressions} | ${r.before.clicks} |`),
    "",
  ];
  for (const r of ok) {
    const top = byPath(r.pages).slice(0, 12);
    if (!top.length) continue;
    out.push(`**${r.host}**, most shown pages:`, ...top.map((p) => `- ${p.path}: shown ${p.impressions}, ${p.clicks} clicks (${pct(p)})`), "");
  }
  const bad = reads.filter((r) => r.error);
  if (bad.length) out.push(`Not read: ${bad.map((r) => `${r.host} (${r.error})`).join(", ")}`, "");
  return out.join("\n");
}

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

async function read(tok: string, property: string, b: object): Promise<Row[]> {
  const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}/searchAnalytics/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" },
    body: JSON.stringify(b),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return ((await r.json()) as { rows?: Row[] }).rows ?? [];
}

async function main() {
  if (!process.env.GSC_SA_KEY) return console.log("GSC_SA_KEY is not set.");
  const tok = await token();
  const end = Date.now() - 3 * DAY;
  const start = end - (DAYS - 1) * DAY;
  const reads = await Promise.all(
    PROPERTIES.map(async (host): Promise<SiteRead> => {
      // A site is registered by its address or as a whole domain; we hold some of each.
      let error = "";
      for (const property of [`https://${host}/`, `sc-domain:${host.replace(/^www\./, "")}`]) {
        try {
          const [now, before, pages] = await Promise.all([
            read(tok, property, body(ymd(start), ymd(end))),
            read(tok, property, body(ymd(start - DAYS * DAY), ymd(start - DAY))),
            read(tok, property, body(ymd(start), ymd(end), ["page"])),
          ]);
          return { host, now: now[0] ?? ZERO, before: before[0] ?? ZERO, pages };
        } catch (e) {
          error = (e as Error).message;
        }
      }
      return { host, now: ZERO, before: ZERO, pages: [], error };
    }),
  );
  const md = markdown(reads, ymd(start), ymd(end));
  console.log(md);
  if (process.argv[2]) appendFileSync(process.argv[2], `\n${md}\n`);
}

if (process.argv[1]?.endsWith("gsc-ai-answers.ts")) main().catch((e) => { console.error((e as Error).message); process.exitCode = 1; });
