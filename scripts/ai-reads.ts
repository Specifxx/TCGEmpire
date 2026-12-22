/**
 * HOW OFTEN AI ASSISTANTS OPEN OUR PAGES, ONCE A DAY (owner, 2026-12-22; what the numbers mean: src/lib/hq/ai-reads.ts).
 *
 * Vercel counts every request by the bot that made it and by what our firewall did with it, and its command line gives that count
 * free for one project's last 24 hours. Status codes, longer ranges and the "AI traffic" dashboards need Observability Plus, which is
 * charged by use: never add them here without the owner. So this asks once a day per live site and adds the day to ai-reads.json,
 * which ai-reads.yml commits to the `ai-reads` branch.
 *
 * The file is public: counts only, never an address or an error's text (a failed command's message holds the key).
 * It never fails the run. A missed day is a gap in a count, and the ops check goes amber when the days stop.
 *
 * Usage: VERCEL_API_TOKEN=… VERCEL_TEAM_ID=… OUT=ai-reads.json npx tsx scripts/ai-reads.ts [--now]
 */
import { execFile } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";
import { siteForProject, siteLabel } from "../src/lib/earnings/sites";
import { AI_READS_RAW_URL, READERS, addDay, countBots, dueForReading, mergeBots, parseAiReads, type ReadDay, type SiteReads } from "../src/lib/hq/ai-reads";

const API = "https://api.vercel.com";
const token = process.env.VERCEL_API_TOKEN ?? "";
const team = process.env.VERCEL_TEAM_ID ?? "";

/** Merged into TCG Prices: every page of theirs is a redirect. (YGO Compare was, from 9 to 18 December; it is its own site again.) */
const ONLY_REDIRECTS = new Set(["bandai", "tcgsdb"]);

async function api<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Vercel answered HTTP ${res.status} for ${path.split("?")[0]}`);
  return (await res.json()) as T;
}

/** One free count. Null when the command fails; its message is not kept, because it repeats the key. */
function metric(project: string, scope: string, filter: string, groupBy: string[]): Promise<unknown> {
  const args = ["metrics", "vercel.cdn_request.count", "-p", project, "--since", "1d", "-q", filter, ...groupBy.flatMap((g) => ["--group-by", g]), "-n", "300", "--json", "--scope", scope, "--token", token];
  return new Promise((done) => {
    execFile("vercel", args, { timeout: 60_000, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, VERCEL_TELEMETRY_DISABLED: "1" } }, (_err, stdout) => {
      try {
        done(JSON.parse(stdout));
      } catch {
        done(null);
      }
    });
  });
}

/** Every bot Vercel names, and Grok, which it does not. */
async function readSite(project: string, scope: string): Promise<{ to: string; bots: SiteReads } | null> {
  const [named, grok] = await Promise.all([
    metric(project, scope, "botName:*", ["botName", "wafAction"]),
    metric(project, scope, "clientUserAgent:*GrokBot*", ["wafAction"]),
  ]);
  const a = countBots(named);
  const b = countBots(grok, "grok");
  return a && b ? { to: a.to, bots: mergeBots(a.bots, b.bots) } : null;
}

async function main() {
  if (!token || !team) return console.log("No Vercel key: nothing counted.");
  const stored = await fetch(AI_READS_RAW_URL, { signal: AbortSignal.timeout(20_000) });
  // 404: the first run. Anything else unreadable: stop, or the days already counted would be written over.
  if (!stored.ok && stored.status !== 404) throw new Error(`the stored days answered HTTP ${stored.status}`);
  const days = stored.ok ? parseAiReads(await stored.json()) : [];
  if (!process.argv.includes("--now") && !dueForReading(days, new Date())) return console.log(`Already counted up to ${days[days.length - 1]!.to}.`);

  const { slug } = await api<{ slug: string }>(`/v2/teams/${team}`);
  const { projects } = await api<{ projects: { name: string; paused?: boolean }[] }>(`/v10/projects?teamId=${team}&limit=100`);
  const live = projects.filter((p) => !p.paused).map((p) => ({ name: p.name, site: siteForProject(p.name) })).filter((p) => !p.site.startsWith("project:") && !ONLY_REDIRECTS.has(p.site));

  const sites: ReadDay["sites"] = {};
  const failed: string[] = [];
  let to = "";
  const queue = [...live];
  // Three sites at a time, two commands each: about half a minute for all of them.
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      for (let p = queue.shift(); p; p = queue.shift()) {
        const r = (await readSite(p.name, slug)) ?? (await readSite(p.name, slug));
        if (!r) failed.push(p.site);
        else {
          sites[p.site] = r.bots;
          if (r.to > to) to = r.to;
        }
      }
    }),
  );
  if (!to || failed.length >= live.length / 2) throw new Error(`Vercel gave no count for ${failed.length} of ${live.length} sites`);

  // The names we do not list yet, so a new assistant is noticed in this log.
  const unlisted: Record<string, number> = {};
  for (const bots of Object.values(sites)) {
    for (const [bot, [a, b]] of Object.entries(bots)) {
      if (READERS[bot]) continue;
      unlisted[bot] = (unlisted[bot] ?? 0) + a + b;
      delete bots[bot];
    }
  }
  const slugs = Object.keys(READERS);
  const rows = Object.entries(sites).sort((a, b) => (b[1]["chatgpt-user"]?.[0] ?? 0) - (a[1]["chatgpt-user"]?.[0] ?? 0));
  const table = [
    `### Requests from AI assistants and search engines, the 24 hours to ${to}`,
    "",
    `| Site | ${slugs.join(" | ")} |`,
    `| --- |${slugs.map(() => " ---: |").join("")}`,
    ...rows.map(([site, bots]) => `| ${siteLabel(site)} | ${slugs.map((s) => (bots[s] ? `${bots[s]![0]}${bots[s]![1] ? ` (${bots[s]![1]} refused)` : ""}` : "")).join(" | ")} |`),
    "",
    `Not read: ${failed.join(", ") || "none"}. Other names: ${Object.entries(unlisted).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${k} ${v}`).join(", ") || "none"}.`,
  ].join("\n");
  console.log(table);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${table}\n`);
  if (process.env.OUT) writeFileSync(process.env.OUT, `${JSON.stringify({ days: addDay(days, { to, sites, ...(failed.length ? { failed: failed.sort() } : {}) }) })}\n`);
}

main().catch((e) => console.log(`::warning::AI readers not counted: ${e instanceof Error ? e.message : "failed"}`));
