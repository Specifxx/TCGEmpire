/**
 * WEEKLY KEYWORD SCOREBOARD — read-only (Search Recovery, owner 2026-12-03: "capture more of those keywords").
 *
 * For every property in scripts/seo-target-keywords.json, the target searches' clicks, impressions and average position for
 * the last settled week against the week before, and the page Google showed most. Two rows per target:
 *   - exact: the query typed exactly as listed;
 *   - family: every query that contains all of the target's words (e.g. "riftbound card prices australia"), summed, with the
 *     impression-weighted position. A target with no row at all is "not seen": Google showed no page of ours for it this
 *     week (usually ranked below about 100, or never shown).
 * Prints a Markdown table per property (and to the job summary when GITHUB_STEP_SUMMARY is set). Writes nothing else.
 *
 * Usage: GSC_SA_KEY=... npx tsx scripts/gsc-keyword-scoreboard.ts [property ...]
 */
import { appendFileSync, readFileSync } from "node:fs";
import { createSign } from "node:crypto";
import { join } from "node:path";

const DAY = 86_400_000;
type Row = { keys: string[]; clicks: number; impressions: number; position: number };
export type Stat = { clicks: number; impressions: number; position: number | null; page?: string };

async function token(): Promise<string> {
  const sa = JSON.parse(process.env.GSC_SA_KEY ?? "") as { client_email: string; private_key: string };
  const b64 = (b: string | Buffer) => Buffer.from(b).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const h = b64(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const c = b64(
    JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }),
  );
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

async function rows(tok: string, property: string, start: string, end: string): Promise<Row[]> {
  const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}/searchAnalytics/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" },
    body: JSON.stringify({ startDate: start, endDate: end, dimensions: ["query", "page"], rowLimit: 25000 }),
  });
  if (!r.ok) throw new Error(`searchAnalytics ${r.status}`);
  return ((await r.json()) as { rows?: Row[] }).rows ?? [];
}

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9é ]+/g, " ").split(/\s+/).filter(Boolean);

/** Sums query+page rows for one target: exact query, or every query holding all its words. Pure, so it is tested. */
export function score(all: readonly Row[], target: string, family: boolean): Stat {
  const t = words(target);
  const tq = t.join(" ");
  let clicks = 0;
  let impressions = 0;
  let posSum = 0;
  const byPage = new Map<string, number>();
  for (const r of all) {
    const q = words(r.keys[0]);
    const hit = family ? t.every((w) => q.includes(w)) : q.join(" ") === tq;
    if (!hit) continue;
    clicks += r.clicks;
    impressions += r.impressions;
    posSum += r.position * r.impressions;
    byPage.set(r.keys[1], (byPage.get(r.keys[1]) ?? 0) + r.impressions);
  }
  const page = [...byPage].sort((a, b) => b[1] - a[1])[0]?.[0];
  return { clicks, impressions, position: impressions ? posSum / impressions : null, page };
}

const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const pos = (p: number | null) => (p == null ? "not seen" : p.toFixed(1));
const shortPage = (u?: string) => (u ? u.replace(/^https?:\/\/[^/]+/, "") || "/" : "");

async function main() {
  if (!process.env.GSC_SA_KEY) {
    console.log("GSC_SA_KEY is not set.");
    return;
  }
  const targets = JSON.parse(readFileSync(join(__dirname, "seo-target-keywords.json"), "utf8")) as Record<string, string[] | string>;
  const only = process.argv.slice(2).concat((process.env.GSC_PROPERTY ?? "").split(",")).map((s) => s.trim()).filter(Boolean);
  const tok = await token();
  // Search Console's last ~2 days are provisional: the week ends three days back.
  const end0 = Date.now() - 3 * DAY;
  const w0 = [ymd(end0 - 6 * DAY), ymd(end0)];
  const w1 = [ymd(end0 - 13 * DAY), ymd(end0 - 7 * DAY)];
  let out = `# Keyword scoreboard: week ${w0[0]}..${w0[1]} (vs ${w1[0]}..${w1[1]})\n`;
  for (const [property, list] of Object.entries(targets)) {
    if (property.startsWith("_") || !Array.isArray(list)) continue;
    if (only.length && !only.includes(property)) continue;
    out += `\n## ${property}\n\n`;
    let a: Row[];
    let b: Row[];
    try {
      [a, b] = await Promise.all([rows(tok, property, w0[0], w0[1]), rows(tok, property, w1[0], w1[1])]);
    } catch (e) {
      out += `unavailable (${(e as Error).message})\n`;
      continue;
    }
    out += "| target | exact clicks | exact impr | exact pos (prev) | family clicks | family impr | family pos (prev) | page |\n|---|---|---|---|---|---|---|---|\n";
    for (const t of list) {
      const e0 = score(a, t, false);
      const e1 = score(b, t, false);
      const f0 = score(a, t, true);
      const f1 = score(b, t, true);
      out += `| ${t} | ${e0.clicks} | ${e0.impressions} | ${pos(e0.position)} (${pos(e1.position)}) | ${f0.clicks} | ${f0.impressions} | ${pos(f0.position)} (${pos(f1.position)}) | ${shortPage(f0.page ?? e0.page)} |\n`;
    }
  }
  console.log(out);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, out);
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
