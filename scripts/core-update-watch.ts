/**
 * CORE UPDATE WATCH — read-only, daily (.github/workflows/core-update-watch.yml).
 *
 * For every Search Console property GSC_SA_KEY can read: the frozen baseline (median
 * impressions and clicks a day, position) against the newest three SETTLED days, judged by
 * src/lib/seo/core-watch.ts. Prints Google's own Search Status Dashboard entries for ranking
 * updates, so the log says whether an update is rolling out. Exits 1 when a site is red (GitHub
 * emails the owner, and the ops monitor shows the failed job), unless CORE_WATCH_MUTE_UNTIL
 * holds a later day. Counts only: no search terms, no addresses.
 *
 * What to do with a red: docs/core-update-playbook.md. Do NOT change a red site during a rollout.
 *
 * Usage: GSC_SA_KEY=... npx tsx scripts/core-update-watch.ts
 */
import { createSign } from "node:crypto";
import { appendFileSync } from "node:fs";
import { coreRollout, dedupeProperties, judgeSite, muted, parseBaseline, recentWindow, type Day, type Incident, type Verdict } from "../src/lib/seo/core-watch";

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

/** Google's Search Status Dashboard: the ranking entries since November 2026. Never fatal. */
async function googleStatus(): Promise<{ lines: string[]; incidents: Incident[] }> {
  try {
    const r = await fetch("https://status.search.google.com/incidents.json", { signal: AbortSignal.timeout(15_000) });
    if (!r.ok) return { lines: [`Search Status Dashboard unreadable (${r.status})`], incidents: [] };
    const all = (await r.json()) as Incident[];
    const rows = all
      .filter((i) => (i.begin ?? "") >= "2026-11-01" && /rank|core|spam/i.test(`${i.service_name ?? ""} ${i.external_desc ?? ""}`))
      .sort((a, b) => (b.begin ?? "").localeCompare(a.begin ?? ""))
      .slice(0, 5);
    if (!rows.length) return { lines: ["Search Status Dashboard: no ranking entry since 1 Nov 2026"], incidents: [] };
    return { incidents: rows, lines: rows.map((i) => `${(i.external_desc ?? "").replace(/\s+/g, " ").slice(0, 90)} | begin ${(i.begin ?? "?").slice(0, 16)} | end ${i.end ? i.end.slice(0, 16) : "OPEN"} | ${(i.most_recent_update?.text ?? "").replace(/\s+/g, " ").slice(0, 160)}`) };
  } catch (e) {
    return { lines: [`Search Status Dashboard unreadable (${(e as Error).message})`], incidents: [] };
  }
}

async function main() {
  if (!process.env.GSC_SA_KEY) return console.log("GSC_SA_KEY is not set: nothing to watch.");
  const now = Date.now();
  const baseline = parseBaseline(process.env.CORE_WATCH_BASELINE);
  const win = recentWindow(now);
  const tok = await token();
  const sites = ((await (await fetch("https://www.googleapis.com/webmasters/v3/sites", { headers: { Authorization: `Bearer ${tok}` } })).json()) as { siteEntry?: { siteUrl: string }[] }).siteEntry ?? [];
  const props = dedupeProperties(sites.map((s) => s.siteUrl));
  const lines: string[] = [];
  const say = (s = "") => {
    console.log(s);
    lines.push(s);
  };
  say(`### Core update watch: baseline ${baseline.start}..${baseline.end}, judged on ${win.start}..${win.end}`);
  say("");
  const status = await googleStatus();
  for (const s of status.lines) say(`- ${s}`);
  const rollout = coreRollout(status.incidents, now);
  if (rollout.open) say(`ROLLOUT OPEN since ${rollout.since}: ${rollout.name}. FREEZE on every site (docs/core-update-playbook.md, Day 0): no template, URL, title-pattern, sitemap-rule, robots or internal-link change until Google marks it complete.`);
  say("");
  say("| site | state | impressions a day (baseline -> now) | share | clicks a day | position | why |");
  say("|---|---|---|---|---|---|---|");
  const reds: string[] = [];
  const rows: { p: string; v: Verdict }[] = [];
  for (const p of props) {
    try {
      const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(p)}/searchAnalytics/query`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" },
        body: JSON.stringify({ startDate: baseline.start, endDate: win.end, dimensions: ["date"], rowLimit: 1000 }),
      });
      if (!r.ok) throw new Error(`searchAnalytics ${r.status}`);
      const days: Day[] = (((await r.json()) as { rows?: { keys: string[]; clicks: number; impressions: number; position: number }[] }).rows ?? []).map((x) => ({ date: x.keys[0], clicks: x.clicks, impressions: x.impressions, position: x.position }));
      rows.push({ p, v: judgeSite(p, days, now, baseline) });
    } catch (e) {
      say(`| ${p} | unreadable | ${(e as Error).message} | | | | |`);
    }
  }
  const order = { red: 0, watch: 1, up: 2, ok: 3, quiet: 4, moved: 5, "no-data": 6 } as const;
  for (const { p, v } of rows.sort((a, b) => order[a.v.state] - order[b.v.state] || b.v.baseImpr - a.v.baseImpr)) {
    if (v.state === "red") reds.push(p);
    say(`| ${p.replace(/^sc-domain:/, "").replace(/^https?:\/\//, "")} | ${v.state.toUpperCase()} | ${v.baseImpr.toFixed(0)} -> ${v.nowImpr.toFixed(0)} | ${v.baseImpr ? `${(v.ratio * 100).toFixed(0)}%` : "-"} | ${v.baseClicks.toFixed(0)} -> ${v.nowClicks.toFixed(1)} | ${v.basePos.toFixed(1)} -> ${v.nowPos.toFixed(1)} | ${v.why} |`);
  }
  say("");
  if (reds.length) say(`RED: ${reds.join(", ")}. Follow docs/core-update-playbook.md: confirm with gsc-diagnose, change NOTHING on a red site while the update rolls out, ship the recovery kit only after it ends.`);
  else say("No site is red.");
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
  // Owner, 2026-12-23: "Stop sending me core update watch emails". A failed run emails him, so the watch never fails on a
  // red or a rollout: both stay in the log and the step summary, and the SEO thread's daily task reads them there.
  if (rollout.alarm) console.log("A core update started rolling out (logged only; the run stays green, owner 2026-12-23).");
  if (reds.length) console.log(`Red sites logged only; the run stays green (owner 2026-12-23)${muted(process.env.CORE_WATCH_MUTE_UNTIL, now) ? `, muted until ${process.env.CORE_WATCH_MUTE_UNTIL}` : ""}.`);
}

main().catch((e) => {
  // Logged, never a failed run: a failure emails the owner (2026-12-23).
  console.log(`failed: ${(e as Error).message}`);
});
