// PEAK STUDY READ (read-only, branch only, never merged): real visitors and buy clickers by source, week by week, five flagships.
import { credentials, get, listProjects } from "../src/lib/analytics/vercel";
import { budgetLeft } from "../src/lib/analytics/vercel-budget";
import { siteForProject } from "../src/lib/earnings/sites";

const KEYS = ["rc", "dex", "mtg", "oc", "tcgprices"];
const any = (hosts: string[]) => `(${hosts.map((h) => `referrerHostname eq '${h}'`).join(" or ")})`;
const SRC: Record<string, string> = {
  reddit: any(["reddit.com", "out.reddit.com", "old.reddit.com", "com.reddit.frontpage", "www.reddit.com"]),
  google: any(["google.com", "www.google.com", "com.google.android.googlequicksearchbox", "google.co.uk", "google.ca", "google.com.au"]),
  search: any(["bing.com", "duckduckgo.com", "search.brave.com", "ecosia.org", "search.yahoo.com", "startpage.com", "qwant.com", "kagi.com"]),
  ai: any(["chatgpt.com", "perplexity.ai", "gemini.google.com", "l.meta.ai", "claude.ai", "copilot.microsoft.com", "duck.ai"]),
  social: any(["instagram.com", "l.instagram.com", "facebook.com", "m.facebook.com", "l.facebook.com", "lm.facebook.com", "youtube.com", "discord.com", "t.co", "tiktok.com", "bsky.app", "linktr.ee"]),
};
const MOB = "deviceType eq 'mobile'";
const BUY = "eventName eq 'buy_click'";
const part = process.env.PART || "weeks";
let calls = 0;

async function main() {
  const cred = credentials();
  if (!cred) throw new Error("no vercel credentials");
  const left = await budgetLeft();
  console.log(`BUDGET left ${left}`);
  const need = Number(process.env.NEED || 100);
  if (left < need) return console.log(`SKIP needs ${need}`);
  const projects = (await listProjects(cred.token, cred.team)).map((p) => ({ ...p, site: siteForProject(p.name) })).filter((p) => KEYS.includes(p.site));
  console.log("PROJECTS " + projects.map((p) => `${p.site}=${p.name}`).join(" "));
  const ask = async (tag: string, pid: string, kind: "visits" | "events", q: Record<string, string>) => {
    calls++;
    const r = (await get(`/v1/query/web-analytics/${kind}/aggregate`, { teamId: cred.team, projectId: pid, limit: "100", ...q }, cred.token).catch((e) => ({ err: String(e).slice(0, 200) }))) as { data?: Record<string, unknown>[]; err?: string };
    if (!r.data) { console.log(`ERR ${tag} ${r.err}`); if (/429/.test(r.err ?? "")) throw new Error("429, stopping"); return; }
    const key = q.by;
    const rows = r.data.map((d) => [String(d[key] ?? d.timestamp ?? d.date ?? d.time ?? Object.values(d)[0] ?? "").slice(0, key === "day" || key === "week" ? 10 : 90), d.visitors, d.count ?? d.pageviews]);
    console.log(`R ${tag} ${JSON.stringify(rows)}`);
  };
  for (const p of projects) {
    if (part === "weeks") {
      const w = { since: "2026-09-28", until: "2026-12-21", by: "week" };
      await ask(`${p.site} w visits all`, p.id, "visits", w);
      await ask(`${p.site} w visits-m all`, p.id, "visits", { ...w, filter: MOB });
      for (const [k, f] of Object.entries(SRC)) await ask(`${p.site} w visits-m ${k}`, p.id, "visits", { ...w, filter: `${MOB} and ${f}` });
      await ask(`${p.site} w buy all`, p.id, "events", { ...w, filter: BUY });
      await ask(`${p.site} w buy-m all`, p.id, "events", { ...w, filter: `${BUY} and ${MOB}` });
      for (const [k, f] of Object.entries(SRC)) if (k !== "social") await ask(`${p.site} w buy ${k}`, p.id, "events", { ...w, filter: `${BUY} and ${f}` });
      await ask(`${p.site} w return all`, p.id, "events", { ...w, filter: "eventName eq 'return_visit'" });
      for (const [since, until] of [["2026-09-28", "2026-11-15"], ["2026-11-16", "2026-12-21"]]) {
        await ask(`${p.site} d visits-m all`, p.id, "visits", { since, until, by: "day", filter: MOB });
        await ask(`${p.site} d buy all`, p.id, "events", { since, until, by: "day", filter: BUY });
      }
    } else {
      for (const [n, since, until] of [["oct", "2026-10-01", "2026-10-31"], ["nov1", "2026-11-01", "2026-11-15"], ["nov2", "2026-11-16", "2026-11-30"], ["dec", "2026-12-01", "2026-12-18"]]) {
        await ask(`${p.site} p ${n} hosts-m`, p.id, "visits", { since, until, by: "referrerHostname", filter: MOB });
        await ask(`${p.site} p ${n} reddit-m`, p.id, "visits", { since, until, by: "requestPath", filter: `${MOB} and ${SRC.reddit}` });
        await ask(`${p.site} p ${n} google-m`, p.id, "visits", { since, until, by: "requestPath", filter: `${MOB} and ${SRC.google}` });
      }
    }
  }
}
main().then(() => { console.log(`CALLS ${calls}`); process.exit(0); }).catch((e) => { console.log(`CALLS ${calls}`); console.error(e instanceof Error ? e.message : e); process.exit(1); });
